import { ListTree, Pencil, Plus, Power, PowerOff, RotateCw } from 'lucide-react';
import { useCallback, useState } from 'react';
import { EncabezadoPagina } from '../../../components/ui/EncabezadoPagina';
import { Alerta } from '../../../components/ui/Alerta';
import { Button } from '../../../components/ui/Button';
import { BarraFiltros } from '../../../components/ui/BarraFiltros';
import { CampoBusqueda } from '../../../components/ui/CampoBusqueda';
import { ChipsFiltro } from '../../../components/ui/ChipsFiltro';
import type { Accion } from '../../../components/ui/MenuAcciones';
import styles from '../../../components/ui/Pagina.module.css';
import { Pestanas } from '../../../components/ui/Pestanas';
import { Select } from '../../../components/ui/Select';
import { Skeleton } from '../../../components/ui/Skeleton';
import { mostrarToast } from '../../../components/ui/toast.store';
import { useConsulta, type Consulta } from '../../../hooks/useConsulta';
import { DialogoDesactivar } from '../components/DialogoDesactivar';
import { PanelesCatalogo, type PanelCatalogo } from '../components/PanelesCatalogo';
import { TablaAreas, TablaPuestos } from '../components/TablasCatalogo';
import { VacioCatalogo } from '../components/VacioCatalogo';
import { useEstadoCatalogo } from '../hooks/useEstadoCatalogo';
import { catalogoService } from '../services/catalogo.service';
import type { Area, DatosArea, DatosPuesto, Puesto } from '../types/catalogo.types';
import propios from './CatalogoPage.module.css';

type Vista = 'areas' | 'puestos';
type Estado = 'todos' | 'true' | 'false';

const OPCIONES_ESTADO: { valor: Estado; etiqueta: string }[] = [
  { valor: 'todos', etiqueta: 'Todos' },
  { valor: 'true', etiqueta: 'Activos' },
  { valor: 'false', etiqueta: 'Inactivos' },
];

//lo que cambia entre las dos pestanas
const POR_VISTA: Record<Vista, { nuevo: string; buscar: string; panel: PanelCatalogo }> = {
  areas: { nuevo: 'Nueva área', buscar: 'Buscar áreas', panel: { tipo: 'nuevaArea' } },
  puestos: { nuevo: 'Nuevo puesto', buscar: 'Buscar puestos', panel: { tipo: 'nuevoPuesto' } },
};

const activoDe = (estado: Estado) => (estado === 'todos' ? undefined : estado === 'true');

