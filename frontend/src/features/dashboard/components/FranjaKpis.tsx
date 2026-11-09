import { ArrowDown, ArrowUp, Award, CircleAlert, CircleCheck, Clock, Minus, ShieldCheck, Target, type LucideIcon } from 'lucide-react';
import type { ResumenDashboard } from '../types/dashboard.types';
import { cifra, comparar, plural, porcentaje, type Comparacion } from '../utils/cifras';
import { textoPeriodo } from '../utils/periodo';
import styles from './FranjaKpis.module.css';

interface Kpi {
  etiqueta: string;
  icono: LucideIcon;
  valor: string;
  pie: string;
  comparacion?: Comparacion | null;
  //vencidas con algun caso: el icono pasa al color critico
  alerta?: boolean;
}

const FLECHAS = { mejora: ArrowUp, empeora: ArrowDown, igual: Minus };

// Cumplimiento de obligatorios destacado en azul Bonn (el indicador principal) y los demas en una franja de datos.
// Los de estado son a hoy; los de flujo se comparan con el periodo anterior
export function FranjaKpis({ resumen }: { resumen: ResumenDashboard }) {
  const contra = textoPeriodo(resumen.periodoAnterior);
  const primerIntento = porcentaje(resumen.aprobacionPrimerIntento.actual);
  const primerIntentoAntes = porcentaje(resumen.aprobacionPrimerIntento.anterior);
  const { cumplimientoObligatorios: obligatorios, finalizacion, vencidas } = resumen;
  const cumplimiento = porcentaje(obligatorios);

  const kpis: Kpi[] = [
    {
      etiqueta: 'Asignaciones vencidas',
      icono: CircleAlert,
      valor: cifra(vencidas.asignaciones),
      pie: `${plural(vencidas.empleados, 'empleado', 'empleados')} · a hoy`,
      alerta: vencidas.asignaciones > 0,
    },
    {
      etiqueta: 'Finalización general',
      icono: CircleCheck,
      valor: cifra(porcentaje(finalizacion), ' %'),
      pie: `${cifra(finalizacion.parte)} de ${plural(finalizacion.total, 'asignación', 'asignaciones')} · a hoy`,
    },
    {
      etiqueta: 'Certificados emitidos',
      icono: Award,
      valor: cifra(resumen.certificados.actual),
      pie: textoPeriodo(resumen.periodo),
      comparacion: comparar(resumen.certificados.actual, resumen.certificados.anterior, '', contra),
    },
    {
      etiqueta: 'Horas de capacitación',
      icono: Clock,
      valor: cifra(resumen.horas.actual, ' h'),
      pie: textoPeriodo(resumen.periodo),
      comparacion: comparar(resumen.horas.actual, resumen.horas.anterior, ' h', contra),
    },
    {
      etiqueta: 'Aprobación al primer intento',
      icono: Target,
      valor: cifra(primerIntento, ' %'),
      pie: plural(resumen.aprobacionPrimerIntento.actual.total, 'primer intento', 'primeros intentos'),
      comparacion:
        primerIntento !== null && primerIntentoAntes === null
          ? { direccion: 'igual', texto: `Sin intentos en ${contra}` }
          : comparar(primerIntento, primerIntentoAntes, ' pts', contra),
    },
  ];

  return (
    <dl className={styles.franja}>
      <div className={styles.principal}>
        <dt className={styles.principalEtiqueta}>
          <ShieldCheck size={20} strokeWidth={1.75} aria-hidden="true" />
          Cumplimiento de obligatorios
        </dt>
        <dd className={styles.principalValor}>{cifra(cumplimiento, ' %')}</dd>
        {cumplimiento !== null && (
          <dd className={styles.avance} aria-hidden="true">
            <span style={{ width: `${cumplimiento}%` }} />
          </dd>
        )}
        <dd className={styles.principalPie}>
          {cifra(obligatorios.parte)} de {plural(obligatorios.total, 'asignación obligatoria', 'asignaciones obligatorias')} · a hoy
        </dd>
      </div>

      {kpis.map((kpi) => {
        const Flecha = kpi.comparacion ? FLECHAS[kpi.comparacion.direccion] : null;
        return (
          <div key={kpi.etiqueta} className={styles.dato}>
            <dt className={styles.etiqueta}>
              <span className={kpi.alerta ? `${styles.icono} ${styles.iconoAlerta}` : styles.icono} aria-hidden="true">
                <kpi.icono size={18} strokeWidth={1.75} />
              </span>
              {kpi.etiqueta}
            </dt>
            <dd className={styles.valor}>{kpi.valor}</dd>
            <dd className={styles.pie}>{kpi.pie}</dd>
            {kpi.comparacion && Flecha && (
              <dd className={`${styles.comparacion} ${styles[kpi.comparacion.direccion]}`}>
                <Flecha size={14} strokeWidth={2} aria-hidden="true" />
                {kpi.comparacion.texto}
              </dd>
            )}
          </div>
        );
      })}
    </dl>
  );
}
