import { Paginacion } from '../../../components/ui/Paginacion';
import { Tabla } from '../../../components/ui/Tabla';
import { usePaginacionLocal } from '../../../hooks/usePaginacionLocal';
import type { SucursalResumen } from '../../auth/types/auth.types';

//de solo lectura: las sucursales se dan de alta en SAB. Con mas de 10, por paginas
export function TablaSucursales({ titulo, sucursales }: { titulo: string; sucursales: SucursalResumen[] }) {
  const { pagina, paginacion } = usePaginacionLocal(sucursales);
  return (
    <>
      <Tabla titulo={titulo}>
        <thead>
          <tr>
            <th scope="col">Sucursal</th>
            <th scope="col">Marca</th>
          </tr>
        </thead>
        <tbody>
          {pagina.map((sucursal) => (
            <tr key={sucursal.id}>
              <td>
                <strong>{sucursal.nombre}</strong>
              </td>
              <td data-etiqueta="Marca">{sucursal.marca.nombre}</td>
            </tr>
          ))}
        </tbody>
      </Tabla>
      {sucursales.length > 10 && <Paginacion {...paginacion} nombre="sucursales" />}
    </>
  );
}
