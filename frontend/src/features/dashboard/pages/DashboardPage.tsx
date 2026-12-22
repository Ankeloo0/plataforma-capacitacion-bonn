import { Download, RotateCw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Alerta } from '../../../components/ui/Alerta';
import pagina from '../../../components/ui/Pagina.module.css';
import { Button } from '../../../components/ui/Button';
import { Skeleton } from '../../../components/ui/Skeleton';
import { mostrarToast } from '../../../components/ui/toast.store';
import { useConsulta } from '../../../hooks/useConsulta';
import type { ApiError } from '../../../services/api/client';
import { useAuthStore } from '../../auth/stores/auth.store';
import { reportesService } from '../../reportes/services/reportes.service';
import { useSeleccionStore } from '../../selector-sucursales/stores/seleccion.store';
import { filtroDeSeleccion } from '../../selector-sucursales/utils/seleccion';
import { FiltrosDashboard } from '../components/FiltrosDashboard';
import { SeccionesDashboard } from '../components/SeccionesDashboard';
import { useNavegacionDesglose } from '../hooks/useNavegacionDesglose';
import { dashboardService, type ConsultaDashboard } from '../services/dashboard.service';
import type { Atajo, FiltrosDashboard as Filtros, SeccionDashboard } from '../types/dashboard.types';
import { plural } from '../utils/cifras';
import { ATAJOS, hoy, periodoDeAtajo } from '../utils/periodo';
import styles from './DashboardPage.module.css';

const SECCIONES: SeccionDashboard[] = ['cumplimiento', 'actividad', 'cursos', 'comparativo'];

function leerFiltros(params: URLSearchParams): Filtros {
  const atajo = params.get('periodo');
  const seccion = params.get('seccion');
  return {
    seccion: SECCIONES.includes(seccion as SeccionDashboard) ? (seccion as SeccionDashboard) : 'cumplimiento',
    por: params.get('por') === 'marca' ? 'marca' : 'empresa',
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
          dashboardService.tendencias(consulta),
          dashboardService.tiempos(consulta),
        ]).then(([resumen, meses, tiempos]) => ({ resumen, meses, tiempos })),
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
      if (siguientes.seccion !== 'cumplimiento') nuevos.set('seccion', siguientes.seccion);
      if (siguientes.por === 'marca') nuevos.set('por', 'marca');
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

  const { vista, migas } = useNavegacionDesglose({ consulta, filtros, opciones: opciones.datos, alCambiar: cambiarFiltros });

  //el reporte ejecutivo con lo que se ve: mismo alcance, periodo y filtros
  const [exportando, setExportando] = useState(false);
  async function exportar() {
    setExportando(true);
    try {
      await reportesService.descargar('ejecutivo', consulta);
      mostrarToast('Reporte descargado');
    } catch (e) {
      mostrarToast((e as ApiError).message, 'critico');
    } finally {
      setExportando(false);
    }
  }

  const de = nombreDelAlcance(seleccion, usuario?.rol === 'SUPERUSUARIO');
  const contenido = datos.datos;

  return (
    <>
      <header className={styles.encabezado}>
        <div className={styles.textos}>
          <p className={styles.fecha}>
            {fechaDeHoy()} · <span className={styles.de}>{de}</span>
          </p>
          <h1 className="titulo-pagina">
            {saludo()}, {usuario?.nombres}
          </h1>
          {contenido && (
            <ul className={styles.contexto} aria-label="Contexto">
              <li>{plural(contenido.resumen.contexto.empleadosActivos, 'empleado activo', 'empleados activos')}</li>
              <li>{plural(contenido.resumen.contexto.cursosConAsignaciones, 'curso asignado', 'cursos asignados')}</li>
              <li>{plural(contenido.resumen.contexto.areasConEmpleados, 'área', 'áreas')}</li>
            </ul>
          )}
        </div>
        <Button variante="secundario" icono={Download} cargando={exportando} textoCargando="Generando…" onClick={exportar} className={styles.exportar}>
          Exportar reporte
        </Button>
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
          <SeccionesDashboard
            contenido={contenido}
            consulta={consulta}
            filtros={filtros}
            periodo={periodo}
            alCambiar={cambiarFiltros}
            desglose={vista}
            migas={migas}
          />
        </div>
      )}
    </>
  );
}

function saludo(): string {
  const hora = new Date().getHours();
  if (hora < 12) return 'Buenos días';
  return hora < 19 ? 'Buenas tardes' : 'Buenas noches';
}

//"Martes 22 de diciembre de 2026"
function fechaDeHoy(): string {
  const texto = new Intl.DateTimeFormat('es-MX', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());
  return texto.charAt(0).toUpperCase() + texto.slice(1).replace(',', '');
}

//lo elegido en la barra superior; "todas" depende de quien mira
function nombreDelAlcance(seleccion: { tipo: string; nombre?: string }, esSuperusuario: boolean): string {
  if (seleccion.tipo !== 'TODAS') return seleccion.nombre ?? '';
  return esSuperusuario ? 'Toda la plataforma' : 'Todas mis sucursales';
}
