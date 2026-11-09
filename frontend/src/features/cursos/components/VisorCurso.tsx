import { ArrowLeft, ArrowRight, ChevronDown, CircleCheck, Lock, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '../../../components/ui/Button';
import { Chip } from '../../../components/ui/Chip';
import type { Tema, TipoMaterial } from '../types/contenido.types';
import { detalleMaterial, TIPOS_MATERIAL } from '../utils/material';
import { type EvaluacionVisor, FilaEvaluacion } from './FilaEvaluacion';
import { VisorMaterial } from './VisorMaterial';
import styles from './VisorCurso.module.css';

interface Posicion {
  tema: number;
  material: number;
}

// El avance del empleado; sin el (vista previa) todos los temas estan abiertos y no se registra nada
export interface ProgresoVisor {
  // por id de tema
  estados: Record<string, 'COMPLETADO' | 'DISPONIBLE' | 'BLOQUEADO'>;
  completados: Set<string>;
  //se abren al completar los anteriores de su tema
  bloqueados: Set<string>;
  alAbrir: (materialId: string) => void;
  //true si se guardo
  alCompletar: (materialId: string) => Promise<boolean>;
  //el segundo donde se quedo en un video, para continuar desde ahi
  posicionDe: (materialId: string) => number | null;
  alGuardarPosicion: (materialId: string, segundos: number) => void;
  //quien entra como el empleado ve su avance, pero no lo cambia
  soloLectura?: boolean;
}

export interface EvaluacionesVisor {
  //por id de tema
  deTema: Record<string, EvaluacionVisor>;
  final: EvaluacionVisor | null;
}

const ESTADOS_PENDIENTES = ['DISPONIBLE', 'EN_CURSO', 'AGOTADA'];

//temas a la izquierda y el material elegido a la derecha; recibe solo lo visible.
//cabecera: los datos del curso, arriba de la lista de temas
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
  const navigate = useNavigate();
  const [posicion, setPosicion] = useState<Posicion>(() => dondeSeQuedo(temas, progreso));
  //temas desplegados en la lista; empieza con el actual
  const [desplegados, setDesplegados] = useState<number[]>(() => [dondeSeQuedo(temas, progreso).tema]);
  const [listaOculta, setListaOculta] = useState(false);
  const tema = temas[posicion.tema];
  const material = tema.materiales[posicion.material];

  //anterior y siguiente recorren todos los materiales del curso en orden
  const recorrido = temas.flatMap((t, i) => t.materiales.map((_, j) => ({ tema: i, material: j })));
  const actual = recorrido.findIndex((p) => p.tema === posicion.tema && p.material === posicion.material);
  const anterior = actual > 0 ? recorrido[actual - 1] : null;
  const siguiente = actual >= 0 && actual < recorrido.length - 1 ? recorrido[actual + 1] : null;
  const materialSiguiente = siguiente ? temas[siguiente.tema].materiales[siguiente.material] : null;
  const Icono = material ? TIPOS_MATERIAL[material.tipo].icono : null;
  const bloqueado = (i: number) => progreso?.estados[temas[i].id] === 'BLOQUEADO';
  const completado = (materialId: string) => progreso?.completados.has(materialId) ?? false;
  const materialBloqueado = (materialId: string) => progreso?.bloqueados.has(materialId) ?? false;

  //lo que toca hacer: la evaluacion del tema al completar sus materiales, o la final al terminar todo
  const pendiente = (e: EvaluacionVisor | null | undefined) => (e?.estado && ESTADOS_PENDIENTES.includes(e.estado) ? e : null);
  const temaTerminado = (t: Tema) => t.materiales.every((m) => completado(m.id));
  const evaluacionDeTema = (t: Tema) => (temaTerminado(t) ? pendiente(evaluaciones?.deTema[t.id]) : null);
  const finalPendiente = pendiente(evaluaciones?.final);
  const alFinalDelTema = !siguiente || siguiente.tema !== posicion.tema;
  const evaluacionSiguiente = alFinalDelTema ? (evaluacionDeTema(tema) ?? (!siguiente ? finalPendiente : null)) : null;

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

  //al llegar a un tema con anterior o siguiente, su lista se despliega
  function irA(destino: Posicion) {
    setPosicion(destino);
    setDesplegados((lista) => (lista.includes(destino.tema) ? lista : [...lista, destino.tema]));
  }

  return (
    <div className={`${styles.visor} ${listaOculta ? styles.sinLista : ''}`}>
      {!listaOculta && (
        <aside className={styles.columna}>
          {cabecera && <div className={styles.cabecera}>{cabecera}</div>}

          <nav className={styles.temas} aria-label="Temas del curso">
            <div className={styles.encabezadoLista}>
              <h2 className={styles.tituloLista}>Contenido del curso</h2>
              <button type="button" className={styles.iconoBoton} aria-label="Ocultar temas" onClick={() => setListaOculta(true)}>
                <PanelLeftClose size={20} strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>

            <ol className={styles.lista}>
              {temas.map((t, i) => (
                <li key={t.id} className={styles.seccion}>
                  <button
                    type="button"
                    className={styles.tema}
                    aria-current={i === posicion.tema ? 'step' : undefined}
                    aria-expanded={bloqueado(i) ? undefined : desplegados.includes(i)}
                    aria-controls={bloqueado(i) ? undefined : `visor-materiales-${i}`}
                    aria-disabled={bloqueado(i) || undefined}
                    title={bloqueado(i) ? `Completa el tema ${i} para desbloquear este tema.` : undefined}
                    onClick={() => !bloqueado(i) && alternar(i)}
                  >
                    <span className={`${styles.numeroTema} cifras-tabulares`} aria-hidden="true">
                      {i + 1}
                    </span>
                    <span className={styles.temaTexto}>
                      <span>
                        <span className="solo-lector">{i + 1}.</span>{' '}
                        {t.titulo}
                      </span>
                      <span className={`${styles.temaCuenta} cifras-tabulares`}>
                        {t.materiales.length === 1 ? '1 material' : `${t.materiales.length} materiales`}
                      </span>
                    </span>
                    <EstadoTema estado={progreso?.estados[t.id]} />
                    {!bloqueado(i) && <ChevronDown size={20} strokeWidth={1.75} aria-hidden="true" className={styles.flecha} />}
                  </button>
                  {!bloqueado(i) && desplegados.includes(i) && (t.materiales.length > 0 || evaluaciones?.deTema[t.id]) && (
                    <ol id={`visor-materiales-${i}`} className={styles.materiales} aria-label={`Materiales del tema ${i + 1}`}>
                      {t.materiales.map((m, j) => {
                        const elegido = i === posicion.tema && j === posicion.material;
                        const cerrado = materialBloqueado(m.id);
                        return (
                          //el boton cubre la fila; el dato queda fuera para no alargar su nombre
                          <li key={m.id} className={`${styles.fila} ${elegido ? styles.filaElegida : ''}`}>
                            {completado(m.id) && <CircleCheck className={styles.hecho} size={16} strokeWidth={2} aria-hidden="true" />}
                            {cerrado && <Lock className={styles.candado} size={14} strokeWidth={2} aria-hidden="true" />}
                            <button
                              type="button"
                              className={styles.material}
                              aria-current={elegido ? 'true' : undefined}
                              aria-disabled={cerrado || undefined}
                              title={cerrado ? 'Completa los materiales anteriores de este tema para abrirlo.' : undefined}
                              onClick={() => !cerrado && setPosicion({ tema: i, material: j })}
                            >
                              <span className={`${styles.numeroMaterial} cifras-tabulares`}>
                                {i + 1}.{j + 1}
                              </span>{' '}
                              <span>{m.titulo}</span>
                              {completado(m.id) && <span className="solo-lector"> (completado)</span>}
                              {cerrado && <span className="solo-lector"> (bloqueado)</span>}
                            </button>
                            <span className={`${styles.datoMaterial} cifras-tabulares`}>{detalleMaterial(m)}</span>
                          </li>
                        );
                      })}
                      {evaluaciones?.deTema[t.id] && (
                        <li>
                          <FilaEvaluacion
                            evaluacion={evaluaciones.deTema[t.id]}
                            motivoBloqueo="Completa los materiales de este tema para presentarla."
                            resaltada={evaluacionDeTema(t) !== null && evaluacionDeTema(t)?.estado !== 'AGOTADA'}
                          />
                        </li>
                      )}
                    </ol>
                  )}
                </li>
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
        </aside>
      )}

      <section className={styles.contenido} aria-labelledby="visor-tema">
        <div className={styles.ubicacion}>
          {listaOculta && (
            <Button variante="secundario" tamano="compacto" icono={PanelLeftOpen} onClick={() => setListaOculta(false)}>
              Mostrar temas
            </Button>
          )}
          <h2 id="visor-tema" className={styles.tituloTema}>
            Tema {posicion.tema + 1} · {tema.titulo}
          </h2>
        </div>

        {!material ? (
          <p className={styles.sinMateriales}>Este tema no tiene materiales visibles.</p>
        ) : (
          <>
            <VisorMaterial
              material={material}
              alTerminar={puedeCompletar ? terminar : undefined}
              inicio={progreso?.posicionDe(material.id)}
              alGuardarPosicion={alGuardarPosicion ? guardarPosicion : undefined}
            />

            <div className={styles.encabezadoMaterial}>
              <h3 className={styles.tituloMaterial}>
                <span className="cifras-tabulares">
                  {posicion.tema + 1}.{posicion.material + 1}
                </span>{' '}
                {material.titulo}
              </h3>
              <p className={styles.detalle}>
                {Icono && <Icono size={16} strokeWidth={1.75} aria-hidden="true" />}
                <span className="cifras-tabulares">
                  Material {posicion.material + 1} de {tema.materiales.length} · {detalleMaterial(material)}
                </span>
              </p>
            </div>

            {progreso && (
              <div className={styles.completar}>
                {completado(material.id) ? (
                  <Chip tono="exito" icono={CircleCheck}>
                    Completado
                  </Chip>
                ) : (
                  <p className={styles.comoCompletar}>
                    {progreso.soloLectura
                      ? 'Estás viendo la plataforma como este empleado: no se guarda nada en su nombre.'
                      : COMO_SE_COMPLETA[material.tipo]}
                  </p>
                )}
              </div>
            )}

            {material.descripcion && (
              <div className={styles.acerca}>
                <h4 className={styles.tituloAcerca}>Acerca de este material</h4>
                <p className={styles.descripcion}>{material.descripcion}</p>
              </div>
            )}
          </>
        )}

        <footer className={styles.navegacion}>
          {anterior && (
            <Button variante="texto" icono={ArrowLeft} onClick={() => irA(anterior)}>
              Material anterior
            </Button>
          )}
          {evaluacionSiguiente ? (
            <div className={styles.siguiente}>
              <span className={styles.avance}>
                <span className={styles.avanceEtiqueta}>A continuación</span>
                <span className={styles.avanceTitulo}>{evaluacionSiguiente.titulo}</span>
              </span>
              <Button onClick={() => void navigate(`/evaluaciones/${evaluacionSiguiente.id}`)} className={styles.botonSiguiente}>
                {evaluacionSiguiente.estado === 'EN_CURSO' ? 'Continuar evaluación' : 'Ir a la evaluación'}
                <ArrowRight size={20} strokeWidth={1.75} aria-hidden="true" />
              </Button>
            </div>
          ) : siguiente && materialSiguiente ? (
            <div className={styles.siguiente}>
              <span className={styles.avance}>
                <span className={styles.avanceEtiqueta}>A continuación</span>
                <span className={`${styles.avanceTitulo} cifras-tabulares`}>
                  {siguiente.tema + 1}.{siguiente.material + 1} {materialSiguiente.titulo}
                </span>
              </span>
              <Button
                onClick={() => irA(siguiente)}
                className={styles.botonSiguiente}
                disabled={bloqueado(siguiente.tema) || materialBloqueado(materialSiguiente.id)}
                motivoDeshabilitado={COMO_SE_COMPLETA_SIGUIENTE}
              >
                Siguiente material
                <ArrowRight size={20} strokeWidth={1.75} aria-hidden="true" />
              </Button>
            </div>
          ) : (
            material && (
              <p className={styles.final}>
                <CircleCheck size={20} strokeWidth={1.75} aria-hidden="true" />
                Es el último material del curso.
              </p>
            )
          )}
        </footer>
      </section>
    </div>
  );
}

//el material se completa solo; esto le dice al empleado que hace falta
const COMO_SE_COMPLETA: Record<TipoMaterial, string> = {
  VIDEO: 'Se completa al terminar el video.',
  PDF: 'Se completa al abrir el PDF.',
  IMAGEN: 'Se completa al mostrar la imagen.',
  DOCUMENTO: 'Se completa al descargar el documento.',
  ENLACE: 'Se completa al abrir el enlace.',
  ARTICULO: 'Se completa al llegar al final de la página.',
};

const COMO_SE_COMPLETA_SIGUIENTE = 'Completa este material para continuar con el siguiente.';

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

//el primer material sin completar del primer tema disponible; sin avance, el principio
function dondeSeQuedo(temas: Tema[], progreso: ProgresoVisor | undefined): Posicion {
  if (!progreso) return { tema: 0, material: 0 };
  const tema = temas.findIndex((t) => progreso.estados[t.id] === 'DISPONIBLE');
  if (tema < 0) return { tema: 0, material: 0 };
  const material = temas[tema].materiales.findIndex((m) => !progreso.completados.has(m.id));
  return { tema, material: Math.max(material, 0) };
}
