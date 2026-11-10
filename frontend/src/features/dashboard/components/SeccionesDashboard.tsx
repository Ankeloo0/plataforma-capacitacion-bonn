import { useMemo, type ComponentProps } from 'react';
import { Pestanas } from '../../../components/ui/Pestanas';
import { useAuthStore } from '../../auth/stores/auth.store';
import { puede } from '../../../utils/permisos';
import type { ConsultaDashboard } from '../services/dashboard.service';
import type { CursoTiempo, FiltrosDashboard, MesDashboard, Periodo, ResumenDashboard, SeccionDashboard } from '../types/dashboard.types';
import type { Enlaces } from '../utils/listas';
import { textoPeriodo } from '../utils/periodo';
import { FiltroPeriodo } from './FiltroPeriodo';
import { MigasDesglose } from './MigasDesglose';
import { PanelesActividad } from './PanelesActividad';
import { PanelesComparativo } from './PanelesComparativo';
import { PanelesCumplimiento } from './PanelesCumplimiento';
import { PanelesCursos } from './PanelesCursos';
import type { VistaDesglose } from './PorNivel';
import styles from './SeccionesDashboard.module.css';

const SECCIONES: { valor: SeccionDashboard; etiqueta: string }[] = [
  { valor: 'cumplimiento', etiqueta: 'Cumplimiento' },
  { valor: 'actividad', etiqueta: 'Actividad' },
  { valor: 'cursos', etiqueta: 'Cursos' },
  { valor: 'comparativo', etiqueta: 'Comparativo' },
];

//la pregunta de cada seccion, debajo de las pestanas
const PREGUNTA: Record<SeccionDashboard, string> = {
  cumplimiento: '¿Se cumple lo obligatorio y dónde no? A la fecha de hoy: no cambia con el periodo.',
  actividad: '¿Cuánto se capacita y cómo evoluciona?',
  cursos: '¿Los cursos y las evaluaciones están bien hechos?',
  comparativo: '¿Qué empresa, sucursal o área va atrasada? Los totales suman conteos, no promedian porcentajes.',
};

export interface ContenidoDashboard {
  resumen: ResumenDashboard;
  meses: MesDashboard[];
  tiempos: CursoTiempo[];
}

interface SeccionesDashboardProps {
  contenido: ContenidoDashboard;
  consulta: ConsultaDashboard;
  filtros: FiltrosDashboard;
  periodo: Periodo;
  alCambiar: (cambios: Partial<FiltrosDashboard>) => void;
  desglose: VistaDesglose;
  migas: ComponentProps<typeof MigasDesglose>;
}

// Tres pestanas, una por pregunta; el periodo solo aparece donde se usa
export function SeccionesDashboard({ contenido, consulta, filtros, periodo, alCambiar, desglose, migas }: SeccionesDashboardProps) {
  const usuario = useAuthStore((s) => s.usuario);
  const enlaces: Enlaces = useMemo(() => {
    const empleados = puede(usuario, 'EMPLEADOS_VER');
    const cursos = puede(usuario, 'CURSOS_GESTIONAR', 'CURSOS_PUBLICAR', 'CURSOS_ASIGNAR');
    return {
      empleado: (id) => (empleados ? `/empleados/${id}` : null),
      curso: (id) => (cursos ? `/cursos/${id}/editar` : null),
    };
  }, [usuario]);
  const { resumen } = contenido;
  const seccion = filtros.seccion;
  const conPeriodo = seccion !== 'cumplimiento';

  return (
    <>
      <div className={styles.barra}>
        <Pestanas etiqueta="Secciones del dashboard" opciones={SECCIONES} valor={seccion} alCambiar={(s) => alCambiar({ seccion: s })} idPanel="panel-dashboard" />
        {conPeriodo && (
          <div className={styles.periodo}>
            <FiltroPeriodo filtros={filtros} alCambiar={alCambiar} />
          </div>
        )}
      </div>
      <p className={styles.pregunta}>
        {PREGUNTA[seccion]}
        {conPeriodo && ` ${textoPeriodo(resumen.periodo)}, comparado con ${textoPeriodo(resumen.periodoAnterior)}.`}
      </p>

      <div role="tabpanel" id="panel-dashboard" aria-labelledby={`panel-dashboard-${seccion}`} className={styles.panel}>
        {seccion !== 'actividad' && <MigasDesglose {...migas} />}
        {seccion === 'cumplimiento' && <PanelesCumplimiento resumen={resumen} desglose={desglose} consulta={consulta} enlaces={enlaces} />}
        {seccion === 'actividad' && <PanelesActividad resumen={resumen} meses={contenido.meses} periodo={periodo} />}
        {seccion === 'cursos' && <PanelesCursos resumen={resumen} desglose={desglose} tiempos={contenido.tiempos} consulta={consulta} enlaces={enlaces} />}
        {seccion === 'comparativo' && <PanelesComparativo desglose={desglose} />}
      </div>
    </>
  );
}
