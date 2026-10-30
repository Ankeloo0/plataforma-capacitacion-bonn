import { BookPlus, Eye, IdCard, KeyRound, LockOpen, Pencil, Power, PowerOff } from 'lucide-react';
import type { Accion } from '../../../components/ui/MenuAcciones';
import { mostrarToast } from '../../../components/ui/toast.store';
import type { ApiError } from '../../../services/api/client';
import { puede } from '../../../utils/permisos';
import { useAuthStore } from '../../auth/stores/auth.store';
import type { Perfil } from '../../auth/types/auth.types';
import { empleadosService } from '../services/empleados.service';
import type { Empleado } from '../types/empleados.types';

export type AccionEmpleado =
  | { tipo: 'nuevo' }
  | { tipo: 'editar'; empleado: Empleado }
  | { tipo: 'restablecer'; empleado: Empleado }
  | { tipo: 'desactivar'; empleado: Empleado }
  | { tipo: 'asignar'; empleado: Empleado }
  | null;

export const nombreEmpleado = (e: Pick<Empleado, 'nombres' | 'apellidoPaterno' | 'apellidoMaterno'>) =>
  [e.nombres, e.apellidoPaterno, e.apellidoMaterno].filter(Boolean).join(' ');

//a un empleado dado de baja no le llegan cursos
export const puedeAsignarCursos = (empleado: Empleado, usuario: Perfil | null) => empleado.activo && puede(usuario, 'CURSOS_ASIGNAR');

// Acciones del menu de un empleado segun los permisos de quien lo ve. Activar y desbloquear no
// piden confirmacion; desactivar si, porque cierra sus sesiones.
export function accionesDeEmpleado(
  empleado: Empleado,
  usuario: Perfil | null,
  abrir: (accion: AccionEmpleado) => void,
  alCambiar: () => void,
  // En el listado se agrega "Ver ficha"; en la ficha, "Editar" y "Asignar cursos" ya son botones
  opciones: { verFicha?: () => void; editar?: boolean; asignar?: boolean } = {},
): Accion[] {
  const { verFicha, editar = true, asignar = true } = opciones;
  const gestionar = puede(usuario, 'EMPLEADOS_GESTIONAR');
  const restablecer = puede(usuario, 'EMPLEADOS_RESTABLECER_PASSWORD');
  const directa = async (accion: () => Promise<void>, mensaje: string) => {
    try {
      await accion();
      alCambiar();
      mostrarToast(mensaje);
    } catch (error) {
      mostrarToast((error as ApiError).message, 'critico');
    }
  };

  const acciones: Accion[] = [];
  if (verFicha) acciones.push({ etiqueta: 'Ver ficha', icono: IdCard, alElegir: verFicha });
  if (gestionar && editar) acciones.push({ etiqueta: 'Editar', icono: Pencil, alElegir: () => abrir({ tipo: 'editar', empleado }) });
  if (asignar && puedeAsignarCursos(empleado, usuario)) {
    acciones.push({ etiqueta: 'Asignar cursos', icono: BookPlus, alElegir: () => abrir({ tipo: 'asignar', empleado }) });
  }
  if (restablecer) {
    acciones.push({ etiqueta: 'Restablecer contraseña', icono: KeyRound, alElegir: () => abrir({ tipo: 'restablecer', empleado }) });
    if (empleado.bloqueadoHasta) {
      acciones.push({
        etiqueta: 'Desbloquear',
        icono: LockOpen,
        alElegir: () => directa(() => empleadosService.desbloquear(empleado.usuarioId), 'Cuenta desbloqueada'),
      });
    }
  }
  //sin contrasena y solo para ver; a un empleado dado de baja no se entra
  if (empleado.activo && puede(usuario, 'EMPLEADOS_ENTRAR_COMO')) {
    acciones.push({
      etiqueta: 'Entrar como este empleado',
      icono: Eye,
      alElegir: async () => {
        try {
          await useAuthStore.getState().entrarComo(empleado.id);
        } catch (error) {
          mostrarToast((error as ApiError).message, 'critico');
        }
      },
    });
  }
  if (gestionar) {
    acciones.push(
      empleado.activo
        ? { etiqueta: 'Dar de baja', icono: PowerOff, peligro: true, alElegir: () => abrir({ tipo: 'desactivar', empleado }) }
        : {
            etiqueta: 'Reactivar',
            icono: Power,
            alElegir: () => directa(() => empleadosService.cambiarEstado(empleado.usuarioId, true), 'Empleado reactivado'),
          },
    );
  }
  return acciones;
}