// Catalogo unico de areas y puestos: superusuario o "Gestionar areas y puestos"
export function CatalogoPage() {
  const [vista, setVista] = useState<Vista>('areas');
  const [search, setSearch] = useState('');
  const [estado, setEstado] = useState<Estado>('todos');
  const [areaFiltro, setAreaFiltro] = useState('');
  const [panel, setPanel] = useState<PanelCatalogo>(null);
  // La lista completa de areas tambien alimenta el filtro y el formulario de puestos
  const todasLasAreas = useConsulta(useCallback(() => catalogoService.listarAreas(), []));
  const areas = useConsulta(
    useCallback(() => catalogoService.listarAreas({ search: search || undefined, activo: activoDe(estado) }), [search, estado]),
  );
  const puestos = useConsulta(
    useCallback(
      () => catalogoService.listarPuestos({ search: search || undefined, activo: activoDe(estado), areaId: areaFiltro || undefined }),
      [search, estado, areaFiltro],
    ),
  );

  const hayFiltros = search !== '' || estado !== 'todos' || (vista === 'puestos' && areaFiltro !== '');
  const areaElegida = todasLasAreas.datos?.find((a) => a.id === areaFiltro);
  const cerrarPanel = () => setPanel(null);
  const estadoDe = useEstadoCatalogo(recargarTodo);

  function recargarTodo() {
    todasLasAreas.recargar();
    areas.recargar();
    puestos.recargar();
  }

  function cambiarVista(siguiente: Vista) {
    setVista(siguiente);
    setSearch('');
    setEstado('todos');
  }

  function limpiarFiltros() {
    setSearch('');
    setEstado('todos');
    setAreaFiltro('');
  }

  async function guardar(accion: () => Promise<unknown>, mensaje: string) {
    await accion();
    cerrarPanel();
    recargarTodo();
    mostrarToast(mensaje);
  }

  function guardarArea(area: Area | undefined, datos: DatosArea) {
    if (area) return guardar(() => catalogoService.actualizarArea(area.id, datos), 'Área actualizada');
    return guardar(() => catalogoService.crearArea(datos), 'Área creada');
  }

  function guardarPuesto(puesto: Puesto | undefined, datos: DatosPuesto) {
    if (puesto) return guardar(() => catalogoService.actualizarPuesto(puesto.id, datos), 'Puesto actualizado');
    return guardar(() => catalogoService.crearPuesto(datos), 'Puesto creado');
  }

  function accionesDeArea(area: Area): Accion[] {
    return [
      {
        etiqueta: 'Ver sus puestos',
        icono: ListTree,
        alElegir: () => {
          cambiarVista('puestos');
          setAreaFiltro(area.id);
        },
      },
      { etiqueta: 'Editar', icono: Pencil, alElegir: () => setPanel({ tipo: 'editarArea', area }) },
      accionDeEstado(
        area.activo,
        () => estadoDe.pedirDesactivar({ tipo: 'area', area }),
        () => estadoDe.activarArea(area.id),
      ),
    ];
  }

  function accionesDePuesto(puesto: Puesto): Accion[] {
    return [
      { etiqueta: 'Editar', icono: Pencil, alElegir: () => setPanel({ tipo: 'editarPuesto', puesto }) },
      accionDeEstado(
        puesto.activo,
        () => estadoDe.pedirDesactivar({ tipo: 'puesto', puesto }),
        () => estadoDe.activarPuesto(puesto.id),
      ),
    ];
  }

  const nuevo = () => setPanel(POR_VISTA[vista].panel);
  const textoNuevo = POR_VISTA[vista].nuevo;
  const sinAreasActivas = todasLasAreas.datos !== null && !todasLasAreas.datos.some((a) => a.activo);

  return (
    <>
      <EncabezadoPagina
        etiqueta="Organización"
        titulo="Áreas y puestos"
        descripcion="Un solo catálogo para todas las empresas y marcas. El puesto es el tipo de empleado: define qué cursos recibe."
        acciones={
          <>
            <Button
              icono={Plus}
              onClick={nuevo}
              disabled={vista === 'puestos' && sinAreasActivas}
              motivoDeshabilitado="Primero crea o activa un área"
            >
              {textoNuevo}
            </Button>
          </>
        }
      />


      <Pestanas
        etiqueta="Catálogo"
        opciones={[
          { valor: 'areas', etiqueta: 'Áreas' },
          { valor: 'puestos', etiqueta: 'Puestos' },
        ]}
        valor={vista}
        alCambiar={cambiarVista}
        idPanel="panel-catalogo"
        className={propios.pestanas}
      />

      <div role="tabpanel" id="panel-catalogo" aria-labelledby={`panel-catalogo-${vista}`}>
        <BarraFiltros estado={<ChipsFiltro etiqueta="Estado" opciones={OPCIONES_ESTADO} valor={estado} alCambiar={setEstado} />} total={(vista === 'areas' ? areas.datos : puestos.datos)?.length}>
          <CampoBusqueda
            key={vista}
            etiqueta={POR_VISTA[vista].buscar}
            placeholder="Buscar por nombre"
            valor={search}
            alBuscar={setSearch}
          />
          {vista === 'puestos' && (
            <Select
              etiqueta="Área"
              className={styles.filtroLista}
              textoVacio="Todas las áreas"
              opciones={(todasLasAreas.datos ?? []).map((a) => ({ valor: a.id, etiqueta: a.activo ? a.nombre : `${a.nombre} (inactiva)` }))}
              value={areaFiltro}
              onChange={(e) => setAreaFiltro(e.target.value)}
            />
          )}
        </BarraFiltros>

        <ResultadosCatalogo
          vista={vista}
          areas={areas}
          puestos={puestos}
          hayFiltros={hayFiltros}
          soloArea={vista === 'puestos' && !search && estado === 'todos' ? areaElegida : undefined}
          sinAreasActivas={sinAreasActivas}
          alCrear={nuevo}
          alLimpiar={limpiarFiltros}
          accionesDeArea={accionesDeArea}
          accionesDePuesto={accionesDePuesto}
        />
      </div>

      <PanelesCatalogo
        panel={panel}
        areas={todasLasAreas.datos ?? []}
        areaInicial={areaElegida?.activo ? areaElegida.id : undefined}
        alCerrar={cerrarPanel}
        alGuardarArea={guardarArea}
        alGuardarPuesto={guardarPuesto}
      />

      <DialogoDesactivar
        desactivando={estadoDe.desactivando}
        cargando={estadoDe.procesando}
        error={estadoDe.error}
        alConfirmar={estadoDe.confirmar}
        alCancelar={estadoDe.cancelar}
      />
    </>
  );
}

