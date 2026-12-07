import { Check, ChevronDown, CircleCheck, Lock, PanelLeftClose, type LucideIcon } from 'lucide-react';
import type { Tema } from '../types/contenido.types';
import { detalleMaterial, TIPOS_MATERIAL } from '../utils/material';
import { FilaEvaluacion, type EvaluacionVisor } from './FilaEvaluacion';
import type { EvaluacionesVisor, ProgresoVisor } from '../types/visor.types';
import styles from './VisorCurso.module.css';

export interface Posicion {
  tema: number;
  material: number;
}

interface ListaTemasVisorProps {
  temas: Tema[];
  posicion: Posicion;
  desplegados: number[];
  progreso?: ProgresoVisor;
  evaluaciones?: EvaluacionesVisor;
  //la evaluacion que toca presentar en cada tema, o la final; se resalta
  evaluacionDeTema: (tema: Tema) => EvaluacionVisor | null;
  finalPendiente: EvaluacionVisor | null;
  alAlternar: (tema: number) => void;
  alElegir: (posicion: Posicion) => void;
  alOcultar: () => void;
}

// Lista de temas del visor, con sus materiales desplegables y sus evaluaciones
export function ListaTemasVisor({ temas, evaluaciones, finalPendiente, alOcultar, ...resto }: ListaTemasVisorProps) {
  return (
    <nav className={styles.temas} aria-label="Temas del curso">
      <div className={styles.encabezadoLista}>
        <h2 className={styles.tituloLista}>Contenido del curso</h2>
        <button type="button" className={styles.iconoBoton} aria-label="Ocultar temas" onClick={alOcultar}>
          <PanelLeftClose size={20} strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>

      <ol className={styles.lista}>
        {temas.map((t, i) => (
          <TemaVisor key={t.id} tema={t} indice={i} evaluaciones={evaluaciones} {...resto} />
        ))}
        {evaluaciones?.final && (
          <li className={`${styles.seccion} ${styles.evaluacionFinal}`}>
            <div className={styles.materiales}>
              <FilaEvaluacion
                evaluacion={evaluaciones.final}
                motivoBloqueo="Completa todos los temas para presentar la evaluación final."
                resaltada={finalPendiente !== null && finalPendiente.estado !== 'AGOTADA'}
              />
            </div>
          </li>
        )}
      </ol>
    </nav>
  );
}

type TemaVisorProps = Omit<ListaTemasVisorProps, 'temas' | 'finalPendiente' | 'alOcultar'> & { tema: Tema; indice: number };

function TemaVisor({ tema, indice: i, posicion, desplegados, progreso, evaluaciones, evaluacionDeTema, alAlternar, alElegir }: TemaVisorProps) {
  const bloqueado = progreso?.estados[tema.id] === 'BLOQUEADO';
  const desplegado = !bloqueado && desplegados.includes(i);
  const evaluacion = evaluaciones?.deTema[tema.id];
  const pendiente = evaluacionDeTema(tema);

  return (
    <li className={styles.seccion}>
      <button
        type="button"
        className={styles.tema}
        aria-current={i === posicion.tema ? 'step' : undefined}
        aria-expanded={bloqueado ? undefined : desplegados.includes(i)}
        aria-controls={bloqueado ? undefined : `visor-materiales-${i}`}
        aria-disabled={bloqueado || undefined}
        title={bloqueado ? `Completa el tema ${i} para desbloquear este tema.` : undefined}
        onClick={() => !bloqueado && alAlternar(i)}
      >
        <span className={`${styles.numeroTema} cifras-tabulares`} aria-hidden="true">
          {i + 1}
        </span>
        <span className={styles.temaTexto}>
          <span>
            <span className="solo-lector">{i + 1}.</span> {tema.titulo}
          </span>
          <span className={`${styles.temaCuenta} cifras-tabulares`}>
            {tema.materiales.length === 1 ? '1 material' : `${tema.materiales.length} materiales`}
            {evaluacion && ' · 1 evaluación'}
          </span>
        </span>
        <EstadoTema estado={progreso?.estados[tema.id]} />
        {!bloqueado && <ChevronDown size={20} strokeWidth={1.75} aria-hidden="true" className={styles.flecha} />}
      </button>
      {desplegado && (tema.materiales.length > 0 || evaluacion) && (
        <ol id={`visor-materiales-${i}`} className={styles.materiales} aria-label={`Materiales del tema ${i + 1}`}>
          {tema.materiales.map((m, j) => (
            <FilaMaterial
              key={m.id}
              icono={TIPOS_MATERIAL[m.tipo].icono}
              titulo={m.titulo}
              numero={`${i + 1}.${j + 1}`}
              detalle={detalleMaterial(m)}
              elegido={i === posicion.tema && j === posicion.material}
              completado={progreso?.completados.has(m.id) ?? false}
              cerrado={progreso?.bloqueados.has(m.id) ?? false}
              alElegir={() => alElegir({ tema: i, material: j })}
            />
          ))}
          {evaluacion && (
            <li>
              <FilaEvaluacion
                evaluacion={evaluacion}
                motivoBloqueo="Completa los materiales de este tema para presentarla."
                resaltada={pendiente !== null && pendiente.estado !== 'AGOTADA'}
              />
            </li>
          )}
        </ol>
      )}
    </li>
  );
}

