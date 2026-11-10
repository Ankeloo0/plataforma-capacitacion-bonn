import { Tabla } from '../../../components/ui/Tabla';
import { clasesTabla } from '../../../components/ui/tabla.clases';
import type { AreaDashboard, CursoTiempo, MesDashboard, Periodo, ResumenDashboard } from '../types/dashboard.types';
import { cifra, plural } from '../utils/cifras';
import { textoMes } from '../utils/periodo';
import { IndicadoresPeriodo } from './FranjaKpis';
import { BarrasHorizontales, LineaMensual } from './Graficas';
import { PanelGrafica } from './PanelGrafica';
import { PorArea } from './PorArea';
import styles from './Paneles.module.css';

interface PanelesPeriodoProps {
  resumen: ResumenDashboard;
  areas: AreaDashboard[];
  meses: MesDashboard[];
  tiempos: CursoTiempo[];
  periodo: Periodo;
}

const MEDIDAS = {
  certificados: { titulo: 'Certificados por mes', columna: 'Certificados', unidad: '' },
  horas: { titulo: 'Horas de capacitación por mes', columna: 'Horas', unidad: ' h' },
} as const;

// Lo que pasa dentro del periodo elegido
export function PanelesPeriodo({ resumen, areas, meses, tiempos, periodo }: PanelesPeriodoProps) {
  const hasta = textoMes(meses.at(-1)?.mes ?? periodo.hasta.slice(0, 7));
  return (
    <>
      <IndicadoresPeriodo resumen={resumen} />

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

      <div className={styles.rejilla}>
        <PorArea
          titulo="Calificación promedio por área"
          nota="Intentos calificados"
          areas={areas}
          columna="Calificación"
          medir={(a) => ({ valor: a.promedioCalificacion, detalle: plural(a.intentosCalificados, 'intento calificado', 'intentos calificados') })}
          unidad=""
          maximo={100}
        />
        <TiempoParaCompletar dias={resumen.diasParaCompletar} tiempos={tiempos} />
      </div>
    </>
  );
}

function TiempoParaCompletar({ dias, tiempos }: { dias: number | null; tiempos: CursoTiempo[] }) {
  return (
    <PanelGrafica
      titulo="Tiempo para completar un curso"
      nota="Días desde la primera consulta hasta el certificado"
      vacio={tiempos.length === 0 ? 'Nadie obtuvo un certificado en este periodo.' : null}
      grafica={
        <div className={styles.tiempo}>
          <p className={styles.promedio}>
            <span className={styles.promedioValor}>{cifra(dias, ' días')}</span>
            <span className={styles.promedioTexto}>en promedio. Estos son los cursos que más tardan:</span>
          </p>
          <BarrasHorizontales
            filas={tiempos.map((c) => ({ id: c.id, etiqueta: c.titulo, valor: c.diasPromedio, detalle: plural(c.certificados, 'certificado', 'certificados') }))}
            unidad=" días"
          />
        </div>
      }
      tabla={
        <Tabla titulo="Días para completar por curso">
          <thead>
            <tr>
              <th scope="col">Curso</th>
              <th scope="col" className={clasesTabla.numero}>
                Días promedio
              </th>
              <th scope="col" className={clasesTabla.numero}>
                Certificados
              </th>
            </tr>
          </thead>
          <tbody>
            {tiempos.map((c) => (
              <tr key={c.id}>
                <td data-etiqueta="Curso">{c.titulo}</td>
                <td data-etiqueta="Días promedio" className={`${clasesTabla.numero} cifras-tabulares`}>
                  {cifra(c.diasPromedio)}
                </td>
                <td data-etiqueta="Certificados" className={`${clasesTabla.numero} cifras-tabulares`}>
                  {cifra(c.certificados)}
                </td>
              </tr>
            ))}
          </tbody>
        </Tabla>
      }
    />
  );
}
