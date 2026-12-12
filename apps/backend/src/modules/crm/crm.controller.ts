import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '@suma-kaugsai/shared-types';
import {
  createCrmNoteSchema,
  paginationQuerySchema,
  type CreateCrmNoteInput,
} from '@suma-kaugsai/shared-validation';
import { z } from 'zod';
import { CurrentUser, RequirePermissions } from '../../common/auth/auth.decorators';
import type { AuthenticatedUser, RequestWithAuth } from '../../common/auth/auth.types';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { CrmService } from './crm.service';

const listCrmQuerySchema = paginationQuerySchema.extend({
  segment: z.enum(['frecuente', 'ceremonias', 'tienda', 'nuevo']).optional(),
  marketingOnly: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
});

type ListCrmQueryInput = z.infer<typeof listCrmQuerySchema>;

@ApiTags('CRM')
@ApiBearerAuth()
@Controller('crm')
export class CrmController {
  constructor(private readonly crmService: CrmService) {}

  @Get('participants')
  @RequirePermissions(PERMISSIONS.CRM_READ)
  @ApiOperation({
    summary: 'Directorio CRM comercial de participantes (estrictamente aislado de datos de salud)',
  })
  listParticipants(@Query(new ZodValidationPipe(listCrmQuerySchema)) query: ListCrmQueryInput) {
    return this.crmService.listParticipants(query);
  }

  @Get('segments')
  @RequirePermissions(PERMISSIONS.CRM_SEGMENTS_READ)
  @ApiOperation({ summary: 'Resumen de segmentación comercial y consentimiento de comunicaciones' })
  getSegments() {
    return this.crmService.getSegmentsSummary();
  }

  @Get('participants/:userId/notes')
  @RequirePermissions(PERMISSIONS.CRM_READ)
  @ApiOperation({ summary: 'Lista notas administrativas comerciales de un participante' })
  listNotes(@Param('userId', ParseUUIDPipe) userId: string) {
    return this.crmService.listNotes(userId);
  }

  @Post('participants/:userId/notes')
  @RequirePermissions(PERMISSIONS.CRM_NOTES_MANAGE)
  @ApiOperation({ summary: 'Agrega una nota comercial (nunca incluir datos de salud)' })
  createNote(
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body(new ZodValidationPipe(createCrmNoteSchema)) body: CreateCrmNoteInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.crmService.createNote(userId, body, actor, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.id ? String(req.id) : undefined,
    });
  }

  @Delete('notes/:id')
  @RequirePermissions(PERMISSIONS.CRM_NOTES_MANAGE)
  @ApiOperation({ summary: 'Elimina (soft delete) una nota comercial' })
  deleteNote(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.crmService.deleteNote(id, actor, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.id ? String(req.id) : undefined,
    });
  }
}
