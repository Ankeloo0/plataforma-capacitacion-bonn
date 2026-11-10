import { Tabla } from '../../../components/ui/Tabla';
import { clasesTabla } from '../../../components/ui/tabla.clases';
import type { AreaDashboard, ResumenDashboard } from '../types/dashboard.types';
import { cifra, plural, porcentaje } from '../utils/cifras';
import { segmentosDe } from '../utils/estados';
import { EstadosAsignaciones } from './EstadosAsignaciones';
import { IndicadoresHoy } from './FranjaKpis';
import { HeroCumplimiento } from './HeroCumplimiento';
import { PanelGrafica } from './PanelGrafica';
import { PorArea } from './PorArea';
import styles from './Paneles.module.css';

const ID_CUMPLIMIENTO = 'cumplimiento-por-area';

// Lo que se mide a hoy: no cambia con el periodo
export function PanelesHoy({ resumen, areas }: { resumen: ResumenDashboard; areas: AreaDashboard[] }) {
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

      <PanelGrafica
        titulo="Estado de las asignaciones"
        nota="Obligatorias y opcionales"
        vacio={resumen.finalizacion.total === 0 ? 'Todavía no hay asignaciones con estos filtros.' : null}
        grafica={<EstadosAsignaciones estados={resumen.estados} />}
        tabla={
          <Tabla titulo="Estado de las asignaciones">
            <thead>
              <tr>
                <th scope="col">Estado</th>
                <th scope="col" className={clasesTabla.numero}>
                  Asignaciones
                </th>
              </tr>
            </thead>
            <tbody>
              {[...segmentosDe(resumen.estados), { clave: 'vencidas', etiqueta: 'Vencidas (incluidas arriba)', valor: resumen.estados.vencidas }].map((s) => (
                <tr key={s.clave}>
                  <td data-etiqueta="Estado">{s.etiqueta}</td>
                  <td data-etiqueta="Asignaciones" className={`${clasesTabla.numero} cifras-tabulares`}>
                    {cifra(s.valor)}
                  </td>
                </tr>
              ))}
            </tbody>
          </Tabla>
        }
      />
    </>
  );
}
