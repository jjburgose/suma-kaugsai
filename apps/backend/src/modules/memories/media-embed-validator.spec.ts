import { BadRequestException } from '@nestjs/common';
import { PERMISSIONS } from '@suma-kaugsai/shared-types';
import { MediaEmbedValidatorService } from './media-embed-validator.service';
import { MemoriesService } from './memories.service';

describe('MediaEmbedValidatorService — validación segura de embeds (Flickr, YouTube, SoundCloud)', () => {
  const validator = new MediaEmbedValidatorService();

  it('normaliza enlaces válidos de YouTube a youtube-nocookie.com/embed', () => {
    const res1 = validator.validateAndNormalize(
      'youtube_video',
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    );
    expect(res1.embedUrl).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');

    const res2 = validator.validateAndNormalize('youtube_video', 'https://youtu.be/dQw4w9WgXcQ');
    expect(res2.embedUrl).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
  });

  it('normaliza enlaces de SoundCloud al reproductor oficial HTTPS', () => {
    const res = validator.validateAndNormalize(
      'soundcloud_audio',
      'https://soundcloud.com/suma-kaugsai/canto-del-agua',
    );
    expect(res.embedUrl).toContain('https://w.soundcloud.com/player/?url=');
    expect(res.sourceUrl).toBe('https://soundcloud.com/suma-kaugsai/canto-del-agua');
  });

  it('normaliza álbumes y fotos oficiales de Flickr', () => {
    const album = validator.validateAndNormalize(
      'flickr_embed',
      'https://www.flickr.com/photos/sumakaugsai/albums/72177720312345678',
    );
    expect(album.embedUrl).toBe(
      'https://www.flickr.com/photos/sumakaugsai/albums/72177720312345678/player',
    );

    const staticImg = validator.validateAndNormalize(
      'flickr_embed',
      'https://live.staticflickr.com/65535/53123456789_abcdef_b.jpg',
    );
    expect(staticImg.embedUrl).toBe('https://live.staticflickr.com/65535/53123456789_abcdef_b.jpg');
  });

  it('rechaza payloads XSS, etiquetas <iframe>, javascript: y dominios no autorizados', () => {
    expect(() =>
      validator.validateAndNormalize('youtube_video', '<iframe src="https://evil.test"></iframe>'),
    ).toThrow(BadRequestException);

    expect(() =>
      validator.validateAndNormalize('flickr_embed', 'javascript:alert(1)'),
    ).toThrow(BadRequestException);

    expect(() =>
      validator.validateAndNormalize('youtube_video', 'https://evil-video.example.com/watch?v=12345678901'),
    ).toThrow(BadRequestException);

    expect(() =>
      validator.validateAndNormalize('soundcloud_audio', 'http://soundcloud.com/user/track'),
    ).toThrow(BadRequestException);
  });
});

describe('MemoriesService — reglas de vínculo XOR y permisos de publicación', () => {
  const validator = new MediaEmbedValidatorService();

  it('exige vínculo XOR y guarda como borrador cuando el autor no tiene permiso memories:publish', async () => {
    const createMock = jest.fn().mockResolvedValue({
      id: 'mem-1',
      slug: 'noche-de-canto',
      sourceType: 'ceremonia',
      ceremonyId: 'cer-1',
      culturalEventId: null,
      title: 'Noche de Canto',
      summary: null,
      storyContent: 'Crónica de la noche de armonización.',
      eventDate: new Date('2026-12-10T00:00:00.000Z'),
      coverImageUrl: null,
      status: 'borrador',
      isFeatured: false,
      authorUserId: 'colab-1',
      publishedAt: null,
      createdAt: new Date(),
      ceremony: {
        id: 'cer-1',
        slug: 'ceremonia-agua',
        title: 'Ceremonia del Agua',
        location: 'Maloca Principal',
        startAt: new Date('2026-12-10T20:00:00.000Z'),
      },
      culturalEvent: null,
      author: {
        id: 'colab-1',
        email: 'colab@sumakaugsai.org',
        profile: { firstName: 'Camila', lastName: 'Colaboradora' },
      },
      mediaItems: [],
    });

    const prismaMock = {
      ceremony: { findFirst: jest.fn().mockResolvedValue({ id: 'cer-1' }) },
      memory: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: createMock,
      },
    };
    const auditMock = { record: jest.fn().mockResolvedValue(undefined) };

    const service = new MemoriesService(prismaMock as never, validator, auditMock as never);

    const collaboratorActor = {
      id: 'colab-1',
      email: 'colab@sumakaugsai.org',
      permissionSet: new Set([PERMISSIONS.MEMORIES_CREATE, PERMISSIONS.MEMORIES_UPDATE]),
    };

    const res = await service.createMemory(
      {
        sourceType: 'ceremonia',
        ceremonyId: 'cer-1',
        culturalEventId: null,
        title: 'Noche de Canto',
        storyContent: 'Crónica de la noche de armonización.',
        status: 'publicada', // intenta publicar sin permiso memories:publish
        isFeatured: true,
        mediaItems: [],
      },
      collaboratorActor as never,
      {},
    );

    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: 'borrador',
          isFeatured: false,
        }),
      }),
    );
    expect(res.status).toBe('borrador');
  });

  it('rechaza crear memoria si intenta vincular ceremonia y evento cultural simultáneamente', async () => {
    const prismaMock = {};
    const auditMock = { record: jest.fn() };
    const service = new MemoriesService(prismaMock as never, validator, auditMock as never);

    await expect(
      service.createMemory(
        {
          sourceType: 'ceremonia',
          ceremonyId: 'cer-1',
          culturalEventId: 'evt-1',
          title: 'Inconsistente',
          storyContent: 'Contenido suficientemente largo para pasar validación.',
          status: 'borrador',
          isFeatured: false,
          mediaItems: [],
        },
        { id: 'admin-1', permissionSet: new Set([PERMISSIONS.MEMORIES_CREATE]) } as never,
        {},
      ),
    ).rejects.toThrow(BadRequestException);
  });
});
