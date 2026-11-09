import { ArrowLeft, ArrowRight, CircleAlert, CircleCheck, LoaderCircle, Timer } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alerta } from '../../../components/ui/Alerta';
import { Button } from '../../../components/ui/Button';
import { Dialogo } from '../../../components/ui/Dialogo';
import type { ApiError } from '../../../services/api/client';
import { intentosService } from '../services/intentos.service';
import type { Intento, ResultadoIntento } from '../types/intentos.types';
import styles from './ExamenEvaluacion.module.css';

const REINTENTO_MS = 3000;
const AVISO_SEGUNDOS = 120;

type EstadoGuardado = 'guardado' | 'guardando' | 'sin-guardar';

//sin red o con el servidor caido se reintenta; lo demas es una respuesta definitiva de la api
const sePuedeReintentar = (error: ApiError) => !error.statusCode || error.statusCode >= 500;
const intentoCerrado = (error: ApiError) => error.code === 'INTENTO_EXPIRADO' || error.code === 'INTENTO_FINALIZADO';

function reloj(segundos: number): string {
  const minutos = Math.floor(segundos / 60);
  return `${String(minutos).padStart(2, '0')}:${String(segundos % 60).padStart(2, '0')}`;
}

// El examen: una pregunta a la vez, guarda cada respuesta al marcarla y se envia solo al acabarse el tiempo
export function ExamenEvaluacion({
  intento,
  encabezado,
  alTerminar,
  alSalir,
}: {
  intento: Intento;
  encabezado: string;
  alTerminar: (resultado: ResultadoIntento) => void;
  alSalir: () => void;
}) {
  const { preguntas } = intento;
  const [indice, setIndice] = useState(0);
  const [revisando, setRevisando] = useState(false);
  const [marcadas, setMarcadas] = useState<Record<string, string[]>>(() => Object.fromEntries(preguntas.map((p) => [p.id, p.marcadas])));
  const [guardado, setGuardado] = useState<EstadoGuardado>('guardado');
  const [errorRespuesta, setErrorRespuesta] = useState<string | null>(null);
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [saliendo, setSaliendo] = useState(false);
  const [restantes, setRestantes] = useState(intento.segundosRestantes);
  const titulo = useRef<HTMLHeadingElement>(null);
  const moverFoco = useRef(false);

  //enviar una sola vez aunque coincidan el contador y el boton
  const envioEnCurso = useRef(false);
  const enviar = useCallback(async () => {
    if (envioEnCurso.current) return;
    envioEnCurso.current = true;
    setEnviando(true);
    setErrorEnvio(null);
    try {
      alTerminar(await intentosService.enviar(intento.id));
    } catch (error) {
      envioEnCurso.current = false;
      setEnviando(false);
      setConfirmando(false);
      setErrorEnvio((error as ApiError).message);
    }
  }, [alTerminar, intento.id]);

  //cola con la ultima respuesta de cada pregunta: de una en una para que no lleguen desordenadas
  const porGuardar = useRef(new Map<string, string[]>());
  const trabajando = useRef(false);
  const montado = useRef(true);
  const procesar = useCallback(async () => {
    if (trabajando.current) return;
    trabajando.current = true;
    while (porGuardar.current.size > 0 && montado.current) {
      setGuardado('guardando');
      const [preguntaId, opcionIds] = porGuardar.current.entries().next().value!;
      try {
        await intentosService.responder(intento.id, preguntaId, opcionIds);
        //si cambio mientras se guardaba, se queda en la cola con la respuesta nueva
        if (porGuardar.current.get(preguntaId) === opcionIds) porGuardar.current.delete(preguntaId);
        setErrorRespuesta(null);
      } catch (causa) {
        const error = causa as ApiError;
        if (intentoCerrado(error)) {
          trabajando.current = false;
          porGuardar.current.clear();
          void enviar();
          return;
        }
        if (sePuedeReintentar(error)) {
          setGuardado('sin-guardar');
          await new Promise((listo) => setTimeout(listo, REINTENTO_MS));
          continue;
        }
        porGuardar.current.delete(preguntaId);
        setErrorRespuesta(error.message);
      }
    }
    trabajando.current = false;
    if (montado.current) setGuardado('guardado');
  }, [enviar, intento.id]);

  //al salir deja de reintentar. StrictMode monta dos veces: por eso se vuelve a poner en true
  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
    };
  }, []);

  //la cuenta sale de la hora de fin: un temporizador atrasado por el navegador no alarga el examen
  useEffect(() => {
    if (intento.segundosRestantes === null) return;
    const fin = Date.now() + intento.segundosRestantes * 1000;
    const contador = setInterval(() => {
      const quedan = Math.max(0, Math.ceil((fin - Date.now()) / 1000));
      setRestantes(quedan);
      if (quedan === 0) void enviar();
    }, 1000);
    return () => clearInterval(contador);
  }, [enviar, intento.segundosRestantes]);

  useEffect(() => {
    if (!moverFoco.current) return;
    moverFoco.current = false;
    titulo.current?.focus();
  }, [indice, revisando]);

  function irA(nuevo: number) {
    moverFoco.current = true;
    setRevisando(false);
    setIndice(nuevo);
  }

  function irARevision() {
    moverFoco.current = true;
    setRevisando(true);
  }

  function marcar(preguntaId: string, opcionIds: string[]) {
    setMarcadas((actuales) => ({ ...actuales, [preguntaId]: opcionIds }));
    porGuardar.current.set(preguntaId, opcionIds);
    void procesar();
  }

  const pregunta = preguntas[indice];
  const elegidas = marcadas[pregunta.id] ?? [];
  const respondidas = preguntas.filter((p) => (marcadas[p.id] ?? []).length > 0).length;
  const faltantes = preguntas.length - respondidas;
  const multiple = pregunta.tipo === 'MULTIPLE';
  const ultimosMinutos = restantes !== null && restantes <= AVISO_SEGUNDOS;
  const sinGuardar = guardado !== 'guardado';

  return (
    <div className={styles.pantalla}>
      <header className={styles.barra}>
        <span className={styles.encabezado}>{encabezado}</span>
        {restantes !== null && (
          <span className={`${styles.tiempo} cifras-tabulares ${ultimosMinutos ? styles.tiempoAviso : ''}`}>
            <Timer size={20} strokeWidth={1.75} aria-hidden="true" />
            <span className="solo-lector">Tiempo restante: </span>
            {reloj(restantes)}
          </span>
        )}
        <span className={styles.guardado} role="status">
          {guardado === 'guardado' && (
            <>
              <CircleCheck size={16} strokeWidth={1.75} aria-hidden="true" /> Guardado
            </>
          )}
          {guardado === 'guardando' && (
            <>
              <LoaderCircle className={styles.girando} size={16} strokeWidth={1.75} aria-hidden="true" /> Guardando…
            </>
          )}
          {guardado === 'sin-guardar' && (
            <span className={styles.sinGuardar}>
              <CircleAlert size={16} strokeWidth={1.75} aria-hidden="true" /> No se guardó. Reintentando…
            </span>
          )}
        </span>
        <Button variante="secundario" tamano="compacto" onClick={() => setSaliendo(true)}>
          Salir
        </Button>
      </header>

      <span className="solo-lector" role="alert">
        {ultimosMinutos ? 'Quedan 2 minutos' : ''}
      </span>

      <main className={styles.contenido}>
        <nav className={styles.navegador} aria-label="Preguntas de la evaluación">
          <ol>
            {preguntas.map((p, i) => {
              const respondida = (marcadas[p.id] ?? []).length > 0;
              const actual = !revisando && i === indice;
              return (
                <li key={p.id}>
                  <button
                    type="button"
                    className={`${styles.punto} cifras-tabulares ${respondida ? styles.puntoRespondido : ''} ${actual ? styles.puntoActual : ''}`}
                    aria-current={actual ? 'step' : undefined}
                    aria-label={`Pregunta ${i + 1}, ${respondida ? 'respondida' : 'sin responder'}`}
                    onClick={() => irA(i)}
                  >
                    {i + 1}
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>

        <section className={styles.panel}>
          {errorRespuesta && <Alerta>{errorRespuesta}</Alerta>}
          {errorEnvio && (
            <Alerta>No se pudo enviar. {errorEnvio} Tus respuestas guardadas no se pierden: vuelve a intentarlo.</Alerta>
          )}

          {revisando ? (
            <>
              <h1 ref={titulo} tabIndex={-1} className={styles.enunciado}>
                Revisa antes de enviar
              </h1>
              <p className={`${styles.resumen} cifras-tabulares`}>
                {respondidas} de {preguntas.length} respondidas
              </p>
              {faltantes > 0 && (
                <div className={styles.faltantes}>
                  <p>Las preguntas sin responder cuentan como incorrectas:</p>
                  <ul>
                    {preguntas.map((p, i) =>
                      (marcadas[p.id] ?? []).length === 0 ? (
                        <li key={p.id}>
                          <Button variante="secundario" tamano="compacto" onClick={() => irA(i)}>
                            Ir a la pregunta {i + 1}
                          </Button>
                        </li>
                      ) : null,
                    )}
                  </ul>
                </div>
              )}
              <footer className={styles.pie}>
                <Button variante="texto" icono={ArrowLeft} onClick={() => irA(preguntas.length - 1)}>
                  Volver a las preguntas
                </Button>
                <Button
                  onClick={() => setConfirmando(true)}
                  disabled={sinGuardar}
                  motivoDeshabilitado="Espera a que se guarden tus respuestas."
                  className={styles.empujar}
                >
                  Enviar evaluación
                </Button>
              </footer>
            </>
          ) : (
            <>
              <p className={`${styles.numero} cifras-tabulares`}>
                Pregunta {indice + 1} de {preguntas.length}
              </p>
              <fieldset className={styles.pregunta}>
                <legend className={styles.leyenda}>
                  <h1 ref={titulo} tabIndex={-1} className={styles.enunciado}>
                    {pregunta.enunciado}
                  </h1>
                  {multiple && <span className={styles.indicacion}>Selecciona todas las correctas.</span>}
                </legend>
                <div className={styles.opciones}>
                  {pregunta.opciones.map((opcion) => {
                    const elegida = elegidas.includes(opcion.id);
                    return (
                      <label key={opcion.id} className={`${styles.opcion} ${elegida ? styles.opcionElegida : ''}`}>
                        <input
                          type={multiple ? 'checkbox' : 'radio'}
                          name={pregunta.id}
                          checked={elegida}
                          onChange={() =>
                            marcar(pregunta.id, multiple ? (elegida ? elegidas.filter((id) => id !== opcion.id) : [...elegidas, opcion.id]) : [opcion.id])
                          }
                        />
                        <span>{opcion.texto}</span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
              <footer className={styles.pie}>
                {indice > 0 && (
                  <Button variante="texto" icono={ArrowLeft} onClick={() => irA(indice - 1)}>
                    Anterior
                  </Button>
                )}
                {indice < preguntas.length - 1 ? (
                  <Button onClick={() => irA(indice + 1)} className={styles.empujar}>
                    Siguiente
                    <ArrowRight size={20} strokeWidth={1.75} aria-hidden="true" />
                  </Button>
                ) : (
                  <Button onClick={irARevision} className={styles.empujar}>
                    Revisar y enviar
                  </Button>
                )}
              </footer>
            </>
          )}
        </section>
      </main>

      <Dialogo
        abierto={confirmando}
        titulo="¿Enviar la evaluación?"
        textoConfirmar="Enviar evaluación"
        textoCancelar="Seguir revisando"
        textoCargando="Enviando…"
        cargando={enviando}
        alConfirmar={() => void enviar()}
        alCancelar={() => setConfirmando(false)}
      >
        <p className="cifras-tabulares">
          {faltantes > 0
            ? `Te faltan ${faltantes === 1 ? '1 pregunta' : `${faltantes} preguntas`} por responder. Después de enviarla ya no podrás cambiar tus respuestas.`
            : 'Después de enviarla ya no podrás cambiar tus respuestas.'}
        </p>
      </Dialogo>

      <Dialogo
        abierto={saliendo}
        titulo="¿Salir de la evaluación?"
        textoConfirmar="Salir"
        textoCancelar="Seguir presentando"
        alConfirmar={alSalir}
        alCancelar={() => setSaliendo(false)}
      >
        <p>
          {sinGuardar ? 'Tu última respuesta todavía no se guarda. ' : 'Tus respuestas están guardadas. '}
          Puedes continuar después{intento.segundosRestantes !== null ? ', pero el tiempo sigue corriendo.' : '.'}
        </p>
      </Dialogo>
    </div>
  );
}
