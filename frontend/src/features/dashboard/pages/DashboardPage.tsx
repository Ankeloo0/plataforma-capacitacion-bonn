import { RotateCw } from 'lucide-react';
import { useCallback, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { Alerta } from '../../../components/ui/Alerta';
import pagina from '../../../components/ui/Pagina.module.css';
import { Button } from '../../../components/ui/Button';
import { Skeleton } from '../../../components/ui/Skeleton';
import { useConsulta } from '../../../hooks/useConsulta';
import { useAuthStore } from '../../auth/stores/auth.store';
import { useSeleccionStore } from '../../selector-sucursales/stores/seleccion.store';
import { filtroDeSeleccion } from '../../selector-sucursales/utils/seleccion';
import { FiltroPeriodo } from '../components/FiltroPeriodo';
import { FiltrosDashboard } from '../components/FiltrosDashboard';
import { PanelesHoy } from '../components/PanelesHoy';
import { PanelesPeriodo } from '../components/PanelesPeriodo';
import { SeccionDashboard } from '../components/SeccionDashboard';
import { dashboardService, type ConsultaDashboard } from '../services/dashboard.service';
import type { Atajo, FiltrosDashboard as Filtros } from '../types/dashboard.types';
import { plural } from '../utils/cifras';
import { ATAJOS, hoy, periodoDeAtajo, textoPeriodo } from '../utils/periodo';
import styles from './DashboardPage.module.css';

function leerFiltros(params: URLSearchParams): Filtros {
  const atajo = params.get('periodo');
  return {
    atajo: ATAJOS.some((a) => a.valor === atajo) ? (atajo as Atajo) : 'mes',
    desde: params.get('desde') ?? '',
    hasta: params.get('hasta') ?? '',
    areaId: params.get('areaId') ?? '',
    puestoId: params.get('puestoId') ?? '',
    cursoId: params.get('cursoId') ?? '',
  };
}

// Dashboard del superusuario y del administrador con "Ver reportes".
// Los filtros viven en la URL; empresa, marca y sucursal, en la barra superior
export function DashboardPage() {
  const usuario = useAuthStore((s) => s.usuario);
  const seleccion = useSeleccionStore((s) => s.seleccion);
  const [params, setParams] = useSearchParams();
  const filtros = useMemo(() => leerFiltros(params), [params]);
  const sucursales = useMemo(() => filtroDeSeleccion(seleccion), [seleccion]);
  const periodo = useMemo(() => periodoDeAtajo(filtros.atajo, hoy(), filtros), [filtros]);

  const consulta: ConsultaDashboard = useMemo(
    () => ({ ...sucursales, periodo, areaId: filtros.areaId, puestoId: filtros.puestoId, cursoId: filtros.cursoId }),
    [sucursales, periodo, filtros.areaId, filtros.puestoId, filtros.cursoId],
  );
  const datos = useConsulta(
    useCallback(
      () =>
        Promise.all([
          dashboardService.resumen(consulta),
          dashboardService.areas(consulta),
          dashboardService.tendencias(consulta),
          dashboardService.tiempos(consulta),
        ]).then(([resumen, areas, meses, tiempos]) => ({ resumen, areas, meses, tiempos })),
      [consulta],
    ),
  );
  const opciones = useConsulta(
    useCallback(
      () => dashboardService.opciones(sucursales, { areaId: filtros.areaId, puestoId: filtros.puestoId }),
      [sucursales, filtros.areaId, filtros.puestoId],
    ),
  );

  const cambiarFiltros = useCallback(
    (cambios: Partial<Filtros>) => {
      const siguientes = { ...filtros, ...cambios };
      const nuevos = new URLSearchParams();
      if (siguientes.atajo !== 'mes') nuevos.set('periodo', siguientes.atajo);
      if (siguientes.atajo === 'rango') {
        if (siguientes.desde) nuevos.set('desde', siguientes.desde);
        if (siguientes.hasta) nuevos.set('hasta', siguientes.hasta);
      }
      if (siguientes.areaId) nuevos.set('areaId', siguientes.areaId);
      if (siguientes.puestoId) nuevos.set('puestoId', siguientes.puestoId);
      if (siguientes.cursoId) nuevos.set('cursoId', siguientes.cursoId);
      setParams(nuevos, { replace: true });
    },
    [filtros, setParams],
  );

  //si el curso elegido ya no corresponde al area o al puesto, se quita para no filtrar con algo que no se ve
  const cursoFuera =
    opciones.estado === 'listo' && filtros.cursoId !== '' && !opciones.datos.cursos.some((c) => c.id === filtros.cursoId);
  useEffect(() => {
    if (cursoFuera) cambiarFiltros({ cursoId: '' });
  }, [cursoFuera, cambiarFiltros]);

  const de = nombreDelAlcance(seleccion, usuario?.rol === 'SUPERUSUARIO');
  const contenido = datos.datos;

  return (
    <>
      <header className={styles.encabezado}>
        <span className="etiqueta-seccion">Panel de capacitación</span>
        <h1 className="titulo-pagina">
          Hola, <em>{usuario?.nombres}</em>
        </h1>
        <div className={styles.alcance}>
          <span className={styles.de}>{de}</span>
          {contenido && (
            <ul className={styles.contexto} aria-label="Contexto">
              <li>{plural(contenido.resumen.contexto.empleadosActivos, 'empleado activo', 'empleados activos')}</li>
              <li>{plural(contenido.resumen.contexto.cursosConAsignaciones, 'curso asignado', 'cursos asignados')}</li>
              <li>{plural(contenido.resumen.contexto.areasConEmpleados, 'área', 'áreas')}</li>
            </ul>
          )}
        </div>
      </header>

      <FiltrosDashboard filtros={filtros} opciones={opciones.datos} alCambiar={cambiarFiltros} />

      {datos.estado === 'error' && (
        <div className={pagina.errorCarga}>
          <Alerta>{datos.error.message}</Alerta>
          <Button variante="secundario" icono={RotateCw} onClick={datos.recargar}>
            Reintentar
          </Button>
        </div>
      )}

      {!contenido && datos.estado === 'cargando' && (
        <div className={styles.cargando} aria-busy="true" aria-label="Cargando indicadores">
          <Skeleton alto={120} />
          <div className={styles.rejilla}>
            <Skeleton alto={280} />
            <Skeleton alto={280} />
          </div>
        </div>
      )}

      {contenido && (
        <div className={styles.cuerpo} aria-busy={datos.estado === 'cargando'}>
          <SeccionDashboard
            etiqueta="A la fecha de hoy"
            titulo="Estado de la capacitación"
            descripcion="Cómo están hoy las asignaciones. No cambia con el periodo."
          >
            <PanelesHoy resumen={contenido.resumen} areas={contenido.areas} />
          </SeccionDashboard>

          <SeccionDashboard
            etiqueta="Por periodo"
            titulo="Actividad del periodo"
            descripcion={`${textoPeriodo(contenido.resumen.periodo)}, comparado con ${textoPeriodo(contenido.resumen.periodoAnterior)}.`}
            accion={<FiltroPeriodo filtros={filtros} alCambiar={cambiarFiltros} />}
          >
            <PanelesPeriodo resumen={contenido.resumen} areas={contenido.areas} meses={contenido.meses} tiempos={contenido.tiempos} periodo={periodo} />
          </SeccionDashboard>
        </div>
      )}
    </>
  );
}

//lo elegido en la barra superior; "todas" depende de quien mira
function nombreDelAlcance(seleccion: { tipo: string; nombre?: string }, esSuperusuario: boolean): string {
  if (seleccion.tipo !== 'TODAS') return seleccion.nombre ?? '';
  return esSuperusuario ? 'Toda la plataforma' : 'Todas mis sucursales';
}
