import { Ban, ListChecks, Pencil, Plus, RotateCcw, RotateCw, Trash2 } from 'lucide-react';
import { useCallback, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Alerta } from '../../../components/ui/Alerta';
import { Button } from '../../../components/ui/Button';
import { Dialogo } from '../../../components/ui/Dialogo';
import { EstadoVacio } from '../../../components/ui/EstadoVacio';
import type { Accion } from '../../../components/ui/MenuAcciones';
import pagina from '../../../components/ui/Pagina.module.css';
import { PanelLateral } from '../../../components/ui/PanelLateral';
import { Skeleton } from '../../../components/ui/Skeleton';
import { mostrarToast } from '../../../components/ui/toast.store';
import { useConsulta, type Consulta } from '../../../hooks/useConsulta';
import type { ApiError } from '../../../services/api/client';
import { contenidoService } from '../../cursos/services/contenido.service';
import { cursosService } from '../../cursos/services/cursos.service';
import { EncabezadoEvaluacion } from '../components/EncabezadoEvaluacion';
import { FormularioEvaluacion } from '../components/FormularioEvaluacion';
import { FormularioPregunta } from '../components/FormularioPregunta';
import { TarjetaPregunta } from '../components/TarjetaPregunta';
import { evaluacionesService } from '../services/evaluaciones.service';
import type { DatosEvaluacion, DatosPregunta, Pregunta } from '../types/evaluaciones.types';
import styles from './EditorEvaluacionPage.module.css';

type Panel = { tipo: 'datos' } | { tipo: 'pregunta'; pregunta?: Pregunta } | null;
type Confirmacion = { tipo: 'pregunta'; pregunta: Pregunta } | { tipo: 'evaluacion' } | null;

