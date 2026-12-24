import { Bell, CheckCheck, RotateCw, X } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { Alerta } from '../../../components/ui/Alerta';
import { Button } from '../../../components/ui/Button';
import { EncabezadoPagina } from '../../../components/ui/EncabezadoPagina';
import { EstadoVacio } from '../../../components/ui/EstadoVacio';
import pagina from '../../../components/ui/Pagina.module.css';
import { Paginacion } from '../../../components/ui/Paginacion';
import { Skeleton } from '../../../components/ui/Skeleton';
import { useToastStore } from '../../../components/ui/toast.store';
import { useConsulta } from '../../../hooks/useConsulta';
import type { ApiError } from '../../../services/api/client';
import { useAuthStore } from '../../auth/stores/auth.store';
import { notificacionesService } from '../services/notificaciones.service';
import { useNotificacionesStore } from '../stores/notificaciones.store';
import { FilaAviso } from '../components/FilaAviso';
import { useSalirDeAvisos } from '../hooks/useSalirDeAvisos';
import type { Notificacion } from '../types/notificaciones.types';
import styles from './AvisosPage.module.css';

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
  const salir = useSalirDeAvisos();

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
      <EncabezadoPagina
        titulo="Avisos"
        descripcion="Cursos que recibes, los que están por vencer y los certificados que obtienes."
        acciones={
          <>
            {hayNoLeidos && !soloLectura && (
              <Button variante="secundario" icono={CheckCheck} cargando={marcandoTodos} textoCargando="Marcando…" onClick={marcarTodos}>
                Marcar todos como leídos
              </Button>
            )}
            <button type="button" className={styles.cerrar} aria-label="Cerrar avisos" onClick={salir}>
              <X size={20} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </>
        }
      />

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
            {datos.data.map((aviso) => (
              <FilaAviso key={aviso.id} aviso={aviso} soloLectura={soloLectura} alAbrir={(a, ruta) => void abrir(a, ruta)} alMarcar={(a) => void marcar(a)} />
            ))}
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
