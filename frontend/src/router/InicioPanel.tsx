import { useAuthStore } from '../features/auth/stores/auth.store';
import { DashboardPage } from '../features/dashboard/pages/DashboardPage';
import { InicioAdminPage } from '../features/inicio/pages/InicioAdminPage';
import { puede } from '../utils/permisos';

// /panel: el dashboard para el superusuario y el administrador con "Ver reportes"; si no, su inicio
export function InicioPanel() {
  const usuario = useAuthStore((s) => s.usuario);
  return puede(usuario, 'REPORTES_VER') ? <DashboardPage /> : <InicioAdminPage />;
}