// Editor de una evaluacion: sus datos y sus preguntas. Cada cambio se guarda al momento
// y despues se vuelve a pedir la evaluacion.
export function EditorEvaluacionPage() {
  const { id = '', evaluacionId = '' } = useParams();
  const curso = useConsulta(useCallback(() => cursosService.obtener(id), [id]));
  const evaluacion = useConsulta(useCallback(() => evaluacionesService.obtener(evaluacionId), [evaluacionId]));
  //solo para mostrar el tema al que pertenece
  const temas = useConsulta(useCallback(() => contenidoService.listarTemas(id), [id]));
  const [panel, setPanel] = useState<Panel>(null);
  const [confirmacion, setConfirmacion] = useState<Confirmacion>(null);
  const [eliminando, setEliminando] = useState(false);
  const [errorConfirmacion, setErrorConfirmacion] = useState<string | null>(null);
  const [errorAccion, setErrorAccion] = useState<ApiError | null>(null);
  const navegar = useNavigate();
  const rutaCurso = `/cursos/${id}/editar`;

  async function ejecutar(accion: () => Promise<void>, mensaje: string) {
    setErrorAccion(null);
    try {
      await accion();
      mostrarToast(mensaje);
    } catch (error) {
      setErrorAccion(error as ApiError);
    }
    evaluacion.recargar();
  }

  async function guardarDatos(datos: DatosEvaluacion) {
    await evaluacionesService.actualizar(evaluacionId, datos, evaluacion.datos!.actualizadoEn);
    setPanel(null);
    evaluacion.recargar();
    mostrarToast('Evaluación actualizada');
  }

  async function guardarPregunta(pregunta: Pregunta | undefined, datos: DatosPregunta) {
    if (pregunta) await evaluacionesService.actualizarPregunta(pregunta.id, datos, pregunta.actualizadoEn);
    else await evaluacionesService.crearPregunta(evaluacionId, datos);
    setPanel(null);
    evaluacion.recargar();
    mostrarToast(pregunta ? 'Pregunta actualizada' : 'Pregunta agregada');
  }

  async function confirmarEliminacion() {
    if (!confirmacion) return;
    setEliminando(true);
    setErrorConfirmacion(null);
    try {
      if (confirmacion.tipo === 'evaluacion') {
        await evaluacionesService.eliminar(evaluacionId);
        mostrarToast('Evaluación eliminada');
        navegar(rutaCurso);
        return;
      }
      await evaluacionesService.eliminarPregunta(confirmacion.pregunta.id);
      setConfirmacion(null);
      mostrarToast('Pregunta eliminada');
      evaluacion.recargar();
    } catch (error) {
      setErrorConfirmacion((error as ApiError).message);
    } finally {
      setEliminando(false);
    }
  }

  const accionesPregunta = (pregunta: Pregunta): Accion[] => [
    ...(pregunta.enUso ? [] : [{ etiqueta: 'Editar pregunta', icono: Pencil, alElegir: () => setPanel({ tipo: 'pregunta', pregunta }) }]),
    pregunta.activo
      ? {
          etiqueta: 'Desactivar',
          icono: Ban,
          alElegir: () => ejecutar(() => evaluacionesService.cambiarActivoPregunta(pregunta.id, false), 'Pregunta desactivada: ya no sale en los intentos nuevos'),
        }
      : {
          etiqueta: 'Activar',
          icono: RotateCcw,
          alElegir: () => ejecutar(() => evaluacionesService.cambiarActivoPregunta(pregunta.id, true), 'Pregunta activa'),
        },
    ...(pregunta.enUso ? [] : [{ etiqueta: 'Eliminar pregunta', icono: Trash2, peligro: true, alElegir: () => setConfirmacion({ tipo: 'pregunta', pregunta }) }]),
  ];

  const error = errorDeCarga(evaluacion) ?? errorDeCarga(curso);
  if (error) {
    return (
      <div className={pagina.errorCarga}>
        <Alerta>{error.statusCode === 404 ? 'Esta evaluación no existe o no puedes verla.' : error.message}</Alerta>
        <Link to={rutaCurso}>Volver al curso</Link>
      </div>
    );
  }

  const datos = evaluacion.datos;
  const editable = curso.datos?.puedeEditar ?? false;
  //la final de un curso publicado o archivado no se elimina
  const puedeEliminar = editable && !(datos?.temaId === null && curso.datos?.estado !== 'BORRADOR');
  const botonPregunta = (
    <Button icono={Plus} onClick={() => setPanel({ tipo: 'pregunta' })}>
      Agregar pregunta
    </Button>
  );

  return (
    <>
      <nav aria-label="Ruta" className={pagina.migas}>
        <ol>
          <li>
            <Link to="/cursos">Cursos</Link>
          </li>
          <li>
            <Link to={rutaCurso}>{curso.datos?.titulo ?? '…'}</Link>
          </li>
          <li aria-current="page">{datos?.titulo ?? '…'}</li>
        </ol>
      </nav>

      {datos ? (
        <EncabezadoEvaluacion
          evaluacion={datos}
          tema={nombreDelTema(temas.datos, datos.temaId)}
          editable={editable}
          soloConsulta={!editable && curso.datos !== null}
          puedeEliminar={puedeEliminar}
          botonPregunta={botonPregunta}
          alEditarDatos={() => setPanel({ tipo: 'datos' })}
          alEliminar={() => setConfirmacion({ tipo: 'evaluacion' })}
        />
      ) : (
        <div className={styles.cargando} aria-busy="true" aria-label="Cargando evaluación">
          <Skeleton ancho={420} alto={44} />
          <Skeleton ancho={280} alto={24} />
        </div>
      )}

      {errorAccion && (
        <div className={pagina.errorCarga}>
          <Alerta>{errorAccion.message}</Alerta>
          <Button
            variante="secundario"
            icono={RotateCw}
            onClick={() => {
              setErrorAccion(null);
              evaluacion.recargar();
            }}
          >
            Recargar
          </Button>
        </div>
      )}

      {datos && (
        <PreguntasEvaluacion
          preguntas={datos.preguntas}
          cargando={evaluacion.estado === 'cargando'}
          editable={editable}
          botonPregunta={botonPregunta}
          accionesPregunta={accionesPregunta}
        />
      )}

      <PanelLateral abierto={panel?.tipo === 'datos'} titulo="Datos de la evaluación" alCerrar={() => setPanel(null)}>
        {panel?.tipo === 'datos' && datos && (
          <FormularioEvaluacion evaluacion={datos} tituloSugerido={datos.titulo} alGuardar={guardarDatos} alCancelar={() => setPanel(null)} />
        )}
      </PanelLateral>

      <PanelLateral
        abierto={panel?.tipo === 'pregunta'}
        titulo={panel?.tipo === 'pregunta' && panel.pregunta ? 'Editar pregunta' : 'Nueva pregunta'}
        descripcion={datos ? `Evaluación: ${datos.titulo}` : undefined}
        alCerrar={() => setPanel(null)}
      >
        {panel?.tipo === 'pregunta' && (
          <FormularioPregunta pregunta={panel.pregunta} alGuardar={(d) => guardarPregunta(panel.pregunta, d)} alCancelar={() => setPanel(null)} />
        )}
      </PanelLateral>

      <Dialogo
        abierto={confirmacion !== null}
        titulo={confirmacion?.tipo === 'evaluacion' ? '¿Eliminar la evaluación?' : '¿Eliminar esta pregunta?'}
        textoConfirmar={confirmacion?.tipo === 'evaluacion' ? 'Eliminar evaluación' : 'Eliminar pregunta'}
        textoCargando="Eliminando…"
        peligro
        cargando={eliminando}
        error={errorConfirmacion}
        alConfirmar={confirmarEliminacion}
        alCancelar={() => {
          setConfirmacion(null);
          setErrorConfirmacion(null);
        }}
      >
        {confirmacion?.tipo === 'evaluacion' && <p>{avisoEliminarEvaluacion(datos?.preguntas.length ?? 0)}</p>}
        {confirmacion?.tipo === 'pregunta' && <p>Se elimina con sus opciones. No se puede deshacer. Si solo quieres que deje de salir, desactívala.</p>}
      </Dialogo>
    </>
  );
}

