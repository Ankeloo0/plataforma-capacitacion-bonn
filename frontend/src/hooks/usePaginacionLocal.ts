import { useState } from 'react';
import type { MetaPaginacion } from '../components/ui/Paginacion';

//pagina en el navegador una lista que ya llego completa. Si la lista cambia de tamano vuelve a la primera pagina;
//si la pagina actual se queda sin filas, muestra la ultima. `paginacion` va tal cual a <Paginacion {...paginacion} />
export function usePaginacionLocal<T>(items: T[], limiteInicial = 10) {
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(limiteInicial);
  const [total, setTotal] = useState(items.length);
  if (total !== items.length) {
    setTotal(items.length);
    setPage(1);
  }

  const totalPages = Math.ceil(items.length / limit);
  const actual = Math.min(page, Math.max(1, totalPages));
  const meta: MetaPaginacion = { page: actual, limit, total: items.length, totalPages };

  return {
    pagina: items.slice((actual - 1) * limit, actual * limit),
    paginacion: {
      meta,
      alCambiarPagina: setPage,
      alCambiarLimite: (nuevo: number) => {
        setLimit(nuevo);
        setPage(1);
      },
    },
  };
}
