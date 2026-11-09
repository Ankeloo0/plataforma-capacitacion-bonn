import type { Notificacion, TipoNotificacion } from '../notificaciones.repository.js';

export class NotificacionResponseDto {
  id: string;
  tipo: TipoNotificacion;
  titulo: string;
  mensaje: string;
  cursoId: string | null;
  leida: boolean;
  creadoEn: string;

  static desde(n: Notificacion): NotificacionResponseDto {
    return {
      id: n.id,
      tipo: n.tipo,
      titulo: n.titulo,
      mensaje: n.mensaje,
      cursoId: n.cursoId,
      leida: n.leidaEn !== null,
      creadoEn: new Date(n.creadoEn).toISOString(),
    };
  }
}

export class NoLeidasResponseDto {
  total: number;
}
