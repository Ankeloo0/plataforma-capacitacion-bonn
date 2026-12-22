import { TriangleAlert } from 'lucide-react';
import type { Destino, Repetidos } from '../types/destinos.types';
import { destinoEnLinea, plazo } from '../utils/destino';
import styles from './AvisoRepetidos.module.css';

// Empleados a los que el curso les llega por mas de un destino. No es un error: el curso cuenta una
// vez, pero quien asigna debe saberlo por si un destino sobra. Se muestra mientras siga pasando.
// Con fecha fija del curso los dias de los destinos no aplican
export function AvisoRepetidos({ repetidos, destinos, fechaFija = false }: { repetidos: Repetidos; destinos: Destino[]; fechaFija?: boolean }) {
  const { total, empleados } = repetidos;
  const via = (ids: string[]) =>
    ids
      .map((id) => destinos.find((d) => d.id === id))
      .filter((d) => d !== undefined)
      .map((d) => (fechaFija ? destinoEnLinea(d) : `${destinoEnLinea(d)} (${d.diasParaCompletar ? plazo(d.diasParaCompletar) : 'sin plazo'})`))
      .join(', ');

  return (
    <div className={styles.aviso} role="status">
      <TriangleAlert size={20} strokeWidth={1.75} aria-hidden="true" />
      <div className={styles.cuerpo}>
        <p>
          <strong>{total === 1 ? '1 empleado recibe' : `${total} empleados reciben`} este curso por más de un destino.</strong> Lo reciben
          una sola vez; revisa que ningún destino esté de más.
        </p>
        <ul className={styles.lista}>
          {empleados.map((e) => (
            <li key={e.sabUsuarioId}>
              {e.nombre} · No. {e.numeroEmpleado} · {e.sucursal}
              <span className={styles.via}>Le llega por: {via(e.destinoIds)}</span>
            </li>
          ))}
        </ul>
        {total > empleados.length && <p>Y {total - empleados.length} más.</p>}
      </div>
    </div>
  );
}
