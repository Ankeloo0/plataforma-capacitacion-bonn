import { BookOpen, RotateCw, SearchX } from 'lucide-react';
import { useCallback } from 'react';
import { Alerta } from '../../../components/ui/Alerta';
import { Button } from '../../../components/ui/Button';
import { CampoBusqueda } from '../../../components/ui/CampoBusqueda';
import { ChipsFiltro } from '../../../components/ui/ChipsFiltro';
import { EstadoVacio } from '../../../components/ui/EstadoVacio';
import pagina from '../../../components/ui/Pagina.module.css';
import { Paginacion } from '../../../components/ui/Paginacion';
import { Skeleton } from '../../../components/ui/Skeleton';
import { useConsulta } from '../../../hooks/useConsulta';
import { aprendizajeService } from '../services/aprendizaje.service';
import type { FiltrosMisCursos } from '../types/aprendizaje.types';
import { TarjetaMiCurso } from './TarjetaMiCurso';
import styles from './ListaMisCursos.module.css';

const OPCIONES_FILTRO: { valor: FiltrosMisCursos['filtro']; etiqueta: string }[] = [
  { valor: 'todos', etiqueta: 'Todos' },
  { valor: 'obligatorios', etiqueta: 'Obligatorios' },
  { valor: 'enProceso', etiqueta: 'En proceso' },
  { valor: 'porVencer', etiqueta: 'Por vencer' },
  { valor: 'completados', etiqueta: 'Completados' },
];

//sin busqueda, el vacio dice que filtro no tiene cursos
const VACIO_DEL_FILTRO: Partial<Record<FiltrosMisCursos['filtro'], string>> = {
  porVencer: 'No tienes cursos por vencer',
  enProceso: 'No tienes cursos en proceso',
  completados: 'Aún no tienes cursos completados',
};

interface ListaMisCursosProps {
  filtros: FiltrosMisCursos;
  cambiarFiltros: (cambios: Partial<FiltrosMisCursos>) => void;
  limpiar: () => void;
}

// Los cursos que recibe quien entro, en tarjetas, con busqueda y filtros.
// Obligatorios y proximos a vencer primero
export function ListaMisCursos({ filtros, cambiarFiltros, limpiar }: ListaMisCursosProps) {
  const hayFiltros = filtros.search !== '' || filtros.filtro !== 'todos';
  const consulta = useConsulta(useCallback(() => aprendizajeService.listar(filtros), [filtros]));
  const buscar = useCallback((search: string) => cambiarFiltros({ search }), [cambiarFiltros]);
  const resultado = consulta.datos;

  return (
    <>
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
            <Button variante="secundario" onClick={limpiar}>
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
    </>
  );
}
