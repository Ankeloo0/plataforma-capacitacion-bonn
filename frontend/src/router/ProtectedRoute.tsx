import { Navigate, Outlet, useLocation } from 'react-router';
import { BarraEntrandoComo } from '../features/auth/components/BarraEntrandoComo';
import { useAuthStore } from '../features/auth/stores/auth.store';

// Requiere sesion. Con contrasena temporal solo deja entrar a /cambiar-password.
export function ProtectedRoute() {
  const { estado, usuario } = useAuthStore();
  const ubicacion = useLocation();

  if (estado === 'verificando') return <PantallaVerificando />;
  if (!usuario) return <Navigate to="/login" replace state={{ desde: ubicacion.pathname }} />;
  //quien entra como el empleado no crea su contrasena
  if (usuario.debeCambiarPassword && !usuario.entradoPor && ubicacion.pathname !== '/cambiar-password') {
    return <Navigate to="/cambiar-password" replace />;
  }
  return (
    <>
      {usuario.entradoPor && <BarraEntrandoComo />}
      <Outlet />
    </>
  );
}

// Mientras se confirma la sesion no se pinta nada: evita que el formulario aparezca y desaparezca
export function PantallaVerificando() {
  return <div aria-busy="true" aria-label="Cargando" style={{ minHeight: '100dvh' }} />;
}
