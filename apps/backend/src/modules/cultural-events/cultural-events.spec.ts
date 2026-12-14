import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { PERMISSIONS } from '@suma-kaugsai/shared-types';
import { CulturalEventsService } from './cultural-events.service';

describe('CulturalEventsService — inscripciones sin registro, cupos FOR UPDATE y ABAC', () => {
  function buildService(prismaMock: Record<string, unknown>) {
    const auditMock = { record: jest.fn().mockResolvedValue(undefined) };
    const notifMock = {
      notifyInternal: jest.fn().mockResolvedValue(undefined),
      notifyUsersWithPermissions: jest.fn().mockResolvedValue(undefined),
    };
    return new CulturalEventsService(prismaMock as never, auditMock as never, notifMock as never);
  }

  it('bloquea envío con campo honeypot anti-spam', async () => {
    const service = buildService({});
    await expect(
      service.registerForEvent(
        'concierto-andino',
        {
          guestFullName: 'Bot',
          guestEmail: 'bot@spam.test',
          attendeesCount: 1,
          consentAccepted: true,
          website: 'https://spam-link.example',
        },
        null,
        {},
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('permite inscripción abierta sin registro, aplica FOR UPDATE y rechaza cuando excede aforo', async () => {
    const txFull = {
      culturalEvent: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'ev-1',
          slug: 'concierto-andino',
          title: 'Concierto Andino',
          registrationMode: 'abierta_sin_registro',
          maxCapacity: 5,
          isFree: true,
          price: 0,
          currency: 'COP',
          organizer: { userId: 'org-owner-1' },
        }),
      },
      $queryRaw: jest.fn().mockResolvedValue([{ id: 'ev-1' }]),
      culturalEventRegistration: {
        findFirst: jest.fn().mockResolvedValue(null),
        aggregate: jest.fn().mockResolvedValue({ _sum: { attendeesCount: 4 } }),
      },
    };

    const service = buildService({
      $transaction: jest.fn((cb: (tx: unknown) => Promise<unknown>) => cb(txFull)),
    });

    await expect(
      service.registerForEvent(
        'concierto-andino',
        {
          guestFullName: 'Laura Visitante',
          guestEmail: 'laura@ejemplo.com',
          attendeesCount: 2,
          consentAccepted: true,
        },
        null,
        {},
      ),
    ).rejects.toThrow(ConflictException);
    expect(txFull.$queryRaw).toHaveBeenCalled();
  });

  it('exige inicio de sesión cuando el evento es solo_registrados', async () => {
    const tx = {
      culturalEvent: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'ev-2',
          slug: 'taller-privado',
          registrationMode: 'solo_registrados',
          organizer: { userId: 'org-owner-1' },
        }),
      },
    };
    const service = buildService({
      $transaction: jest.fn((cb: (txArg: unknown) => Promise<unknown>) => cb(tx)),
    });

    await expect(
      service.registerForEvent(
        'taller-privado',
        {
          guestFullName: 'Invitado',
          guestEmail: 'inv@ejemplo.com',
          attendeesCount: 1,
          consentAccepted: true,
        },
        null,
        {},
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('aplica aislamiento ABAC bloqueando que un organizador edite eventos de otro organizador', async () => {
    const service = buildService({
      culturalEvent: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'ev-9',
          organizer: { userId: 'owner-A', isOfficial: false, capabilities: null },
        }),
      },
    });

    await expect(
      service.updateEvent(
        'ev-9',
        { title: 'Intento no autorizado' },
        {
          id: 'owner-B',
          permissionSet: new Set([PERMISSIONS.CULTURAL_EVENTS_UPDATE_OWN]),
        } as never,
        {},
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('valida check-in QR con prefijo SUMA:EVT:, marca asistio y audita el ingreso', async () => {
    const now = new Date();
    const baseReg = {
      id: 'reg-1',
      code: 'EVT-20261214-44F29A',
      eventId: 'ev-10',
      userId: null,
      guestFullName: 'Camila Visitante',
      guestEmail: 'camila@ejemplo.com',
      guestPhone: '3115550000',
      attendeesCount: 2,
      unitPrice: 0,
      totalAmount: 0,
      currency: 'COP',
      notes: null,
      status: 'confirmada',
      checkedInAt: null,
      createdAt: now,
      event: { id: 'ev-10', title: 'Encuentro Musical', slug: 'encuentro-musical', startAt: now },
    };
    const updateMock = jest.fn().mockResolvedValue({
      ...baseReg,
      status: 'asistio',
      checkedInAt: now,
    });
    const service = buildService({
      culturalEvent: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'ev-10',
          organizer: { userId: 'owner-A' },
        }),
      },
      culturalEventRegistration: {
        findFirst: jest.fn().mockResolvedValue(baseReg),
        update: updateMock,
      },
    });

    const res = await service.checkInByQrCode(
      'ev-10',
      'SUMA:EVT:evt-20261214-44f29a',
      {
        id: 'owner-A',
        permissionSet: new Set([PERMISSIONS.CULTURAL_EVENTS_READ_OWN]),
      } as never,
      {},
    );

    expect(res.alreadyCheckedIn).toBe(false);
    expect(res.registration.status).toBe('asistio');
    expect(updateMock).toHaveBeenCalledTimes(1);
  });

  it('detecta re-escaneo de QR ya validado retornando alreadyCheckedIn = true sin duplicar update', async () => {
    const now = new Date();
    const updateMock = jest.fn();
    const service = buildService({
      culturalEvent: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'ev-10',
          organizer: { userId: 'owner-A' },
        }),
      },
      culturalEventRegistration: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'reg-2',
          code: 'EVT-20261214-99AA11',
          eventId: 'ev-10',
          userId: null,
          guestFullName: 'Andrés',
          guestEmail: 'andres@ejemplo.com',
          guestPhone: null,
          attendeesCount: 1,
          unitPrice: 0,
          totalAmount: 0,
          currency: 'COP',
          notes: null,
          status: 'asistio',
          checkedInAt: now,
          createdAt: now,
          event: { id: 'ev-10', title: 'Encuentro Musical', slug: 'encuentro-musical', startAt: now },
        }),
        update: updateMock,
      },
    });

    const res = await service.checkInByQrCode(
      'ev-10',
      'EVT-20261214-99AA11',
      {
        id: 'owner-A',
        permissionSet: new Set([PERMISSIONS.CULTURAL_EVENTS_READ_OWN]),
      } as never,
      {},
    );

    expect(res.alreadyCheckedIn).toBe(true);
    expect(updateMock).not.toHaveBeenCalled();
  });

  it('bloquea check-in QR de un ticket cancelado y exige propiedad ABAC del evento', async () => {
    const serviceCancelled = buildService({
      culturalEvent: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'ev-10',
          organizer: { userId: 'owner-A' },
        }),
      },
      culturalEventRegistration: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'reg-3',
          code: 'EVT-20261214-CANC01',
          guestFullName: 'Pedro',
          status: 'cancelada',
        }),
      },
    });

    await expect(
      serviceCancelled.checkInByQrCode(
        'ev-10',
        'SUMA:EVT:EVT-20261214-CANC01',
        {
          id: 'owner-A',
          permissionSet: new Set([PERMISSIONS.CULTURAL_EVENTS_READ_OWN]),
        } as never,
        {},
      ),
    ).rejects.toThrow(ConflictException);

    await expect(
      serviceCancelled.checkInByQrCode(
        'ev-10',
        'SUMA:EVT:EVT-20261214-CANC01',
        {
          id: 'owner-B',
          permissionSet: new Set([PERMISSIONS.CULTURAL_EVENTS_READ_OWN]),
        } as never,
        {},
      ),
    ).rejects.toThrow(ForbiddenException);
  });
});
