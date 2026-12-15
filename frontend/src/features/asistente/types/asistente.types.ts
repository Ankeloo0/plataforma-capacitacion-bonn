export type ProveedorLlm = 'GROQ' | 'OPENAI' | 'OLLAMA';

export interface ConfiguracionAsistente {
  activo: boolean;
  proveedor: ProveedorLlm | null;
  urlBase: string | null;
  modelo: string | null;
  claveUltimos4: string | null;
  //la llave del servidor cambio: hay que capturar la clave otra vez
  claveIlegible: boolean;
  temperatura: number;
  maxTokensRespuesta: number;
  instruccionesSistema: string | null;
  actualizadoEn: string | null;
}

export interface DatosConexion {
  proveedor: ProveedorLlm;
  urlBase: string | null;
  modelo: string;
  //null = se conserva la guardada
  apiKey: string | null;
}

export interface DatosConfiguracion extends DatosConexion {
  activo: boolean;
  temperatura: number;
  maxTokensRespuesta: number;
  instruccionesSistema: string | null;
}

export interface ResultadoPrueba {
  exito: boolean;
  mensaje: string;
}

export interface Conversacion {
  id: string;
  titulo: string;
  actualizadoEn: string;
}

export interface Mensaje {
  id: string;
  autor: 'USUARIO' | 'ASISTENTE';
  contenido: string;
  creadoEn: string;
}

export interface ConversacionDetalle extends Conversacion {
  mensajes: Mensaje[];
}
