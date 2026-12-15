import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const ALGORITMO = 'aes-256-gcm';
const BYTES_IV = 12;
const BYTES_AUTENTICACION = 16;

@Injectable()
export class CryptoService {
  private readonly llave: Buffer;

  constructor(config: ConfigService) {
    this.llave = Buffer.from(config.getOrThrow<string>('seguridad.encryptionKey'), 'base64');
  }

  //iv:authTag:cifrado, cada parte en base64
  cifrar(texto: string): string {
    const iv = randomBytes(BYTES_IV);
    const cifrador = createCipheriv(ALGORITMO, this.llave, iv);
    const cifrado = Buffer.concat([cifrador.update(texto, 'utf8'), cifrador.final()]);
    return [iv, cifrador.getAuthTag(), cifrado].map((parte) => parte.toString('base64')).join(':');
  }

  //null si el valor fue alterado o se cifro con otra ENCRYPTION_KEY
  descifrar(valor: string): string | null {
    const [iv, autenticacion, cifrado] = valor.split(':').map((parte) => Buffer.from(parte, 'base64'));
    try {
      const descifrador = createDecipheriv(ALGORITMO, this.llave, iv, { authTagLength: BYTES_AUTENTICACION });
      descifrador.setAuthTag(autenticacion);
      return Buffer.concat([descifrador.update(cifrado), descifrador.final()]).toString('utf8');
    } catch {
      return null;
    }
  }
}
