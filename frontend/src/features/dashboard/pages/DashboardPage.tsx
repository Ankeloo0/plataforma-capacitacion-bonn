import { RotateCw } from 'lucide-react';
import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { Alerta } from '../../../components/ui/Alerta';
import pagina from '../../../components/ui/Pagina.module.css';
import { Button } from '../../../components/ui/Button';
import { Skeleton } from '../../../components/ui/Skeleton';
import { Tabla } from '../../../components/ui/Tabla';
import { clasesTabla } from '../../../components/ui/tabla.clases';
import { useConsulta } from '../../../hooks/useConsulta';
import { useAuthStore } from '../../auth/stores/auth.store';
import { useSeleccionStore } from '../../selector-sucursales/stores/seleccion.store';
import { filtroDeSeleccion } from '../../selector-sucursales/utils/seleccion';
import { EstadosAsignaciones } from '../components/EstadosAsignaciones';
import { FiltrosDashboard } from '../components/FiltrosDashboard';
import { FranjaKpis } from '../components/FranjaKpis';
import { HeroCumplimiento } from '../components/HeroCumplimiento';
import { BarrasHorizontales, LineaMensual, type FilaBarra } from '../components/Graficas';
import { PanelGrafica } from '../components/PanelGrafica';
import { dashboardService, type ConsultaDashboard } from '../services/dashboard.service';
import type { Atajo, AreaDashboard, FiltrosDashboard as Filtros } from '../types/dashboard.types';
import { cifra, plural, porcentaje } from '../utils/cifras';
import { segmentosDe } from '../utils/estados';
import { ATAJOS, hoy, periodoDeAtajo, textoMes, textoPeriodo } from '../utils/periodo';
import styles from './DashboardPage.module.css';

const A_HOY = 'A la fecha de hoy';
const ID_CUMPLIMIENTO = 'cumplimiento-por-area';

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

