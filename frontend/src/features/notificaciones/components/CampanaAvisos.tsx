import { Bell } from 'lucide-react';
import { useEffect } from 'react';
import { NavLink, useLocation } from 'react-router';
import { useNotificacionesStore } from '../stores/notificaciones.store';
import styles from './CampanaAvisos.module.css';

//sin push: el contador se pide al navegar y al volver a la pestana
export function CampanaAvisos() {
  const noLeidas = useNotificacionesStore((s) => s.noLeidas);
  const actualizar = useNotificacionesStore((s) => s.actualizar);
  const { pathname } = useLocation();

  useEffect(() => {
    void actualizar();
  }, [pathname, actualizar]);

  useEffect(() => {
    function alVolver() {
      if (document.visibilityState === 'visible') void actualizar();
    }
    document.addEventListener('visibilitychange', alVolver);
    return () => document.removeEventListener('visibilitychange', alVolver);
  }, [actualizar]);

  const etiqueta = noLeidas === 0 ? 'Avisos' : `${noLeidas} ${noLeidas === 1 ? 'aviso' : 'avisos'} sin leer`;

  return (
    <NavLink to="/avisos" className={({ isActive }) => (isActive ? `${styles.campana} ${styles.activa}` : styles.campana)} aria-label={etiqueta}>
      <Bell size={20} strokeWidth={1.75} aria-hidden="true" />
      {noLeidas > 0 && (
        <span className={`${styles.contador} cifras-tabulares`} aria-hidden="true">
          {noLeidas > 9 ? '9+' : noLeidas}
        </span>
      )}
    </NavLink>
  );
}
