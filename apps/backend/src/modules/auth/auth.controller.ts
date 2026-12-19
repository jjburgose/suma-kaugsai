import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  activatePartnerRoleSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resendEmailVerificationSchema,
  resetPasswordSchema,
  updateOwnProfileSchema,
  verifyEmailSchema,
  type ActivatePartnerRoleInput,
  type ForgotPasswordInput,
  type LoginInput,
  type RegisterInput,
  type ResendEmailVerificationInput,
  type ResetPasswordInput,
  type UpdateOwnProfileInput,
  type VerifyEmailInput,
} from '@suma-kaugsai/shared-validation';
import type { CookieOptions, Response } from 'express';
import {
  CurrentUser,
  Public,
  RequireVerifiedEmail,
} from '../../common/auth/auth.decorators';
import type { AuthenticatedUser, RequestWithAuth } from '../../common/auth/auth.types';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { AuthService } from './auth.service';

export const REFRESH_COOKIE_NAME = 'sk_refresh_token';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly configService: ConfigService,
  ) {}

  @Public()
  @Post('register')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: 'Registro de nuevo participante con consentimiento Ley 1581' })
  async register(
    @Body(new ZodValidationPipe(registerSchema)) body: RegisterInput,
    @Req() req: RequestWithAuth,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.register(body, this.extractMeta(req));
    this.setRefreshCookie(res, result.refreshToken);
    return {
      accessToken: result.accessToken,
      expiresIn: result.expiresIn,
      user: result.user,
      ...(this.isMobileClient(req) ? { refreshToken: result.refreshToken } : {}),
    };
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 15, ttl: 60000 } })
  @ApiOperation({ summary: 'Inicio de sesión con Argon2id, JWT y cookie HttpOnly rotativa' })
  async login(
    @Body(new ZodValidationPipe(loginSchema)) body: LoginInput,
    @Req() req: RequestWithAuth,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.login(body, this.extractMeta(req));
    this.setRefreshCookie(res, result.refreshToken);
    return {
      accessToken: result.accessToken,
      expiresIn: result.expiresIn,
      user: result.user,
      ...(this.isMobileClient(req) ? { refreshToken: result.refreshToken } : {}),
    };
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Rota Refresh Token HttpOnly y emite nuevo Access Token' })
  async refresh(
    @Body() body: { refreshToken?: string } | undefined,
    @Req() req: RequestWithAuth,
    @Res({ passthrough: true }) res: Response,
  ) {
    const rawRefresh =
      (req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined) ||
      (typeof body?.refreshToken === 'string' ? body.refreshToken : undefined);
    try {
      const result = await this.authService.refresh(rawRefresh, this.extractMeta(req));
      this.setRefreshCookie(res, result.refreshToken);
      return {
        accessToken: result.accessToken,
        expiresIn: result.expiresIn,
        user: result.user,
        ...(this.isMobileClient(req) ? { refreshToken: result.refreshToken } : {}),
      };
    } catch (error) {
      this.clearRefreshCookie(res);
      throw error;
    }
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Revoca el Refresh Token actual y limpia la cookie de sesión' })
  async logout(
    @Body() body: { refreshToken?: string } | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: RequestWithAuth,
    @Res({ passthrough: true }) res: Response,
  ) {
    const rawRefresh =
      (req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined) ||
      (typeof body?.refreshToken === 'string' ? body.refreshToken : undefined);
    const result = await this.authService.logout(user.id, rawRefresh, this.extractMeta(req));
    this.clearRefreshCookie(res);
    return result;
  }

  @Public()
  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({ summary: 'Solicita recuperación de contraseña (respuesta uniforme anti-enumeración)' })
  async forgotPassword(
    @Body(new ZodValidationPipe(forgotPasswordSchema)) body: ForgotPasswordInput,
    @Req() req: RequestWithAuth,
  ) {
    return this.authService.forgotPassword(body, this.extractMeta(req));
  }

  @Public()
  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({ summary: 'Restablece la contraseña y revoca todas las sesiones activas' })
  async resetPassword(
    @Body(new ZodValidationPipe(resetPasswordSchema)) body: ResetPasswordInput,
    @Req() req: RequestWithAuth,
  ) {
    return this.authService.resetPassword(body, this.extractMeta(req));
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Retorna el usuario autenticado, perfil, roles y permisos efectivos' })
  me(@CurrentUser() user: AuthenticatedUser) {
    const { permissionSet: _ignored, ...safeUser } = user;
    return safeUser;
  }

  @Patch('me/profile')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Actualiza el perfil básico del usuario autenticado' })
  async updateOwnProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(updateOwnProfileSchema)) body: UpdateOwnProfileInput,
    @Req() req: RequestWithAuth,
  ) {
    return this.authService.updateOwnProfile(user.id, body, this.extractMeta(req));
  }

  @Get('verification-status')
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      'Consulta estado de verificación de correo y política activa (opcional, progresiva o estricta)',
  })
  getVerificationStatus(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.getVerificationStatus(user.id);
  }

  @Post('resend-verification')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({
    summary:
      'Reenvía correo híbrido de verificación (código OTP de 6 dígitos + enlace de 1 clic) con cooldown',
  })
  resendVerification(@CurrentUser() user: AuthenticatedUser, @Req() req: RequestWithAuth) {
    return this.authService.resendVerificationForUser(user.id, this.extractMeta(req));
  }

  @Public()
  @Post('request-verification')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({
    summary:
      'Solicita envío de verificación de correo sin sesión activa (respuesta uniforme anti-enumeración)',
  })
  requestVerification(
    @Body(new ZodValidationPipe(resendEmailVerificationSchema)) body: ResendEmailVerificationInput,
    @Req() req: RequestWithAuth,
  ) {
    return this.authService.requestVerificationByEmail(body, this.extractMeta(req));
  }

  @Public()
  @Post('verify-email')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({
    summary: 'Confirma el correo electrónico mediante enlace seguro (?token) o código OTP de 6 dígitos',
  })
  async verifyEmail(
    @Body(new ZodValidationPipe(verifyEmailSchema)) body: VerifyEmailInput,
    @Req() req: RequestWithAuth,
  ) {
    const optionalUserId = await this.authService.resolveUserIdFromOptionalAuthHeader(
      req.headers.authorization,
    );
    return this.authService.verifyEmail(body, optionalUserId, this.extractMeta(req));
  }

  @Post('me/activate-partner')
  @ApiBearerAuth()
  @RequireVerifiedEmail('client_action')
  @ApiOperation({
    summary:
      'Activa perfil de vendedor de tienda artesanal y/o anfitrión de cabañas para un usuario ya registrado',
  })
  async activatePartnerRole(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(activatePartnerRoleSchema)) body: ActivatePartnerRoleInput,
    @Req() req: RequestWithAuth,
  ) {
    return this.authService.activatePartnerRole(user.id, body, this.extractMeta(req));
  }

  private isMobileClient(req: RequestWithAuth): boolean {
    const header = req.headers['x-client-platform'];
    return typeof header === 'string' && header.toLowerCase() === 'mobile';
  }

  private extractMeta(req: RequestWithAuth) {
    return {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.id ? String(req.id) : undefined,
    };
  }

  private getRefreshCookieOptions(): CookieOptions {
    const apiPrefix = this.configService.get<string>('API_PREFIX', 'api');
    const secure = this.configService.get<boolean>('COOKIE_SECURE', false);
    const sameSite = this.configService.get<'lax' | 'strict' | 'none'>('COOKIE_SAME_SITE', 'lax');
    const refreshDays = this.configService.get<number>('JWT_REFRESH_EXPIRES_DAYS', 14);

    return {
      httpOnly: true,
      secure,
      sameSite,
      path: `/${apiPrefix}/auth`,
      maxAge: refreshDays * 24 * 60 * 60 * 1000,
    };
  }

  private setRefreshCookie(res: Response, rawToken: string): void {
    res.cookie(REFRESH_COOKIE_NAME, rawToken, this.getRefreshCookieOptions());
  }

  private clearRefreshCookie(res: Response): void {
    const { maxAge: _maxAge, ...clearOpts } = this.getRefreshCookieOptions();
    res.clearCookie(REFRESH_COOKIE_NAME, clearOpts);
  }
}
