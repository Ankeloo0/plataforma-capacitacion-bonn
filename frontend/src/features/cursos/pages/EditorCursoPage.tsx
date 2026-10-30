import { Archive, Clock, ExternalLink, Eye, EyeOff, Layers, ListTree, Pencil, Plus, RotateCcw, RotateCw, Send, Settings2, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Alerta } from '../../../components/ui/Alerta';
import { Button } from '../../../components/ui/Button';
import { Chip } from '../../../components/ui/Chip';
import { Dialogo } from '../../../components/ui/Dialogo';
import { EstadoVacio } from '../../../components/ui/EstadoVacio';
import { MenuAcciones, type Accion } from '../../../components/ui/MenuAcciones';
import pagina from '../../../components/ui/Pagina.module.css';
import { PanelLateral } from '../../../components/ui/PanelLateral';
import { Pestanas } from '../../../components/ui/Pestanas';
import { Skeleton } from '../../../components/ui/Skeleton';
import { mostrarToast } from '../../../components/ui/toast.store';
import { useConsulta } from '../../../hooks/useConsulta';
import type { ApiError } from '../../../services/api/client';
import { puede } from '../../../utils/permisos';
import { useAuthStore } from '../../auth/stores/auth.store';
import { EvaluacionFinal } from '../../evaluaciones/components/EvaluacionFinal';
import { FormularioEvaluacion } from '../../evaluaciones/components/FormularioEvaluacion';
import { evaluacionesService } from '../../evaluaciones/services/evaluaciones.service';
import type { DatosEvaluacion } from '../../evaluaciones/types/evaluaciones.types';
import { AsignadosCurso } from '../components/AsignadosCurso';
import { DestinosCurso } from '../components/DestinosCurso';
import { FormularioCurso, type CambiosCurso } from '../components/FormularioCurso';
import { FormularioMaterial } from '../components/FormularioMaterial';
import { FormularioTema } from '../components/FormularioTema';
import { PlanDeEstudios } from '../components/PlanDeEstudios';
import { contenidoService } from '../services/contenido.service';
import { cursosService } from '../services/cursos.service';
import { destinosService } from '../services/destinos.service';
import type { DatosMaterial, DatosTema, Material, Tema, TipoMaterial } from '../types/contenido.types';
import { conEmpleadosNuevos, duracion, ESTADO_CURSO, guardarPortada } from '../utils/curso';
import styles from './EditorCursoPage.module.css';

type Panel =
  | { tipo: 'curso' }
  | { tipo: 'tema'; tema?: Tema }
  | { tipo: 'material'; tema: Tema; material?: Material }
  // sin tema, la evaluacion final
  | { tipo: 'evaluacion'; tema?: Tema }
  | null;

type Pestana = 'plan' | 'destinos' | 'asignados';

const PESTANAS: { valor: Pestana; etiqueta: string }[] = [
  { valor: 'plan', etiqueta: 'Plan de estudios' },
  { valor: 'destinos', etiqueta: 'Destinos' },
  { valor: 'asignados', etiqueta: 'A quién llega' },
];

// Un video de 500 MB tarda minutos en comprimirse; revisar cada 5 s basta en la red local
const SEGUNDOS_ENTRE_REVISIONES = 5;

type Confirmacion =
  | { tipo: 'tema'; tema: Tema }
  | { tipo: 'material'; material: Material }
  | { tipo: 'archivar' }
  | { tipo: 'eliminarCurso' }
  | null;

