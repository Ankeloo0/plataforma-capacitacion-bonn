import { PanelLateral } from '../../../components/ui/PanelLateral';
import { mostrarToast } from '../../../components/ui/toast.store';
import { empleadosService } from '../services/empleados.service';
import type { Empleado } from '../types/empleados.types';
import { nombreEmpleado, type AccionEmpleado } from '../utils/empleado';
import { AsignarCursos } from './AsignarCursos';

//panel para asignar cursos desde una persona; sus datos se cambian en SAB
export function GestionEmpleado({ accion, alCerrar }: { accion: AccionEmpleado; alCerrar: () => void }) {
  async function asignar(empleado: Empleado, cursoIds: string[], diasParaCompletar?: number) {
    await empleadosService.asignarCursos(empleado.sabUsuarioId, cursoIds, diasParaCompletar);
    alCerrar();
    mostrarToast(cursoIds.length > 1 ? `${cursoIds.length} cursos asignados` : 'Curso asignado');
  }

  return (
    <PanelLateral
      abierto={accion?.tipo === 'asignar'}
      titulo="Asignar cursos"
      descripcion={accion?.tipo === 'asignar' ? `${nombreEmpleado(accion.empleado)} recibirá los cursos que elijas en su catálogo.` : undefined}
      alCerrar={alCerrar}
    >
      {accion?.tipo === 'asignar' && (
        <AsignarCursos
          key={accion.empleado.sabUsuarioId}
          empleado={accion.empleado}
          alGuardar={(cursoIds, dias) => asignar(accion.empleado, cursoIds, dias)}
          alCancelar={alCerrar}
        />
      )}
    </PanelLateral>
  );
}
