import { GraduationCap } from 'lucide-react';
import styles from './PortadaCurso.module.css';

//sin portada propia va un emblema sobre el azul de la marca, decorativo: el titulo ya esta en la tarjeta
export function PortadaCurso({ src, titulo }: { src: string | null; titulo: string }) {
  return (
    <div className={styles.portada}>
      {src ? (
        <img src={src} alt={titulo} className={styles.imagen} />
      ) : (
        <span className={styles.emblema} aria-hidden="true" data-portada-generica="">
          <GraduationCap className={styles.icono} strokeWidth={1.25} />
        </span>
      )}
    </div>
  );
}
