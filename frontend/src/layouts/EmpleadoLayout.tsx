import { NavLink, Outlet } from 'react-router';
import { LogoPlataforma } from '../components/ui/LogoPlataforma';
import { Toaster } from '../components/ui/Toaster';
import { CampanaAvisos } from '../features/notificaciones/components/CampanaAvisos';
import styles from './EmpleadoLayout.module.css';
import { MenuUsuario } from './MenuUsuario';

// Navegacion del empleado: horizontal arriba, sin barra lateral.
// Sus cursos estan en Inicio.
const OPCIONES = [
  { etiqueta: 'Inicio', ruta: '/' },
  { etiqueta: 'Mis certificados', ruta: '/mis-certificados' },
  { etiqueta: 'Mi perfil', ruta: '/perfil' },
];

export function EmpleadoLayout() {
  return (
    <div className={styles.pagina}>
      <a href="#contenido" className={styles.saltar}>
        Saltar al contenido
      </a>
      <header className={styles.superior}>
        <div className={styles.barra}>
          <NavLink to="/" className={styles.logo} aria-label="Cursos, ir al inicio">
            <LogoPlataforma alto={44} variante="completa" />
          </NavLink>
          <nav aria-label="Principal">
            <ul className={styles.menu}>
              {OPCIONES.map((opcion) => (
                <li key={opcion.ruta}>
                  <NavLink to={opcion.ruta} end className={({ isActive }) => (isActive ? `${styles.opcion} ${styles.activa}` : styles.opcion)}>
                    {opcion.etiqueta}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
          <div className={styles.cuenta}>
            <CampanaAvisos />
            <span className={styles.divisor} aria-hidden="true" />
            <MenuUsuario />
          </div>
        </div>
      </header>
      <main id="contenido" className={styles.contenido} tabIndex={-1}>
        <Outlet />
      </main>
      <Toaster />
    </div>
  );
}
