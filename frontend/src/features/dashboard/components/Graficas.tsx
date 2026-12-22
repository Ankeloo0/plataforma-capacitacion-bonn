import { useId, useState } from 'react';
import { Area, AreaChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { cifra } from '../utils/cifras';
import { textoMes } from '../utils/periodo';
import styles from './Graficas.module.css';

export interface FilaBarra {
  id: string;
  etiqueta: string;
  valor: number;
  //lo que explica el valor, debajo del nombre: "3 de 12 asignaciones"
  detalle: string;
}

const EJE = { fill: 'var(--texto-terciario)', fontSize: 12 };

interface ContenidoTooltip {
  active?: boolean;
  payload?: readonly { payload?: unknown }[];
}

// Una fila por grupo: nombre y detalle a la izquierda, cifra a la derecha y la barra debajo sobre su riel.
// Una sola serie, sin leyenda: el titulo la nombra
//alElegir: el nombre es un boton que baja un nivel
export function BarrasHorizontales({ filas, unidad, maximo, alElegir }: { filas: FilaBarra[]; unidad: string; maximo?: number; alElegir?: (id: string) => void }) {
  const tope = maximo ?? Math.max(...filas.map((f) => f.valor), 0);
  return (
    <ol className={styles.barras}>
      {filas.map((fila) => {
        const ancho = tope > 0 ? Math.min(100, Math.max(0, (fila.valor / tope) * 100)) : 0;
        return (
          <li key={fila.id} className={styles.barra}>
            <div className={styles.barraTextos}>
              {alElegir ? (
                <button type="button" className={styles.barraNombre} onClick={() => alElegir(fila.id)} aria-label={`Ver el detalle de ${fila.etiqueta}`}>
                  {fila.etiqueta}
                </button>
              ) : (
                <span className={styles.barraNombre}>{fila.etiqueta}</span>
              )}
              <span className={`${styles.barraDetalle} cifras-tabulares`}>{fila.detalle}</span>
            </div>
            <span className={`${styles.barraValor} cifra-serif`}>{cifra(fila.valor, unidad)}</span>
            <span className={styles.riel} aria-hidden="true">
              <span className={styles.relleno} style={{ transform: `scaleX(${ancho / 100})` }} />
            </span>
          </li>
        );
      })}
    </ol>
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
        <span className={styles.tooltipDetalle}>{nombre.charAt(0).toUpperCase() + nombre.slice(1)}</span>
        {cifra(punto.valor, unidad)}
      </p>
    </div>
  );
}

//el mes bajo el mouse se marca tambien en el eje. alternos: en lugar angosto va un mes si y otro no;
//si el resaltado es uno de los ocultos, aparece y sus vecinos se esconden para no encimarse
function TickMes({ x, y, payload, index = 0, activo, alternos }: { x?: number | string; y?: number | string; payload?: { value: string }; index?: number; activo: number | null; alternos: boolean }) {
  if (x === undefined || y === undefined || !payload) return null;
  const resaltado = index === activo;
  if (alternos && !resaltado) {
    const vecinoDeOculto = activo !== null && activo % 2 === 1 && Math.abs(index - activo) === 1;
    if (index % 2 === 1 || vecinoDeOculto) return null;
  }
  return (
    <text x={Number(x)} y={Number(y)} dy={12} textAnchor="middle" fontSize={12} fill={resaltado ? 'var(--noche-900)' : 'var(--texto-terciario)'} fontWeight={resaltado ? 700 : 400}>
      {textoMes(payload.value, false)}
    </text>
  );
}

// Linea azul Bonn con un velo del mismo azul que se desvanece hacia el eje, una medida por grafica (nunca dos ejes);
// el ultimo valor lleva un punto y su cifra
export function LineaMensual({ puntos, unidad, nombre }: { puntos: PuntoMes[]; unidad: string; nombre: string }) {
  const ultimo = puntos.length - 1;
  //el id de react trae simbolos que no sirven dentro de url(#...)
  const idVelo = `velo-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const [activo, setActivo] = useState<number | null>(null);
  //cada mes necesita unos 30 px para no encimarse
  const [alternos, setAlternos] = useState(false);
  return (
    <div className={styles.lienzo} style={{ height: 240 }}>
      <ResponsiveContainer width="100%" height="100%" onResize={(ancho) => setAlternos(ancho - 92 < puntos.length * 30)}>
        <AreaChart
          data={puntos}
          margin={{ top: 20, right: 48, bottom: 0, left: 0 }}
          onMouseMove={(estado) => setActivo(estado.activeTooltipIndex === undefined || estado.activeTooltipIndex === null ? null : Number(estado.activeTooltipIndex))}
          onMouseLeave={() => setActivo(null)}
        >
          <defs>
            <linearGradient id={idVelo} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--noche-900)" stopOpacity={0.16} />
              <stop offset="100%" stopColor="var(--noche-900)" stopOpacity={0.01} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="var(--gris-100)" />
          <XAxis dataKey="mes" axisLine={false} tickLine={false} tick={(props) => <TickMes {...props} activo={activo} alternos={alternos} />} tickMargin={10} interval={0} />
          <YAxis axisLine={false} tickLine={false} tick={EJE} width={44} tickMargin={6} allowDecimals={false} tickFormatter={(v: number) => cifra(v)} />
          <Tooltip
            cursor={{ stroke: 'var(--gris-300)', strokeWidth: 1 }}
            content={(props) => <TooltipMes {...props} unidad={unidad} nombre={nombre} />}
            isAnimationActive={false}
          />
          <Area
            type="monotone"
            dataKey="valor"
            stroke="var(--noche-900)"
            strokeWidth={2.5}
            strokeLinejoin="round"
            fill={`url(#${idVelo})`}
            dot={false}
            activeDot={{ r: 5.5, fill: 'var(--noche-900)', stroke: 'var(--fondo)', strokeWidth: 2.5 }}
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

//punto hueco en el ultimo mes y su cifra a la derecha
function DatoFinal({ x, y, texto }: { x?: number | string; y?: number | string; texto: string }) {
  if (x === undefined || y === undefined) return null;
  return (
    <g>
      <circle cx={Number(x)} cy={Number(y)} r={4.5} fill="var(--fondo)" stroke="var(--noche-900)" strokeWidth={2.5} />
      <text x={Number(x) + 10} y={Number(y)} dy={4} fill="var(--texto)" fontSize={12} fontWeight={600}>
        {texto}
      </text>
    </g>
  );
}
