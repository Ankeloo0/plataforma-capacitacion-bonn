import { Tabla } from '../../../components/ui/Tabla';
import type { SucursalResumen } from '../../auth/types/auth.types';

//de solo lectura: las sucursales se dan de alta en SAB
export function TablaSucursales({ titulo, sucursales }: { titulo: string; sucursales: SucursalResumen[] }) {
  return (
    <Tabla titulo={titulo}>
      <thead>
        <tr>
          <th scope="col">Sucursal</th>
          <th scope="col">Marca</th>
        </tr>
      </thead>
      <tbody>
        {sucursales.map((sucursal) => (
          <tr key={sucursal.id}>
            <td>
              <strong>{sucursal.nombre}</strong>
            </td>
            <td data-etiqueta="Marca">{sucursal.marca.nombre}</td>
          </tr>
        ))}
      </tbody>
    </Tabla>
  );
}
