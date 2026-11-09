import { Input } from '../../../components/ui/Input';
import pagina from '../../../components/ui/Pagina.module.css';
import { Select } from '../../../components/ui/Select';
import type { FiltrosDashboard as Filtros, OpcionesDashboard } from '../types/dashboard.types';
import { ATAJOS } from '../utils/periodo';
import styles from './FiltrosDashboard.module.css';

interface FiltrosDashboardProps {
  filtros: Filtros;
  opciones: OpcionesDashboard | null;
  alCambiar: (cambios: Partial<Filtros>) => void;
}

// Filtros en una sola fila arriba de las graficas.
// Empresa, marca y sucursal estan en la barra superior
export function FiltrosDashboard({ filtros, opciones, alCambiar }: FiltrosDashboardProps) {
  const puestos = (opciones?.puestos ?? []).filter((p) => !filtros.areaId || p.areaId === filtros.areaId);

  return (
    <div className={styles.filtros}>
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
      <Select
        etiqueta="Área"
        className={`${pagina.filtroLista} ${styles.campo}`}
        textoVacio="Todas las áreas"
        opciones={(opciones?.areas ?? []).map((a) => ({ valor: a.id, etiqueta: a.nombre }))}
        value={filtros.areaId}
        onChange={(e) => alCambiar({ areaId: e.target.value, puestoId: '' })}
      />
      <Select
        etiqueta="Puesto"
        className={`${pagina.filtroLista} ${styles.campo}`}
        textoVacio="Todos los puestos"
        opciones={puestos.map((p) => ({ valor: p.id, etiqueta: p.nombre }))}
        value={filtros.puestoId}
        onChange={(e) => alCambiar({ puestoId: e.target.value })}
      />
      <Select
        etiqueta="Curso"
        className={`${pagina.filtroLista} ${styles.campoAncho}`}
        textoVacio="Todos los cursos"
        opciones={(opciones?.cursos ?? []).map((c) => ({ valor: c.id, etiqueta: c.titulo }))}
        value={filtros.cursoId}
        onChange={(e) => alCambiar({ cursoId: e.target.value })}
      />
    </div>
  );
}
