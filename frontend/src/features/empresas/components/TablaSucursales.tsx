import { CircleAlert } from 'lucide-react';
import { Chip } from '../../../components/ui/Chip';
import { MenuAcciones, type Accion } from '../../../components/ui/MenuAcciones';
import { Tabla } from '../../../components/ui/Tabla';
import { clasesTabla } from '../../../components/ui/tabla.clases';
import type { Sucursal } from '../types/empresas.types';
import { EstadoEmpresa } from './FichaEmpresa';

export function TablaSucursales({ titulo, sucursales, acciones }: { titulo: string; sucursales: Sucursal[]; acciones: (s: Sucursal) => Accion[] }) {
  return (
    <Tabla titulo={titulo}>
      <thead>
        <tr>
          <th scope="col">Sucursal</th>
          <th scope="col">Marca</th>
          <th scope="col">Administradores</th>
          <th scope="col" className={clasesTabla.numero}>
            Empleados activos
          </th>
          <th scope="col">Estado</th>
          <th scope="col" className={clasesTabla.acciones}>
            <span className="solo-lector">Acciones</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {sucursales.map((sucursal) => (
          <tr key={sucursal.id}>
            <td>
              <strong>{sucursal.nombre}</strong>
              {sucursal.direccion && <span className={clasesTabla.secundario}>{sucursal.direccion}</span>}
            </td>
            <td data-etiqueta="Marca">{sucursal.marca.nombre}</td>
            <td data-etiqueta="Administradores">
              {sucursal.administradores.length > 0 ? (
                sucursal.administradores.map((a) => a.nombre).join(', ')
              ) : (
                <Chip tono="aviso" icono={CircleAlert}>
                  Sin administrador
                </Chip>
              )}
            </td>
            <td data-etiqueta="Empleados activos" className={clasesTabla.numero}>
              {sucursal.empleadosActivos.toLocaleString('es-MX')}
            </td>
            <td data-etiqueta="Estado">
              <EstadoEmpresa activo={sucursal.activo} />
            </td>
            <td className={`${clasesTabla.acciones} ${clasesTabla.soloMenu}`}>
              <MenuAcciones etiqueta={`Acciones de ${sucursal.nombre}`} acciones={acciones(sucursal)} />
            </td>
          </tr>
        ))}
      </tbody>
    </Tabla>
  );
}
