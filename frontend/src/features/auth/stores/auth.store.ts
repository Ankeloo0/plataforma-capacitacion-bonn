import { create } from 'zustand';
import { alDenegarPermiso, alExpirarSesion } from '../../../services/api/client';
import { authService } from '../services/auth.service';
import type { Perfil } from '../types/auth.types';

// verificando: todavia no se sabe si la cookie de sesion sigue valida
export type EstadoSesion = 'verificando' | 'sin-sesion' | 'con-sesion';

interface AuthState {
  usuario: Perfil | null;
  estado: EstadoSesion;
  verificarSesion: () => Promise<void>;
  iniciarSesion: (empresaId: string, numeroEmpleado: string, password: string) => Promise<Perfil>;
  cambiarPassword: (passwordActual: string, passwordNueva: string) => Promise<Perfil>;
  cerrarSesion: () => Promise<void>;
  entrarComo: (empleadoId: string) => Promise<void>;
  volver: () => Promise<void>;
  actualizarUsuario: (usuario: Perfil) => void;
}

// Solo guarda los datos de /auth/me; el token vive en una cookie httpOnly
export const useAuthStore = create<AuthState>((set) => ({
  usuario: null,
  estado: 'verificando',

  async verificarSesion() {
    try {
      const usuario = await authService.obtenerSesion();
      set({ usuario, estado: 'con-sesion' });
    } catch {
      set({ usuario: null, estado: 'sin-sesion' });
    }
  },

  async iniciarSesion(empresaId, numeroEmpleado, password) {
    const usuario = await authService.iniciarSesion(empresaId, numeroEmpleado, password);
    set({ usuario, estado: 'con-sesion' });
    return usuario;
  },

  async cambiarPassword(passwordActual, passwordNueva) {
    const usuario = await authService.cambiarPassword(passwordActual, passwordNueva);
    set({ usuario, estado: 'con-sesion' });
    return usuario;
  },

  async cerrarSesion() {
    try {
      await authService.cerrarSesion();
    } finally {
      set({ usuario: null, estado: 'sin-sesion' });
    }
  },

  //la cookie pasa a ser la del empleado; las rutas cambian solas por su rol
  async entrarComo(empleadoId) {
    const usuario = await authService.entrarComo(empleadoId);
    set({ usuario, estado: 'con-sesion' });
  },

  async volver() {
    const usuario = await authService.volver();
    set({ usuario, estado: 'con-sesion' });
  },

  actualizarUsuario(usuario) {
    set({ usuario });
  },
}));

// Un 401 en cualquier peticion significa que la sesion expiro o se cerro desde otro lugar
alExpirarSesion(() => useAuthStore.setState({ usuario: null, estado: 'sin-sesion' }));

// Refresca permisos y sucursales sin cerrar la sesion
alDenegarPermiso(() => {
  authService
    .obtenerSesion()
    .then((usuario) => useAuthStore.setState({ usuario }))
    .catch(() => undefined);
});
