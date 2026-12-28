import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { Alerta } from '../../../components/ui/Alerta';
import { Button } from '../../../components/ui/Button';
import { EncabezadoPagina } from '../../../components/ui/EncabezadoPagina';
import { Input } from '../../../components/ui/Input';
import { Paginacion } from '../../../components/ui/Paginacion';
import { Select } from '../../../components/ui/Select';
import { SelectorBusqueda } from '../../../components/ui/SelectorBusqueda';
import { Tarjeta } from '../../../components/ui/Tarjeta';
import { mostrarToast } from '../../../components/ui/toast.store';
import { useConsulta } from '../../../hooks/useConsulta';
import { usePaginacionLocal } from '../../../hooks/usePaginacionLocal';
import type { ApiError } from '../../../services/api/client';
import { useAuthStore } from '../../auth/stores/auth.store';
import { dashboardService } from '../../dashboard/services/dashboard.service';
import type { Atajo } from '../../dashboard/types/dashboard.types';
import { ATAJOS, hoy, periodoDeAtajo, textoPeriodo } from '../../dashboard/utils/periodo';
import { useSeleccionStore } from '../../selector-sucursales/stores/seleccion.store';
import { filtroDeSeleccion } from '../../selector-sucursales/utils/seleccion';
import { BuscadorEmpleado } from '../components/BuscadorEmpleado';
import { reportesService } from '../services/reportes.service';
import type { EmpleadoEncontrado, FiltroReporte, FiltrosReporte, FormatoReporte, NivelComparativo, TipoReporte } from '../types/reportes.types';
import { reportesDisponibles } from '../utils/reportes';
import styles from './ReportesPage.module.css';

const FILTROS_INICIALES: FiltrosReporte = {
  atajo: 'mes',
  desde: '',
  hasta: '',
  areaId: '',
  puestoId: '',
  cursoId: '',
  incluirBajas: false,
  nivel: 'empresa',
};

const NIVELES: { valor: NivelComparativo; etiqueta: string }[] = [
  { valor: 'empresa', etiqueta: 'Entre empresas' },
  { valor: 'marca', etiqueta: 'Entre marcas' },
  { valor: 'sucursal', etiqueta: 'Entre sucursales' },
];

