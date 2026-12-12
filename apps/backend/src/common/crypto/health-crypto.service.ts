import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';

export interface EncryptedEnvelope {
  encryptedPayload: string;
  encryptedDek: string;
  iv: string;
  authTag: string;
  keyVersion: string;
}

/**
 * Servicio de cifrado autenticado AES-256-GCM (Envelope Encryption)
 * para datos sensibles de salud y notas privadas de Taitas.
 * La llave maestra (KEK) reside exclusivamente fuera de la base de datos.
 */
@Injectable()
export class HealthCryptoService {
  private readonly kekVersion: string;
  private readonly kekByVersion: Map<string, Buffer> = new Map();

  constructor(private readonly configService: ConfigService) {
    this.kekVersion = this.configService.get<string>('HEALTH_DATA_KEK_VERSION', 'v1');
    const kekV1Base64 = this.configService.getOrThrow<string>('HEALTH_DATA_KEK_V1');
    const kekV1 = Buffer.from(kekV1Base64, 'base64');

    if (kekV1.length !== 32) {
      throw new Error('HEALTH_DATA_KEK_V1 debe decodificar exactamente 32 bytes (AES-256).');
    }

    this.kekByVersion.set('v1', kekV1);
  }

  encryptJson(payload: Record<string, unknown>, aadContext: string): EncryptedEnvelope {
    const kek = this.getKek(this.kekVersion);
    const dek = crypto.randomBytes(32);

    // 1. Cifrar payload con DEK aleatoria + AAD contextual
    const payloadIv = crypto.randomBytes(12);
    const payloadCipher = crypto.createCipheriv('aes-256-gcm', dek, payloadIv);
    payloadCipher.setAAD(Buffer.from(aadContext, 'utf8'));
    const encryptedPayloadBuf = Buffer.concat([
      payloadCipher.update(JSON.stringify(payload), 'utf8'),
      payloadCipher.final(),
    ]);
    const payloadTag = payloadCipher.getAuthTag();

    // 2. Envolver (cifrar) la DEK con la KEK externa
    const dekIv = crypto.randomBytes(12);
    const dekCipher = crypto.createCipheriv('aes-256-gcm', kek, dekIv);
    const encryptedDekBuf = Buffer.concat([dekCipher.update(dek), dekCipher.final()]);
    const dekTag = dekCipher.getAuthTag();

    const wrappedDek = `${dekIv.toString('base64')}.${dekTag.toString('base64')}.${encryptedDekBuf.toString('base64')}`;

    return {
      encryptedPayload: encryptedPayloadBuf.toString('base64'),
      encryptedDek: wrappedDek,
      iv: payloadIv.toString('base64'),
      authTag: payloadTag.toString('base64'),
      keyVersion: this.kekVersion,
    };
  }

  decryptJson<T = Record<string, unknown>>(envelope: EncryptedEnvelope, aadContext: string): T {
    const kek = this.getKek(envelope.keyVersion);
    const [dekIvB64, dekTagB64, encryptedDekB64] = envelope.encryptedDek.split('.');
    if (!dekIvB64 || !dekTagB64 || !encryptedDekB64) {
      throw new Error('Formato de DEK cifrada inválido.');
    }

    // 1. Descifrar DEK usando la KEK correspondiente a keyVersion
    const dekDecipher = crypto.createDecipheriv(
      'aes-256-gcm',
      kek,
      Buffer.from(dekIvB64, 'base64'),
    );
    dekDecipher.setAuthTag(Buffer.from(dekTagB64, 'base64'));
    const dek = Buffer.concat([
      dekDecipher.update(Buffer.from(encryptedDekB64, 'base64')),
      dekDecipher.final(),
    ]);

    // 2. Descifrar payload validando tag de integridad y AAD contextual
    const payloadDecipher = crypto.createDecipheriv(
      'aes-256-gcm',
      dek,
      Buffer.from(envelope.iv, 'base64'),
    );
    payloadDecipher.setAAD(Buffer.from(aadContext, 'utf8'));
    payloadDecipher.setAuthTag(Buffer.from(envelope.authTag, 'base64'));

    const decrypted = Buffer.concat([
      payloadDecipher.update(Buffer.from(envelope.encryptedPayload, 'base64')),
      payloadDecipher.final(),
    ]).toString('utf8');

    return JSON.parse(decrypted) as T;
  }

  private getKek(version: string): Buffer {
    const key = this.kekByVersion.get(version);
    if (!key) {
      throw new Error(`No existe KEK configurada para la versión ${version}`);
    }
    return key;
  }
}