// Editor de contenido del curso (brief en .impeccable/surfaces). Cada cambio se guarda
// al momento y recalcula la duracion del curso, asi que despues de cada uno se vuelven a pedir los datos.
export function EditorCursoPage() {
  const { id = '' } = useParams();
  const curso = useConsulta(useCallback(() => cursosService.obtener(id), [id]));
  const temas = useConsulta(useCallback(() => contenidoService.listarTemas(id), [id]));
  const evaluaciones = useConsulta(useCallback(() => evaluacionesService.listar(id), [id]));
  const usuario = useAuthStore((s) => s.usuario);
  // Destinos y "a quien llega" solo con "Asignar cursos"
  const puedeAsignar = puede(usuario, 'CURSOS_ASIGNAR');
  const destinos = useConsulta(useCallback(() => (puedeAsignar ? destinosService.listar(id) : Promise.resolve([])), [id, puedeAsignar]));
  const [pestana, setPestana] = useState<Pestana>('plan');

  const [panel, setPanel] = useState<Panel>(null);
  const [confirmacion, setConfirmacion] = useState<Confirmacion>(null);
  const [eliminando, setEliminando] = useState(false);
  const [errorConfirmacion, setErrorConfirmacion] = useState<string | null>(null);
  const [errorAccion, setErrorAccion] = useState<ApiError | null>(null);
  // Con una subida en curso, cerrar el panel pide confirmar
  const [subiendo, setSubiendo] = useState(false);
  const [confirmarCierre, setConfirmarCierre] = useState(false);
  const [publicando, setPublicando] = useState(false);
  const navegar = useNavigate();

  //borrar un tema borra tambien su evaluacion
  const recargarTodo = () => {
    curso.recargar();
    temas.recargar();
    evaluaciones.recargar();
  };

  // Mientras FFmpeg comprime un video se vuelve a pedir el plan, para quitar "Procesando" al terminar
  const hayVideoProcesando = temas.datos?.some((t) => t.materiales.some((m) => m.archivo?.estado === 'PROCESANDO')) ?? false;
  const recargarTemas = temas.recargar;
  useEffect(() => {
    if (!hayVideoProcesando) return;
    const intervalo = setInterval(recargarTemas, SEGUNDOS_ENTRE_REVISIONES * 1000);
    return () => clearInterval(intervalo);
  }, [hayVideoProcesando, recargarTemas]);

  const cerrarPanel = () => {
    setPanel(null);
    setSubiendo(false);
    setConfirmarCierre(false);
  };
  const pedirCierre = () => (subiendo ? setConfirmarCierre(true) : cerrarPanel());

  // Acciones del menu: un error se muestra arriba del plan, con la opcion de recargar
  //la accion puede devolver un mensaje mas preciso que el de siempre
  async function ejecutar(accion: () => Promise<string | void>, mensaje: string) {
    setErrorAccion(null);
    try {
      mostrarToast((await accion()) || mensaje);
    } catch (error) {
      setErrorAccion(error as ApiError);
    }
    recargarTodo();
  }

  async function reordenarTemas(ids: string[]) {
    const anteriores = temas.datos!;
    // Se ve el orden nuevo al soltar; si la API falla, vuelve al anterior
    temas.reemplazar(ids.map((temaId) => anteriores.find((t) => t.id === temaId)!));
    setErrorAccion(null);
    try {
      await contenidoService.reordenarTemas(id, ids);
      curso.recargar();
    } catch (error) {
      temas.reemplazar(anteriores);
      setErrorAccion(error as ApiError);
    }
  }

  async function reordenarMateriales(temaId: string, ids: string[]) {
    const anteriores = temas.datos!;
    temas.reemplazar(
      anteriores.map((t) => (t.id === temaId ? { ...t, materiales: ids.map((mId) => t.materiales.find((m) => m.id === mId)!) } : t)),
    );
    setErrorAccion(null);
    try {
      await contenidoService.reordenarMateriales(temaId, ids);
      curso.recargar();
    } catch (error) {
      temas.reemplazar(anteriores);
      setErrorAccion(error as ApiError);
    }
  }

  async function guardarCurso({ datos, portada }: CambiosCurso) {
    await cursosService.actualizar(id, datos, curso.datos!.actualizadoEn);
    await guardarPortada(id, portada);
    cerrarPanel();
    curso.recargar();
    mostrarToast('Curso actualizado');
  }

  async function guardarTema(tema: Tema | undefined, datos: DatosTema) {
    if (tema) await contenidoService.actualizarTema(tema.id, datos, tema.actualizadoEn);
    else await contenidoService.crearTema(id, datos);
    cerrarPanel();
    recargarTodo();
    mostrarToast(tema ? 'Tema actualizado' : 'Tema agregado');
  }

  async function guardarMaterial(tema: Tema, material: Material | undefined, tipo: TipoMaterial, datos: DatosMaterial) {
    if (material) await contenidoService.actualizarMaterial(material.id, datos, material.actualizadoEn);
    else await contenidoService.crearMaterial(tema.id, tipo, datos);
    cerrarPanel();
    recargarTodo();
    mostrarToast(material ? 'Material actualizado' : 'Material agregado');
  }

  // La evaluacion nace sin preguntas: se abre su editor para agregarlas
  async function crearEvaluacion(tema: Tema | undefined, datos: DatosEvaluacion) {
    const nueva = tema ? await evaluacionesService.crearDeTema(tema.id, datos) : await evaluacionesService.crearFinal(id, datos);
    cerrarPanel();
    mostrarToast('Evaluación creada: agrega sus preguntas');
    navegar(`/cursos/${id}/evaluaciones/${nueva.id}`);
  }

  async function publicar() {
    setPublicando(true);
    await ejecutar(async () => conEmpleadosNuevos('Curso publicado', (await cursosService.publicar(id)).empleadosNuevos), 'Curso publicado');
    setPublicando(false);
  }

  async function confirmarEliminacion() {
    if (!confirmacion) return;
    setEliminando(true);
    setErrorConfirmacion(null);
    try {
      if (confirmacion.tipo === 'eliminarCurso') {
        await cursosService.eliminar(id);
        mostrarToast('Borrador eliminado');
        navegar('/cursos');
        return;
      }
      if (confirmacion.tipo === 'archivar') await cursosService.archivar(id);
      else if (confirmacion.tipo === 'tema') await contenidoService.eliminarTema(confirmacion.tema.id);
      else await contenidoService.eliminarMaterial(confirmacion.material.id);
      setConfirmacion(null);
      mostrarToast(TOAST_CONFIRMACION[confirmacion.tipo]);
      recargarTodo();
    } catch (error) {
      setErrorConfirmacion((error as ApiError).message);
    } finally {
      setEliminando(false);
    }
  }

  const accionesTema = (tema: Tema): Accion[] => [
    { etiqueta: 'Editar tema', icono: Pencil, alElegir: () => setPanel({ tipo: 'tema', tema }) },
    tema.activo
      ? {
          etiqueta: 'Ocultar',
          icono: EyeOff,
          alElegir: () => ejecutar(() => contenidoService.cambiarVisibilidadTema(tema.id, false), 'Tema oculto: ya no cuenta en la duración'),
        }
      : { etiqueta: 'Mostrar', icono: Eye, alElegir: () => ejecutar(() => contenidoService.cambiarVisibilidadTema(tema.id, true), 'Tema visible') },
    { etiqueta: 'Eliminar tema', icono: Trash2, peligro: true, alElegir: () => setConfirmacion({ tipo: 'tema', tema }) },
  ];

  const abrirMaterial = (material: Material): Accion[] => {
    const url = material.archivo?.url ?? material.urlExterna;
    return url ? [{ etiqueta: 'Abrir', icono: ExternalLink, alElegir: () => window.open(url, '_blank', 'noopener') }] : [];
  };

  const accionesMaterial = (material: Material): Accion[] => {
    if (!curso.datos?.puedeEditar) return abrirMaterial(material);
    const tema = temas.datos!.find((t) => t.id === material.temaId)!;
    return [
      ...abrirMaterial(material),
      { etiqueta: 'Editar material', icono: Pencil, alElegir: () => setPanel({ tipo: 'material', tema, material }) },
      material.activo
        ? {
            etiqueta: 'Ocultar',
            icono: EyeOff,
            alElegir: () =>
              ejecutar(() => contenidoService.cambiarVisibilidadMaterial(material.id, false), 'Material oculto: ya no cuenta en la duración'),
          }
        : {
            etiqueta: 'Mostrar',
            icono: Eye,
            alElegir: () => ejecutar(() => contenidoService.cambiarVisibilidadMaterial(material.id, true), 'Material visible'),
          },
      { etiqueta: 'Eliminar material', icono: Trash2, peligro: true, alElegir: () => setConfirmacion({ tipo: 'material', material }) },
    ];
  };

  const accionesCurso = (): Accion[] => {
    if (!curso.datos) return [];
    const { estado, puedeArchivar, puedePublicar, puedeEliminar } = curso.datos;
    const acciones: Accion[] = [];
    if (estado === 'PUBLICADO' && puedeArchivar) {
      acciones.push({ etiqueta: 'Archivar curso', icono: Archive, alElegir: () => setConfirmacion({ tipo: 'archivar' }) });
    }
    if (estado === 'ARCHIVADO' && puedePublicar) {
      acciones.push({
        etiqueta: 'Reactivar curso',
        icono: RotateCcw,
        alElegir: () =>
          ejecutar(async () => conEmpleadosNuevos('Curso reactivado', (await cursosService.reactivar(id)).empleadosNuevos), 'Curso reactivado'),
      });
    }
    if (estado === 'BORRADOR' && puedeEliminar) {
      acciones.push({ etiqueta: 'Eliminar borrador', icono: Trash2, peligro: true, alElegir: () => setConfirmacion({ tipo: 'eliminarCurso' }) });
    }
    return acciones;
  };

  if (curso.estado === 'error' && !curso.datos) {
    return (
      <div className={pagina.errorCarga}>
        <Alerta>{curso.error.statusCode === 404 ? 'Este curso no existe o no puedes verlo.' : curso.error.message}</Alerta>
        <Link to="/cursos">Volver a cursos</Link>
      </div>
    );
  }

  const datos = curso.datos;
  const lista = temas.datos;
  const editable = datos?.puedeEditar ?? false;
  const estado = datos ? ESTADO_CURSO[datos.estado] : null;
  const botonTema = (
    <Button icono={Plus} onClick={() => setPanel({ tipo: 'tema' })}>
      Agregar tema
    </Button>
  );

  return (
    <>
      <nav aria-label="Ruta" className={pagina.migas}>
        <ol>
          <li>
            <Link to="/cursos">Cursos</Link>
          </li>
          <li aria-current="page">{datos?.titulo ?? '…'}</li>
        </ol>
      </nav>

      {!datos || !estado ? (
        <div className={styles.cargando} aria-busy="true" aria-label="Cargando curso">
          <Skeleton ancho={420} alto={44} />
          <Skeleton ancho={280} alto={24} />
        </div>
      ) : (
        <header className={styles.encabezado}>
          <div className={styles.identidad}>
            <h1 className="titulo-pagina">{datos.titulo}</h1>
            <div className={styles.resumen}>
              <Chip tono={estado.tono} icono={estado.icono}>
                {estado.etiqueta}
              </Chip>
              <span className={styles.dato}>
                <Clock size={16} strokeWidth={1.75} aria-hidden="true" />
                <span className="cifras-tabulares">{datos.duracionHoras > 0 ? duracion(datos.duracionHoras) : 'Sin duración'}</span>
              </span>
              {lista && (
                <span className={styles.dato}>
                  <Layers size={16} strokeWidth={1.75} aria-hidden="true" />
                  <span className="cifras-tabulares">{lista.length === 1 ? '1 tema' : `${lista.length} temas`}</span>
                </span>
              )}
              {!editable && <span className={styles.dato}>Solo consulta</span>}
            </div>
          </div>
          <div className={styles.acciones}>
            <Button variante="secundario" icono={Eye} onClick={() => navegar(`/cursos/${id}/vista-previa`)}>
              Vista previa
            </Button>
            {editable && (
              <Button variante="secundario" icono={Settings2} onClick={() => setPanel({ tipo: 'curso' })}>
                Datos del curso
              </Button>
            )}
            {datos.estado === 'BORRADOR' && datos.puedePublicar && (
              <Button icono={Send} cargando={publicando} textoCargando="Publicando…" onClick={publicar}>
                Publicar
              </Button>
            )}
            {accionesCurso().length > 0 && <MenuAcciones etiqueta="Más acciones del curso" acciones={accionesCurso()} />}
          </div>
        </header>
      )}

      {errorAccion && (
        <div className={pagina.errorCarga}>
          <Alerta>{errorAccion.message}</Alerta>
          <Button variante="secundario" icono={RotateCw} onClick={() => { setErrorAccion(null); recargarTodo(); }}>
            Recargar
          </Button>
        </div>
      )}

      {puedeAsignar && datos && (
        <Pestanas etiqueta="Secciones del curso" opciones={PESTANAS} valor={pestana} alCambiar={setPestana} idPanel="seccion-curso" className={styles.pestanas} />
      )}

      {pestana === 'destinos' && datos && (
        <div role="tabpanel" id="seccion-curso" aria-labelledby="seccion-curso-destinos">
          <DestinosCurso curso={datos} destinos={destinos} esSuperusuario={usuario?.rol === 'SUPERUSUARIO'} alCambiar={destinos.recargar} />
        </div>
      )}

      {pestana === 'asignados' && datos && (
        <div role="tabpanel" id="seccion-curso" aria-labelledby="seccion-curso-asignados">
          <AsignadosCurso curso={datos} destinos={destinos.datos ?? []} esSuperusuario={usuario?.rol === 'SUPERUSUARIO'} />
        </div>
      )}

      {pestana === 'plan' && temas.estado === 'error' && !lista && (
        <div className={pagina.errorCarga}>
          <Alerta>{temas.error.message}</Alerta>
          <Button variante="secundario" icono={RotateCw} onClick={temas.recargar}>
            Reintentar
          </Button>
        </div>
      )}

      {pestana === 'plan' && !lista && temas.estado === 'cargando' && (
        <div className={styles.cargandoPlan} aria-busy="true" aria-label="Cargando temas">
          {[1, 2].map((n) => (
            <Skeleton key={n} alto={180} />
          ))}
        </div>
      )}

      {pestana === 'plan' && lista && lista.length === 0 && (
        <EstadoVacio icono={ListTree} titulo="Este curso todavía no tiene temas" accion={editable ? botonTema : undefined}>
          <p>
            {editable
              ? 'Organiza el curso en temas y agrega a cada uno sus videos, PDF, imágenes, documentos o enlaces. La duración se calcula sola con los videos.'
              : 'Cuando se le agreguen temas, aparecerán aquí.'}
          </p>
        </EstadoVacio>
      )}

      {pestana === 'plan' && lista && lista.length > 0 && (
        <section className={styles.plan} aria-label="Plan de estudios" aria-busy={temas.estado === 'cargando'}>
          <PlanDeEstudios
            temas={lista}
            editable={editable}
            accionesTema={accionesTema}
            accionesMaterial={accionesMaterial}
            alAgregarMaterial={(tema) => setPanel({ tipo: 'material', tema })}
            evaluaciones={evaluaciones.datos ?? []}
            alAgregarEvaluacion={(tema) => setPanel({ tipo: 'evaluacion', tema })}
            alReordenarTemas={reordenarTemas}
            alReordenarMateriales={reordenarMateriales}
          />
          {editable && <div className={styles.agregarTema}>{botonTema}</div>}
          {evaluaciones.datos && (
            <EvaluacionFinal
              evaluacion={evaluaciones.datos.find((e) => e.temaId === null)}
              editable={editable}
              alCrear={() => setPanel({ tipo: 'evaluacion' })}
            />
          )}
        </section>
      )}

      <PanelLateral abierto={panel?.tipo === 'curso'} titulo="Datos del curso" alCerrar={cerrarPanel}>
        {panel?.tipo === 'curso' && datos && <FormularioCurso curso={datos} alGuardar={guardarCurso} alCancelar={cerrarPanel} />}
      </PanelLateral>

      <PanelLateral
        abierto={panel?.tipo === 'tema'}
        titulo={panel?.tipo === 'tema' && panel.tema ? 'Editar tema' : 'Nuevo tema'}
        descripcion={panel?.tipo === 'tema' && !panel.tema ? 'Se agrega al final del curso; después puedes moverlo.' : undefined}
        alCerrar={cerrarPanel}
      >
        {panel?.tipo === 'tema' && (
          <FormularioTema tema={panel.tema} alGuardar={(d) => guardarTema(panel.tema, d)} alCancelar={cerrarPanel} />
        )}
      </PanelLateral>

      <PanelLateral
        abierto={panel?.tipo === 'material'}
        titulo={panel?.tipo === 'material' && panel.material ? 'Editar material' : 'Nuevo material'}
        descripcion={panel?.tipo === 'material' ? `Tema: ${panel.tema.titulo}` : undefined}
        alCerrar={pedirCierre}
      >
        {panel?.tipo === 'material' && (
          <FormularioMaterial
            material={panel.material}
            alGuardar={(tipo, d) => guardarMaterial(panel.tema, panel.material, tipo, d)}
            alCancelar={pedirCierre}
            alCambiarSubiendo={setSubiendo}
          />
        )}
      </PanelLateral>

      <PanelLateral
        abierto={panel?.tipo === 'evaluacion'}
        titulo={panel?.tipo === 'evaluacion' && panel.tema ? 'Nueva evaluación del tema' : 'Nueva evaluación final'}
        descripcion={
          panel?.tipo === 'evaluacion'
            ? panel.tema
              ? `Tema: ${panel.tema.titulo}. Opcional: si existe, el empleado debe aprobarla para pasar al siguiente tema.`
              : 'Obligatoria para publicar el curso.'
            : undefined
        }
        alCerrar={cerrarPanel}
      >
        {panel?.tipo === 'evaluacion' && (
          <FormularioEvaluacion
            tituloSugerido={panel.tema ? `Evaluación: ${panel.tema.titulo}`.slice(0, 150) : 'Evaluación final'}
            alGuardar={(d) => crearEvaluacion(panel.tema, d)}
            alCancelar={cerrarPanel}
          />
        )}
      </PanelLateral>

      <Dialogo
        abierto={confirmarCierre}
        titulo="¿Cancelar la subida?"
        textoConfirmar="Cancelar subida"
        textoCancelar="Seguir subiendo"
        peligro
        alConfirmar={cerrarPanel}
        alCancelar={() => setConfirmarCierre(false)}
      >
        <p>El archivo dejará de subirse y el material no se guardará.</p>
      </Dialogo>

      <Dialogo
        abierto={confirmacion !== null}
        titulo={tituloConfirmacion(confirmacion)}
        textoConfirmar={confirmacion ? BOTON_CONFIRMACION[confirmacion.tipo] : ''}
        textoCargando={confirmacion?.tipo === 'archivar' ? 'Archivando…' : 'Eliminando…'}
        peligro
        cargando={eliminando}
        error={errorConfirmacion}
        alConfirmar={confirmarEliminacion}
        alCancelar={() => {
          setConfirmacion(null);
          setErrorConfirmacion(null);
        }}
      >
        {confirmacion?.tipo === 'archivar' && (
          <p>Deja de estar pendiente para los empleados; quien lo completó conserva su certificado. Puedes reactivarlo después.</p>
        )}
        {confirmacion?.tipo === 'eliminarCurso' && <p>Se eliminan sus temas, materiales y archivos. No se puede deshacer.</p>}
        {confirmacion?.tipo === 'tema' && <p>{avisoEliminarTema(confirmacion.tema, evaluaciones.datos ?? [])}</p>}
        {confirmacion?.tipo === 'material' && (
          <p>Se elimina "{confirmacion.material.titulo}" con su archivo. No se puede deshacer. Si solo quieres que deje de verse, ocúltalo.</p>
        )}
      </Dialogo>
    </>
  );
}

