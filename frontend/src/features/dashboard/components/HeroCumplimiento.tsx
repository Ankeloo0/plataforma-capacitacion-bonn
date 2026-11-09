import { ArrowDownRight, CircleCheck, CircleDashed, ShieldCheck, TriangleAlert } from 'lucide-react';
import { AnilloAvance } from '../../../components/ui/AnilloAvance';
import type { ResumenDashboard } from '../types/dashboard.types';
import { cifra, plural, porcentaje } from '../utils/cifras';
import styles from './HeroCumplimiento.module.css';

// El indicador principal en azul noche: cuanto de lo obligatorio esta cumplido a hoy,
// con el estado de todas las asignaciones al lado. El titular solo dice el dato, sin juzgarlo
export function HeroCumplimiento({ resumen, idDetalle }: { resumen: ResumenDashboard; idDetalle: string }) {
  const { cumplimientoObligatorios: obligatorios, estados } = resumen;
  const cumplimiento = porcentaje(obligatorios);
  const faltan = obligatorios.total - obligatorios.parte;

  return (
    <section className={styles.hero} aria-labelledby="titulo-cumplimiento">
      <div className={styles.texto}>
        <span className={styles.chip}>
          <ShieldCheck size={18} strokeWidth={1.75} aria-hidden="true" />
          Cumplimiento de obligatorios
        </span>
        <h2 id="titulo-cumplimiento" className={styles.titular}>
          <Titular total={obligatorios.total} faltan={faltan} />
        </h2>

        <div className={styles.avance}>
          <div className={styles.lineaAvance}>
            <span className="cifras-tabulares">
              {cifra(obligatorios.parte)} de {plural(obligatorios.total, 'asignación obligatoria', 'asignaciones obligatorias')} · a hoy
            </span>
            <span className={`${styles.porcentaje} cifras-tabulares`}>{cifra(cumplimiento, ' %')}</span>
          </div>
          <div className={styles.barra} aria-hidden="true">
            <span style={{ width: `${cumplimiento ?? 0}%` }} />
          </div>
        </div>

        <a href={`#${idDetalle}`} className={styles.enlace}>
          Ver por área
          <ArrowDownRight size={20} strokeWidth={1.75} aria-hidden="true" />
        </a>
      </div>

      <div className={styles.lado}>
        {cumplimiento !== null && <AnilloAvance valor={cumplimiento} etiqueta="Cumplimiento de obligatorios" leyenda="Cumplido" tono="noche" />}
        <ul className={styles.estados} aria-label="Estado de las asignaciones a hoy">
          <Estado icono={CircleCheck} valor={estados.completadas} etiqueta="Completadas" />
          <Estado icono={CircleDashed} valor={estados.enProceso} etiqueta="En proceso" />
          <Estado icono={TriangleAlert} valor={estados.vencidas} etiqueta="Vencidas" alerta={estados.vencidas > 0} />
        </ul>
      </div>
    </section>
  );
}

function Titular({ total, faltan }: { total: number; faltan: number }) {
  if (total === 0) return <>Todavía no hay asignaciones obligatorias.</>;
  if (faltan === 0) return <>Todas las asignaciones obligatorias están <em>cumplidas</em>.</>;
  return (
    <>
      {faltan === 1 ? 'Falta' : 'Faltan'} <em className="cifras-tabulares">{plural(faltan, 'asignación obligatoria', 'asignaciones obligatorias')}</em> por cerrar.
    </>
  );
}

function Estado({ icono: Icono, valor, etiqueta, alerta = false }: { icono: typeof CircleCheck; valor: number; etiqueta: string; alerta?: boolean }) {
  return (
    <li className={`${styles.estado} ${alerta ? styles.alerta : ''}`}>
      <Icono size={20} strokeWidth={1.75} aria-hidden="true" />
      <span className={styles.cifra}>{cifra(valor)}</span>
      <span className={styles.etiqueta}>{etiqueta}</span>
    </li>
  );
}
