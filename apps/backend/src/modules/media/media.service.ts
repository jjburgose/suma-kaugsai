import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  PERMISSIONS,
  type MediaUploadResponse,
} from '@suma-kaugsai/shared-types';
import * as crypto from 'crypto';
import * as fs from 'fs/promises';
import * as path from 'path';
import { AuditService } from '../../common/audit/audit.service';
import type { AuthenticatedUser } from '../../common/auth/auth.types';
import type { RequestMeta } from '../auth/auth.service';

export const ALLOWED_MEDIA_CATEGORIES = [
  'avatars',
  'products',
  'taitas',
  'ceremonies',
  'branding',
  'malocas',
  'cabins',
  'events',
  'memories',
] as const;

export type MediaCategory = (typeof ALLOWED_MEDIA_CATEGORIES)[number];

const SAFE_FILENAME_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/i;

interface DetectedImageType {
  ext: 'jpg' | 'png' | 'webp';
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
}

@Injectable()
export class MediaService {
  private readonly publicStorageRoot: string;
  private readonly maxBytes: number;

  constructor(
    private readonly configService: ConfigService,
    private readonly auditService: AuditService,
  ) {
    const privatePath = this.configService.get<string>('PRIVATE_STORAGE_PATH', './storage/private');
    // Almacenamiento público segregado físicamente del almacenamiento privado de comprobantes
    this.publicStorageRoot = path.resolve(path.dirname(privatePath), 'public');
    const maxMb = this.configService.get<number>('MAX_UPLOAD_SIZE_MB', 5);
    this.maxBytes = maxMb * 1024 * 1024;
  }