//empresa, marca y sucursal vienen de la barra superior; cada reporte muestra solo los filtros que usa
export function ReportesPage() {
  const usuario = useAuthStore((s) => s.usuario);
  const esSuperusuario = usuario?.rol === 'SUPERUSUARIO';
  const seleccion = useSeleccionStore((s) => s.seleccion);
  const sucursales = useMemo(() => filtroDeSeleccion(seleccion), [seleccion]);
  const reportes = reportesDisponibles(esSuperusuario);
  //con mas de 10 tipos de reporte, por paginas
  const { pagina, paginacion } = usePaginacionLocal(reportes);

  const [tipo, setTipo] = useState<TipoReporte>('ejecutivo');
  const [filtros, setFiltros] = useState<FiltrosReporte>(FILTROS_INICIALES);
  //se guarda con las sucursales en que se eligio: si cambia la barra superior, ya no cuenta
  const [eleccion, setEleccion] = useState<{ empleado: EmpleadoEncontrado; sucursales: typeof sucursales } | null>(null);
  const empleado = eleccion?.sucursales === sucursales ? eleccion.empleado : null;
  //el formato que se esta generando; mientras, ningun boton se puede volver a presionar
  const [descargando, setDescargando] = useState<FormatoReporte | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reporte = reportes.find((r) => r.tipo === tipo) ?? reportes[0];
  const usa = (filtro: FiltroReporte) => reporte.filtros.includes(filtro);
  const periodo = useMemo(() => periodoDeAtajo(filtros.atajo, hoy(), filtros), [filtros]);

  const opciones = useConsulta(
    useCallback(
      () => dashboardService.opciones(sucursales, { areaId: filtros.areaId, puestoId: filtros.puestoId }),
      [sucursales, filtros.areaId, filtros.puestoId],
    ),
  );
  const areas = opciones.datos?.areas ?? [];
  const puestos = (opciones.datos?.puestos ?? []).filter((p) => !filtros.areaId || p.areaIds.includes(Number(filtros.areaId)));
  const cursos = opciones.datos?.cursos ?? [];

  //si cambia la barra superior y el curso ya no esta entre las opciones, no se filtra con algo que no se ve
  const cursoFuera = opciones.estado === 'listo' && !opciones.datos.cursos.some((c) => c.id === filtros.cursoId);
  const cursoId = cursoFuera ? '' : filtros.cursoId;

  const cambiar = (cambios: Partial<FiltrosReporte>) => {
    setError(null);
    setFiltros((anteriores) => ({ ...anteriores, ...cambios }));
  };

  const elegirReporte = (siguiente: TipoReporte) => {
    setError(null);
    setTipo(siguiente);
  };

  const faltaEmpleado = usa('empleado') && !empleado;

  async function descargar(formato: FormatoReporte) {
    if (faltaEmpleado || descargando) return;
    setDescargando(formato);
    setError(null);
    try {
      await reportesService.descargar(reporte.tipo, {
        ...sucursales,
        periodo: usa('periodo') ? periodo : undefined,
        areaId: usa('area') ? filtros.areaId : undefined,
        puestoId: usa('puesto') ? filtros.puestoId : undefined,
        cursoId: usa('curso') ? cursoId : undefined,
        incluirBajas: usa('bajas') ? filtros.incluirBajas : undefined,
        sabUsuarioId: usa('empleado') ? empleado?.sabUsuarioId : undefined,
        nivel: usa('nivel') ? filtros.nivel : undefined,
      }, formato);
      mostrarToast('Reporte descargado');
    } catch (e) {
      setError((e as ApiError).message);
    } finally {
      setDescargando(null);
    }
  }

  const alcance = seleccion.tipo === 'TODAS' ? (esSuperusuario ? 'Toda la plataforma' : 'Todas mis sucursales') : seleccion.nombre;

  return (
    <>
      <EncabezadoPagina
        titulo="Reportes"
        descripcion="Reportes en PDF o Excel de tus sucursales."
      />

      <div className={styles.contenido}>
        <div>
          <fieldset className={styles.reportes}>
            <legend className="solo-lector">Reporte</legend>
            {pagina.map((r) => (
              <label key={r.tipo} className={styles.reporte}>
                <input type="radio" name="reporte" value={r.tipo} checked={r.tipo === reporte.tipo} onChange={() => elegirReporte(r.tipo)} />
                <FileText size={20} strokeWidth={1.75} aria-hidden="true" className={styles.icono} />
                <span>
                  <span className={styles.titulo}>{r.titulo}</span>
                  <span className={styles.descripcion}>{r.descripcion}</span>
                </span>
              </label>
            ))}
          </fieldset>
          {reportes.length > 10 && <Paginacion {...paginacion} nombre="reportes" />}
        </div>

        <Tarjeta titulo={reporte.titulo} className={styles.panel}>
          <div className={styles.campos}>
            <p className={styles.alcance}>
              <span className={styles.alcanceEtiqueta}>Sucursales</span>
              {alcance}
              <span className={styles.ayuda}>Se cambian en la barra superior.</span>
            </p>

            {usa('periodo') && (
              <div className={styles.periodo}>
                <Select
                  etiqueta="Periodo"
                  opciones={ATAJOS.map((a) => ({ valor: a.valor, etiqueta: a.etiqueta }))}
                  value={filtros.atajo}
                  ayuda={filtros.atajo === 'rango' ? undefined : textoPeriodo(periodo)}
                  onChange={(e) => cambiar({ atajo: e.target.value as Atajo })}
                />
                {filtros.atajo === 'rango' && (
                  <div className={styles.fechas}>
                    <Input
                      etiqueta="Desde"
                      type="date"
                      value={filtros.desde}
                      max={filtros.hasta || undefined}
                      onChange={(e) => cambiar({ desde: e.target.value })}
                    />
                    <Input
                      etiqueta="Hasta"
                      type="date"
                      value={filtros.hasta}
                      min={filtros.desde || undefined}
                      onChange={(e) => cambiar({ hasta: e.target.value })}
                    />
                  </div>
                )}
              </div>
            )}

            {usa('nivel') && (
              <Select
                etiqueta="Comparar"
                opciones={NIVELES}
                value={filtros.nivel}
                onChange={(e) => cambiar({ nivel: e.target.value as NivelComparativo })}
              />
            )}

            {usa('area') && (
              <SelectorBusqueda
                etiqueta="Área"
                textoVacio="Todas las áreas"
                opciones={areas.map((a) => ({ valor: String(a.id), etiqueta: a.nombre }))}
                value={filtros.areaId}
                onChange={(valor) => cambiar({ areaId: valor, puestoId: '', cursoId: '' })}
              />
            )}
            {usa('puesto') && (
              <SelectorBusqueda
                etiqueta="Puesto"
                textoVacio="Todos los puestos"
                opciones={puestos.map((p) => ({ valor: String(p.id), etiqueta: p.nombre }))}
                value={filtros.puestoId}
                onChange={(valor) => cambiar({ puestoId: valor, cursoId: '' })}
              />
            )}
            {usa('curso') && (
              <SelectorBusqueda
                etiqueta="Curso"
                textoVacio="Todos los cursos"
                opciones={cursos.map((c) => ({ valor: c.id, etiqueta: c.titulo }))}
                value={cursoId}
                onChange={(valor) => cambiar({ cursoId: valor })}
              />
            )}

            {usa('bajas') && (
              <label className={styles.casilla}>
                <input type="checkbox" checked={filtros.incluirBajas} onChange={(e) => cambiar({ incluirBajas: e.target.checked })} />
                <span>
                  <span className={styles.casillaNombre}>Incluir empleados dados de baja</span>
                  <span className={styles.casillaDescripcion}>Sus evaluaciones y certificados siguen contando como capacitación que ocurrió.</span>
                </span>
              </label>
            )}

            {usa('empleado') && (
              <BuscadorEmpleado
                sucursales={sucursales}
                elegido={empleado}
                alElegir={(e) => {
                  setError(null);
                  setEleccion(e ? { empleado: e, sucursales } : null);
                }}
              />
            )}

            {error && <Alerta>{error}</Alerta>}

            <div className={styles.descargas}>
              <Button
                icono={Download}
                cargando={descargando === 'pdf'}
                textoCargando="Generando…"
                disabled={faltaEmpleado || descargando === 'xlsx'}
                motivoDeshabilitado={faltaEmpleado ? 'Primero elige un empleado.' : undefined}
                onClick={() => descargar('pdf')}
              >
                Descargar PDF
              </Button>
              <Button
                variante="secundario"
                icono={FileSpreadsheet}
                cargando={descargando === 'xlsx'}
                textoCargando="Generando…"
                disabled={faltaEmpleado || descargando === 'pdf'}
                motivoDeshabilitado={faltaEmpleado ? 'Primero elige un empleado.' : undefined}
                onClick={() => descargar('xlsx')}
              >
                Descargar Excel
              </Button>
            </div>
            <p className={styles.ayuda}>El PDF es para leer o imprimir (hasta 2,000 filas); el Excel, para ordenar, filtrar y sumar.</p>
          </div>
        </Tarjeta>
      </div>
    </>
  );
}
