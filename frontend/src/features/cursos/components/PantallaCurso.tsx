import { ArrowLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { BarraAvance } from '../../../components/ui/BarraAvance';
import { Skeleton } from '../../../components/ui/Skeleton';
import styles from './PantallaCurso.module.css';

interface PantallaCursoProps {
  volverA: string;
  textoVolver: string;
  //el nombre del curso en la barra; undefined mientras carga
  titulo?: string;
  //a la derecha de la barra, por ejemplo "Vista previa"
  etiqueta?: ReactNode;
  //el avance del empleado, de 0 a 100; la vista previa no lo lleva
  avance?: number;
  //junto a la barra: cuantos materiales lleva y en cual va
  ubicacion?: string;
  children: ReactNode;
}

// Pantalla completa para ver un curso: sin el menu del panel ni el del empleado, solo una barra
// para volver, y el gris de fondo deja ver los dos paneles blancos del visor
export function PantallaCurso({ volverA, textoVolver, titulo, etiqueta, avance, ubicacion, children }: PantallaCursoProps) {
  return (
    <div className={styles.pantalla}>
      <header className={styles.barra}>
        <Link to={volverA} className={styles.volver}>
          <ArrowLeft size={20} strokeWidth={1.75} aria-hidden="true" />
          {textoVolver}
        </Link>
        <span className={styles.nombreCurso}>{titulo ?? '…'}</span>
        {etiqueta && <span className={styles.etiqueta}>{etiqueta}</span>}
        {ubicacion && <span className={`${styles.ubicacion} cifras-tabulares`}>{ubicacion}</span>}
        {avance !== undefined && <BarraAvance valor={avance} etiqueta="Avance del curso" className={styles.avance} />}
      </header>
      <main className={styles.contenido}>{children}</main>
    </div>
  );
}

// La forma de las dos columnas del visor mientras cargan
export function CargandoVisor() {
  return (
    <div className={styles.cargandoVisor} aria-busy="true" aria-label="Cargando temas">
      <Skeleton alto={320} />
      <Skeleton alto={420} />
    </div>
  );
}