//"Tema 2: Seguridad", o null si es la final o los temas no han llegado
function nombreDelTema(temas: { id: string; titulo: string }[] | null, temaId: string | null): string | null {
  if (!temas || !temaId) return null;
  const numero = temas.findIndex((t) => t.id === temaId) + 1;
  return numero > 0 ? `Tema ${numero}: ${temas[numero - 1].titulo}` : null;
}

function avisoEliminarEvaluacion(preguntas: number): string {
  if (preguntas === 0) return 'No se puede deshacer.';
  return `${preguntas === 1 ? 'Se elimina también su pregunta' : `Se eliminan también sus ${preguntas} preguntas`}. No se puede deshacer.`;
}

//sin datos que mostrar, el error que impidio cargarlos
function errorDeCarga(consulta: Consulta<unknown>): ApiError | null {
  return consulta.estado === 'error' && !consulta.datos ? consulta.error : null;
}

interface PreguntasEvaluacionProps {
  preguntas: Pregunta[];
  cargando: boolean;
  editable: boolean;
  botonPregunta: ReactNode;
  accionesPregunta: (pregunta: Pregunta) => Accion[];
}

function PreguntasEvaluacion({ preguntas, cargando, editable, botonPregunta, accionesPregunta }: PreguntasEvaluacionProps) {
  if (preguntas.length === 0) {
    return (
      <EstadoVacio icono={ListChecks} titulo="Esta evaluación todavía no tiene preguntas" accion={editable ? botonPregunta : undefined}>
        <p>
          {editable
            ? 'Agrega preguntas de respuesta única o de respuesta múltiple. Al empleado le salen en orden aleatorio, con sus opciones revueltas.'
            : 'Cuando se le agreguen preguntas, aparecerán aquí.'}
        </p>
      </EstadoVacio>
    );
  }
  return (
    <ol className={styles.preguntas} aria-label="Preguntas" aria-busy={cargando}>
      {preguntas.map((pregunta, i) => (
        <TarjetaPregunta key={pregunta.id} pregunta={pregunta} numero={i + 1} acciones={editable ? accionesPregunta(pregunta) : null} />
      ))}
    </ol>
  );
}
