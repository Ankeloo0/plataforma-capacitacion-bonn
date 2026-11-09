import { BookOpen, RotateCw, SearchX } from 'lucide-react';
import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { Alerta } from '../../../components/ui/Alerta';
import { Button } from '../../../components/ui/Button';
import { CampoBusqueda } from '../../../components/ui/CampoBusqueda';
import { ChipsFiltro } from '../../../components/ui/ChipsFiltro';
import { EstadoVacio } from '../../../components/ui/EstadoVacio';
import pagina from '../../../components/ui/Pagina.module.css';
import { Paginacion } from '../../../components/ui/Paginacion';
import { Skeleton } from '../../../components/ui/Skeleton';
import { useConsulta } from '../../../hooks/useConsulta';
import { fechaDia } from '../../../utils/formato';
import { TarjetaMiCurso } from '../../aprendizaje/components/TarjetaMiCurso';
import { aprendizajeService } from '../../aprendizaje/services/aprendizaje.service';
import type { FiltrosMisCursos, MiCurso } from '../../aprendizaje/types/aprendizaje.types';
import { useAuthStore } from '../../auth/stores/auth.store';
import type { Perfil } from '../../auth/types/auth.types';
import { HeroEmpleado, type ConteosEmpleado } from '../components/HeroEmpleado';
import styles from './InicioEmpleadoPage.module.css';

const OPCIONES_FILTRO: { valor: FiltrosMisCursos['filtro']; etiqueta: string }[] = [
  { valor: 'todos', etiqueta: 'Todos' },
  { valor: 'obligatorios', etiqueta: 'Obligatorios' },
  { valor: 'enProceso', etiqueta: 'En proceso' },
  { valor: 'porVencer', etiqueta: 'Por vencer' },
  { valor: 'completados', etiqueta: 'Completados' },
];

const FILTROS = ['obligatorios', 'enProceso', 'porVencer', 'completados'];

//sin busqueda, el vacio dice que filtro no tiene cursos
const VACIO_DEL_FILTRO: Partial<Record<FiltrosMisCursos['filtro'], string>> = {
  porVencer: 'No tienes cursos por vencer',
  enProceso: 'No tienes cursos en proceso',
  completados: 'Aún no tienes cursos completados',
};

function leerFiltros(params: URLSearchParams): FiltrosMisCursos {
  const filtro = params.get('filtro') ?? '';
  return {
    page: Number(params.get('page')) || 1,
    limit: Number(params.get('limit')) || 20,
    search: params.get('search') ?? '',
    filtro: FILTROS.includes(filtro) ? (filtro as FiltrosMisCursos['filtro']) : 'todos',
  };
}

const OBLIGATORIOS: FiltrosMisCursos = { page: 1, limit: 1, search: '', filtro: 'obligatoriosPendientes' };

