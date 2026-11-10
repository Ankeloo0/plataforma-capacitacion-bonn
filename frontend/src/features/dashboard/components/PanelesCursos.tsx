import { Tabla } from '../../../components/ui/Tabla';
import { clasesTabla } from '../../../components/ui/tabla.clases';
import type { ConsultaDashboard } from '../services/dashboard.service';
import type { CursoTiempo, ResumenDashboard, TipoLista } from '../types/dashboard.types';
import { cifra, plural } from '../utils/cifras';
import type { Enlaces } from '../utils/listas';
import { IndicadoresCursos } from './FranjaKpis';
import { BarrasHorizontales } from './Graficas';
import { ListaAccion } from './ListaAccion';
import { PanelGrafica } from './PanelGrafica';
import { PorNivelDesglose, type VistaDesglose } from './PorNivel';
import styles from './Paneles.module.css';

const LISTAS_CURSOS: TipoLista[] = ['menor-finalizacion', 'abandono', 'reprobacion', 'consultados'];

interface PanelesCursosProps {
  resumen: ResumenDashboard;
  desglose: VistaDesglose;
  tiempos: CursoTiempo[];
  consulta: ConsultaDashboard;
  enlaces: Enlaces;
}

// Q3: si los cursos y las evaluaciones estan bien hechos
export function PanelesCursos({ resumen, desglose, tiempos, consulta, enlaces }: PanelesCursosProps) {
  return (
    <>
      <IndicadoresCursos resumen={resumen} />

      <div className={styles.rejilla}>
        <PorNivelDesglose
          titulo="Calificación promedio"
          nota="Intentos calificados"
          desglose={desglose}
          columna="Calificación"
          medir={(a) => ({ valor: a.promedioCalificacion, detalle: plural(a.intentosCalificados, 'intento calificado', 'intentos calificados') })}
          unidad=""
          maximo={100}
        />
        <TiempoParaCompletar dias={resumen.diasParaCompletar} tiempos={tiempos} />
      </div>

      <div className={styles.rejilla}>
        {LISTAS_CURSOS.map((tipo) => (
          <ListaAccion key={tipo} tipo={tipo} consulta={consulta} enlaces={enlaces} />
        ))}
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
