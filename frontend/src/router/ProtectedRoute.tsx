import { Navigate, Outlet, useLocation } from 'react-router';
import { BarraEntrandoComo } from '../features/auth/components/BarraEntrandoComo';
import { useAuthStore } from '../features/auth/stores/auth.store';

//requiere sesion
export function ProtectedRoute() {
  const { estado, usuario } = useAuthStore();
  const ubicacion = useLocation();

  if (estado === 'verificando') return <PantallaVerificando />;
  if (!usuario) return <Navigate to="/login" replace state={{ desde: ubicacion.pathname }} />;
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
