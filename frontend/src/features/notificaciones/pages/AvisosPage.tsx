import { Award, Bell, BookOpen, CheckCheck, Clock, KeyRound, RotateCw, type LucideIcon } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Alerta } from '../../../components/ui/Alerta';
import { Button } from '../../../components/ui/Button';
import { EstadoVacio } from '../../../components/ui/EstadoVacio';
import pagina from '../../../components/ui/Pagina.module.css';
import { Paginacion } from '../../../components/ui/Paginacion';
import { Skeleton } from '../../../components/ui/Skeleton';
import { useToastStore } from '../../../components/ui/toast.store';
import { useConsulta } from '../../../hooks/useConsulta';
import type { ApiError } from '../../../services/api/client';
import { fechaHora } from '../../../utils/formato';
import { useAuthStore } from '../../auth/stores/auth.store';
import { notificacionesService } from '../services/notificaciones.service';
import { useNotificacionesStore } from '../stores/notificaciones.store';
import type { Notificacion, TipoNotificacion } from '../types/notificaciones.types';
import styles from './AvisosPage.module.css';

const ICONOS: Record<TipoNotificacion, LucideIcon> = {
  CURSO_ASIGNADO: BookOpen,
  CURSO_POR_VENCER: Clock,
  CERTIFICADO_EMITIDO: Award,
  PASSWORD_RESTABLECIDA: KeyRound,
};

//a donde lleva cada aviso; el de contrasena no lleva a ningun lado
function destino(aviso: Notificacion): { ruta: string; texto: string } | null {
  if (aviso.tipo === 'CERTIFICADO_EMITIDO') return { ruta: '/mis-certificados', texto: 'Ver mis certificados' };
  if ((aviso.tipo === 'CURSO_ASIGNADO' || aviso.tipo === 'CURSO_POR_VENCER') && aviso.cursoId) {
    return { ruta: `/mis-cursos/${aviso.cursoId}`, texto: 'Ir al curso' };
  }
  return null;
}

function leerFiltros(params: URLSearchParams) {
  return { page: Number(params.get('page')) || 1, limit: Number(params.get('limit')) || 20 };
}

