import { Award, CircleAlert, CircleCheck, CircleDashed, Clock, Target, Timer } from 'lucide-react';
import { TarjetaIndicador } from '../../../components/ui/TarjetaIndicador';
import type { MesDashboard, ResumenDashboard } from '../types/dashboard.types';
import { cifra, comparar, plural, porcentaje, type Comparacion } from '../utils/cifras';
import { textoPeriodo } from '../utils/periodo';
import styles from './FranjaKpis.module.css';

const TENDENCIA = { mejora: 'mejor', empeora: 'peor', igual: 'igual' } as const;

function tendencia(comparacion: Comparacion | null) {
  return comparacion ? { texto: comparacion.texto, tendencia: TENDENCIA[comparacion.direccion] } : null;
}

// Vencidas, finalizacion y asignaciones en proceso, a hoy. El cumplimiento de obligatorios va en el hero
//van sueltos: se acomodan en la cuadricula del hero
export function IndicadoresHoy({ resumen }: { resumen: ResumenDashboard }) {
  const { finalizacion, vencidas, estados } = resumen;
  const vigentes = estados.completadas + estados.enProceso + estados.sinIniciar;
  return (
    <>
      <TarjetaIndicador
        icono={CircleAlert}
        tono={vencidas.asignaciones > 0 ? 'critico' : 'exito'}
        etiqueta="Asignaciones vencidas"
        valor={cifra(vencidas.asignaciones)}
        detalle={plural(vencidas.empleados, 'empleado', 'empleados')}
      />
      <TarjetaIndicador
        icono={CircleCheck}
        tono="info"
        etiqueta="Finalización general"
        valor={cifra(porcentaje(finalizacion), ' %')}
        detalle={`${cifra(finalizacion.parte)} de ${plural(finalizacion.total, 'asignación', 'asignaciones')}`}
      />
      <TarjetaIndicador
        icono={CircleDashed}
        tono="info"
        etiqueta="Asignaciones en proceso"
        valor={cifra(estados.enProceso)}
        detalle={`de ${plural(vigentes, 'asignación vigente', 'asignaciones vigentes')}`}
      />
    </>
  );
}

// Certificados y horas, del periodo y comparados con el anterior; el trazo son los mismos 12 meses de sus graficas
export function IndicadoresActividad({ resumen, meses }: { resumen: ResumenDashboard; meses: MesDashboard[] }) {
  const contra = textoPeriodo(resumen.periodoAnterior);
  return (
    <div className={styles.franja}>
      <TarjetaIndicador
        icono={Award}
        tono="info"
        etiqueta="Certificados emitidos"
        valor={cifra(resumen.certificados.actual)}
        detalle={textoPeriodo(resumen.periodo)}
        comparacion={tendencia(comparar(resumen.certificados.actual, resumen.certificados.anterior, '', contra))}
        serie={meses.map((m) => m.certificados)}
      />
      <TarjetaIndicador
        icono={Clock}
        tono="info"
        etiqueta="Horas de capacitación"
        valor={cifra(resumen.horas.actual, ' h')}
        detalle={textoPeriodo(resumen.periodo)}
        comparacion={tendencia(comparar(resumen.horas.actual, resumen.horas.anterior, ' h', contra))}
        serie={meses.map((m) => m.horas)}
      />
    </div>
  );
}

// Aprobacion al primer intento comparada con el periodo anterior, y tiempo para completar del periodo
export function IndicadoresCursos({ resumen }: { resumen: ResumenDashboard }) {
  const contra = textoPeriodo(resumen.periodoAnterior);
  const primerIntento = porcentaje(resumen.aprobacionPrimerIntento.actual);
  const primerIntentoAntes = porcentaje(resumen.aprobacionPrimerIntento.anterior);

  return (
    <div className={styles.franja}>
      <TarjetaIndicador
        icono={Target}
        tono="info"
        etiqueta="Aprobación al primer intento"
        valor={cifra(primerIntento, ' %')}
        detalle={plural(resumen.aprobacionPrimerIntento.actual.total, 'primer intento', 'primeros intentos')}
        comparacion={
          primerIntento !== null && primerIntentoAntes === null
            ? { tendencia: 'igual', texto: `Sin intentos en ${contra}` }
            : tendencia(comparar(primerIntento, primerIntentoAntes, ' pts', contra))
        }
      />
      <TarjetaIndicador
        icono={Timer}
        tono="info"
        etiqueta="Días para completar un curso"
        valor={cifra(resumen.diasParaCompletar)}
        detalle={`${textoPeriodo(resumen.periodo)} · promedio`}
      />
    </div>
  );
}
