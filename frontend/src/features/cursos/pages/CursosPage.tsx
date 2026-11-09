import { BookOpen, Plus, RotateCw, SearchX } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { Alerta } from '../../../components/ui/Alerta';
import { Button } from '../../../components/ui/Button';
import { CampoBusqueda } from '../../../components/ui/CampoBusqueda';
import { ChipsFiltro } from '../../../components/ui/ChipsFiltro';
import { EstadoVacio } from '../../../components/ui/EstadoVacio';
import { EncabezadoPagina } from '../../../components/ui/EncabezadoPagina';
import pagina from '../../../components/ui/Pagina.module.css';
import { Paginacion } from '../../../components/ui/Paginacion';
import { PanelLateral } from '../../../components/ui/PanelLateral';
import { Select } from '../../../components/ui/Select';
import { Skeleton } from '../../../components/ui/Skeleton';
import { mostrarToast } from '../../../components/ui/toast.store';
import { useConsulta } from '../../../hooks/useConsulta';
import { puede } from '../../../utils/permisos';
import { useAuthStore } from '../../auth/stores/auth.store';
import { sucursalesService } from '../../empresas/services/sucursales.service';
import { FormularioCurso, type CambiosCurso } from '../components/FormularioCurso';
import { TarjetaCurso } from '../components/TarjetaCurso';
import { cursosService } from '../services/cursos.service';
import type { FiltrosCursos } from '../types/cursos.types';
import { guardarPortada } from '../utils/curso';
import styles from './CursosPage.module.css';

const OPCIONES_ESTADO: { valor: FiltrosCursos['estado']; etiqueta: string }[] = [
  { valor: 'todos', etiqueta: 'Todos' },
  { valor: 'BORRADOR', etiqueta: 'Borradores' },
  { valor: 'PUBLICADO', etiqueta: 'Publicados' },
  { valor: 'ARCHIVADO', etiqueta: 'Archivados' },
];

const ESTADOS = ['BORRADOR', 'PUBLICADO', 'ARCHIVADO'];

function leerFiltros(params: URLSearchParams): FiltrosCursos {
  const estado = params.get('estado') ?? '';
  return {
    page: Number(params.get('page')) || 1,
    limit: Number(params.get('limit')) || 20,
    search: params.get('search') ?? '',
    estado: ESTADOS.includes(estado) ? (estado as FiltrosCursos['estado']) : 'todos',
    marcaId: params.get('marcaId') ?? '',
    sucursalId: params.get('sucursalId') ?? '',
  };
}

