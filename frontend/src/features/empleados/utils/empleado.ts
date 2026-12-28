import { BookPlus, Eye, IdCard, LockOpen, LogOut } from 'lucide-react';
import type { Accion } from '../../../components/ui/MenuAcciones';
import { mostrarToast } from '../../../components/ui/toast.store';
import type { ApiError } from '../../../services/api/client';
import { puede } from '../../../utils/permisos';
import { useAuthStore } from '../../auth/stores/auth.store';
import type { Perfil } from '../../auth/types/auth.types';
import { empleadosService } from '../services/empleados.service';
import type { Empleado } from '../types/empleados.types';

export type AccionEmpleado = { tipo: 'asignar'; empleado: Empleado } | null;

export const nombreEmpleado = (e: Pick<Empleado, 'nombres' | 'apellidoPaterno' | 'apellidoMaterno'>) =>
  [e.nombres, e.apellidoPaterno, e.apellidoMaterno].filter(Boolean).join(' ');

//a quien esta de baja no le llegan cursos
export const puedeAsignarCursos = (empleado: Empleado, usuario: Perfil | null) => empleado.activo && puede(usuario, 'CURSOS_ASIGNAR');

//acciones del menu de una persona segun los permisos de quien la ve; desbloquear no pide confirmacion
export function accionesDeEmpleado(
  empleado: Empleado,
  usuario: Perfil | null,
  abrir: (accion: AccionEmpleado) => void,
  alCambiar: () => void,
  //en el listado se agrega "Ver ficha"; en la ficha, asignar ya es un boton
  opciones: { verFicha?: () => void; asignar?: boolean } = {},
): Accion[] {
  const { verFicha, asignar = true } = opciones;
  const acciones: Accion[] = [];
  if (verFicha) acciones.push({ etiqueta: 'Ver ficha', icono: IdCard, alElegir: verFicha });
  if (asignar && puedeAsignarCursos(empleado, usuario)) {
    acciones.push({ etiqueta: 'Asignar cursos', icono: BookPlus, alElegir: () => abrir({ tipo: 'asignar', empleado }) });
  }
  if (empleado.bloqueadoHasta && puede(usuario, 'EMPLEADOS_DESBLOQUEAR')) {
    acciones.push({
      etiqueta: 'Desbloquear',
      icono: LockOpen,
      alElegir: async () => {
        try {
          await empleadosService.desbloquear(empleado.sabUsuarioId);
          alCambiar();
          mostrarToast('Cuenta desbloqueada');
        } catch (error) {
          mostrarToast((error as ApiError).message, 'critico');
        }
      },
    });
  }
  //por si alguien mas conocia su contrasena de SAB; a si mismo no, lo sacaria de su propia sesion
  if (usuario?.rol === 'SUPERUSUARIO' && empleado.sabUsuarioId !== usuario.sabUsuarioId) {
    acciones.push({
      etiqueta: 'Cerrar sus sesiones',
      icono: LogOut,
      alElegir: async () => {
        try {
          await empleadosService.cerrarSesiones(empleado.sabUsuarioId);
          mostrarToast('Sesiones cerradas. Tendrá que volver a iniciar sesión.');
        } catch (error) {
          mostrarToast((error as ApiError).message, 'critico');
        }
      },
    });
  }
  //sin contrasena y solo para ver; no a quien esta de baja ni a quien tiene rol en SAB
  if (empleado.activo && empleado.rol === 'EMPLEADO' && puede(usuario, 'EMPLEADOS_ENTRAR_COMO')) {
    acciones.push({
      etiqueta: 'Entrar como este empleado',
      icono: Eye,
      alElegir: async () => {
        try {
          await useAuthStore.getState().entrarComo(empleado.sabUsuarioId);
        } catch (error) {
          mostrarToast((error as ApiError).message, 'critico');
        }
      },
    });
  }
  return acciones;
}
