import { ArrowDownRight, ShieldCheck } from 'lucide-react';
import type { ResumenDashboard } from '../types/dashboard.types';
import { cifra, plural, porcentaje } from '../utils/cifras';
import styles from './HeroCumplimiento.module.css';

// El indicador principal en una tarjeta azul noche: cuanto de lo obligatorio esta cumplido a hoy.
// El texto solo dice el dato, sin juzgarlo
export function HeroCumplimiento({ resumen, idDetalle }: { resumen: ResumenDashboard; idDetalle: string }) {
  const { cumplimientoObligatorios: obligatorios } = resumen;
  const cumplimiento = porcentaje(obligatorios);
  const faltan = obligatorios.total - obligatorios.parte;

  return (
    <section className={styles.hero} aria-labelledby="titulo-cumplimiento">
      <header className={styles.cabecera}>
        <span className={styles.icono}>
          <ShieldCheck size={20} strokeWidth={1.75} aria-hidden="true" />
        </span>
        <h3 id="titulo-cumplimiento" className={styles.etiqueta}>
          Cumplimiento de obligatorios
        </h3>
      </header>

      <div className={styles.cifra}>
        <p className={`${styles.valor} cifra-serif`}>
          {cumplimiento === null ? (
            '—'
          ) : (
            <>
              {cifra(cumplimiento)}
              <span className={styles.unidad}>%</span>
            </>
          )}
        </p>
        <p className={`${styles.detalle} cifras-tabulares`}>
          {cifra(obligatorios.parte)} de {plural(obligatorios.total, 'asignación obligatoria', 'asignaciones obligatorias')}
        </p>
      </div>

      <div className={styles.barra} aria-hidden="true">
        <span style={{ transform: `scaleX(${(cumplimiento ?? 0) / 100})` }} />
      </div>

      <footer className={styles.pie}>
        <p className={`${styles.faltan} cifras-tabulares`}>
          <Faltan total={obligatorios.total} faltan={faltan} />
        </p>
        <a href={`#${idDetalle}`} className={styles.enlace}>
          Ver el desglose
          <ArrowDownRight size={18} strokeWidth={1.75} aria-hidden="true" />
        </a>
      </footer>
    </section>
  );
}

function Faltan({ total, faltan }: { total: number; faltan: number }) {
  if (total === 0) return <>Todavía no hay asignaciones obligatorias.</>;
  if (faltan === 0) return <>Todas están cumplidas.</>;
  return (
    <>
      <strong>{cifra(faltan)}</strong> {faltan === 1 ? 'falta' : 'faltan'} por cerrar
    </>
  );
}
