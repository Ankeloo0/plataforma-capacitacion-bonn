import { Injectable } from '@nestjs/common';
import { DATOS_PROVEEDOR, type ProveedorLlm } from '../../common/constants/proveedores-llm.js';

export interface ConexionLlm {
  proveedor: ProveedorLlm;
  urlBase: string | null;
  modelo: string;
  apiKey: string | null;
  temperatura: number;
  maxTokens: number;
}

export interface MensajeLlm {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

//el mensaje ya esta listo para mostrarse: sin la clave ni datos internos
export class ErrorLlm extends Error {
  constructor(
    mensaje: string,
    //el proveedor rechazo la peticion por exceso de uso
    readonly ocupado = false,
  ) {
    super(mensaje);
  }
}

const LARGO_DETALLE = 300;

export function direccionDelProveedor(proveedor: ProveedorLlm, urlBase: string | null): string {
  return urlBase ?? DATOS_PROVEEDOR[proveedor].url;
}

@Injectable()
export class LlmService {
  async responder(conexion: ConexionLlm, mensajes: MensajeLlm[], limiteMs: number): Promise<string> {
    try {
      const respuesta = await fetch(`${direccionDelProveedor(conexion.proveedor, conexion.urlBase)}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(conexion.apiKey && { Authorization: `Bearer ${conexion.apiKey}` }),
        },
        body: JSON.stringify({
          model: conexion.modelo,
          messages: mensajes,
          temperature: conexion.temperatura,
          [DATOS_PROVEEDOR[conexion.proveedor].campoLimite]: conexion.maxTokens,
        }),
        //la clave no debe seguir una redireccion a otro servidor
        redirect: 'error',
        signal: AbortSignal.timeout(limiteMs),
      });
      if (!respuesta.ok) throw new ErrorLlm(await this.mensajeDeRechazo(respuesta), respuesta.status === 429);
      return await this.leerTexto(respuesta);
    } catch (error) {
      if (error instanceof ErrorLlm) throw error;
      if (error instanceof Error && error.name === 'TimeoutError') {
        throw new ErrorLlm('El proveedor tardó demasiado en responder. Intenta de nuevo.');
      }
      throw new ErrorLlm('No se pudo conectar con el proveedor. Revisa la dirección y la salida a internet del servidor.');
    }
  }

  private async leerTexto(respuesta: Response): Promise<string> {
    const cuerpo = (await respuesta.json().catch(() => null)) as { choices?: { message?: { content?: string | null } }[] } | null;
    const mensaje = cuerpo?.choices?.[0]?.message;
    if (!mensaje) throw new ErrorLlm('El servidor respondió, pero no con el formato esperado. Revisa la dirección.');
    return mensaje.content ?? '';
  }

  private async mensajeDeRechazo(respuesta: Response): Promise<string> {
    if (respuesta.status === 401 || respuesta.status === 403) return 'El proveedor rechazó la clave de API. Revisa que sea correcta y siga activa.';
    if (respuesta.status === 404) return 'El proveedor no encontró ese modelo o esa dirección. Revisa los dos datos.';
    if (respuesta.status === 429) return 'Se alcanzó el límite de uso del proveedor. Intenta en un minuto.';
    if (respuesta.status >= 500) return 'El proveedor tiene un problema en este momento. Intenta más tarde.';
    const cuerpo = (await respuesta.json().catch(() => null)) as { error?: { message?: unknown } } | null;
    const detalle = cuerpo?.error?.message;
    return typeof detalle === 'string'
      ? `El proveedor rechazó la petición: ${detalle.slice(0, LARGO_DETALLE)}`
      : 'El proveedor rechazó la petición. Revisa el modelo y los parámetros.';
  }
}
