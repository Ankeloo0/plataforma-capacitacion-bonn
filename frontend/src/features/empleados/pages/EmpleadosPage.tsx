import { Layers, RotateCw, SearchX, Users } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { EncabezadoPagina } from '../../../components/ui/EncabezadoPagina';
import { Alerta } from '../../../components/ui/Alerta';
import { Avatar } from '../../../components/ui/Avatar';
import { Button } from '../../../components/ui/Button';
import { BarraFiltros } from '../../../components/ui/BarraFiltros';
import { CampoBusqueda } from '../../../components/ui/CampoBusqueda';
import { Chip } from '../../../components/ui/Chip';
import { ChipsFiltro } from '../../../components/ui/ChipsFiltro';
import { EstadoVacio } from '../../../components/ui/EstadoVacio';
import { MenuAcciones } from '../../../components/ui/MenuAcciones';
import styles from '../../../components/ui/Pagina.module.css';
import { Paginacion } from '../../../components/ui/Paginacion';
import { Select } from '../../../components/ui/Select';
import { Skeleton } from '../../../components/ui/Skeleton';
import { Tabla } from '../../../components/ui/Tabla';
import { clasesTabla } from '../../../components/ui/tabla.clases';
import { useConsulta } from '../../../hooks/useConsulta';
import { NOMBRE_ROL } from '../../../config/menu.config';
import { usaPermisos } from '../../../utils/permisos';
import { useAuthStore } from '../../auth/stores/auth.store';
import { catalogoSabService } from '../../catalogo/services/catalogo-sab.service';
import { useSeleccionStore } from '../../selector-sucursales/stores/seleccion.store';
import { filtroDeSeleccion } from '../../selector-sucursales/utils/seleccion';
import { EstadoCuenta } from '../components/EstadoCuenta';
import { GestionEmpleado } from '../components/GestionEmpleado';
import { accionesDeEmpleado, nombreEmpleado, type AccionEmpleado } from '../utils/empleado';
import { empleadosService } from '../services/empleados.service';
import type { FiltrosEmpleados } from '../types/empleados.types';

const OPCIONES_ESTADO: { valor: FiltrosEmpleados['activo']; etiqueta: string }[] = [
  { valor: 'todos', etiqueta: 'Todos' },
  { valor: 'true', etiqueta: 'Activos' },
  { valor: 'false', etiqueta: 'De baja' },
];

const OPCIONES_ROL: { valor: Exclude<FiltrosEmpleados['rol'], 'todos'>; etiqueta: string }[] = [
  { valor: 'EMPLEADO', etiqueta: 'Empleados' },
  { valor: 'ADMIN', etiqueta: 'Administradores' },
  { valor: 'INSTRUCTOR', etiqueta: 'Instructores' },
];

const esRol = (valor: string | null): valor is Exclude<FiltrosEmpleados['rol'], 'todos'> =>
  valor === 'EMPLEADO' || valor === 'ADMIN' || valor === 'INSTRUCTOR';

function leerFiltros(params: URLSearchParams): FiltrosEmpleados {
  const activo = params.get('activo');
  const rol = params.get('rol');
  return {
    page: Number(params.get('page')) || 1,
    limit: Number(params.get('limit')) || 20,
    search: params.get('search') ?? '',
    areaId: params.get('areaId') ?? '',
    puestoId: params.get('puestoId') ?? '',
    rol: esRol(rol) ? rol : 'todos',
    activo: activo === 'true' || activo === 'false' ? activo : 'todos',
  };
}

