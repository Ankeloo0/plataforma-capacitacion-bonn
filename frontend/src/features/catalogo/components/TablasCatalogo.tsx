import { CircleCheck, CircleMinus } from 'lucide-react';
import { Chip } from '../../../components/ui/Chip';
import { MenuAcciones, type Accion } from '../../../components/ui/MenuAcciones';
import pagina from '../../../components/ui/Pagina.module.css';
import { Tabla } from '../../../components/ui/Tabla';
import { clasesTabla } from '../../../components/ui/tabla.clases';
import type { Area, Puesto } from '../types/catalogo.types';
import { textoUso } from '../utils/uso';

interface TablaProps<T> {
  filas: T[];
  cargando: boolean;
  acciones: (fila: T) => Accion[];
}

export function TablaAreas({ filas, cargando, acciones }: TablaProps<Area>) {
  return (
    <div aria-busy={cargando}>
      <Tabla titulo="Áreas del catálogo">
        <thead>
          <tr>
            <th scope="col">Área</th>
            <th scope="col" className={clasesTabla.numero}>
              Puestos activos
            </th>
            <th scope="col">En uso</th>
            <th scope="col">Estado</th>
            <th scope="col" className={clasesTabla.acciones}>
              <span className="solo-lector">Acciones</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {filas.map((area) => (
            <tr key={area.id}>
              <td>
                <strong>{area.nombre}</strong>
                {area.descripcion && <span className={clasesTabla.secundario}>{area.descripcion}</span>}
              </td>
              <td data-etiqueta="Puestos activos" className={clasesTabla.numero}>
                {area.puestosActivos}
                {area.puestos > area.puestosActivos && <span className={clasesTabla.secundario}>de {area.puestos}</span>}
              </td>
              <td data-etiqueta="En uso">
                <Uso uso={area.uso} />
              </td>
              <td data-etiqueta="Estado">
                <EstadoCatalogo activo={area.activo} femenino />
              </td>
              <td className={`${clasesTabla.acciones} ${clasesTabla.soloMenu}`}>
                <MenuAcciones etiqueta={`Acciones de ${area.nombre}`} acciones={acciones(area)} />
              </td>
            </tr>
          ))}
        </tbody>
      </Tabla>
    </div>
  );
}

export function TablaPuestos({ filas, cargando, acciones }: TablaProps<Puesto>) {
  return (
    <div aria-busy={cargando}>
      <Tabla titulo="Puestos del catálogo">
        <thead>
          <tr>
            <th scope="col">Puesto</th>
            <th scope="col">Área</th>
            <th scope="col">En uso</th>
            <th scope="col">Estado</th>
            <th scope="col" className={clasesTabla.acciones}>
              <span className="solo-lector">Acciones</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {filas.map((puesto) => (
            <tr key={puesto.id}>
              <td>
                <strong>{puesto.nombre}</strong>
                {puesto.descripcion && <span className={clasesTabla.secundario}>{puesto.descripcion}</span>}
              </td>
              <td data-etiqueta="Área">{puesto.area.nombre}</td>
              <td data-etiqueta="En uso">
                <Uso uso={puesto.uso} />
              </td>
              <td data-etiqueta="Estado">
                <EstadoCatalogo activo={puesto.activo} />
              </td>
              <td className={`${clasesTabla.acciones} ${clasesTabla.soloMenu}`}>
                <MenuAcciones etiqueta={`Acciones de ${puesto.nombre}`} acciones={acciones(puesto)} />
              </td>
            </tr>
          ))}
        </tbody>
      </Tabla>
    </div>
  );
}

//sin empleados se lee tenue
function Uso({ uso }: { uso: Area['uso'] }) {
  return uso.empleados === 0 ? <span className={pagina.sinDato}>{textoUso(uso)}</span> : <>{textoUso(uso)}</>;
}

function EstadoCatalogo({ activo, femenino = false }: { activo: boolean; femenino?: boolean }) {
  return activo ? (
    <Chip tono="exito" icono={CircleCheck}>
      {femenino ? 'Activa' : 'Activo'}
    </Chip>
  ) : (
    <Chip icono={CircleMinus}>{femenino ? 'Inactiva' : 'Inactivo'}</Chip>
  );
}
