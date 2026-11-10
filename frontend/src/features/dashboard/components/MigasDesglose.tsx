import { ChipsFiltro } from '../../../components/ui/ChipsFiltro';
import styles from './MigasDesglose.module.css';

export type DestinoMigas = 'raiz' | 'seleccion' | 'area';

interface Paso {
  destino: DestinoMigas | null;
  nombre: string;
}

interface MigasDesgloseProps {
  //"Toda la plataforma" o "Todas mis sucursales", luego la empresa, marca o sucursal, el area y el puesto
  pasos: Paso[];
  alSubir: (destino: DestinoMigas) => void;
  //en toda la plataforma, el superusuario compara por empresa o por marca
  por?: { valor: 'empresa' | 'marca'; alCambiar: (valor: 'empresa' | 'marca') => void };
}

const OPCIONES_POR = [
  { valor: 'empresa' as const, etiqueta: 'Por empresa' },
  { valor: 'marca' as const, etiqueta: 'Por marca' },
];

// Donde esta el desglose y como subir; el ultimo paso es el nivel actual
export function MigasDesglose({ pasos, alSubir, por }: MigasDesgloseProps) {
  return (
    <div className={styles.barra}>
      <nav aria-label="Nivel del desglose" className={styles.migas}>
        <ol>
          {pasos.map((paso, i) => (
            <li key={`${i}-${paso.nombre}`}>
              {i < pasos.length - 1 && paso.destino ? (
                <button type="button" className={styles.paso} onClick={() => alSubir(paso.destino as DestinoMigas)}>
                  {paso.nombre}
                </button>
              ) : (
                <span aria-current="location" className={styles.actual}>
                  {paso.nombre}
                </span>
              )}
            </li>
          ))}
        </ol>
      </nav>
      {por && <ChipsFiltro etiqueta="Comparar" opciones={OPCIONES_POR} valor={por.valor} alCambiar={por.alCambiar} />}
    </div>
  );
}