//activo: se ofrece desactivar (pide confirmacion); inactivo: se activa al momento
function accionDeEstado(activo: boolean, alDesactivar: () => void, alActivar: () => void): Accion {
  return activo
    ? { etiqueta: 'Desactivar', icono: PowerOff, peligro: true, alElegir: alDesactivar }
    : { etiqueta: 'Activar', icono: Power, alElegir: alActivar };
}

interface ResultadosCatalogoProps {
  vista: Vista;
  areas: Consulta<Area[]> & { recargar: () => void };
  puestos: Consulta<Puesto[]> & { recargar: () => void };
  hayFiltros: boolean;
  soloArea: Area | undefined;
  sinAreasActivas: boolean;
  alCrear: () => void;
  alLimpiar: () => void;
  accionesDeArea: (area: Area) => Accion[];
  accionesDePuesto: (puesto: Puesto) => Accion[];
}

// La lista de la pestana elegida con sus estados: error, cargando, vacia o la tabla
function ResultadosCatalogo({ vista, areas, puestos, accionesDeArea, accionesDePuesto, ...vacio }: ResultadosCatalogoProps) {
  const consulta = vista === 'areas' ? areas : puestos;
  return (
    <>
      {consulta.estado === 'error' && (
        <div className={styles.errorCarga}>
          <Alerta>{consulta.error.message}</Alerta>
          <Button variante="secundario" icono={RotateCw} onClick={consulta.recargar}>
            Reintentar
          </Button>
        </div>
      )}
      <ListaCatalogo vista={vista} areas={areas} puestos={puestos} accionesDeArea={accionesDeArea} accionesDePuesto={accionesDePuesto} {...vacio} />
    </>
  );
}

function ListaCatalogo({ vista, areas, puestos, accionesDeArea, accionesDePuesto, ...vacio }: ResultadosCatalogoProps) {
  const consulta = vista === 'areas' ? areas : puestos;
  if (!consulta.datos) return consulta.estado === 'cargando' ? <Skeleton alto={160} /> : null;
  if (consulta.datos.length === 0) return <VacioCatalogo vista={vista} {...vacio} />;
  const cargando = consulta.estado === 'cargando';
  return vista === 'areas' ? (
    <TablaAreas filas={areas.datos ?? []} cargando={cargando} acciones={accionesDeArea} />
  ) : (
    <TablaPuestos filas={puestos.datos ?? []} cargando={cargando} acciones={accionesDePuesto} />
  );
}
