import type { ReactNode } from 'react';
import { Tabla } from '../../../components/ui/Tabla';
import { clasesTabla } from '../../../components/ui/tabla.clases';
import { RotateCw } from 'lucide-react';
import { Alerta } from '../../../components/ui/Alerta';
import { Button } from '../../../components/ui/Button';
import { Skeleton } from '../../../components/ui/Skeleton';
import type { FilaDesglose, NivelDesglose } from '../types/dashboard.types';
import { EJE_NIVEL, NOMBRE_NIVEL } from '../utils/desglose';
import { cifra } from '../utils/cifras';
import { BarrasHorizontales, type FilaBarra } from './Graficas';
import { PanelGrafica } from './PanelGrafica';
import styles from './PorNivel.module.css';

type Medida = (g: FilaDesglose) => { valor: number | null; detalle: string };

//de menor a mayor: lo que hay que atender primero queda arriba. Los grupos sin datos solo van en la tabla
function barras(filas: FilaDesglose[], medir: Medida): FilaBarra[] {
  return filas
    .map((g) => ({ id: String(g.id), etiqueta: g.nombre, ...medir(g) }))
    .filter((f): f is FilaBarra => f.valor !== null)
    .sort((a, b) => a.valor - b.valor || a.etiqueta.localeCompare(b.etiqueta, 'es'));
}

interface PorNivelProps {
  id?: string;
  titulo: string;
  nota: string;
  filas: FilaDesglose[];
  //"Área", "Sucursal": la primera columna de la tabla
  eje: string;
  columna: string;
  medir: Medida;
  unidad: string;
  maximo?: number;
  //bajar un nivel al tocar una barra o el nombre en la tabla
  alElegir?: (fila: FilaDesglose) => void;
}

// Una medida del desglose por el nivel elegido (empresa, marca, sucursal, area o puesto)
function PorNivel({ id, titulo, nota, filas, eje, columna, medir, unidad, maximo, alElegir }: PorNivelProps) {
  const filasBarra = barras(filas, medir);
  const elegir = alElegir
    ? (idFila: string) => {
        const fila = filas.find((f) => String(f.id) === idFila);
        if (fila) alElegir(fila);
      }
    : undefined;

  return (
    <PanelGrafica
      id={id}
      titulo={titulo}
      nota={nota}
      vacio={filasBarra.length === 0 ? 'Sin datos con estos filtros.' : null}
      grafica={<BarrasHorizontales filas={filasBarra} unidad={unidad} maximo={maximo} alElegir={elegir} />}
      tabla={
        <Tabla titulo={titulo}>
          <thead>
            <tr>
              <th scope="col">{eje}</th>
              <th scope="col" className={clasesTabla.numero}>
                {columna}
              </th>
              <th scope="col">Detalle</th>
            </tr>
          </thead>
          <tbody>
            {filas.map((g) => {
              const { valor, detalle } = medir(g);
              return (
                <tr key={g.id}>
                  <td data-etiqueta={eje}>
                    {alElegir ? (
                      <button type="button" className={styles.bajar} onClick={() => alElegir(g)} aria-label={`Ver el detalle de ${g.nombre}`}>
                        {g.nombre}
                      </button>
                    ) : (
                      g.nombre
                    )}
                  </td>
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

//lo que necesitan los paneles que siguen el nivel elegido
export interface VistaDesglose {
  //null: con un puesto elegido ya no hay desglose
  nivel: NivelDesglose | null;
  filas: FilaDesglose[];
  cargando: boolean;
  //no se pudo cargar: se dice y se ofrece reintentar, nunca se muestra como "sin datos"
  error: string | null;
  recargar: () => void;
  alElegir: (fila: FilaDesglose) => void;
}

type PorNivelDesgloseProps = Omit<PorNivelProps, 'titulo' | 'filas' | 'eje' | 'alElegir'> & { titulo: string; desglose: VistaDesglose };

// PorNivel con el titulo del nivel actual ("Cumplimiento de obligatorios por sucursal"), su carga y el caso sin desglose
export function PorNivelDesglose({ desglose, titulo, ...resto }: PorNivelDesgloseProps) {
  return (
    <ConDesglose desglose={desglose} alto={280}>
      <PorNivelListo desglose={desglose} titulo={titulo} {...resto} />
    </ConDesglose>
  );
}

function PorNivelListo({ desglose, titulo, ...resto }: PorNivelDesgloseProps) {
  if (!desglose.nivel) {
    return (
      <PanelGrafica
        id={resto.id}
        titulo={titulo}
        nota={resto.nota}
        vacio="Con un puesto elegido ya no hay desglose: sus personas están en las listas de abajo."
        grafica={null}
        tabla={null}
      />
    );
  }
  return (
    <PorNivel
      {...resto}
      titulo={`${titulo} por ${NOMBRE_NIVEL[desglose.nivel]}`}
      filas={desglose.filas}
      eje={EJE_NIVEL[desglose.nivel]}
      alElegir={desglose.alElegir}
    />
  );
}

// El error o la carga del desglose; con datos, lo de adentro. Un error nunca se tapa con las filas de antes
export function ConDesglose({ desglose, alto, children }: { desglose: VistaDesglose; alto: number; children: ReactNode }) {
  if (desglose.error) return <ErrorDesglose desglose={desglose} />;
  if (desglose.cargando && desglose.filas.length === 0) return <Skeleton alto={alto} />;
  return children;
}

function ErrorDesglose({ desglose }: { desglose: VistaDesglose }) {
  return (
    <div className={styles.error}>
      <Alerta>{desglose.error}</Alerta>
      <Button variante="secundario" icono={RotateCw} onClick={desglose.recargar}>
        Reintentar
      </Button>
    </div>
  );
}