interface FilaMaterialProps {
  icono: LucideIcon;
  titulo: string;
  numero: string;
  detalle: string;
  elegido: boolean;
  completado: boolean;
  cerrado: boolean;
  alElegir: () => void;
}

//el boton cubre la fila; el dato queda fuera para no alargar su nombre.
//el marcador de la izquierda dice el estado: palomita, candado, o el tipo del material
function FilaMaterial({ icono: Icono, titulo, numero, detalle, elegido, completado, cerrado, alElegir }: FilaMaterialProps) {
  const estado = completado ? styles.marcadorHecho : cerrado ? styles.marcadorCerrado : '';
  return (
    <li className={`${styles.fila} ${elegido ? styles.filaElegida : ''}`}>
      <span className={`${styles.marcador} ${estado}`} aria-hidden="true">
        {completado ? <Check size={16} strokeWidth={2.5} /> : cerrado ? <Lock size={14} strokeWidth={2} /> : <Icono size={16} strokeWidth={1.75} />}
      </span>
      <span className={styles.filaTexto}>
        <button
          type="button"
          className={styles.material}
          aria-current={elegido ? 'true' : undefined}
          aria-disabled={cerrado || undefined}
          title={cerrado ? 'Completa los materiales anteriores de este tema para abrirlo.' : undefined}
          onClick={() => !cerrado && alElegir()}
        >
          <span className={`${styles.numeroMaterial} cifras-tabulares`}>{numero}</span> <span>{titulo}</span>
          {completado && <span className="solo-lector"> (completado)</span>}
          {cerrado && <span className="solo-lector"> (bloqueado)</span>}
        </button>
        <span className={`${styles.datoMaterial} cifras-tabulares`}>{detalle}</span>
      </span>
      {elegido && (
        <span className={styles.ahora} aria-hidden="true">
          Actual
        </span>
      )}
    </li>
  );
}

//completado o bloqueado; disponible no lleva icono
function EstadoTema({ estado }: { estado?: ProgresoVisor['estados'][string] }) {
  if (estado === 'COMPLETADO') {
    return (
      <span className={styles.estadoTema}>
        <CircleCheck className={styles.hecho} size={20} strokeWidth={1.75} aria-hidden="true" />
        <span className="solo-lector">Completado</span>
      </span>
    );
  }
  if (estado === 'BLOQUEADO') {
    return (
      <span className={styles.estadoTema}>
        <Lock size={18} strokeWidth={1.75} aria-hidden="true" />
        <span className="solo-lector">Bloqueado</span>
      </span>
    );
  }
  return null;
}
