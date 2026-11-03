import { useState } from 'react';
import { Dialogo } from '../../../components/ui/Dialogo';
import { fechaDia } from '../../../utils/formato';
import type { CambioDePlazos, Destino, PlazoExistente } from '../types/destinos.types';
import { destinoEnLinea, plazo } from '../utils/destino';
import styles from './DecidirPlazos.module.css';

function notaIgualar({ destinos, otrosEmpleados, permitido }: CambioDePlazos['igualar'], dias: number, nuevaFecha: string): string {
  if (!permitido) return 'No puedes cambiar alguno de estos destinos.';
  const cambian = destinos === 1 ? `1 destino pasa a ${plazo(dias)}` : `${destinos} destinos pasan a ${plazo(dias)}`;
  const otros = otrosEmpleados === 1 ? '1 empleado más también cambia' : `${otrosEmpleados} empleados más también cambian`;
  return otrosEmpleados === 0
    ? `${cambian} y la fecha de ellos pasa al ${fechaDia(nuevaFecha)}.`
    : `${cambian}. Además de ellos, ${otros} al ${fechaDia(nuevaFecha)}, aunque no tenían este choque.`;
}

// Un destino nuevo le daria otro plazo a quien ya tiene el curso: quien asigna decide
export function DecidirPlazos({
  cambio,
  dias,
  destinos,
  cargando,
  error,
  alConfirmar,
  alCancelar,
}: {
  cambio: CambioDePlazos | null;
  dias: number;
  destinos: Destino[];
  cargando: boolean;
  error: string | null;
  alConfirmar: (decision: PlazoExistente) => void;
  alCancelar: () => void;
}) {
  const [decision, setDecision] = useState<PlazoExistente>('CONSERVAR');
  //cada vez que se abre empieza en conservar
  const [cambioAnterior, setCambioAnterior] = useState(cambio);
  if (cambio !== cambioAnterior) {
    setCambioAnterior(cambio);
    setDecision('CONSERVAR');
  }

  return (
    <Dialogo
      abierto={cambio !== null}
      titulo="Este destino cambia el plazo de empleados que ya tienen el curso"
      textoConfirmar="Guardar destino"
      textoCargando="Guardando…"
      cargando={cargando}
      error={error}
      alConfirmar={() => alConfirmar(decision)}
      alCancelar={alCancelar}
    >
      {cambio && (
        <>
          <p>
            El destino tiene {plazo(dias)}.{' '}
            <strong className={styles.total}>
              {cambio.total === 1 ? '1 empleado ya tiene' : `${cambio.total} empleados ya tienen`} el curso con otro plazo:
            </strong>
          </p>
          <ul className={styles.lista}>
            {cambio.porDestino.map(({ destinoId, empleados }) => {
              const destino = destinos.find((d) => d.id === destinoId);
              if (!destino) return null;
              return (
                <li key={destinoId}>
                  {empleados === 1 ? '1 lo recibe' : `${empleados} lo reciben`} por "{destinoEnLinea(destino)}" (
                  {destino.diasParaCompletar ? plazo(destino.diasParaCompletar) : 'sin plazo'})
                </li>
              );
            })}
          </ul>
          <fieldset className={styles.opciones}>
            <legend className={styles.leyenda}>¿Qué fecha límite deben tener ellos?</legend>
            <label className={styles.opcion}>
              <input type="radio" name="plazoExistente" checked={decision === 'CONSERVAR'} onChange={() => setDecision('CONSERVAR')} />
              Conservar la que ya tienen
            </label>
            <label className={styles.opcion}>
              <input type="radio" name="plazoExistente" checked={decision === 'CAMBIAR'} onChange={() => setDecision('CAMBIAR')} />
              {fechaDia(cambio.nuevaFecha)} ({plazo(dias)} desde hoy)
            </label>
            {cambio.igualar.destinos > 0 && (
              <label className={`${styles.opcion} ${cambio.igualar.permitido ? '' : styles.desactivada}`}>
                <input
                  type="radio"
                  name="plazoExistente"
                  checked={decision === 'IGUALAR'}
                  disabled={!cambio.igualar.permitido}
                  onChange={() => setDecision('IGUALAR')}
                />
                <span>
                  Igualar los destinos a {plazo(dias)}
                  <small className={styles.nota}>{notaIgualar(cambio.igualar, dias, cambio.nuevaFecha)}</small>
                </span>
              </label>
            )}
          </fieldset>
          <p>Quien reciba el curso después tendrá el plazo más corto de sus destinos.</p>
        </>
      )}
    </Dialogo>
  );
}
