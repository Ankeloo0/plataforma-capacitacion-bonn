import type { ConsultaDashboard } from '../services/dashboard.service';
import type { AreaDashboard, ResumenDashboard, TipoLista } from '../types/dashboard.types';
import type { Enlaces } from '../utils/listas';
import { cifra, plural, porcentaje } from '../utils/cifras';
import { IndicadoresHoy } from './FranjaKpis';
import { ListaAccion } from './ListaAccion';
import { HeroCumplimiento } from './HeroCumplimiento';
import { PorArea } from './PorArea';
import styles from './Paneles.module.css';

const ID_CUMPLIMIENTO = 'cumplimiento-por-area';

const LISTAS_CUMPLIMIENTO: TipoLista[] = ['por-vencer', 'rezagados', 'mayor-avance'];

interface PanelesCumplimientoProps {
  resumen: ResumenDashboard;
  areas: AreaDashboard[];
  consulta: ConsultaDashboard;
  enlaces: Enlaces;
}

// Q1 y Q2: si se cumple lo obligatorio y donde no. Todo a hoy: no cambia con el periodo
export function PanelesCumplimiento({ resumen, areas, consulta, enlaces }: PanelesCumplimientoProps) {
  return (
    <>
      <HeroCumplimiento resumen={resumen} idDetalle={ID_CUMPLIMIENTO} />
      <IndicadoresHoy resumen={resumen} />

      <div className={styles.rejilla}>
        <PorArea
          id={ID_CUMPLIMIENTO}
          titulo="Cumplimiento de obligatorios por área"
          nota="Asignaciones obligatorias completadas"
          areas={areas}
          columna="Cumplimiento"
          medir={(a) => ({
            valor: porcentaje(a.cumplimientoObligatorios),
            detalle: `${cifra(a.cumplimientoObligatorios.parte)} de ${plural(a.cumplimientoObligatorios.total, 'asignación obligatoria', 'asignaciones obligatorias')}`,
          })}
          unidad=" %"
          maximo={100}
        />
        <PorArea
          titulo="Participación por área"
          nota="Empleados activos que ya empezaron algún curso"
          areas={areas}
          columna="Participación"
          medir={(a) => ({
            valor: porcentaje(a.participacion),
            detalle: `${cifra(a.participacion.parte)} de ${plural(a.participacion.total, 'empleado', 'empleados')}`,
          })}
          unidad=" %"
          maximo={100}
        />
      </div>

      <div className={styles.rejillaTres}>
        {LISTAS_CUMPLIMIENTO.map((tipo) => (
          <ListaAccion key={tipo} tipo={tipo} consulta={consulta} enlaces={enlaces} />
        ))}
      </div>
    </>
  );
}
