import type { ProveedorLlm } from '../../../common/constants/proveedores-llm.js';

//la clave nunca sale de la api, ni cifrada: solo sus ultimos 4 caracteres
export class ConfiguracionAsistenteResponseDto {
  activo: boolean;
  proveedor: ProveedorLlm | null;
  urlBase: string | null;
  modelo: string | null;
  claveUltimos4: string | null;
  //true si ENCRYPTION_KEY cambio y hay que capturar la clave otra vez
  claveIlegible: boolean;
  temperatura: number;
  maxTokensRespuesta: number;
  instruccionesSistema: string | null;
  //null = nunca se ha configurado
  actualizadoEn: string | null;
}

export class ResultadoPruebaDto {
  exito: boolean;
  mensaje: string;
}

export class EstadoAsistenteDto {
  disponible: boolean;
}
