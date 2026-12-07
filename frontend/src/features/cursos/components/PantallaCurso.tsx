import { ArrowLeft, ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Avatar } from '../../../components/ui/Avatar';
import { BarraAvance } from '../../../components/ui/BarraAvance';
import { LogoPlataforma } from '../../../components/ui/LogoPlataforma';
import { Skeleton } from '../../../components/ui/Skeleton';
import { useAuthStore } from '../../auth/stores/auth.store';
import styles from './PantallaCurso.module.css';

interface PantallaCursoProps {
  volverA: string;
  textoVolver: string;
  //el nombre del curso en la barra; undefined mientras carga
  titulo?: string;
  //un paso mas en la ruta, despues del curso: "Evaluación"
  seccion?: string;
  //a la derecha de la barra, por ejemplo "Vista previa"
  etiqueta?: ReactNode;
  //el avance del empleado, de 0 a 100; la vista previa no lo lleva
  avance?: number;
  children: ReactNode;
}

// Pantalla completa para ver un curso: sin el menu del panel ni el del empleado, solo una barra
// para volver, y el gris de fondo deja ver los dos paneles blancos del visor
export function PantallaCurso({ volverA, textoVolver, titulo, seccion, etiqueta, avance, children }: PantallaCursoProps) {
  const usuario = useAuthStore((s) => s.usuario);
  return (
    <div className={styles.pantalla}>
      <header className={styles.barra}>
        <Link to={volverA} className={styles.volver}>
          <ArrowLeft size={20} strokeWidth={1.75} aria-hidden="true" />
          {textoVolver}
        </Link>
        <div className={styles.curso}>
          <LogoPlataforma variante="monograma" alto={40} />
          <span className={styles.ruta}>
            <span className={styles.plataforma}>Cursos</span>
            <ChevronRight size={18} strokeWidth={1.75} aria-hidden="true" className={styles.separador} />
            {seccion ? (
              <>
                <span className={styles.paso}>{titulo ?? '…'}</span>
                <ChevronRight size={18} strokeWidth={1.75} aria-hidden="true" className={styles.separador} />
                <span className={styles.nombreCurso}>{seccion}</span>
              </>
            ) : (
              <span className={styles.nombreCurso}>{titulo ?? '…'}</span>
            )}
          </span>
        </div>
        {etiqueta && <span className={styles.etiqueta}>{etiqueta}</span>}
        {avance !== undefined && <BarraAvance valor={avance} etiqueta="Avance del curso" className={styles.avance} />}
        {usuario && (
          <span className={styles.avatar}>
            <Avatar id={usuario.id} nombres={usuario.nombres} apellidoPaterno={usuario.apellidoPaterno} src={usuario.fotoUrl} tamano={40} anillo decorativo />
          </span>
        )}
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
