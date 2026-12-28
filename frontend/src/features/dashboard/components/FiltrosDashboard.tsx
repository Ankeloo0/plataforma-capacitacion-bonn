import pagina from '../../../components/ui/Pagina.module.css';
import { SelectorBusqueda } from '../../../components/ui/SelectorBusqueda';
import type { FiltrosDashboard as Filtros, OpcionesDashboard } from '../types/dashboard.types';
import styles from './FiltrosDashboard.module.css';

interface FiltrosDashboardProps {
  filtros: Filtros;
  opciones: OpcionesDashboard | null;
  alCambiar: (cambios: Partial<Filtros>) => void;
}

// Filtros que aplican a todo el panel. Empresa, marca y sucursal estan en la barra superior;
// el periodo, en la seccion que lo usa
export function FiltrosDashboard({ filtros, opciones, alCambiar }: FiltrosDashboardProps) {
  const puestos = (opciones?.puestos ?? []).filter((p) => !filtros.areaId || p.areaIds.includes(Number(filtros.areaId)));

  return (
    <div className={styles.filtros}>
      <SelectorBusqueda
        etiqueta="Área"
        className={`${pagina.filtroLista} ${styles.campo}`}
        textoVacio="Todas las áreas"
        opciones={(opciones?.areas ?? []).map((a) => ({ valor: String(a.id), etiqueta: a.nombre }))}
        value={filtros.areaId}
        onChange={(valor) => alCambiar({ areaId: valor, puestoId: '' })}
      />
      <SelectorBusqueda
        etiqueta="Puesto"
        className={`${pagina.filtroLista} ${styles.campo}`}
        textoVacio="Todos los puestos"
        opciones={puestos.map((p) => ({ valor: String(p.id), etiqueta: p.nombre }))}
        value={filtros.puestoId}
        onChange={(valor) => alCambiar({ puestoId: valor })}
      />
      <SelectorBusqueda
        etiqueta="Curso"
        className={`${pagina.filtroLista} ${styles.campoAncho}`}
        textoVacio="Todos los cursos"
        opciones={(opciones?.cursos ?? []).map((c) => ({ valor: c.id, etiqueta: c.titulo }))}
        value={filtros.cursoId}
        onChange={(valor) => alCambiar({ cursoId: valor })}
      />
    </div>
  );
}
