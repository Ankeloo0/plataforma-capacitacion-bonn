import { Dialogo } from '../../../components/ui/Dialogo';
import type { Area, Puesto } from '../types/catalogo.types';
import { textoUso } from '../utils/uso';

export type Desactivando = { tipo: 'area'; area: Area } | { tipo: 'puesto'; puesto: Puesto } | null;

interface DialogoDesactivarProps {
  desactivando: Desactivando;
  cargando: boolean;
  error: string | null;
  alConfirmar: () => void;
  alCancelar: () => void;
}

// Confirmar que un area o un puesto deja de ofrecerse en todas las empresas
export function DialogoDesactivar({ desactivando, cargando, error, alConfirmar, alCancelar }: DialogoDesactivarProps) {
  const nombre = desactivando?.tipo === 'area' ? desactivando.area.nombre : desactivando?.puesto.nombre;
  return (
    <Dialogo
      abierto={desactivando !== null}
      titulo={desactivando ? `¿Desactivar ${nombre}?` : ''}
      textoConfirmar={desactivando?.tipo === 'area' ? 'Desactivar área' : 'Desactivar puesto'}
      textoCargando="Desactivando…"
      peligro
      cargando={cargando}
      error={error}
      alConfirmar={alConfirmar}
      alCancelar={alCancelar}
    >
      {desactivando && <p>{aviso(desactivando)}</p>}
    </Dialogo>
  );
}

function aviso(desactivando: NonNullable<Desactivando>): string {
  if (desactivando.tipo === 'area') {
    const activos = desactivando.area.puestosActivos;
    if (activos === 0) return 'Dejará de ofrecerse en todas las empresas.';
    return `Dejará de ofrecerse en todas las empresas. Tiene ${activos} ${activos === 1 ? 'puesto activo' : 'puestos activos'}: desactívalos primero.`;
  }
  const { uso } = desactivando.puesto;
  if (uso.empleados === 0) return 'No se podrá asignar a empleados nuevos en ninguna empresa.';
  return `No se podrá asignar a empleados nuevos en ninguna empresa. Hoy lo usan ${textoUso(uso).toLowerCase()}: cámbialos de puesto primero.`;
}