// Inicio del empleado: su saludo, lo obligatorio pendiente y sus cursos en tarjetas.
// Obligatorios y proximos a vencer primero; los filtros viven en la URL.
export function InicioEmpleadoPage() {
  const usuario = useAuthStore((s) => s.usuario);
  const [params, setParams] = useSearchParams();
  const filtros = useMemo(() => leerFiltros(params), [params]);
  const hayFiltros = filtros.search !== '' || filtros.filtro !== 'todos';

  const consulta = useConsulta(useCallback(() => aprendizajeService.listar(filtros), [filtros]));
  //el primero es el obligatorio que vence antes
  const obligatorios = useConsulta(useCallback(() => aprendizajeService.listar(OBLIGATORIOS), []));
  const conteos = useConsulta(contarMisCursos);

  const cambiarFiltros = useCallback(
    (cambios: Partial<FiltrosMisCursos>) => {
      const siguientes = { ...filtros, page: 1, ...cambios };
      const nuevos = new URLSearchParams();
      if (siguientes.page > 1) nuevos.set('page', String(siguientes.page));
      if (siguientes.limit !== 20) nuevos.set('limit', String(siguientes.limit));
      if (siguientes.search) nuevos.set('search', siguientes.search);
      if (siguientes.filtro !== 'todos') nuevos.set('filtro', siguientes.filtro);
      setParams(nuevos, { replace: true });
    },
    [filtros, setParams],
  );
  const buscar = useCallback((search: string) => cambiarFiltros({ search }), [cambiarFiltros]);

  if (!usuario) return null;
  const resultado = consulta.datos;

  return (
    <>
      <HeroEmpleado
        nombre={usuario.nombres}
        alcance={alcanceDelEmpleado(usuario)}
        resumen={obligatorios.datos ? resumenObligatorios(obligatorios.datos.meta.total, obligatorios.datos.data[0]) : null}
        conteos={unirConteos(conteos.datos, obligatorios.datos?.meta.total)}
        alFiltrar={(filtro) => cambiarFiltros({ filtro, search: '' })}
      />

      <section aria-labelledby="mis-cursos">
        <div className={styles.encabezadoSeccion}>
          <span className="etiqueta-seccion">Formación</span>
          <h2 id="mis-cursos" className={styles.tituloSeccion}>
            Mis cursos
          </h2>
        </div>

        <div className={styles.filtros}>
          <CampoBusqueda etiqueta="Buscar en mis cursos" placeholder="Buscar por título" valor={filtros.search} alBuscar={buscar} />
          <ChipsFiltro etiqueta="Mostrar" opciones={OPCIONES_FILTRO} valor={filtros.filtro} alCambiar={(filtro) => cambiarFiltros({ filtro })} />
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
          <div className={styles.cuadricula} aria-busy="true" aria-label="Cargando mis cursos">
            {[1, 2, 3].map((n) => (
              <Skeleton key={n} alto={340} />
            ))}
          </div>
        )}

        {resultado && resultado.meta.total === 0 && !hayFiltros && (
          <EstadoVacio icono={BookOpen} titulo="Aún no tienes cursos asignados">
            <p>Cuando tu empresa te asigne un curso, aparecerá aquí con la fecha límite para terminarlo.</p>
          </EstadoVacio>
        )}

        {resultado && resultado.meta.total === 0 && hayFiltros && (
          <EstadoVacio
            icono={SearchX}
            titulo={(!filtros.search && VACIO_DEL_FILTRO[filtros.filtro]) || 'Ningún curso coincide con la búsqueda'}
            accion={
              <Button variante="secundario" onClick={() => setParams({}, { replace: true })}>
                Ver todos mis cursos
              </Button>
            }
          >
            <p>Revisa el texto o elige otro filtro.</p>
          </EstadoVacio>
        )}

        {resultado && resultado.meta.total > 0 && (
          <div aria-busy={consulta.estado === 'cargando'}>
            <ul className={styles.cuadricula} aria-label="Mis cursos">
              {resultado.data.map((curso) => (
                <li key={curso.id}>
                  <TarjetaMiCurso curso={curso} />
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
      </section>
    </>
  );
}

//"Tienes 2 cursos obligatorios pendientes. El más próximo vence el 12 oct 2026."
function resumenObligatorios(total: number, primero: MiCurso | undefined): string {
  if (total === 0) return 'No tienes cursos obligatorios pendientes.';
  const cuantos = total === 1 ? 'Tienes 1 curso obligatorio pendiente.' : `Tienes ${total} cursos obligatorios pendientes.`;
  if (!primero?.fechaLimite) return cuantos;
  if (primero.estado === 'VENCIDO') return `${cuantos} Uno venció el ${fechaDia(primero.fechaLimite)}.`;
  return `${cuantos} ${total === 1 ? 'Vence' : 'El más próximo vence'} el ${fechaDia(primero.fechaLimite)}.`;
}

//cuantos cursos tiene en cada estado; solo se pide el total de cada filtro
async function contarMisCursos(): Promise<Omit<ConteosEmpleado, 'obligatoriosPendientes'>> {
  const total = (filtro: FiltrosMisCursos['filtro']) => aprendizajeService.listar({ page: 1, limit: 1, search: '', filtro }).then((p) => p.meta.total);
  const [obligatorios, enProceso, porVencer, completados] = await Promise.all([total('obligatorios'), total('enProceso'), total('porVencer'), total('completados')]);
  return { obligatorios, enProceso, porVencer, completados };
}

//"Asesor de servicio · VW Bonn Oaxaca · Grupo Bonn"
function alcanceDelEmpleado({ sucursal, empleado }: Perfil): string | null {
  if (!sucursal) return null;
  return `${empleado ? `${empleado.puesto.nombre} · ` : ''}${sucursal.nombre} · ${sucursal.empresa.nombre}`;
}

function unirConteos(conteos: Omit<ConteosEmpleado, 'obligatoriosPendientes'> | null, pendientes: number | undefined): ConteosEmpleado | null {
  if (!conteos || pendientes === undefined) return null;
  return { ...conteos, obligatoriosPendientes: pendientes };
}
