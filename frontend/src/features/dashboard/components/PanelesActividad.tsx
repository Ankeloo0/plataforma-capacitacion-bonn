import { Tabla } from '../../../components/ui/Tabla';
import { clasesTabla } from '../../../components/ui/tabla.clases';
import type { MesDashboard, Periodo, ResumenDashboard } from '../types/dashboard.types';
import { cifra } from '../utils/cifras';
import { textoMes } from '../utils/periodo';
import { IndicadoresActividad } from './FranjaKpis';
import { LineaMensual } from './Graficas';
import { PanelGrafica } from './PanelGrafica';
import styles from './Paneles.module.css';

interface PanelesActividadProps {
  resumen: ResumenDashboard;
  meses: MesDashboard[];
  periodo: Periodo;
}

const MEDIDAS = {
  certificados: { titulo: 'Certificados por mes', columna: 'Certificados', unidad: '' },
  horas: { titulo: 'Horas de capacitación por mes', columna: 'Horas', unidad: ' h' },
} as const;

// Q4: cuanto se capacita y como evoluciona, en el periodo elegido
export function PanelesActividad({ resumen, meses, periodo }: PanelesActividadProps) {
  const hasta = textoMes(meses.at(-1)?.mes ?? periodo.hasta.slice(0, 7));
  return (
    <>
      <IndicadoresActividad resumen={resumen} meses={meses} />

      <div className={styles.rejilla}>
        {(['certificados', 'horas'] as const).map((medida) => (
          <PanelGrafica
            key={medida}
            titulo={MEDIDAS[medida].titulo}
            nota={`12 meses hasta ${hasta}`}
            grafica={
              <LineaMensual puntos={meses.map((m) => ({ mes: m.mes, valor: m[medida] }))} unidad={MEDIDAS[medida].unidad} nombre={medida} />
            }
            tabla={
              <Tabla titulo={MEDIDAS[medida].titulo}>
                <thead>
                  <tr>
                    <th scope="col">Mes</th>
                    <th scope="col" className={clasesTabla.numero}>
                      {MEDIDAS[medida].columna}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {meses.map((m) => (
                    <tr key={m.mes}>
                      <td data-etiqueta="Mes">{textoMes(m.mes)}</td>
                      <td data-etiqueta={MEDIDAS[medida].columna} className={`${clasesTabla.numero} cifras-tabulares`}>
                        {cifra(m[medida], MEDIDAS[medida].unidad)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Tabla>
            }
          />
        ))}
      </div>

    </>
  );
}
