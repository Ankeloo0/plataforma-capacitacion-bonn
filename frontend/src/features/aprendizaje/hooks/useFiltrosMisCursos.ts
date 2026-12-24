import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router';
import type { FiltrosMisCursos } from '../types/aprendizaje.types';

const FILTROS = ['obligatorios', 'enProceso', 'porVencer', 'completados'];

function leerFiltros(params: URLSearchParams): FiltrosMisCursos {
  const filtro = params.get('filtro') ?? '';
  return {
    page: Number(params.get('page')) || 1,
    limit: Number(params.get('limit')) || 20,
    search: params.get('search') ?? '',
    filtro: FILTROS.includes(filtro) ? (filtro as FiltrosMisCursos['filtro']) : 'todos',
  };
}

//los filtros de mis cursos viven en la URL
export function useFiltrosMisCursos() {
  const [params, setParams] = useSearchParams();
  const filtros = useMemo(() => leerFiltros(params), [params]);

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

  const limpiar = useCallback(() => setParams({}, { replace: true }), [setParams]);

  return { filtros, cambiarFiltros, limpiar };
}
