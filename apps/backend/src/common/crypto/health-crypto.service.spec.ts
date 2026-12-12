import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import { HealthCryptoService } from './health-crypto.service';

describe('HealthCryptoService (AES-256-GCM Envelope Encryption)', () => {
  const testKek = crypto.randomBytes(32).toString('base64');

  const createService = () => {
    const config = new ConfigService({
      HEALTH_DATA_KEK_VERSION: 'v1',
      HEALTH_DATA_KEK_V1: testKek,
    });
    return new HealthCryptoService(config);
  };

  it('cifra y descifra correctamente un tamizaje con su AAD contextual', () => {
    const service = createService();
    const reservationId = 'res-12345';
    const original = {
      allergies: ['penicilina'],
      medications: ['ninguno'],
      emergencyContact: { name: 'María', phone: '+573001112233' },
    };

    const encrypted = service.encryptJson(original, reservationId);
    expect(encrypted.encryptedPayload).not.toContain('penicilina');
    expect(encrypted.keyVersion).toBe('v1');

    const decrypted = service.decryptJson<typeof original>(encrypted, reservationId);
    expect(decrypted).toEqual(original);
  });

  it('falla al descifrar si el AAD (reserva) no coincide, evitando intercambio de registros', () => {
    const service = createService();
    const encrypted = service.encryptJson({ allergies: ['polen'] }, 'res-A');

    expect(() => service.decryptJson(encrypted, 'res-B')).toThrow();
  });
});
