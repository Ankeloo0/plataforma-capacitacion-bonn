import { Skeleton } from '../../../components/ui/Skeleton';
import { cifra, plural, porcentaje } from '../utils/cifras';
import { PanelGrafica } from './PanelGrafica';
import { ErrorDesglose, PorNivelDesglose, type VistaDesglose } from './PorNivel';
import { TablaComparativa } from './TablaComparativa';
import styles from './Paneles.module.css';

const EJE = { empresa: 'Empresa', marca: 'Marca', sucursal: 'Sucursal', area: 'Área', puesto: 'Puesto' } as const;

// Comparativo: barras de cumplimiento y la tabla con todos los indicadores del nivel, ordenable
export function PanelesComparativo({ desglose }: { desglose: VistaDesglose }) {
  if (desglose.error && desglose.filas.length === 0) return <ErrorDesglose desglose={desglose} />;
  if (desglose.cargando && desglose.filas.length === 0) return <Skeleton alto={360} />;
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
      {desglose.filas.length > 0 && <TablaComparativa filas={desglose.filas} eje={EJE[desglose.nivel]} alElegir={desglose.alElegir} />}
    </div>
  );
}