// Avisos del usuario, los no leidos primero
export function AvisosPage() {
  const [params, setParams] = useSearchParams();
  const filtros = useMemo(() => leerFiltros(params), [params]);
  const consulta = useConsulta(useCallback(() => notificacionesService.listar(filtros), [filtros]));
  const datos = consulta.datos;
  const noLeidas = useNotificacionesStore((s) => s.noLeidas);
  const actualizar = useNotificacionesStore((s) => s.actualizar);
  const fijar = useNotificacionesStore((s) => s.fijar);
  const mostrarToast = useToastStore((s) => s.mostrar);
  //quien entra como el empleado solo ve: no marca nada en su nombre
  const soloLectura = useAuthStore((s) => s.usuario?.entradoPor != null);
  const navigate = useNavigate();
  const [marcandoTodos, setMarcandoTodos] = useState(false);

  //tambien cuenta los de otras paginas
  const hayNoLeidos = noLeidas > 0 || (datos?.data.some((a) => !a.leida) ?? false);

  function cambiarPagina(cambios: { page?: number; limit?: number }) {
    const siguientes = { ...filtros, page: 1, ...cambios };
    const nuevos = new URLSearchParams();
    if (siguientes.page > 1) nuevos.set('page', String(siguientes.page));
    if (siguientes.limit !== 20) nuevos.set('limit', String(siguientes.limit));
    setParams(nuevos, { replace: true });
  }

  function marcarEnPantalla(ids: string[] | 'todos') {
    if (!datos) return;
    consulta.reemplazar({ ...datos, data: datos.data.map((a) => (ids === 'todos' || ids.includes(a.id) ? { ...a, leida: true } : a)) });
  }

  async function marcar(aviso: Notificacion): Promise<boolean> {
    try {
      await notificacionesService.leer(aviso.id);
      marcarEnPantalla([aviso.id]);
      void actualizar();
      return true;
    } catch (error) {
      mostrarToast((error as ApiError).message, 'critico');
      return false;
    }
  }

  async function marcarTodos() {
    setMarcandoTodos(true);
    try {
      await notificacionesService.leerTodas();
      marcarEnPantalla('todos');
      fijar(0);
      mostrarToast('Avisos marcados como leídos');
    } catch (error) {
      mostrarToast((error as ApiError).message, 'critico');
    } finally {
      setMarcandoTodos(false);
    }
  }

  //abrir un aviso lo marca como leido; si no se pudo marcar, igual lleva a su destino
  async function abrir(aviso: Notificacion, ruta: string) {
    if (!aviso.leida && !soloLectura) await marcar(aviso);
    navigate(ruta);
  }

  return (
    <>
      <header className={pagina.encabezado}>
        <h1 className="titulo-pagina">Avisos</h1>
        {hayNoLeidos && !soloLectura && (
          <Button variante="secundario" icono={CheckCheck} cargando={marcandoTodos} textoCargando="Marcando…" onClick={marcarTodos}>
            Marcar todos como leídos
          </Button>
        )}
      </header>

      {consulta.estado === 'error' && (
        <div className={pagina.errorCarga}>
          <Alerta>{consulta.error.message}</Alerta>
          <Button variante="secundario" icono={RotateCw} onClick={consulta.recargar}>
            Reintentar
          </Button>
        </div>
      )}

      {!datos && consulta.estado === 'cargando' && (
        <div className={styles.cargando} aria-busy="true" aria-label="Cargando avisos">
          <Skeleton alto={88} />
          <Skeleton alto={88} />
          <Skeleton alto={88} />
        </div>
      )}

      {datos && datos.meta.total === 0 && (
        <EstadoVacio icono={Bell} titulo="No tienes avisos">
          <p>Aquí verás cuando recibas un curso, cuando uno esté por vencer y cuando obtengas un certificado.</p>
        </EstadoVacio>
      )}

      {datos && datos.data.length > 0 && (
        <>
          <ul className={styles.lista} aria-label="Avisos">
            {datos.data.map((aviso) => {
              const Icono = ICONOS[aviso.tipo];
              const ir = destino(aviso);
              return (
                <li key={aviso.id} className={aviso.leida ? styles.aviso : `${styles.aviso} ${styles.noLeido}`}>
                  <span className={styles.icono}>
                    <Icono size={20} strokeWidth={1.75} aria-hidden="true" />
                  </span>
                  <div className={styles.cuerpo}>
                    <h2 className={styles.titulo}>
                      {!aviso.leida && <span className={styles.punto} aria-hidden="true" />}
                      {aviso.titulo}
                      {!aviso.leida && <span className="solo-lector"> (sin leer)</span>}
                    </h2>
                    <p className={styles.mensaje}>{aviso.mensaje}</p>
                    <p className={`${styles.fecha} cifras-tabulares`}>{fechaHora(aviso.creadoEn)}</p>
                  </div>
                  <div className={styles.acciones}>
                    {ir && (
                      <Link
                        to={ir.ruta}
                        className={styles.enlace}
                        onClick={(evento) => {
                          evento.preventDefault();
                          void abrir(aviso, ir.ruta);
                        }}
                      >
                        {ir.texto}
                      </Link>
                    )}
                    {!aviso.leida && !soloLectura && (
                      <Button variante="texto" tamano="compacto" onClick={() => void marcar(aviso)} aria-label={`Marcar como leído: ${aviso.titulo}`}>
                        Marcar como leído
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          <Paginacion
            meta={datos.meta}
            nombre="avisos"
            alCambiarPagina={(page) => cambiarPagina({ page })}
            alCambiarLimite={(limit) => cambiarPagina({ limit })}
          />
        </>
      )}
    </>
  );
}
