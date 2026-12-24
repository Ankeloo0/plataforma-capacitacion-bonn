import { Bell } from 'lucide-react';
import { useEffect } from 'react';
import { NavLink, useLocation } from 'react-router';
import { useSalirDeAvisos } from '../hooks/useSalirDeAvisos';
import { useNotificacionesStore } from '../stores/notificaciones.store';
import styles from './CampanaAvisos.module.css';

//sin push: el contador se pide al navegar y al volver a la pestana
export function CampanaAvisos() {
  const noLeidas = useNotificacionesStore((s) => s.noLeidas);
  const actualizar = useNotificacionesStore((s) => s.actualizar);
  const { pathname, search } = useLocation();
  const recordarDesde = useNotificacionesStore((s) => s.recordarDesde);
  const salir = useSalirDeAvisos();
  //estando en avisos, otro clic en la campana los cierra
  const enAvisos = pathname === '/avisos';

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
    <NavLink
      to="/avisos"
      className={({ isActive }) => (isActive ? `${styles.campana} ${styles.activa}` : styles.campana)}
      aria-label={enAvisos ? `${etiqueta}. Cerrar avisos` : etiqueta}
      onClick={(e) => {
        if (enAvisos) {
          e.preventDefault();
          salir();
        } else {
          recordarDesde(pathname + search);
        }
      }}
    >
      <Bell size={20} strokeWidth={1.75} aria-hidden="true" />
      {noLeidas > 0 && (
        <span className={`${styles.contador} cifras-tabulares`} aria-hidden="true">
          {noLeidas > 9 ? '9+' : noLeidas}
        </span>
      )}
    </NavLink>
  );
}
