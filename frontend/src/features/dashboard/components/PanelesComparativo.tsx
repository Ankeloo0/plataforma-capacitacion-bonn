import { cifra, plural, porcentaje } from '../utils/cifras';
import { EJE_NIVEL, PLURAL_NIVEL } from '../utils/desglose';
import { PanelGrafica } from './PanelGrafica';
import { ConDesglose, PorNivelDesglose, type VistaDesglose } from './PorNivel';
import { TablaComparativa } from './TablaComparativa';
import styles from './Paneles.module.css';

// Comparativo: barras de cumplimiento y la tabla con todos los indicadores del nivel, ordenable
export function PanelesComparativo({ desglose }: { desglose: VistaDesglose }) {
  return (
    <ConDesglose desglose={desglose} alto={360}>
      <Comparativo desglose={desglose} />
    </ConDesglose>
  );
}

function Comparativo({ desglose }: { desglose: VistaDesglose }) {
  if (!desglose.nivel) {
    return (
      <PanelGrafica
        titulo="Comparativo"
        nota="Elige un nivel superior"
        vacio="Con un puesto elegido no hay nada que comparar: sube un nivel en la ruta de arriba."
        grafica={null}
        tabla={null}
      />
    );
  }
  return (
    <div className={styles.columna}>
      <PorNivelDesglose
        titulo="Cumplimiento de obligatorios"
        nota="A la fecha de hoy · de menor a mayor"
        desglose={desglose}
        columna="Cumplimiento"
        medir={(g) => ({
          valor: porcentaje(g.cumplimientoObligatorios),
          detalle: `${cifra(g.cumplimientoObligatorios.parte)} de ${plural(g.cumplimientoObligatorios.total, 'asignación obligatoria', 'asignaciones obligatorias')}`,
        })}
        unidad=" %"
        maximo={100}
      />
      {desglose.filas.length > 0 && (
        <TablaComparativa
          key={desglose.nivel}
          filas={desglose.filas}
          eje={EJE_NIVEL[desglose.nivel]}
          nombrePlural={PLURAL_NIVEL[desglose.nivel]}
          alElegir={desglose.alElegir}
        />
      )}
    </div>
  );
}