  async uploadImage(
    file: Express.Multer.File | undefined,
    rawCategory: string | undefined,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<MediaUploadResponse> {
    const category = this.validateCategory(rawCategory);
    this.assertUploadPermission(category, actor);

    if (!file || !file.buffer || file.buffer.length === 0) {
      throw new BadRequestException({
        code: 'FILE_REQUIRED',
        message: 'Debes adjuntar un archivo de imagen válido.',
      });
    }

    if (file.size > this.maxBytes || file.buffer.length > this.maxBytes) {
      const maxMb = Math.round(this.maxBytes / (1024 * 1024));
      throw new BadRequestException({
        code: 'FILE_TOO_LARGE',
        message: `La imagen excede el tamaño máximo permitido de ${maxMb} MB.`,
      });
    }

    const detected = this.detectImageByMagicBytes(file.buffer);
    if (!detected) {
      throw new BadRequestException({
        code: 'INVALID_IMAGE_FILE',
        message:
          'Archivo rechazado por seguridad: solo se permiten imágenes reales en formato JPEG, PNG o WebP.',
      });
    }

    const filename = `${crypto.randomUUID()}.${detected.ext}`;
    const targetDir = path.join(this.publicStorageRoot, category);
    await fs.mkdir(targetDir, { recursive: true });
    const fullPath = path.join(targetDir, filename);
    await fs.writeFile(fullPath, file.buffer);

    const apiPrefix = this.configService.get<string>('API_PREFIX', 'api');
    const url = `/${apiPrefix}/media/public/${category}/${filename}`;

    await this.auditService.record({
      userId: actor.id,
      module: 'media',
      action: 'IMAGE_UPLOADED',
      entityName: 'MediaFile',
      entityId: filename,
      outcome: 'success',
      after: {
        category,
        mimeType: detected.mimeType,
        sizeBytes: file.buffer.length,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return {
      url,
      filename,
      category,
      mimeType: detected.mimeType,
      sizeBytes: file.buffer.length,
    };
  }

  async readPublicImage(
    rawCategory: string,
    filename: string,
  ): Promise<{ buffer: Buffer; mimeType: string }> {
    const category = this.validateCategory(rawCategory);

    if (!SAFE_FILENAME_REGEX.test(filename)) {
      throw new BadRequestException({
        code: 'INVALID_FILENAME',
        message: 'Nombre de archivo inválido.',
      });
    }

    const resolvedDir = path.resolve(this.publicStorageRoot, category);
    const resolvedFile = path.resolve(resolvedDir, filename);
    if (!resolvedFile.startsWith(resolvedDir + path.sep)) {
      throw new BadRequestException({
        code: 'INVALID_FILENAME',
        message: 'Ruta de archivo inválida.',
      });
    }

    let buffer: Buffer;
    try {
      buffer = await fs.readFile(resolvedFile);
    } catch {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Imagen no encontrada.',
      });
    }

    const ext = path.extname(filename).toLowerCase();
    const mimeType =
      ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';

    return { buffer, mimeType };
  }

  private validateCategory(rawCategory: string | undefined): MediaCategory {
    if (
      !rawCategory ||
      !ALLOWED_MEDIA_CATEGORIES.includes(rawCategory as MediaCategory)
    ) {
      throw new BadRequestException({
        code: 'INVALID_MEDIA_CATEGORY',
        message: `Categoría inválida. Valores permitidos: ${ALLOWED_MEDIA_CATEGORIES.join(', ')}.`,
      });
    }
    return rawCategory as MediaCategory;
  }

  private assertUploadPermission(category: MediaCategory, actor: AuthenticatedUser): void {
    if (category === 'avatars') {
      // Todo usuario autenticado puede subir su propio avatar (y admins con users:update)
      return;
    }

    const allowedByCategory: Record<Exclude<MediaCategory, 'avatars'>, string[]> = {
      products: [PERMISSIONS.PRODUCTS_CREATE, PERMISSIONS.PRODUCTS_UPDATE],
      taitas: [PERMISSIONS.TAITAS_CREATE, PERMISSIONS.TAITAS_UPDATE],
      ceremonies: [PERMISSIONS.CEREMONIES_CREATE, PERMISSIONS.CEREMONIES_UPDATE],
      branding: [PERMISSIONS.SETTINGS_MANAGE],
      malocas: [PERMISSIONS.CEREMONIES_CREATE, PERMISSIONS.CEREMONIES_UPDATE],
      cabins: [
        PERMISSIONS.CABINS_CREATE,
        PERMISSIONS.CABINS_UPDATE_OWN,
        PERMISSIONS.CABINS_MANAGE_ALL,
        PERMISSIONS.CABINS_HOSTS_MANAGE,
      ],
      events: [
        PERMISSIONS.CULTURAL_EVENTS_MANAGE_ALL,
        PERMISSIONS.CULTURAL_EVENTS_CREATE_OWN,
        PERMISSIONS.CULTURAL_EVENTS_UPDATE_OWN,
        PERMISSIONS.CULTURAL_EVENTS_ORGANIZER_MANAGE_OWN,
      ],
      memories: [
        PERMISSIONS.MEMORIES_CREATE,
        PERMISSIONS.MEMORIES_UPDATE,
        PERMISSIONS.MEMORIES_PUBLISH,
      ],
    };

    const requiredAny = allowedByCategory[category];
    const hasAccess = requiredAny.some((perm) =>
      actor.permissionSet.has(perm as never),
    );

    if (!hasAccess) {
      throw new ForbiddenException({
        code: 'FORBIDDEN_PERMISSION',
        message: `No tienes permisos para subir imágenes en la categoría "${category}".`,
      });
    }
  }

  private detectImageByMagicBytes(buf: Buffer): DetectedImageType | null {
    if (buf.length < 12) return null;

    // JPEG: FF D8 FF
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
      return { ext: 'jpg', mimeType: 'image/jpeg' };
    }

    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if (
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a
    ) {
      return { ext: 'png', mimeType: 'image/png' };
    }

    // WebP: RIFF....WEBP
    if (
      buf.toString('ascii', 0, 4) === 'RIFF' &&
      buf.toString('ascii', 8, 12) === 'WEBP'
    ) {
      return { ext: 'webp', mimeType: 'image/webp' };
    }

    return null;
  }
}