//personas de SAB en las sucursales del alcance, con su rol; los filtros viven en la URL
export function EmpleadosPage() {
  const usuario = useAuthStore((s) => s.usuario);
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const filtros = useMemo(() => leerFiltros(params), [params]);
  const hayFiltros = filtros.search !== '' || filtros.areaId !== '' || filtros.puestoId !== '' || filtros.rol !== 'todos' || filtros.activo !== 'todos';
  const [accion, setAccion] = useState<AccionEmpleado>(null);

  const seleccion = useSeleccionStore((s) => s.seleccion);
  const consulta = useConsulta(useCallback(() => empleadosService.listar(filtros, filtroDeSeleccion(seleccion)), [filtros, seleccion]));
  const areas = useConsulta(useCallback(() => catalogoSabService.listarAreas(), []));
  const puestos = useConsulta(useCallback(() => catalogoSabService.listarPuestos(), []));

  const cambiarFiltros = useCallback(
    (cambios: Partial<FiltrosEmpleados>) => {
      const siguientes = { ...filtros, page: 1, ...cambios };
      const nuevos = new URLSearchParams();
      if (siguientes.page > 1) nuevos.set('page', String(siguientes.page));
      if (siguientes.limit !== 20) nuevos.set('limit', String(siguientes.limit));
      if (siguientes.search) nuevos.set('search', siguientes.search);
      if (siguientes.areaId) nuevos.set('areaId', siguientes.areaId);
      if (siguientes.puestoId) nuevos.set('puestoId', siguientes.puestoId);
      if (siguientes.rol !== 'todos') nuevos.set('rol', siguientes.rol);
      if (siguientes.activo !== 'todos') nuevos.set('activo', siguientes.activo);
      setParams(nuevos, { replace: true });
    },
    [filtros, setParams],
  );
  const buscar = useCallback((search: string) => cambiarFiltros({ search }), [cambiarFiltros]);

  const pagina = consulta.datos;

  return (
    <>
      <EncabezadoPagina
        titulo="Empleados"
        descripcion="Las personas de cada sucursal según SAB, con su puesto y los cursos que les llegan. Las altas, bajas y cambios se hacen en SAB."
      />

      <BarraFiltros
        estado={<ChipsFiltro etiqueta="Estado" opciones={OPCIONES_ESTADO} valor={filtros.activo} alCambiar={(activo) => cambiarFiltros({ activo })} />}
        total={pagina?.meta.total}
      >
        <CampoBusqueda etiqueta="Buscar empleados" placeholder="Buscar por nombre o número" valor={filtros.search} alBuscar={buscar} />
        <Select
          etiqueta="Área"
          className={styles.filtroLista}
          textoVacio="Todas las áreas"
          opciones={(areas.datos ?? []).filter((a) => a.activo).map((a) => ({ valor: String(a.id), etiqueta: a.nombre }))}
          value={filtros.areaId}
          onChange={(e) => cambiarFiltros({ areaId: e.target.value })}
        />
        <Select
          etiqueta="Puesto"
          className={styles.filtroLista}
          textoVacio="Todos los puestos"
          opciones={(puestos.datos ?? []).filter((p) => p.activo).map((p) => ({ valor: String(p.id), etiqueta: p.nombre }))}
          value={filtros.puestoId}
          onChange={(e) => cambiarFiltros({ puestoId: e.target.value })}
        />
        <Select
          etiqueta="Rol"
          className={styles.filtroLista}
          textoVacio="Todos los roles"
          opciones={OPCIONES_ROL}
          value={filtros.rol === 'todos' ? '' : filtros.rol}
          onChange={(e) => cambiarFiltros({ rol: esRol(e.target.value) ? e.target.value : 'todos' })}
        />
      </BarraFiltros>

      {consulta.estado === 'error' && (
        <div className={styles.errorCarga}>
          <Alerta>{consulta.error.message}</Alerta>
          <Button variante="secundario" icono={RotateCw} onClick={consulta.recargar}>
            Reintentar
          </Button>
        </div>
      )}

      {!pagina && consulta.estado === 'cargando' && <Skeleton alto={160} />}

      {pagina && pagina.meta.total === 0 && !hayFiltros && (
        <EstadoVacio
          icono={Users}
          titulo="Aún no hay empleados"
        >
          <p>
            {usuario && usaPermisos(usuario.rol) && usuario.sucursales.length === 0
              ? 'Todavía no tienes sucursales asignadas. Se asignan en SAB.'
              : 'Las personas activas de SAB en estas sucursales aparecen aquí solas.'}
          </p>
        </EstadoVacio>
      )}

      {pagina && pagina.meta.total === 0 && hayFiltros && (
        <EstadoVacio
          icono={SearchX}
          titulo="Ningún empleado coincide con la búsqueda"
          accion={
            <Button variante="secundario" onClick={() => setParams({}, { replace: true })}>
              Limpiar filtros
            </Button>
          }
        >
          <p>Revisa el texto o cambia los filtros.</p>
        </EstadoVacio>
      )}

      {pagina && pagina.meta.total > 0 && (
        <div aria-busy={consulta.estado === 'cargando'}>
          <Tabla titulo="Empleados de mis sucursales">
            <thead>
              <tr>
                <th scope="col">Empleado</th>
                <th scope="col">Puesto</th>
                <th scope="col">Sucursal</th>
                <th scope="col">Estado</th>
                <th scope="col" className={clasesTabla.acciones}>
                  <span className="solo-lector">Acciones</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {pagina.data.map((empleado) => (
                <tr key={empleado.sabUsuarioId}>
                  <td>
                    <div className={clasesTabla.persona}>
                      <Avatar
                        id={String(empleado.sabUsuarioId)}
                        nombres={empleado.nombres}
                        apellidoPaterno={empleado.apellidoPaterno}
                        src={empleado.fotoUrl}
                        tamano={40}
                        decorativo
                      />
                      <div>
                        <Link to={`/empleados/${empleado.sabUsuarioId}`}>
                          <strong>{nombreEmpleado(empleado)}</strong>
                        </Link>
                        <span className={`${styles.usuarioSecundario} cifras-tabulares`}>
                          No. {empleado.numeroEmpleado}
                          {empleado.rol !== 'EMPLEADO' && ` · ${NOMBRE_ROL[empleado.rol]}`}
                          {!empleado.ultimoAccesoEn && ' · Sin acceso'}
                        </span>
                      </div>
                    </div>
                  </td>
                  <td data-etiqueta="Puesto">
                    {empleado.puesto?.nombre ?? <span className={clasesTabla.secundario}>Sin puesto en SAB</span>}
                    {empleado.area && (
                      <span className={clasesTabla.chipDebajo}>
                        <Chip tono="marca" icono={Layers}>{empleado.area.nombre}</Chip>
                      </span>
                    )}
                  </td>
                  <td data-etiqueta="Sucursal">
                    {empleado.sucursal.nombre}
                    <span className={clasesTabla.secundario}>{empleado.empresa.nombre}</span>
                  </td>
                  <td data-etiqueta="Estado">
                    <EstadoCuenta cuenta={empleado} />
                  </td>
                  <td className={`${clasesTabla.acciones} ${clasesTabla.soloMenu}`}>
                    <MenuAcciones
                      etiqueta={`Acciones de ${nombreEmpleado(empleado)}`}
                      acciones={accionesDeEmpleado(empleado, usuario, setAccion, consulta.recargar, {
                        verFicha: () => navigate(`/empleados/${empleado.sabUsuarioId}`),
                        verPermisos: () => navigate(`/empleados/${empleado.sabUsuarioId}/permisos`),
                      })}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </Tabla>
          <Paginacion
            meta={pagina.meta}
            nombre="empleados"
            alCambiarPagina={(page) => cambiarFiltros({ page })}
            alCambiarLimite={(limit) => cambiarFiltros({ limit })}
          />
        </div>
      )}

      <GestionEmpleado accion={accion} alCerrar={() => setAccion(null)} />
    </>
  );
}
