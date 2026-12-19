import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { LoggerModule } from 'nestjs-pino';
import * as crypto from 'crypto';
import { validateEnv } from './config/env.validation';
import { PrismaModule } from './common/prisma/prisma.module';
import { AuditModule } from './common/audit/audit.module';
import { MailModule } from './common/mail/mail.module';
import { JwtAuthGuard } from './common/auth/jwt-auth.guard';
import { PermissionsGuard } from './common/auth/permissions.guard';
import { EmailVerificationGuard } from './common/auth/email-verification.guard';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { ResponseEnvelopeInterceptor } from './common/interceptors/response-envelope.interceptor';
import { HealthCryptoService } from './common/crypto/health-crypto.service';
import { HealthModule } from './modules/health/health.module';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { RolesModule } from './modules/roles/roles.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { PublicModule } from './modules/public/public.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { TaitasModule } from './modules/taitas/taitas.module';
import { CeremoniesModule } from './modules/ceremonies/ceremonies.module';
import { ReservationsModule } from './modules/reservations/reservations.module';
import { HealthScreeningsModule } from './modules/health-screenings/health-screenings.module';
import { ProductsModule } from './modules/products/products.module';
import { InventoryModule } from './modules/inventory/inventory.module';
import { CartModule } from './modules/cart/cart.module';
import { OrdersModule } from './modules/orders/orders.module';
import { MediaModule } from './modules/media/media.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { FinanceModule } from './modules/finance/finance.module';
import { SuppliersModule } from './modules/suppliers/suppliers.module';
import { CrmModule } from './modules/crm/crm.module';
import { TaitaPanelModule } from './modules/taita-panel/taita-panel.module';
import { GovernanceModule } from './modules/governance/governance.module';
import { CabinsModule } from './modules/cabins/cabins.module';
import { StoresModule } from './modules/stores/stores.module';
import { BillingModule } from './modules/billing/billing.module';
import { ReviewsModule } from './modules/reviews/reviews.module';
import { CulturalEventsModule } from './modules/cultural-events/cultural-events.module';
import { SpiritualCleansingsModule } from './modules/spiritual-cleansings/spiritual-cleansings.module';
import { MemoriesModule } from './modules/memories/memories.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnv,
      envFilePath: ['.env', '../../.env'],
    }),
    LoggerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        pinoHttp: {
          level: config.get<string>('LOG_LEVEL', 'info'),
          genReqId: (req) =>
            (req.headers['x-request-id'] as string) || `req_${crypto.randomUUID()}`,
          redact: {
            paths: [
              'req.headers.authorization',
              'req.headers.cookie',
              'req.body.password',
              'req.body.currentPassword',
              'req.body.newPassword',
              'req.body.token',
              'req.body.code',
              'req.body.medicalHistory',
              'req.body.allergies',
              'req.body.medications',
              'req.body.conditions',
              'req.body.encryptedPayload',
              'req.body.encryptedDek',
              'req.body.accountNumber',
            ],
            censor: '[REDACTED]',
          },
          transport:
            config.get<string>('NODE_ENV') === 'development'
              ? { target: 'pino-pretty', options: { singleLine: true } }
              : undefined,
        },
      }),
    }),
    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        limit: 120,
      },
    ]),
    PrismaModule,
    AuditModule,
    MailModule,
    HealthModule,
    AuthModule,
    UsersModule,
    RolesModule,
    DashboardModule,
    PublicModule,
    NotificationsModule,
    TaitasModule,
    CeremoniesModule,
    ReservationsModule,
    HealthScreeningsModule,
    ProductsModule,
    InventoryModule,
    CartModule,
    OrdersModule,
    MediaModule,
    PaymentsModule,
    FinanceModule,
    SuppliersModule,
    CrmModule,
    TaitaPanelModule,
    GovernanceModule,
    CabinsModule,
    StoresModule,
    BillingModule,
    ReviewsModule,
    CulturalEventsModule,
    SpiritualCleansingsModule,
    MemoriesModule,
  ],
  providers: [
    HealthCryptoService,
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: PermissionsGuard,
    },
    {
      provide: APP_GUARD,
      useClass: EmailVerificationGuard,
    },
    {
      provide: APP_FILTER,
      useClass: AllExceptionsFilter,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: ResponseEnvelopeInterceptor,
    },
  ],
})
export class AppModule {}
