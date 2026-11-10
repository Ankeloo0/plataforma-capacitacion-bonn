import { useId } from 'react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { cifra } from '../utils/cifras';
import { textoMes } from '../utils/periodo';
import styles from './Graficas.module.css';

export interface FilaBarra {
  id: string;
  etiqueta: string;
  valor: number;
  //lo que explica el valor en el tooltip: "3 de 12 asignaciones"
  detalle: string;
}

const EJE = { fill: 'var(--gris-600)', fontSize: 12 };
const ALTO_FILA = 36;
const LARGO_ETIQUETA = 22;

function recortar(texto: string): string {
  return texto.length > LARGO_ETIQUETA ? `${texto.slice(0, LARGO_ETIQUETA - 1)}…` : texto;
}

interface ContenidoTooltip {
  active?: boolean;
  payload?: readonly { payload?: unknown }[];
}

//texto en colores de texto; la marca de color al lado identifica la serie
function TooltipBarra({ active, payload, unidad }: ContenidoTooltip & { unidad: string }) {
  const fila = payload?.[0]?.payload as FilaBarra | undefined;
  if (!active || !fila) return null;
  return (
    <div className={styles.tooltip}>
      <p className={styles.tooltipTitulo}>{fila.etiqueta}</p>
      <p className={styles.tooltipValor}>
        <span className={styles.marca} aria-hidden="true" />
        {cifra(fila.valor, unidad)}
      </p>
      <p className={styles.tooltipDetalle}>{fila.detalle}</p>
    </div>
  );
}

// Una sola serie (posicion 1), sin leyenda: el titulo la nombra. Valor al final de cada barra
//alElegir: tocar una barra baja un nivel (con el teclado, desde la vista de tabla)
export function BarrasHorizontales({ filas, unidad, maximo, alElegir }: { filas: FilaBarra[]; unidad: string; maximo?: number; alElegir?: (id: string) => void }) {
  return (
    <div className={styles.lienzo} style={{ height: filas.length * ALTO_FILA + 32 }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={filas} layout="vertical" margin={{ top: 0, right: 56, bottom: 0, left: 0 }} barCategoryGap={6}>
          <CartesianGrid horizontal={false} stroke="var(--gris-200)" />
          <XAxis type="number" domain={[0, maximo ?? 'auto']} axisLine={false} tickLine={false} tick={EJE} tickFormatter={(v: number) => cifra(v)} />
          <YAxis
            type="category"
            dataKey="etiqueta"
            width={150}
            axisLine={false}
            tickLine={false}
            tick={{ ...EJE, fill: 'var(--gris-800)', fontSize: 13 }}
            tickFormatter={recortar}
          />
          <Tooltip cursor={{ fill: 'var(--gris-100)' }} content={(props) => <TooltipBarra {...props} unidad={unidad} />} isAnimationActive={false} />
          {/* el riel en tinte muestra la escala completa detras de cada barra */}
          <Bar
            dataKey="valor"
            fill="var(--serie-1)"
            radius={[0, 4, 4, 0]}
            maxBarSize={24}
            background={{ fill: 'var(--color-marca-tinte)', radius: 4 }}
            isAnimationActive={false}
            cursor={alElegir ? 'pointer' : undefined}
            onClick={alElegir ? (dato: { payload?: FilaBarra }) => dato.payload && alElegir(dato.payload.id) : undefined}
          >
            <LabelList dataKey="valor" position="right" fill="var(--gris-900)" fontSize={12} formatter={(v) => cifra(Number(v), unidad)} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

interface PuntoMes {
  mes: string;
  valor: number;
}

function TooltipMes({ active, payload, unidad, nombre }: ContenidoTooltip & { unidad: string; nombre: string }) {
  const punto = payload?.[0]?.payload as PuntoMes | undefined;
  if (!active || !punto) return null;
  return (
    <div className={styles.tooltip}>
      <p className={styles.tooltipTitulo}>{textoMes(punto.mes)}</p>
      <p className={styles.tooltipValor}>
        <span className={styles.marca} aria-hidden="true" />
        {cifra(punto.valor, unidad)} <span className={styles.tooltipDetalle}>{nombre}</span>
      </p>
    </div>
  );
}

// Linea de 2 px con un velo del mismo azul debajo, una medida por grafica (nunca dos ejes);
// el ultimo valor rotulado al final
export function LineaMensual({ puntos, unidad, nombre }: { puntos: PuntoMes[]; unidad: string; nombre: string }) {
  const ultimo = puntos.length - 1;
  //el id de react trae simbolos que no sirven dentro de url(#...)
  const idVelo = `velo-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <div className={styles.lienzo} style={{ height: 200 }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={puntos} margin={{ top: 16, right: 40, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id={idVelo} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--serie-1)" stopOpacity={0.18} />
              <stop offset="100%" stopColor="var(--serie-1)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="var(--gris-200)" />
          <XAxis dataKey="mes" axisLine={false} tickLine={false} tick={EJE} tickFormatter={(m: string) => textoMes(m, false)} interval="preserveStartEnd" />
          <YAxis axisLine={false} tickLine={false} tick={EJE} width={40} allowDecimals={false} tickFormatter={(v: number) => cifra(v)} />
          <Tooltip
            cursor={{ stroke: 'var(--gris-400)', strokeWidth: 1 }}
            content={(props) => <TooltipMes {...props} unidad={unidad} nombre={nombre} />}
            isAnimationActive={false}
          />
          <Area
            type="monotone"
            dataKey="valor"
            stroke="var(--serie-1)"
            strokeWidth={2}
            fill={`url(#${idVelo})`}
            dot={false}
            activeDot={{ r: 5, fill: 'var(--serie-1)', stroke: 'var(--fondo)', strokeWidth: 2 }}
            isAnimationActive={false}
          >
            {/* solo el ultimo punto lleva su valor; el resto, en el tooltip y la tabla */}
            <LabelList
              dataKey="valor"
              content={(props) => (props.index === ultimo ? <DatoFinal {...props} texto={cifra(puntos[ultimo]?.valor ?? 0, unidad)} /> : null)}
            />
          </Area>
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

function DatoFinal({ x, y, texto }: { x?: number | string; y?: number | string; texto: string }) {
  if (x === undefined || y === undefined) return null;
  return (
    <text x={Number(x) + 8} y={Number(y)} dy={4} fill="var(--gris-900)" fontSize={12} fontWeight={600}>
      {texto}
    </text>
  );
}
