export type TipoNotificacion = 'CURSO_ASIGNADO' | 'CURSO_POR_VENCER' | 'CERTIFICADO_EMITIDO' | 'PASSWORD_RESTABLECIDA';

//el titulo y el mensaje quedan como estaban al crearse
export interface Notificacion {
  id: string;
  tipo: TipoNotificacion;
  titulo: string;
  mensaje: string;
  cursoId: string | null;
  leida: boolean;
  creadoEn: string;
}
