import { TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import type { ResumenDashboard } from '../types/dashboard.types';
import { cifra, plural } from '../utils/cifras';
import styles from './EstadoAsignaciones.module.css';

const LADO = 220;
const TRAZO = 26;
//aire alrededor para que el segmento resaltado crezca sin cortarse
const CRECE = 8;
const RADIO = (LADO - TRAZO - CRECE) / 2;
const CIRCUNFERENCIA = 2 * Math.PI * RADIO;
//hueco entre segmentos, en unidades del trazo
const HUECO = 4;

// Completadas, en proceso y sin iniciar suman todas las asignaciones a hoy;
// las vencidas son parte de las no completadas, por eso van aparte y no en la dona
export function EstadoAsignaciones({ resumen }: { resumen: ResumenDashboard }) {
  const { estados } = resumen;
  //el estado bajo el mouse: su segmento y su fila se resaltan y el centro dice su porcentaje
  const [activo, setActivo] = useState<string | null>(null);
  const partes = [
    { clave: 'completadas', etiqueta: 'Completadas', valor: estados.completadas, color: 'var(--noche-900)' },
    { clave: 'enProceso', etiqueta: 'En proceso', valor: estados.enProceso, color: 'var(--dorado)' },
    { clave: 'sinIniciar', etiqueta: 'Sin iniciar', valor: estados.sinIniciar, color: 'var(--gris-300)' },
  ];
  const total = partes.reduce((suma, p) => suma + p.valor, 0);
  const conDatos = partes.filter((p) => p.valor > 0);

  let recorrido = 0;
  const segmentos = conDatos.map((p) => {
    const largo = (p.valor / total) * CIRCUNFERENCIA;
    //con un solo segmento no hay hueco: es el anillo completo
    const visible = conDatos.length > 1 ? Math.max(largo - HUECO, 0.5) : largo;
    const segmento = { ...p, largo: visible, inicio: recorrido };
    recorrido += largo;
    return segmento;
  });

  const enCentro = partes.find((p) => p.clave === activo) ?? partes[0];

  return (
    <section className={styles.tarjeta} aria-labelledby="titulo-estado">
      <header className={styles.encabezado}>
        <h3 id="titulo-estado" className={styles.titulo}>
          Estado de las asignaciones
        </h3>
        <p className={styles.nota}>Todas las asignaciones vigentes, a la fecha de hoy</p>
      </header>

      {total === 0 ? (
        <p className={styles.vacio}>Todavía no hay asignaciones.</p>
      ) : (
        <div className={styles.cuerpo}>
          <div className={styles.dona}>
            <svg width={LADO} height={LADO} viewBox={`0 0 ${LADO} ${LADO}`} aria-hidden="true" focusable="false">
              <circle cx={LADO / 2} cy={LADO / 2} r={RADIO} fill="none" stroke="var(--gris-100)" strokeWidth={TRAZO} />
              {segmentos.map((s) => (
                <circle
                  key={s.clave}
                  className={styles.segmento}
                  cx={LADO / 2}
                  cy={LADO / 2}
                  r={RADIO}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={activo === s.clave ? TRAZO + CRECE : TRAZO}
                  opacity={activo && activo !== s.clave ? 0.3 : 1}
                  onMouseEnter={() => setActivo(s.clave)}
                  onMouseLeave={() => setActivo(null)}
                  strokeDasharray={`${s.largo} ${CIRCUNFERENCIA - s.largo}`}
                  strokeDashoffset={-s.inicio}
                  transform={`rotate(-90 ${LADO / 2} ${LADO / 2})`}
                />
              ))}
            </svg>
            <p className={styles.centro}>
              <span className={`${styles.total} cifra-serif`}>{cifra(Math.round((enCentro.valor / total) * 100), ' %')}</span>
              <span className={styles.totalTexto}>{enCentro.etiqueta.toLowerCase()}</span>
            </p>
          </div>

          <div className={styles.lado}>
            <ul className={styles.leyenda} aria-label="Asignaciones por estado">
              {partes.map((p) => (
                <li
                  key={p.clave}
                  className={styles.fila}
                  data-activa={activo === p.clave || undefined}
                  onMouseEnter={() => setActivo(p.clave)}
                  onMouseLeave={() => setActivo(null)}
                >
                  <span className={styles.punto} style={{ background: p.color }} aria-hidden="true" />
                  <span className={styles.nombre}>{p.etiqueta}</span>
                  <span className={`${styles.valor} cifras-tabulares`}>{cifra(p.valor)}</span>
                  <span className={`${styles.parte} cifras-tabulares`}>{cifra(Math.round((p.valor / total) * 100), ' %')}</span>
                </li>
              ))}
            </ul>
            {estados.vencidas > 0 && (
              <p className={`${styles.vencidas} cifras-tabulares`}>
                <TriangleAlert size={18} strokeWidth={1.75} aria-hidden="true" />
                {plural(estados.vencidas, 'asignación sin completar ya venció', 'asignaciones sin completar ya vencieron')}
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
