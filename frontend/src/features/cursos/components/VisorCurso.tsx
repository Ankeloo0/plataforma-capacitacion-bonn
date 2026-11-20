import { PanelLeftOpen } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from '../../../components/ui/Button';
import type { Tema } from '../types/contenido.types';
import { TIPOS_MATERIAL } from '../utils/material';
import type { EvaluacionesVisor, ProgresoVisor } from '../types/visor.types';
import { DetalleMaterialVisor } from './DetalleMaterialVisor';
import type { EvaluacionVisor } from './FilaEvaluacion';
import { ListaTemasVisor, type Posicion } from './ListaTemasVisor';
import { NavegacionVisor } from './NavegacionVisor';
import { VisorMaterial } from './VisorMaterial';
import styles from './VisorCurso.module.css';

const ESTADOS_PENDIENTES = ['DISPONIBLE', 'EN_CURSO', 'AGOTADA'];

//temas a la izquierda y el material elegido a la derecha; en celular, el material primero y despues
//los datos del curso y los temas. recibe solo lo visible. cabecera: los datos del curso, arriba de la lista de temas
export function VisorCurso({
  temas,
  cabecera,
  progreso,
  evaluaciones,
}: {
  temas: Tema[];
  cabecera?: ReactNode;
  progreso?: ProgresoVisor;
  evaluaciones?: EvaluacionesVisor;
}) {
  const [posicion, setPosicion] = useState<Posicion>(() => dondeSeQuedo(temas, progreso));
  //temas desplegados en la lista; empieza con el actual
  const [desplegados, setDesplegados] = useState<number[]>(() => [dondeSeQuedo(temas, progreso).tema]);
  const [listaOculta, setListaOculta] = useState(false);
  const tema = temas[posicion.tema];
  const material = tema.materiales[posicion.material];

  const { anterior, siguiente } = vecinos(temas, posicion);
  const materialSiguiente = siguiente ? temas[siguiente.tema].materiales[siguiente.material] : null;
  const completado = (materialId: string) => progreso?.completados.has(materialId) ?? false;

  //lo que toca hacer: la evaluacion del tema al completar sus materiales, o la final al terminar todo
  const evaluacionDeTema = (t: Tema) => (t.materiales.every((m) => completado(m.id)) ? pendiente(evaluaciones?.deTema[t.id]) : null);
  const finalPendiente = pendiente(evaluaciones?.final);
  const evaluacionSiguiente = siguiente && siguiente.tema === posicion.tema ? null : (evaluacionDeTema(tema) ?? (siguiente ? null : finalPendiente));

  //cada material que se abre cuenta una consulta; el ref evita contarla dos veces en desarrollo (StrictMode)
  const abierto = useRef<string | null>(null);
  const alAbrir = progreso?.alAbrir;
  useEffect(() => {
    if (!alAbrir || !material || abierto.current === material.id) return;
    abierto.current = material.id;
    alAbrir(material.id);
  }, [alAbrir, material]);

  //se completa solo segun su tipo; el ref evita mandarlo dos veces mientras llega la respuesta.
  //si falla se quita, para que volver a verlo o abrirlo lo intente otra vez
  const enviados = useRef(new Set<string>());
  const alCompletar = progreso?.alCompletar;
  const materialId = material?.id;
  const terminar = useCallback(() => {
    if (!alCompletar || !materialId || enviados.current.has(materialId)) return;
    enviados.current.add(materialId);
    void alCompletar(materialId).then((guardado) => {
      if (!guardado) enviados.current.delete(materialId);
    });
  }, [alCompletar, materialId]);
  const puedeCompletar = progreso && material && !completado(material.id) && !progreso.soloLectura;

  //tambien en un video ya completado: si lo vuelve a ver, continua donde lo dejo
  const alGuardarPosicion = progreso && !progreso.soloLectura ? progreso.alGuardarPosicion : undefined;
  const guardarPosicion = useCallback(
    (segundos: number) => materialId && alGuardarPosicion?.(materialId, segundos),
    [alGuardarPosicion, materialId],
  );

  function alternar(i: number) {
    setDesplegados((lista) => (lista.includes(i) ? lista.filter((t) => t !== i) : [...lista, i]));
  }

  //al cambiar de material, si el principio del material quedo arriba fuera de la pantalla, sube a verlo:
  //en celular la lista va debajo, y anterior y siguiente estan al final del material
  const contenido = useRef<HTMLElement>(null);
  function elegir(destino: Posicion) {
    setPosicion(destino);
    const seccion = contenido.current;
    if (seccion && seccion.getBoundingClientRect().top < 0) seccion.scrollIntoView?.({ block: 'start' });
  }

  //al llegar a un tema con anterior o siguiente, su lista se despliega
  function irA(destino: Posicion) {
    elegir(destino);
    setDesplegados((lista) => (lista.includes(destino.tema) ? lista : [...lista, destino.tema]));
  }

  return (
    <div className={`${styles.visor} ${listaOculta ? styles.sinLista : ''}`}>
      <section ref={contenido} className={styles.contenido} aria-labelledby="visor-tema">
        <div className={styles.ubicacion}>
          {listaOculta && (
            <Button variante="secundario" tamano="compacto" icono={PanelLeftOpen} onClick={() => setListaOculta(false)}>
              Mostrar temas
            </Button>
          )}
          <h2 id="visor-tema" className={styles.tituloTema}>
            Tema {posicion.tema + 1} · {tema.titulo}
          </h2>
          {material && <span className={`${styles.tituloTema} ${styles.tipoMaterial}`}>{TIPOS_MATERIAL[material.tipo].etiqueta}</span>}
        </div>

        {material ? (
          <>
            <VisorMaterial
              material={material}
              alTerminar={puedeCompletar ? terminar : undefined}
              inicio={progreso?.posicionDe(material.id)}
              alGuardarPosicion={alGuardarPosicion ? guardarPosicion : undefined}
            />
            <DetalleMaterialVisor
              material={material}
              numero={`${posicion.tema + 1}.${posicion.material + 1}`}
              posicionEnTema={`Material ${posicion.material + 1} de ${tema.materiales.length}`}
              conAvance={Boolean(progreso)}
              completado={completado(material.id)}
              soloLectura={progreso?.soloLectura ?? false}
            />
          </>
        ) : (
          <p className={styles.sinMateriales}>Este tema no tiene materiales visibles.</p>
        )}

        <NavegacionVisor
          anterior={anterior}
          materialAnterior={anterior ? temas[anterior.tema].materiales[anterior.material] : null}
          siguiente={siguiente}
          materialSiguiente={materialSiguiente}
          evaluacionSiguiente={evaluacionSiguiente}
          siguienteBloqueado={siguiente !== null && posicionBloqueada(temas, siguiente, progreso)}
          hayMaterial={Boolean(material)}
          alIr={irA}
        />
      </section>

      {!listaOculta && (
        <aside className={styles.columna}>
          {cabecera && <div className={styles.cabecera}>{cabecera}</div>}
          <ListaTemasVisor
            temas={temas}
            posicion={posicion}
            desplegados={desplegados}
            progreso={progreso}
            evaluaciones={evaluaciones}
            evaluacionDeTema={evaluacionDeTema}
            finalPendiente={finalPendiente}
            alAlternar={alternar}
            alElegir={elegir}
            alOcultar={() => setListaOculta(true)}
          />
        </aside>
      )}
    </div>
  );
}

