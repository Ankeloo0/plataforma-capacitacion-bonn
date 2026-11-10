import { Tabla } from '../../../components/ui/Tabla';
import { clasesTabla } from '../../../components/ui/tabla.clases';
import type { AreaDashboard } from '../types/dashboard.types';
import { cifra } from '../utils/cifras';
import { BarrasHorizontales, type FilaBarra } from './Graficas';
import { PanelGrafica } from './PanelGrafica';

//de menor a mayor: lo que hay que atender primero queda arriba. Las areas sin datos solo van en la tabla
function barrasPorArea(areas: AreaDashboard[], medir: (a: AreaDashboard) => { valor: number | null; detalle: string }): FilaBarra[] {
  return areas
    .map((a) => ({ id: a.id, etiqueta: a.nombre, ...medir(a) }))
    .filter((f): f is FilaBarra => f.valor !== null)
    .sort((a, b) => a.valor - b.valor || a.etiqueta.localeCompare(b.etiqueta, 'es'));
}

interface PorAreaProps {
  id?: string;
  titulo: string;
  nota: string;
  areas: AreaDashboard[];
  columna: string;
  medir: (a: AreaDashboard) => { valor: number | null; detalle: string };
  unidad: string;
  maximo?: number;
}

export function PorArea({ id, titulo, nota, areas, columna, medir, unidad, maximo }: PorAreaProps) {
  const filas = barrasPorArea(areas, medir);
  return (
    <PanelGrafica
      id={id}
      titulo={titulo}
      nota={nota}
      vacio={filas.length === 0 ? 'Sin datos con estos filtros.' : null}
      grafica={<BarrasHorizontales filas={filas} unidad={unidad} maximo={maximo} />}
      tabla={
        <Tabla titulo={titulo}>
          <thead>
            <tr>
              <th scope="col">Área</th>
              <th scope="col" className={clasesTabla.numero}>
                {columna}
              </th>
              <th scope="col">Detalle</th>
            </tr>
          </thead>
          <tbody>
            {areas.map((a) => {
              const { valor, detalle } = medir(a);
              return (
                <tr key={a.id}>
                  <td data-etiqueta="Área">{a.nombre}</td>
                  <td data-etiqueta={columna} className={`${clasesTabla.numero} cifras-tabulares`}>
                    {cifra(valor, unidad)}
                  </td>
                  <td data-etiqueta="Detalle">{detalle}</td>
                </tr>
              );
            })}
          </tbody>
        </Tabla>
      }
    />
  );
}
