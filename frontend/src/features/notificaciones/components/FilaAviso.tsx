import { Award, BookOpen, Clock, KeyRound, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router';
import { Button } from '../../../components/ui/Button';
import { fechaHora } from '../../../utils/formato';
import styles from '../pages/AvisosPage.module.css';
import type { Notificacion, TipoNotificacion } from '../types/notificaciones.types';

const ICONOS: Record<TipoNotificacion, LucideIcon> = {
  CURSO_ASIGNADO: BookOpen,
  CURSO_POR_VENCER: Clock,
  CERTIFICADO_EMITIDO: Award,
  PASSWORD_RESTABLECIDA: KeyRound,
};

//a donde lleva cada aviso; el de contrasena no lleva a ningun lado
function destino(aviso: Notificacion): { ruta: string; texto: string } | null {
  if (aviso.tipo === 'CERTIFICADO_EMITIDO') return { ruta: '/mis-certificados', texto: 'Ver mis certificados' };
  if ((aviso.tipo === 'CURSO_ASIGNADO' || aviso.tipo === 'CURSO_POR_VENCER') && aviso.cursoId) {
    return { ruta: `/mis-cursos/${aviso.cursoId}`, texto: 'Ir al curso' };
  }
  return null;
}

interface FilaAvisoProps {
  aviso: Notificacion;
  soloLectura: boolean;
  alAbrir: (aviso: Notificacion, ruta: string) => void;
  alMarcar: (aviso: Notificacion) => void;
}

export function FilaAviso({ aviso, soloLectura, alAbrir, alMarcar }: FilaAvisoProps) {
  const Icono = ICONOS[aviso.tipo];
  const ir = destino(aviso);
  return (
    <li className={aviso.leida ? styles.aviso : `${styles.aviso} ${styles.noLeido}`}>
      <span className={styles.icono}>
        <Icono size={20} strokeWidth={1.75} aria-hidden="true" />
      </span>
      <div className={styles.cuerpo}>
        <h2 className={styles.titulo}>
          {!aviso.leida && <span className={styles.punto} aria-hidden="true" />}
          {aviso.titulo}
          {!aviso.leida && <span className="solo-lector"> (sin leer)</span>}
        </h2>
        <p className={styles.mensaje}>{aviso.mensaje}</p>
        <p className={`${styles.fecha} cifras-tabulares`}>{fechaHora(aviso.creadoEn)}</p>
      </div>
      <div className={styles.acciones}>
        {ir && (
          <Link
            to={ir.ruta}
            className={styles.enlace}
            onClick={(evento) => {
              evento.preventDefault();
              alAbrir(aviso, ir.ruta);
            }}
          >
            {ir.texto}
          </Link>
        )}
        {!aviso.leida && !soloLectura && (
          <Button variante="texto" tamano="compacto" onClick={() => alMarcar(aviso)} aria-label={`Marcar como leído: ${aviso.titulo}`}>
            Marcar como leído
          </Button>
        )}
      </div>
    </li>
  );
}