//anterior y siguiente recorren todos los materiales del curso en orden
function vecinos(temas: Tema[], posicion: Posicion): { anterior: Posicion | null; siguiente: Posicion | null } {
  const recorrido = temas.flatMap((t, i) => t.materiales.map((_, j) => ({ tema: i, material: j })));
  const actual = recorrido.findIndex((p) => p.tema === posicion.tema && p.material === posicion.material);
  if (actual < 0) return { anterior: null, siguiente: null };
  return { anterior: recorrido[actual - 1] ?? null, siguiente: recorrido[actual + 1] ?? null };
}

//el tema o el material de esa posicion todavia no se abren
function posicionBloqueada(temas: Tema[], posicion: Posicion, progreso: ProgresoVisor | undefined): boolean {
  const tema = temas[posicion.tema];
  if (!progreso) return false;
  return progreso.estados[tema.id] === 'BLOQUEADO' || progreso.bloqueados.has(tema.materiales[posicion.material].id);
}

//una evaluacion que todavia se puede presentar
function pendiente(evaluacion: EvaluacionVisor | null | undefined): EvaluacionVisor | null {
  return evaluacion?.estado && ESTADOS_PENDIENTES.includes(evaluacion.estado) ? evaluacion : null;
}

//el primer material sin completar del primer tema disponible; sin avance, el principio
function dondeSeQuedo(temas: Tema[], progreso: ProgresoVisor | undefined): Posicion {
  if (!progreso) return { tema: 0, material: 0 };
  const tema = temas.findIndex((t) => progreso.estados[t.id] === 'DISPONIBLE');
  if (tema < 0) return { tema: 0, material: 0 };
  const material = temas[tema].materiales.findIndex((m) => !progreso.completados.has(m.id));
  return { tema, material: Math.max(material, 0) };
}
