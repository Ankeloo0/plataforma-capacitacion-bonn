import { Building2, CircleAlert, RotateCw, SearchX } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { EncabezadoPagina } from '../../../components/ui/EncabezadoPagina';
import { Alerta } from '../../../components/ui/Alerta';
import { Button } from '../../../components/ui/Button';
import { BarraFiltros } from '../../../components/ui/BarraFiltros';
import { CampoBusqueda } from '../../../components/ui/CampoBusqueda';
import { Chip } from '../../../components/ui/Chip';
import { ChipsFiltro } from '../../../components/ui/ChipsFiltro';
import { EstadoVacio } from '../../../components/ui/EstadoVacio';
import { Paginacion } from '../../../components/ui/Paginacion';
import { Skeleton } from '../../../components/ui/Skeleton';
import { Tabla } from '../../../components/ui/Tabla';
import { clasesTabla } from '../../../components/ui/tabla.clases';
import { useConsulta } from '../../../hooks/useConsulta';
import { usePaginacionLocal } from '../../../hooks/usePaginacionLocal';
import { coincide } from '../../../utils/busqueda';
import { EstadoEmpresa } from '../components/FichaEmpresa';
import { empresasService } from '../services/empresas.service';
import styles from '../../../components/ui/Pagina.module.css';

type Estado = 'todas' | 'true' | 'false';

const OPCIONES_ESTADO: { valor: Estado; etiqueta: string }[] = [
  { valor: 'todas', etiqueta: 'Todas' },
  { valor: 'true', etiqueta: 'Activas' },
  { valor: 'false', etiqueta: 'Inactivas' },
];

//las empresas vienen de SAB; aqui se configuran los datos de sus certificados
export function EmpresasPage() {
  const [search, setSearch] = useState('');
  const [estado, setEstado] = useState<Estado>('todas');
  const consulta = useConsulta(useCallback(() => empresasService.listar(), []));
  const hayFiltros = search !== '' || estado !== 'todas';
  const lista = useMemo(
    () =>
      consulta.datos?.filter(
        (e) => (estado === 'todas' || String(e.activo) === estado) && (coincide(e.nombre, search) || coincide(e.prefijoFolio, search)),
      ) ?? null,
    [consulta.datos, estado, search],
  );
  const { pagina, paginacion } = usePaginacionLocal(lista ?? []);

  return (
    <>
      <EncabezadoPagina
        titulo="Empresas"
        descripcion="Lista de empresas de SAB."
      />

      <BarraFiltros estado={<ChipsFiltro etiqueta="Estado" opciones={OPCIONES_ESTADO} valor={estado} alCambiar={setEstado} />} total={lista?.length}>
        <CampoBusqueda etiqueta="Buscar empresas" placeholder="Buscar por nombre o prefijo" valor={search} alBuscar={setSearch} />
      </BarraFiltros>

      {consulta.estado === 'error' && (
        <div className={styles.errorCarga}>
          <Alerta>{consulta.error.message}</Alerta>
          <Button variante="secundario" icono={RotateCw} onClick={consulta.recargar}>
            Reintentar
          </Button>
        </div>
      )}

      {!lista && consulta.estado === 'cargando' && <TablaCargando />}

      {lista && lista.length === 0 && !hayFiltros && (
        <EstadoVacio icono={Building2} titulo="SAB no tiene empresas">
          <p>Las empresas se dan de alta en SAB y aparecen aquí solas.</p>
        </EstadoVacio>
      )}

      {lista && lista.length === 0 && hayFiltros && (
        <EstadoVacio
          icono={SearchX}
          titulo="Ninguna empresa coincide con la búsqueda"
          accion={
            <Button
              variante="secundario"
              onClick={() => {
                setSearch('');
                setEstado('todas');
              }}
            >
              Limpiar filtros
            </Button>
          }
        >
          <p>Revisa el texto o cambia el filtro de estado.</p>
        </EstadoVacio>
      )}

      {lista && lista.length > 0 && (
        <div aria-busy={consulta.estado === 'cargando'}>
          <Tabla titulo="Empresas de SAB">
            <thead>
              <tr>
                <th scope="col">Empresa</th>
                <th scope="col">Prefijo</th>
                <th scope="col">Estado</th>
                <th scope="col" className={clasesTabla.numero}>
                  Sucursales activas
                </th>
                <th scope="col" className={clasesTabla.numero}>
                  Empleados activos
                </th>
                <th scope="col" className={clasesTabla.acciones}>
                  <span className="solo-lector">Acciones</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {pagina.map((empresa) => (
                <tr key={empresa.id} className={clasesTabla.filaEnlace}>
                  <td>
                    <Link to={`/empresas/${empresa.id}`} className={clasesTabla.enlaceFila}>
                      {empresa.nombre}
                    </Link>
                  </td>
                  <td data-etiqueta="Prefijo" className="cifras-tabulares">
                    {empresa.prefijoFolio}
                    {!empresa.actualizadoEn && (
                      <span className={clasesTabla.chipDebajo}>
                        <Chip tono="aviso" icono={CircleAlert}>
                          Sin configurar
                        </Chip>
                      </span>
                    )}
                  </td>
                  <td data-etiqueta="Estado">
                    <EstadoEmpresa activo={empresa.activo} />
                  </td>
                  <td data-etiqueta="Sucursales activas" className={clasesTabla.numero}>
                    {empresa.sucursalesActivas}
                  </td>
                  <td data-etiqueta="Empleados activos" className={clasesTabla.numero}>
                    {empresa.empleadosActivos.toLocaleString('es-MX')}
                  </td>
                  <td className={clasesTabla.acciones}>
                    <span className={styles.accionTexto} aria-hidden="true">
                      Ver empresa
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </Tabla>
          <Paginacion {...paginacion} nombre="empresas" />
        </div>
      )}
    </>
  );
}

function TablaCargando() {
  return (
    <div className={styles.cargando} aria-busy="true" aria-label="Cargando empresas">
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} className={styles.filaCargando}>
          <Skeleton ancho="32%" alto={14} />
          <Skeleton ancho={72} alto={24} />
          <Skeleton ancho={32} alto={14} />
          <Skeleton ancho={32} alto={14} />
        </div>
      ))}
    </div>
  );
}
