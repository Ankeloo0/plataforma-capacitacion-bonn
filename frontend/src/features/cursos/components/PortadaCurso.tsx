import portadaPredeterminada from '../../../assets/portada-curso-predeterminada.jpg';
import styles from './PortadaCurso.module.css';

//sin portada propia va la predeterminada, decorativa: el titulo ya esta en la tarjeta
export function PortadaCurso({ src, titulo }: { src: string | null; titulo: string }) {
  return (
    <div className={styles.portada}>
      {src ? <img src={src} alt={titulo} className={styles.imagen} /> : <img src={portadaPredeterminada} alt="" className={styles.imagen} />}
    </div>
  );
}
