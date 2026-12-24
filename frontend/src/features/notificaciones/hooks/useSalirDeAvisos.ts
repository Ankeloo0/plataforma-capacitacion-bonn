import { useNavigate } from 'react-router';
import { useAuthStore } from '../../auth/stores/auth.store';
import { rutaInicio } from '../../../utils/rutas';
import { useNotificacionesStore } from '../stores/notificaciones.store';

//vuelve a la pantalla desde la que se abrieron; si se entro directo (enlace o recarga), al inicio
export function useSalirDeAvisos(): () => void {
  const navigate = useNavigate();
  const rol = useAuthStore((s) => s.usuario?.rol);
  const desde = useNotificacionesStore((s) => s.desde);
  const recordarDesde = useNotificacionesStore((s) => s.recordarDesde);

  return () => {
    const destino = desde ?? (rol ? rutaInicio(rol) : null);
    recordarDesde(null);
    if (destino) navigate(destino);
  };
}
