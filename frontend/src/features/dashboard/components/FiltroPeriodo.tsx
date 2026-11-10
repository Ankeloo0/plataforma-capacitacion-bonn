import { Input } from '../../../components/ui/Input';
import pagina from '../../../components/ui/Pagina.module.css';
import { Select } from '../../../components/ui/Select';
import type { FiltrosDashboard as Filtros } from '../types/dashboard.types';
import { ATAJOS } from '../utils/periodo';
import styles from './FiltroPeriodo.module.css';

interface FiltroPeriodoProps {
  filtros: Filtros;
  alCambiar: (cambios: Partial<Filtros>) => void;
}

// Solo afecta a la seccion del periodo: lo de hoy no usa fechas
export function FiltroPeriodo({ filtros, alCambiar }: FiltroPeriodoProps) {
  return (
    <>
      <Select
        etiqueta="Periodo"
        className={`${pagina.filtroLista} ${styles.campo}`}
        opciones={ATAJOS.map((a) => ({ valor: a.valor, etiqueta: a.etiqueta }))}
        value={filtros.atajo}
        onChange={(e) => alCambiar({ atajo: e.target.value as Filtros['atajo'] })}
      />
      {filtros.atajo === 'rango' && (
        <>
          <Input
            etiqueta="Desde"
            type="date"
            className={styles.fecha}
            value={filtros.desde}
            max={filtros.hasta || undefined}
            onChange={(e) => alCambiar({ desde: e.target.value })}
          />
          <Input
            etiqueta="Hasta"
            type="date"
            className={styles.fecha}
            value={filtros.hasta}
            min={filtros.desde || undefined}
            onChange={(e) => alCambiar({ hasta: e.target.value })}
          />
        </>
      )}
    </>
  );
}