// Catalogo de cursos del administrador. Los filtros viven en la URL.
export function CursosPage() {
  const usuario = useAuthStore((s) => s.usuario);
  const [params, setParams] = useSearchParams();
  const filtros = useMemo(() => leerFiltros(params), [params]);
  const hayFiltros = filtros.search !== '' || filtros.estado !== 'todos' || filtros.marcaId !== '' || filtros.sucursalId !== '';
  const navegar = useNavigate();
  const [nuevo, setNuevo] = useState(false);

  const consulta = useConsulta(useCallback(() => cursosService.listar(filtros), [filtros]));
  //las del alcance: todas para el superusuario; las marcas salen de ellas
  const sucursales = useConsulta(useCallback(() => sucursalesService.listarEnAlcance(), []));
  const marcas = [...new Map((sucursales.datos ?? []).map((s) => [s.marca.id, s.marca])).values()].sort((a, b) =>
    a.nombre.localeCompare(b.nombre, 'es'),
  );
  const gestionar = puede(usuario, 'CURSOS_GESTIONAR');

  const cambiarFiltros = useCallback(
    (cambios: Partial<FiltrosCursos>) => {
      const siguientes = { ...filtros, page: 1, ...cambios };
      const nuevos = new URLSearchParams();
      if (siguientes.page > 1) nuevos.set('page', String(siguientes.page));
      if (siguientes.limit !== 20) nuevos.set('limit', String(siguientes.limit));
      if (siguientes.search) nuevos.set('search', siguientes.search);
      if (siguientes.estado !== 'todos') nuevos.set('estado', siguientes.estado);
      if (siguientes.marcaId) nuevos.set('marcaId', siguientes.marcaId);
      if (siguientes.sucursalId) nuevos.set('sucursalId', siguientes.sucursalId);
      setParams(nuevos, { replace: true });
    },
    [filtros, setParams],
  );
  const buscar = useCallback((search: string) => cambiarFiltros({ search }), [cambiarFiltros]);

  // Como en Udemy, al crear el curso se pasa a su editor para agregarle temas y materiales
  async function crear({ datos, portada }: CambiosCurso) {
    const creado = await cursosService.crear(datos);
    await guardarPortada(creado.id, portada);
    mostrarToast('Curso creado en borrador');
    navegar(`/cursos/${creado.id}/editar`);
  }

  const resultado = consulta.datos;
  const botonNuevo = gestionar && (
    <Button icono={Plus} onClick={() => setNuevo(true)}>
      Nuevo curso
    </Button>
  );

  return (
    <>
      <EncabezadoPagina
        etiqueta="Formación"
        titulo="Cursos"
        descripcion={
          gestionar
            ? 'Crea cursos y organízalos en temas con sus materiales y evaluaciones.'
            : 'Los cursos que creas y los que llegan a tus sucursales.'
        }
        acciones={botonNuevo}
      />

      <div className={styles.filtros}>
        <CampoBusqueda etiqueta="Buscar cursos" placeholder="Buscar por título" valor={filtros.search} alBuscar={buscar} />
        {marcas.length > 1 && (
          <Select
            etiqueta="Marca"
            className={pagina.filtroLista}
            textoVacio="Todas las marcas"
            opciones={marcas.map((m) => ({ valor: m.id, etiqueta: m.nombre }))}
            value={filtros.marcaId}
            onChange={(e) => cambiarFiltros({ marcaId: e.target.value })}
          />
        )}
        {sucursales.datos && sucursales.datos.length > 1 && (
          <Select
            etiqueta="Sucursal"
            className={pagina.filtroLista}
            textoVacio="Todas las sucursales"
            opciones={sucursales.datos.map((s) => ({ valor: s.id, etiqueta: `${s.nombre} · ${s.empresa.nombre}` }))}
            value={filtros.sucursalId}
            onChange={(e) => cambiarFiltros({ sucursalId: e.target.value })}
          />
        )}
        <ChipsFiltro etiqueta="Estado" opciones={OPCIONES_ESTADO} valor={filtros.estado} alCambiar={(estado) => cambiarFiltros({ estado })} />
      </div>

      {consulta.estado === 'error' && (
        <div className={pagina.errorCarga}>
          <Alerta>{consulta.error.message}</Alerta>
          <Button variante="secundario" icono={RotateCw} onClick={consulta.recargar}>
            Reintentar
          </Button>
        </div>
      )}

      {!resultado && consulta.estado === 'cargando' && (
        <div className={styles.cuadricula}>
          {[1, 2, 3].map((n) => (
            <Skeleton key={n} alto={300} />
          ))}
        </div>
      )}

      {resultado && resultado.meta.total === 0 && !hayFiltros && (
        <EstadoVacio icono={BookOpen} titulo="Aún no hay cursos" accion={botonNuevo}>
          <p>
            {gestionar
              ? 'Crea el primer curso con su portada y calificación mínima. Nace en borrador: después le agregas temas y materiales, y su duración se calcula con los videos.'
              : 'Aquí verás los cursos que creas y los que llegan a tus sucursales.'}
          </p>
        </EstadoVacio>
      )}

      {resultado && resultado.meta.total === 0 && hayFiltros && (
        <EstadoVacio
          icono={SearchX}
          titulo="Ningún curso coincide con la búsqueda"
          accion={
            <Button variante="secundario" onClick={() => setParams({}, { replace: true })}>
              Limpiar filtros
            </Button>
          }
        >
          <p>Revisa el texto o cambia el estado, la marca o la sucursal.</p>
        </EstadoVacio>
      )}

      {resultado && resultado.meta.total > 0 && (
        <div aria-busy={consulta.estado === 'cargando'}>
          <ul className={styles.cuadricula} aria-label="Cursos">
            {resultado.data.map((curso) => (
              <li key={curso.id}>
                <TarjetaCurso curso={curso} />
              </li>
            ))}
          </ul>
          <Paginacion
            meta={resultado.meta}
            nombre="cursos"
            alCambiarPagina={(page) => cambiarFiltros({ page })}
            alCambiarLimite={(limit) => cambiarFiltros({ limit })}
          />
        </div>
      )}

      <PanelLateral
        abierto={nuevo}
        titulo="Nuevo curso"
        descripcion="Nace en borrador. Al crearlo pasas a su editor para agregar temas y materiales."
        alCerrar={() => setNuevo(false)}
      >
        {nuevo && <FormularioCurso alGuardar={crear} alCancelar={() => setNuevo(false)} />}
      </PanelLateral>
    </>
  );
}
