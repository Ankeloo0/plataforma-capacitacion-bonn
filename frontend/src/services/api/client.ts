import axios, { AxiosError } from 'axios';

// Formato de error que devuelve la API.
export interface ApiError {
  statusCode: number;
  message: string;
  code?: string;
  //datos para resolver el error en la pantalla, cuando la API los manda
  detalle?: unknown;
}

// Unica instancia de Axios de la aplicacion.
// Los componentes nunca llaman a Axios directamente: usan los services de cada feature.
//
// - baseURL relativa: en desarrollo Vite redirige /api a la API; en produccion nginx hace lo mismo.
// - withCredentials: la sesion viaja en una cookie httpOnly que JavaScript no puede leer.
export const apiClient = axios.create({
  baseURL: '/api/v1',
  withCredentials: true,
  timeout: 15_000,
});

// Rutas cuyo 401 es parte del flujo normal y no una sesion expirada
const RUTAS_SIN_REDIRECCION = ['/auth/login', '/auth/me'];

let manejarSesionExpirada: (() => void) | null = null;
let manejarPermisoDenegado: (() => void) | null = null;

// El store de sesion se registra aqui; asi el cliente no depende de ningun feature
export function alExpirarSesion(manejador: () => void): void {
  manejarSesionExpirada = manejador;
}

// Un 403 puede significar que el superusuario acaba de quitar un permiso: se vuelve a pedir la sesion
export function alDenegarPermiso(manejador: () => void): void {
  manejarPermisoDenegado = manejador;
}

type RespuestaDeError = AxiosError<{ message?: string | string[]; code?: string; detalle?: unknown }>;

//sin respuesta (sin red, servidor apagado) el estado es 0 y el mensaje lo explica
function aApiError(error: RespuestaDeError): ApiError {
  const data = error.response?.data;
  const message = Array.isArray(data?.message) ? data.message.join('. ') : data?.message;
  return {
    statusCode: error.response?.status ?? 0,
    message: message ?? 'No se pudo conectar con el servidor. Revisa que estés conectado a la red de la empresa.',
    code: data?.code,
    detalle: data?.detalle,
  };
}

//en una descarga (responseType blob) el error tambien llega como blob: se lee el json para tener su mensaje
async function leerErrorDeDescarga(error: RespuestaDeError): Promise<void> {
  const data: unknown = error.response?.data;
  if (!(data instanceof Blob) || !data.type.includes('json') || !error.response) return;
  try {
    error.response.data = JSON.parse(await data.text());
  } catch {
    //si no es json, queda el mensaje general
  }
}

apiClient.interceptors.response.use(
  (response) => response,
  async (error: RespuestaDeError) => {
    await leerErrorDeDescarga(error);
    const apiError = aApiError(error);
    if (apiError.statusCode === 401 && !RUTAS_SIN_REDIRECCION.includes(error.config?.url ?? '')) {
      manejarSesionExpirada?.();
    }
    if (apiError.statusCode === 403 && apiError.code === 'SIN_PERMISO') {
      manejarPermisoDenegado?.();
    }
    return Promise.reject(apiError);
  },
);
