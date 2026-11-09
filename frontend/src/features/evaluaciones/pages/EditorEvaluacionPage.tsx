import { Award, Ban, Check, CircleAlert, Layers, ListChecks, Pencil, Plus, RotateCcw, RotateCw, Settings2, Trash2 } from 'lucide-react';
import { useCallback, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Alerta } from '../../../components/ui/Alerta';
import { Button } from '../../../components/ui/Button';
import { Chip } from '../../../components/ui/Chip';
import { Dialogo } from '../../../components/ui/Dialogo';
import { EstadoVacio } from '../../../components/ui/EstadoVacio';
import { MenuAcciones, type Accion } from '../../../components/ui/MenuAcciones';
import pagina from '../../../components/ui/Pagina.module.css';
import { PanelLateral } from '../../../components/ui/PanelLateral';
import { Skeleton } from '../../../components/ui/Skeleton';
import { mostrarToast } from '../../../components/ui/toast.store';
import { useConsulta } from '../../../hooks/useConsulta';
import type { ApiError } from '../../../services/api/client';
import { contenidoService } from '../../cursos/services/contenido.service';
import { cursosService } from '../../cursos/services/cursos.service';
import { FormularioEvaluacion } from '../components/FormularioEvaluacion';
import { FormularioPregunta } from '../components/FormularioPregunta';
import { evaluacionesService } from '../services/evaluaciones.service';
import type { DatosEvaluacion, DatosPregunta, Pregunta } from '../types/evaluaciones.types';
import { faltante, resumenEvaluacion, TIPOS_PREGUNTA } from '../utils/evaluacion';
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

  const error = evaluacion.estado === 'error' && !evaluacion.datos ? evaluacion.error : curso.estado === 'error' && !curso.datos ? curso.error : null;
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
  const esFinal = datos?.temaId === null;
  const numeroTema = temas.datos && datos?.temaId ? temas.datos.findIndex((t) => t.id === datos.temaId) + 1 : 0;
  const tema = numeroTema > 0 ? temas.datos![numeroTema - 1] : null;
  //la final de un curso publicado o archivado no se elimina
  const puedeEliminar = editable && !(esFinal && curso.datos?.estado !== 'BORRADOR');
  const pendiente = datos ? faltante(datos) : null;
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

      {!datos ? (
        <div className={styles.cargando} aria-busy="true" aria-label="Cargando evaluación">
          <Skeleton ancho={420} alto={44} />
          <Skeleton ancho={280} alto={24} />
        </div>
      ) : (
        <header className={styles.encabezado}>
          <div className={styles.identidad}>
            <h1 className="titulo-pagina">{datos.titulo}</h1>
            <div className={styles.resumen}>
              {esFinal ? (
                <Chip tono="marca" icono={Award}>
                  Evaluación final
                </Chip>
              ) : (
                <Chip icono={Layers}>{tema ? `Tema ${numeroTema}: ${tema.titulo}` : 'Evaluación de tema'}</Chip>
              )}
              <span className={`${styles.dato} cifras-tabulares`}>{resumenEvaluacion(datos)}</span>
              {pendiente && (
                <Chip tono="aviso" icono={CircleAlert}>
                  {pendiente}
                </Chip>
              )}
              {!editable && curso.datos && <span className={styles.dato}>Solo consulta</span>}
            </div>
            {datos.instrucciones && <p className={styles.instrucciones}>{datos.instrucciones}</p>}
          </div>
          {editable && (
            <div className={styles.acciones}>
              <Button variante="secundario" icono={Settings2} onClick={() => setPanel({ tipo: 'datos' })}>
                Datos de la evaluación
              </Button>
              {datos.preguntas.length > 0 && botonPregunta}
              {puedeEliminar && (
                <MenuAcciones
                  etiqueta="Más acciones de la evaluación"
                  acciones={[{ etiqueta: 'Eliminar evaluación', icono: Trash2, peligro: true, alElegir: () => setConfirmacion({ tipo: 'evaluacion' }) }]}
                />
              )}
            </div>
          )}
        </header>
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

      {datos && datos.preguntas.length === 0 && (
        <EstadoVacio icono={ListChecks} titulo="Esta evaluación todavía no tiene preguntas" accion={editable ? botonPregunta : undefined}>
          <p>
            {editable
              ? 'Agrega preguntas de respuesta única o de respuesta múltiple. Al empleado le salen en orden aleatorio, con sus opciones revueltas.'
              : 'Cuando se le agreguen preguntas, aparecerán aquí.'}
          </p>
        </EstadoVacio>
      )}

      {datos && datos.preguntas.length > 0 && (
        <ol className={styles.preguntas} aria-label="Preguntas" aria-busy={evaluacion.estado === 'cargando'}>
          {datos.preguntas.map((pregunta, i) => (
            <li key={pregunta.id} className={styles.pregunta}>
              <div className={styles.cabecera}>
                <div className={`${styles.datosPregunta} ${pregunta.activo ? '' : styles.desactivada}`}>
                  <span className={`${styles.numero} cifras-tabulares`}>
                    Pregunta {i + 1} · {TIPOS_PREGUNTA[pregunta.tipo].etiqueta}
                  </span>
                  <h2 className={styles.enunciado}>{pregunta.enunciado}</h2>
                  {pregunta.enUso && <span className={styles.dato}>Ya salió en una evaluación presentada: para cambiarla, desactívala y crea una nueva.</span>}
                </div>
                {!pregunta.activo && <Chip icono={Ban}>Desactivada</Chip>}
                {editable && <MenuAcciones etiqueta={`Acciones de la pregunta ${i + 1}`} acciones={accionesPregunta(pregunta)} />}
              </div>
              <ul className={`${styles.opciones} ${pregunta.activo ? '' : styles.desactivada}`} aria-label={`Opciones de la pregunta ${i + 1}`}>
                {pregunta.opciones.map((opcion) => (
                  <li key={opcion.id} className={`${styles.opcion} ${opcion.esCorrecta ? styles.correcta : ''}`}>
                    <span className={styles.marca} aria-hidden="true">
                      {opcion.esCorrecta && <Check size={16} strokeWidth={2} />}
                    </span>
                    <span>{opcion.texto}</span>
                    {opcion.esCorrecta && <span className={styles.etiquetaCorrecta}>Correcta</span>}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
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
        {confirmacion?.tipo === 'evaluacion' && (
          <p>
            {datos && datos.preguntas.length > 0
              ? `${datos.preguntas.length === 1 ? 'Se elimina también su pregunta' : `Se eliminan también sus ${datos.preguntas.length} preguntas`}. No se puede deshacer.`
              : 'No se puede deshacer.'}
          </p>
        )}
        {confirmacion?.tipo === 'pregunta' && <p>Se elimina con sus opciones. No se puede deshacer. Si solo quieres que deje de salir, desactívala.</p>}
      </Dialogo>
    </>
  );
}
