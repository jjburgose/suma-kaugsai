import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PERMISSIONS } from '@suma-kaugsai/shared-types';
import * as crypto from 'crypto';
import { HealthCryptoService } from '../../common/crypto/health-crypto.service';
import { SpiritualCleansingsService } from './spiritual-cleansings.service';

describe('SpiritualCleansingsService — selección de Taita, cifrado AES-256-GCM y ABAC', () => {
  const testKekBase64 = crypto.randomBytes(32).toString('base64');
  const configMock = {
    get: jest.fn((_k: string, def?: string) => def ?? 'v1'),
    getOrThrow: jest.fn(() => testKekBase64),
  } as unknown as ConfigService;
  const cryptoService = new HealthCryptoService(configMock);

  function buildService(prismaMock: Record<string, unknown>) {
    const auditMock = { record: jest.fn().mockResolvedValue(undefined) };
    const notifMock = {
      notifyInternal: jest.fn().mockResolvedValue(undefined),
      notifyUsersWithPermissions: jest.fn().mockResolvedValue(undefined),
    };
    return new SpiritualCleansingsService(
      prismaMock as never,
      cryptoService,
      auditMock as never,
      notifMock as never,
    );
  }

  it('rechaza la solicitud si el Taita seleccionado no ofrece limpiezas espirituales', async () => {
    const service = buildService({
      taita: { findFirst: jest.fn().mockResolvedValue(null) },
      spiritualCleansingService: { findFirst: jest.fn().mockResolvedValue({ id: 'srv-1' }) },
    });

    await expect(
      service.createRequest(
        {
          taitaId: 'taita-no-disponible',
          serviceId: 'srv-1',
          modality: 'presencial_maloca',
          preferredDate: '2026-12-20',
          preferredTimeSlot: 'manana',
          intention: 'Busco armonización personal y tranquilidad familiar.',
          consentAccepted: true,
        },
        { id: 'client-1', email: 'cliente@test.com', permissionSet: new Set() } as never,
        {},
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('cifra la intención confidencial con AES-256-GCM antes de persistirla en BD', async () => {
    let savedEncryptedIntention = '';
    const txMock = {
      consent: { create: jest.fn().mockResolvedValue({ id: 'consent-1' }) },
      cleansingRequest: {
        create: jest.fn(({ data }) => {
          savedEncryptedIntention = data.encryptedIntention;
          return Promise.resolve({
            id: 'req-1',
            code: data.code,
            userId: data.userId,
            taitaId: data.taitaId,
            serviceId: data.serviceId,
            malocaId: null,
            modality: data.modality,
            preferredDate: data.preferredDate,
            preferredTimeSlot: data.preferredTimeSlot,
            scheduledAt: null,
            quotedAmount: 0,
            currency: 'COP',
            status: 'solicitada',
            adminNotes: null,
            cancellationReason: null,
            completedAt: null,
            cancelledAt: null,
            createdAt: new Date(),
            user: {
              email: 'cliente@test.com',
              profile: { firstName: 'Ana', lastName: 'Cliente', phone: null },
            },
            taita: { id: 'taita-1', userId: 'taita-user-1', publicName: 'Taita Antonio' },
            service: { id: 'srv-1', name: 'Limpia Individual', category: 'individual' },
            maloca: null,
            _count: { notes: 0 },
          });
        }),
      },
    };

    const service = buildService({
      taita: {
        findFirst: jest
          .fn()
          .mockResolvedValue({ id: 'taita-1', userId: 'taita-user-1', publicName: 'Taita Antonio' }),
      },
      spiritualCleansingService: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'srv-1',
          taitaId: null,
          pricingMode: 'por_definir',
          price: 0,
          currency: 'COP',
        }),
      },
      $transaction: jest.fn((cb: (tx: unknown) => Promise<unknown>) => cb(txMock)),
    });

    const plainIntention = 'Motivo privado muy sensible de duelo familiar.';
    const res = await service.createRequest(
      {
        taitaId: 'taita-1',
        serviceId: 'srv-1',
        modality: 'presencial_maloca',
        preferredDate: '2026-12-22',
        preferredTimeSlot: 'tarde',
        intention: plainIntention,
        consentAccepted: true,
      },
      { id: 'client-1', email: 'cliente@test.com', permissionSet: new Set() } as never,
      {},
    );

    expect(savedEncryptedIntention).toBeTruthy();
    expect(savedEncryptedIntention).not.toContain('duelo familiar');
    expect(res.taitaName).toBe('Taita Antonio');
    expect(res.intention).toBe(plainIntention);
  });

  it('bloquea con 403 si otro Taita intenta gestionar una solicitud que no le fue asignada', async () => {
    const service = buildService({
      cleansingRequest: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'req-99',
          taita: { id: 'taita-A', userId: 'user-taita-A', publicName: 'Taita A' },
        }),
      },
    });

    await expect(
      service.updateRequestStatus(
        'req-99',
        { status: 'agendada' },
        {
          id: 'user-taita-B',
          permissionSet: new Set([PERMISSIONS.CLEANSINGS_MANAGE_ASSIGNED]),
        } as never,
        {},
      ),
    ).rejects.toThrow(ForbiddenException);
  });
});
