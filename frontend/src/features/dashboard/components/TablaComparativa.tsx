import { ArrowDown, ArrowUp } from 'lucide-react';
import { useState } from 'react';
import { Paginacion } from '../../../components/ui/Paginacion';
import { Tabla } from '../../../components/ui/Tabla';
import { clasesTabla } from '../../../components/ui/tabla.clases';
import type { FilaDesglose } from '../types/dashboard.types';
import { usePaginacionLocal } from '../../../hooks/usePaginacionLocal';
import { cifra, plural, porcentaje } from '../utils/cifras';
import { LIMITES_DASHBOARD } from '../utils/desglose';
import styles from './TablaComparativa.module.css';

interface Columna {
  clave: string;
  titulo: string;
  //para ordenar; null va al final
  valor: (g: FilaDesglose) => number | null;
  texto: (g: FilaDesglose) => string;
  detalle?: (g: FilaDesglose) => string;
}

const COLUMNAS: Columna[] = [
  {
    clave: 'cumplimiento',
    titulo: 'Cumplimiento',
    valor: (g) => porcentaje(g.cumplimientoObligatorios),
    texto: (g) => cifra(porcentaje(g.cumplimientoObligatorios), ' %'),
    detalle: (g) => `${cifra(g.cumplimientoObligatorios.parte)} de ${cifra(g.cumplimientoObligatorios.total)}`,
  },
  { clave: 'vencidas', titulo: 'Vencidas', valor: (g) => g.vencidas, texto: (g) => cifra(g.vencidas) },
  {
    clave: 'participacion',
    titulo: 'Participación',
    valor: (g) => porcentaje(g.participacion),
    texto: (g) => cifra(porcentaje(g.participacion), ' %'),
    detalle: (g) => plural(g.participacion.total, 'empleado', 'empleados'),
  },
  { clave: 'certificados', titulo: 'Certificados', valor: (g) => g.certificados, texto: (g) => cifra(g.certificados) },
  { clave: 'horas', titulo: 'Horas', valor: (g) => g.horas, texto: (g) => cifra(g.horas, ' h') },
  {
    clave: 'primerIntento',
    titulo: 'Aprobación al 1.er intento',
    valor: (g) => porcentaje(g.aprobacionPrimerIntento),
    texto: (g) => cifra(porcentaje(g.aprobacionPrimerIntento), ' %'),
    detalle: (g) => plural(g.aprobacionPrimerIntento.total, 'intento', 'intentos'),
  },
];

interface Orden {
  clave: string;
  asc: boolean;
}

function ordenar(filas: FilaDesglose[], orden: Orden): FilaDesglose[] {
  const columna = COLUMNAS.find((c) => c.clave === orden.clave);
  if (!columna) return [...filas].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es') * (orden.asc ? 1 : -1));
  return [...filas].sort((a, b) => {
    const va = columna.valor(a);
    const vb = columna.valor(b);
    if (va === null || vb === null) return va === vb ? 0 : va === null ? 1 : -1;
    return (va - vb) * (orden.asc ? 1 : -1) || a.nombre.localeCompare(b.nombre, 'es');
  });
}

interface TablaComparativaProps {
  filas: FilaDesglose[];
  //"Empresa", "Sucursal"…
  eje: string;
  //"empresas", "sucursales"…: para la paginacion
  nombrePlural: string;
  alElegir?: (fila: FilaDesglose) => void;
}

// Comparativo: cada grupo del nivel con sus indicadores; por omision, de peor a mejor cumplimiento
//con muchos grupos se pagina despues de ordenar
export function TablaComparativa({ filas, eje, nombrePlural, alElegir }: TablaComparativaProps) {
  const [orden, setOrden] = useState<Orden>({ clave: 'cumplimiento', asc: true });
  const { pagina, meta, alCambiarPagina, alCambiarLimite } = usePaginacionLocal(ordenar(filas, orden), LIMITES_DASHBOARD[0]);

  function encabezado(clave: string, titulo: string, numero: boolean) {
    const activa = orden.clave === clave;
    const Flecha = orden.asc ? ArrowUp : ArrowDown;
    return (
      <th key={clave} scope="col" className={numero ? clasesTabla.numero : undefined} aria-sort={activa ? (orden.asc ? 'ascending' : 'descending') : 'none'}>
        <button type="button" className={styles.ordenar} onClick={() => {
            setOrden({ clave, asc: activa ? !orden.asc : true });
            alCambiarPagina(1);
          }}>
          {titulo}
          {activa && <Flecha size={14} strokeWidth={2} aria-hidden="true" />}
        </button>
      </th>
    );
  }

  return (
    <div>
      <Tabla titulo={`Comparativo por ${eje.toLowerCase()}`}>
        <thead>
          <tr>
            {encabezado('nombre', eje, false)}
            {COLUMNAS.map((c) => encabezado(c.clave, c.titulo, true))}
          </tr>
        </thead>
        <tbody>
          {pagina.map((g) => (
            <tr key={g.id}>
              <td data-etiqueta={eje}>
                {alElegir ? (
                  <button type="button" className={styles.bajar} onClick={() => alElegir(g)} aria-label={`Ver el detalle de ${g.nombre}`}>
                    {g.nombre}
                  </button>
                ) : (
                  <strong>{g.nombre}</strong>
                )}
              </td>
              {COLUMNAS.map((c) => (
                <td key={c.clave} data-etiqueta={c.titulo} className={`${clasesTabla.numero} cifras-tabulares`}>
                  {c.texto(g)}
                  {c.detalle && <span className={clasesTabla.secundario}>{c.detalle(g)}</span>}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </Tabla>
      {meta.total > LIMITES_DASHBOARD[0] && (
        <Paginacion meta={meta} nombre={nombrePlural} limites={LIMITES_DASHBOARD} alCambiarPagina={alCambiarPagina} alCambiarLimite={alCambiarLimite} />
      )}
    </div>
  );
}