type TipoConfirmacion = NonNullable<Confirmacion>['tipo'];

const BOTON_CONFIRMACION: Record<TipoConfirmacion, string> = {
  tema: 'Eliminar tema',
  material: 'Eliminar material',
  archivar: 'Archivar curso',
  eliminarCurso: 'Eliminar borrador',
};

const TOAST_CONFIRMACION: Record<TipoConfirmacion, string> = {
  tema: 'Tema eliminado',
  material: 'Material eliminado',
  archivar: 'Curso archivado',
  eliminarCurso: 'Borrador eliminado',
};

//lo que se va con el tema: sus materiales con sus archivos y su evaluacion
function avisoEliminarTema(tema: Tema, evaluaciones: { temaId: string | null }[]): string {
  const total = tema.materiales.length;
  const partes = total === 0 ? [] : [total === 1 ? 'su material con su archivo' : `sus ${total} materiales con sus archivos`];
  if (evaluaciones.some((e) => e.temaId === tema.id)) partes.push('su evaluación');
  return partes.length === 0 ? 'No se puede deshacer.' : `Se eliminan también ${partes.join(' y ')}. No se puede deshacer.`;
}

function tituloConfirmacion(confirmacion: Confirmacion): string {
  if (confirmacion?.tipo === 'tema') return `¿Eliminar el tema "${confirmacion.tema.titulo}"?`;
  if (confirmacion?.tipo === 'archivar') return '¿Archivar el curso?';
  if (confirmacion?.tipo === 'eliminarCurso') return '¿Eliminar el borrador?';
  return '¿Eliminar este material?';
}
