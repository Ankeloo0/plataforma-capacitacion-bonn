import { CircleCheck, CircleMinus, Pencil, RotateCw, SearchX, Tag } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { EncabezadoPagina } from '../../../components/ui/EncabezadoPagina';
import { Alerta } from '../../../components/ui/Alerta';
import { Button } from '../../../components/ui/Button';
import { BarraFiltros } from '../../../components/ui/BarraFiltros';
import { CampoBusqueda } from '../../../components/ui/CampoBusqueda';
import { Chip } from '../../../components/ui/Chip';
import { ChipsFiltro } from '../../../components/ui/ChipsFiltro';
import { EstadoVacio } from '../../../components/ui/EstadoVacio';
import { Paginacion } from '../../../components/ui/Paginacion';
import { MenuAcciones } from '../../../components/ui/MenuAcciones';
import { PanelLateral } from '../../../components/ui/PanelLateral';
import { Skeleton } from '../../../components/ui/Skeleton';
import { Tabla } from '../../../components/ui/Tabla';
import { clasesTabla } from '../../../components/ui/tabla.clases';
import { mostrarToast } from '../../../components/ui/toast.store';
import { useConsulta } from '../../../hooks/useConsulta';
import { usePaginacionLocal } from '../../../hooks/usePaginacionLocal';
import styles from '../../../components/ui/Pagina.module.css';
import { FormularioMarca } from '../components/FormularioMarca';
import { marcasService } from '../services/marcas.service';
import type { ConfiguracionMarca, Marca } from '../types/marcas.types';
import { coincide } from '../../../utils/busqueda';

type Estado = 'todas' | 'true' | 'false';

const OPCIONES_ESTADO: { valor: Estado; etiqueta: string }[] = [
  { valor: 'todas', etiqueta: 'Todas' },
  { valor: 'true', etiqueta: 'Activas' },
  { valor: 'false', etiqueta: 'Inactivas' },
];

//las marcas vienen de SAB; aqui solo se configuran las instrucciones del asistente de cada una
export function MarcasPage() {
  const [search, setSearch] = useState('');
  const [estado, setEstado] = useState<Estado>('todas');
  const [editando, setEditando] = useState<Marca | null>(null);

  const consulta = useConsulta(useCallback(() => marcasService.listar(), []));
  const hayFiltros = search !== '' || estado !== 'todas';
  const lista = useMemo(
    () => consulta.datos?.filter((m) => (estado === 'todas' || String(m.activo) === estado) && coincide(m.nombre, search)) ?? null,
    [consulta.datos, estado, search],
  );
  const { pagina, paginacion } = usePaginacionLocal(lista ?? []);

  async function configurar(marca: Marca, datos: ConfiguracionMarca) {
    await marcasService.configurar(marca.id, datos);
    setEditando(null);
    consulta.recargar();
    mostrarToast('Marca configurada');
  }

  return (
    <>
      <EncabezadoPagina titulo="Marcas" descripcion="Lista de marcas de SAB." />

      <BarraFiltros estado={<ChipsFiltro etiqueta="Estado" opciones={OPCIONES_ESTADO} valor={estado} alCambiar={setEstado} />} total={lista?.length}>
        <CampoBusqueda etiqueta="Buscar marcas" placeholder="Buscar por nombre" valor={search} alBuscar={setSearch} />
      </BarraFiltros>

      {consulta.estado === 'error' && (
        <div className={styles.errorCarga}>
          <Alerta>{consulta.error.message}</Alerta>
          <Button variante="secundario" icono={RotateCw} onClick={consulta.recargar}>
            Reintentar
          </Button>
        </div>
      )}

      {!lista && consulta.estado === 'cargando' && <Skeleton alto={160} />}

      {lista && lista.length === 0 && !hayFiltros && (
        <EstadoVacio icono={Tag} titulo="SAB no tiene marcas">
          <p>Las marcas se dan de alta en SAB y aparecen aquí solas.</p>
        </EstadoVacio>
      )}

      {lista && lista.length === 0 && hayFiltros && (
        <EstadoVacio
          icono={SearchX}
          titulo="Ninguna marca coincide con la búsqueda"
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
          <Tabla titulo="Marcas de SAB">
            <thead>
              <tr>
                <th scope="col">Marca</th>
                <th scope="col" className={clasesTabla.numero}>
                  Sucursales
                </th>
                <th scope="col" className={clasesTabla.numero}>
                  Empresas
                </th>
                <th scope="col">Estado</th>
                <th scope="col" className={clasesTabla.acciones}>
                  <span className="solo-lector">Acciones</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {pagina.map((marca) => (
                <tr key={marca.id}>
                  <td>
                    <strong>{marca.nombre}</strong>
                    {marca.instruccionesAsistente && <span className={clasesTabla.secundario}>Con instrucciones del asistente</span>}
                  </td>
                  <td data-etiqueta="Sucursales" className={clasesTabla.numero}>
                    {marca.sucursales}
                  </td>
                  <td data-etiqueta="Empresas" className={clasesTabla.numero}>
                    {marca.empresas}
                  </td>
                  <td data-etiqueta="Estado">
                    {marca.activo ? (
                      <Chip tono="exito" icono={CircleCheck}>
                        Activa
                      </Chip>
                    ) : (
                      <Chip icono={CircleMinus}>Inactiva</Chip>
                    )}
                  </td>
                  <td className={`${clasesTabla.acciones} ${clasesTabla.soloMenu}`}>
                    <MenuAcciones
                      etiqueta={`Acciones de ${marca.nombre}`}
                      acciones={[{ etiqueta: 'Configurar', icono: Pencil, alElegir: () => setEditando(marca) }]}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </Tabla>
          <Paginacion {...paginacion} nombre="marcas" />
        </div>
      )}

      <PanelLateral abierto={editando !== null} titulo={editando ? `Configurar ${editando.nombre}` : ''} alCerrar={() => setEditando(null)}>
        {editando && (
          <FormularioMarca key={editando.id} marca={editando} alGuardar={(datos) => configurar(editando, datos)} alCancelar={() => setEditando(null)} />
        )}
      </PanelLateral>
    </>
  );
}
