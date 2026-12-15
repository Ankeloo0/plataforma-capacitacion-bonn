import type { ConfigService } from '@nestjs/config';
import { CryptoService } from './crypto.service.js';

const conLlave = (byte: number) =>
  new CryptoService({ getOrThrow: () => Buffer.alloc(32, byte).toString('base64') } as unknown as ConfigService);

describe('CryptoService', () => {
  it('descifra lo que cifró y nunca produce dos veces el mismo valor', () => {
    const crypto = conLlave(1);
    const cifrado = crypto.cifrar('gsk_clave-ñ');
    expect(cifrado).not.toContain('gsk_clave');
    expect(crypto.cifrar('gsk_clave-ñ')).not.toBe(cifrado);
    expect(crypto.descifrar(cifrado)).toBe('gsk_clave-ñ');
  });

  it('devuelve null con otra llave, con un valor alterado o con basura', () => {
    const crypto = conLlave(1);
    const cifrado = crypto.cifrar('gsk_clave');
    const [iv, autenticacion, texto] = cifrado.split(':');
    const alterado = Buffer.from(texto, 'base64');
    alterado[0] ^= 1;
    expect(conLlave(2).descifrar(cifrado)).toBeNull();
    expect(crypto.descifrar([iv, autenticacion, alterado.toString('base64')].join(':'))).toBeNull();
    expect(crypto.descifrar('basura')).toBeNull();
  });
});