//de menor a mayor: lo que hay que atender primero queda arriba. Las areas sin datos solo van en la tabla
function barrasPorArea(areas: AreaDashboard[], medir: (a: AreaDashboard) => { valor: number | null; detalle: string }): FilaBarra[] {
  return areas
    .map((a) => ({ id: a.id, etiqueta: a.nombre, ...medir(a) }))
    .filter((f): f is FilaBarra => f.valor !== null)
    .sort((a, b) => a.valor - b.valor || a.etiqueta.localeCompare(b.etiqueta, 'es'));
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
  const opciones = useConsulta(useCallback(() => dashboardService.opciones(sucursales), [sucursales]));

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
          <HeroCumplimiento resumen={contenido.resumen} idDetalle={ID_CUMPLIMIENTO} />
          <FranjaKpis resumen={contenido.resumen} />

          <div className={styles.rejilla}>
            <Cumplimiento areas={contenido.areas} />
            <PanelGrafica
              titulo="Estado de las asignaciones"
              nota={A_HOY}
              vacio={contenido.resumen.finalizacion.total === 0 ? 'Todavía no hay asignaciones con estos filtros.' : null}
              grafica={<EstadosAsignaciones estados={contenido.resumen.estados} />}
              tabla={
                <Tabla titulo="Estado de las asignaciones">
                  <thead>
                    <tr>
                      <th scope="col">Estado</th>
                      <th scope="col" className={clasesTabla.numero}>
                        Asignaciones
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...segmentosDe(contenido.resumen.estados), { clave: 'vencidas', etiqueta: 'Vencidas (incluidas arriba)', valor: contenido.resumen.estados.vencidas }].map((s) => (
                      <tr key={s.clave}>
                        <td data-etiqueta="Estado">{s.etiqueta}</td>
                        <td data-etiqueta="Asignaciones" className={`${clasesTabla.numero} cifras-tabulares`}>
                          {cifra(s.valor)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </Tabla>
              }
            />
          </div>

          <div className={styles.rejilla}>
            {(['certificados', 'horas'] as const).map((medida) => (
              <PanelGrafica
                key={medida}
                titulo={medida === 'certificados' ? 'Certificados por mes' : 'Horas de capacitación por mes'}
                nota={`12 meses hasta ${textoMes(contenido.meses.at(-1)?.mes ?? periodo.hasta.slice(0, 7))}`}
                grafica={
                  <LineaMensual
                    puntos={contenido.meses.map((m) => ({ mes: m.mes, valor: m[medida] }))}
                    unidad={medida === 'horas' ? ' h' : ''}
                    nombre={medida === 'horas' ? 'horas' : 'certificados'}
                  />
                }
                tabla={
                  <Tabla titulo={medida === 'certificados' ? 'Certificados por mes' : 'Horas por mes'}>
                    <thead>
                      <tr>
                        <th scope="col">Mes</th>
                        <th scope="col" className={clasesTabla.numero}>
                          {medida === 'certificados' ? 'Certificados' : 'Horas'}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {contenido.meses.map((m) => (
                        <tr key={m.mes}>
                          <td data-etiqueta="Mes">{textoMes(m.mes)}</td>
                          <td data-etiqueta={medida === 'certificados' ? 'Certificados' : 'Horas'} className={`${clasesTabla.numero} cifras-tabulares`}>
                            {cifra(m[medida], medida === 'horas' ? ' h' : '')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </Tabla>
                }
              />
            ))}
          </div>

          <div className={styles.rejilla}>
            <PorArea
              titulo="Participación por área"
              nota={`${A_HOY} · empleados activos que ya empezaron algún curso`}
              areas={contenido.areas}
              columna="Participación"
              medir={(a) => ({
                valor: porcentaje(a.participacion),
                detalle: `${cifra(a.participacion.parte)} de ${plural(a.participacion.total, 'empleado', 'empleados')}`,
              })}
              unidad=" %"
              maximo={100}
            />
            <PorArea
              titulo="Calificación promedio por área"
              nota={`${textoPeriodo(periodo)} · intentos calificados`}
              areas={contenido.areas}
              columna="Calificación"
              medir={(a) => ({ valor: a.promedioCalificacion, detalle: plural(a.intentosCalificados, 'intento calificado', 'intentos calificados') })}
              unidad=""
              maximo={100}
            />
          </div>

          <PanelGrafica
            titulo="Tiempo para completar un curso"
            nota={`${textoPeriodo(periodo)} · días desde la primera consulta hasta el certificado`}
            vacio={contenido.tiempos.length === 0 ? 'Nadie obtuvo un certificado en este periodo.' : null}
            grafica={
              <div className={styles.tiempo}>
                <p className={styles.promedio}>
                  <span className={styles.promedioValor}>{cifra(contenido.resumen.diasParaCompletar, ' días')}</span>
                  <span className={styles.promedioTexto}>en promedio. Estos son los cursos que más tardan:</span>
                </p>
                <BarrasHorizontales
                  filas={contenido.tiempos.map((c) => ({
                    id: c.id,
                    etiqueta: c.titulo,
                    valor: c.diasPromedio,
                    detalle: plural(c.certificados, 'certificado', 'certificados'),
                  }))}
                  unidad=" días"
                />
              </div>
            }
            tabla={
              <Tabla titulo="Días para completar por curso">
                <thead>
                  <tr>
                    <th scope="col">Curso</th>
                    <th scope="col" className={clasesTabla.numero}>
                      Días promedio
                    </th>
                    <th scope="col" className={clasesTabla.numero}>
                      Certificados
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {contenido.tiempos.map((c) => (
                    <tr key={c.id}>
                      <td data-etiqueta="Curso">{c.titulo}</td>
                      <td data-etiqueta="Días promedio" className={`${clasesTabla.numero} cifras-tabulares`}>
                        {cifra(c.diasPromedio)}
                      </td>
                      <td data-etiqueta="Certificados" className={`${clasesTabla.numero} cifras-tabulares`}>
                        {cifra(c.certificados)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Tabla>
            }
          />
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

function Cumplimiento({ areas }: { areas: AreaDashboard[] }) {
  return (
    <PorArea
      id={ID_CUMPLIMIENTO}
      titulo="Cumplimiento de obligatorios por área"
      nota={A_HOY}
      areas={areas}
      columna="Cumplimiento"
      medir={(a) => ({
        valor: porcentaje(a.cumplimientoObligatorios),
        detalle: `${cifra(a.cumplimientoObligatorios.parte)} de ${plural(a.cumplimientoObligatorios.total, 'asignación obligatoria', 'asignaciones obligatorias')}`,
      })}
      unidad=" %"
      maximo={100}
    />
  );
}

interface PorAreaProps {
  id?: string;
  titulo: string;
  nota: string;
  areas: AreaDashboard[];
  columna: string;
  medir: (a: AreaDashboard) => { valor: number | null; detalle: string };
  unidad: string;
  maximo?: number;
}

function PorArea({ id, titulo, nota, areas, columna, medir, unidad, maximo }: PorAreaProps) {
  const filas = barrasPorArea(areas, medir);
  return (
    <PanelGrafica
      id={id}
      titulo={titulo}
      nota={nota}
      vacio={filas.length === 0 ? 'Sin datos con estos filtros.' : null}
      grafica={<BarrasHorizontales filas={filas} unidad={unidad} maximo={maximo} />}
      tabla={
        <Tabla titulo={titulo}>
          <thead>
            <tr>
              <th scope="col">Área</th>
              <th scope="col" className={clasesTabla.numero}>
                {columna}
              </th>
              <th scope="col">Detalle</th>
            </tr>
          </thead>
          <tbody>
            {areas.map((a) => {
              const { valor, detalle } = medir(a);
              return (
                <tr key={a.id}>
                  <td data-etiqueta="Área">{a.nombre}</td>
                  <td data-etiqueta={columna} className={`${clasesTabla.numero} cifras-tabulares`}>
                    {cifra(valor, unidad)}
                  </td>
                  <td data-etiqueta="Detalle">{detalle}</td>
                </tr>
              );
            })}
          </tbody>
        </Tabla>
      }
    />
  );
}
