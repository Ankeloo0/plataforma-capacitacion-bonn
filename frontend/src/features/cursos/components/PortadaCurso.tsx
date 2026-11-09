import { BookOpen } from 'lucide-react';
import styles from './PortadaCurso.module.css';

// Portada 16:9. Sin imagen, un libro de linea sobre el tinte azul
// mientras no exista el logotipo de la plataforma.
export function PortadaCurso({ src, titulo }: { src: string | null; titulo: string }) {
  return (
    <div className={styles.portada}>
      {src ? <img src={src} alt={titulo} className={styles.imagen} /> : <BookOpen className={styles.generica} strokeWidth={1.25} aria-hidden="true" />}
    </div>
  );
}
