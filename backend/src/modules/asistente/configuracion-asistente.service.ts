import { Injectable, UnprocessableEntityException } from '@nestjs/common';
import { DATOS_PROVEEDOR } from '../../common/constants/proveedores-llm.js';
import { CryptoService } from '../../common/security/crypto.service.js';
import { ConfiguracionAsistenteRepository } from './configuracion-asistente.repository.js';
import type { ConfiguracionAsistenteResponseDto, ResultadoPruebaDto } from './dto/configuracion-asistente-response.dto.js';
import type { GuardarConfiguracionDto, ProbarConexionDto } from './dto/configuracion-asistente.dto.js';
import type { ConfiguracionAsistente } from './entities/configuracion-asistente.entity.js';
import { type ConexionLlm, direccionDelProveedor, ErrorLlm, LlmService } from './llm.service.js';

const LIMITE_PRUEBA_MS = 15_000;
//los modelos que razonan gastan parte del limite antes de escribir
const TOKENS_PRUEBA = 200;

const CLAVE_REQUERIDA = {
  message: 'Escribe la clave de API. Se pide otra vez al cambiar el proveedor o la dirección.',
  code: 'ASISTENTE_CLAVE_REQUERIDA',
};

@Injectable()
export class ConfiguracionAsistenteService {
  constructor(
    private readonly repositorio: ConfiguracionAsistenteRepository,
    private readonly crypto: CryptoService,
    private readonly llm: LlmService,
  ) {}

  async obtener(): Promise<ConfiguracionAsistenteResponseDto> {
    return this.aRespuesta(await this.repositorio.obtener());
  }

  //null si esta apagado o le falta algo para poder llamar al proveedor
  async conexion(): Promise<{ conexion: ConexionLlm; instrucciones: string | null } | null> {
    const c = await this.repositorio.obtener();
    if (!c.activo || !c.proveedor || !c.modelo) return null;
    const apiKey = c.apiKeyCifrada && this.crypto.descifrar(c.apiKeyCifrada);
    if (DATOS_PROVEEDOR[c.proveedor].usaClave && !apiKey) return null;
    return {
      conexion: {
        proveedor: c.proveedor,
        urlBase: c.urlBase,
        modelo: c.modelo,
        apiKey,
        temperatura: c.temperatura,
        maxTokens: c.maxTokensRespuesta,
      },
      instrucciones: c.instruccionesSistema,
    };
  }

  async guardar(datos: GuardarConfiguracionDto, actorId: string): Promise<ConfiguracionAsistenteResponseDto> {
    const configuracion = await this.repositorio.obtener();
    const usaClave = DATOS_PROVEEDOR[datos.proveedor].usaClave;
    if (!usaClave) {
      configuracion.apiKeyCifrada = null;
      configuracion.apiKeyUltimos4 = null;
    } else if (datos.apiKey) {
      configuracion.apiKeyCifrada = this.crypto.cifrar(datos.apiKey);
      configuracion.apiKeyUltimos4 = datos.apiKey.slice(-4);
    } else if (!this.sirveLaClaveGuardada(configuracion, datos)) {
      throw new UnprocessableEntityException(CLAVE_REQUERIDA);
    }

    configuracion.activo = datos.activo;
    configuracion.proveedor = datos.proveedor;
    configuracion.urlBase = datos.urlBase ?? null;
    configuracion.modelo = datos.modelo;
    configuracion.temperatura = datos.temperatura;
    configuracion.maxTokensRespuesta = datos.maxTokensRespuesta;
    configuracion.instruccionesSistema = datos.instruccionesSistema ?? null;
    configuracion.actualizadoPor = actorId;
    return this.aRespuesta(await this.repositorio.guardar(configuracion));
  }

  //no guarda nada; funciona con el asistente apagado para poder probar antes de encenderlo
  async probar(datos: ProbarConexionDto): Promise<ResultadoPruebaDto> {
    const apiKey = DATOS_PROVEEDOR[datos.proveedor].usaClave ? (datos.apiKey ?? (await this.claveGuardadaPara(datos))) : null;
    try {
      await this.llm.responder(
        {
          proveedor: datos.proveedor,
          urlBase: datos.urlBase ?? null,
          modelo: datos.modelo,
          apiKey,
          temperatura: 0,
          maxTokens: TOKENS_PRUEBA,
        },
        [{ role: 'user', content: 'Responde solo con la palabra: listo' }],
        LIMITE_PRUEBA_MS,
      );
      return { exito: true, mensaje: `Conexión correcta: ${datos.modelo} respondió.` };
    } catch (error) {
      if (error instanceof ErrorLlm) return { exito: false, mensaje: error.message };
      throw error;
    }
  }

  private async claveGuardadaPara(datos: ProbarConexionDto): Promise<string> {
    const configuracion = await this.repositorio.obtener();
    const clave = this.sirveLaClaveGuardada(configuracion, datos) ? this.crypto.descifrar(configuracion.apiKeyCifrada!) : null;
    if (!clave) throw new UnprocessableEntityException(CLAVE_REQUERIDA);
    return clave;
  }

  //la clave guardada solo se usa con el servidor para el que se capturo: nunca se manda a otra direccion
  private sirveLaClaveGuardada(configuracion: ConfiguracionAsistente, datos: ProbarConexionDto): boolean {
    return (
      configuracion.apiKeyCifrada !== null &&
      configuracion.proveedor === datos.proveedor &&
      direccionDelProveedor(datos.proveedor, configuracion.urlBase) === direccionDelProveedor(datos.proveedor, datos.urlBase ?? null)
    );
  }

  private claveIlegible({ apiKeyCifrada }: ConfiguracionAsistente): boolean {
    return apiKeyCifrada !== null && this.crypto.descifrar(apiKeyCifrada) === null;
  }

  private aRespuesta(configuracion: ConfiguracionAsistente): ConfiguracionAsistenteResponseDto {
    return {
      activo: configuracion.activo,
      proveedor: configuracion.proveedor,
      urlBase: configuracion.urlBase,
      modelo: configuracion.modelo,
      claveUltimos4: configuracion.apiKeyUltimos4,
      claveIlegible: this.claveIlegible(configuracion),
      temperatura: configuracion.temperatura,
      maxTokensRespuesta: configuracion.maxTokensRespuesta,
      instruccionesSistema: configuracion.instruccionesSistema,
      actualizadoEn: configuracion.actualizadoPor ? configuracion.actualizadoEn.toISOString() : null,
    };
  }
}
