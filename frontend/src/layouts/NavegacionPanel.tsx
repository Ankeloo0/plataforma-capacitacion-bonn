import { useId } from 'react';
import { NavLink } from 'react-router';
import { gruposDeMenu } from '../config/menu.config';
import type { Perfil } from '../features/auth/types/auth.types';
import { useAsistenteDisponible } from '../features/asistente/stores/asistente.store';
import styles from './PanelLayout.module.css';

export function NavegacionPanel({ usuario, alNavegar }: { usuario: Perfil; alNavegar?: () => void }) {
  const base = useId();
  const asistenteDisponible = useAsistenteDisponible();
  return (
    <nav aria-label="Menú principal" className={styles.navegacion}>
      {gruposDeMenu(usuario, asistenteDisponible).map(({ grupo, opciones }, indice) => {
        const idGrupo = `${base}-${indice}`;
        return (
          <div key={grupo} className={styles.grupo}>
            <span id={idGrupo} className={styles.grupoTitulo}>
              {grupo}
            </span>
            <ul className={styles.menu} aria-labelledby={idGrupo}>
              {opciones.map(({ etiqueta, ruta, icono: Icono }) => (
                <li key={ruta}>
                  <NavLink
                    to={ruta}
                    end={ruta === '/panel'}
                    className={({ isActive }) => [styles.opcion, isActive && styles.activa].filter(Boolean).join(' ')}
                    onClick={alNavegar}
                  >
                    <Icono size={22} strokeWidth={1.6} aria-hidden="true" />
                    <span>{etiqueta}</span>
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}
