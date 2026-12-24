import { act, renderHook } from '@testing-library/react';
import { usePaginacionLocal } from './usePaginacionLocal';

const numeros = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

describe('usePaginacionLocal', () => {
  it('corta la lista en paginas de 10 por omision y cambia de pagina y de tamano', () => {
    const { result } = renderHook(() => usePaginacionLocal(numeros(25)));
    expect(result.current.pagina).toEqual(numeros(10));
    expect(result.current.paginacion.meta).toEqual({ page: 1, limit: 10, total: 25, totalPages: 3 });

    act(() => result.current.paginacion.alCambiarPagina(3));
    expect(result.current.pagina).toEqual([21, 22, 23, 24, 25]);

    act(() => result.current.paginacion.alCambiarLimite(20));
    expect(result.current.paginacion.meta.page).toBe(1);
    expect(result.current.pagina).toHaveLength(20);
  });

  it('si la lista cambia de tamano, como al filtrar, vuelve a la primera pagina', () => {
    const { result, rerender } = renderHook(({ items }) => usePaginacionLocal(items), { initialProps: { items: numeros(30) } });
    act(() => result.current.paginacion.alCambiarPagina(3));
    rerender({ items: numeros(12) });
    expect(result.current.paginacion.meta.page).toBe(1);
    expect(result.current.pagina).toEqual(numeros(10));
  });
});
