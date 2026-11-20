import type { ConsultaDashboard } from '../services/dashboard.service';
import type { ResumenDashboard, TipoLista } from '../types/dashboard.types';
import type { Enlaces } from '../utils/listas';
import { cifra, plural, porcentaje } from '../utils/cifras';
import { EstadoAsignaciones } from './EstadoAsignaciones';
import { IndicadoresHoy } from './FranjaKpis';
import { ListaAccion } from './ListaAccion';
import { HeroCumplimiento } from './HeroCumplimiento';
import { PorNivelDesglose, type VistaDesglose } from './PorNivel';
import styles from './Paneles.module.css';

const ID_CUMPLIMIENTO = 'cumplimiento-por-area';

const LISTAS_CUMPLIMIENTO: TipoLista[] = ['por-vencer', 'rezagados', 'mayor-avance'];

interface PanelesCumplimientoProps {
  resumen: ResumenDashboard;
  desglose: VistaDesglose;
  consulta: ConsultaDashboard;
  enlaces: Enlaces;
}

// Q1 y Q2: si se cumple lo obligatorio y donde no. Todo a hoy: no cambia con el periodo
export function PanelesCumplimiento({ resumen, desglose, consulta, enlaces }: PanelesCumplimientoProps) {
  return (
    <>
      {/* el indicador principal en azul noche y, a su lado, los otros dos de hoy apilados */}
      <div className={styles.resumen}>
        <HeroCumplimiento resumen={resumen} idDetalle={ID_CUMPLIMIENTO} />
        <IndicadoresHoy resumen={resumen} apiladas />
      </div>
      <EstadoAsignaciones resumen={resumen} />

      <div className={styles.rejilla}>
        <PorNivelDesglose
          id={ID_CUMPLIMIENTO}
          titulo="Cumplimiento de obligatorios"
          nota="Asignaciones obligatorias completadas"
          desglose={desglose}
          columna="Cumplimiento"
          medir={(a) => ({
            valor: porcentaje(a.cumplimientoObligatorios),
            detalle: `${cifra(a.cumplimientoObligatorios.parte)} de ${plural(a.cumplimientoObligatorios.total, 'asignación obligatoria', 'asignaciones obligatorias')}`,
          })}
          unidad=" %"
          maximo={100}
        />
        <PorNivelDesglose
          titulo="Participación"
          nota="Empleados activos que ya empezaron algún curso"
          desglose={desglose}
          columna="Participación"
          medir={(a) => ({
            valor: porcentaje(a.participacion),
            detalle: `${cifra(a.participacion.parte)} de ${plural(a.participacion.total, 'empleado', 'empleados')}`,
          })}
          unidad=" %"
          maximo={100}
        />
      </div>

      <div className={styles.columna}>
        {LISTAS_CUMPLIMIENTO.map((tipo) => (
          <ListaAccion key={tipo} tipo={tipo} consulta={consulta} enlaces={enlaces} />
        ))}
      </div>
    </>
  );
}
