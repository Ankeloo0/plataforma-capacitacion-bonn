import type { ReactNode } from 'react';
import styles from './AuthLayout.module.css';

function Marca({ claro = false }: { claro?: boolean }) {
  return (
    <div className={`${styles.marcaLogo} ${claro ? styles.marcaLogoClaro : ''}`}>
      <span className={styles.monograma} aria-hidden="true">
        C
      </span>
      <span className={styles.nombre}>Cursos</span>
    </div>
  );
}

//inicio de sesion: marca en azul marino a la izquierda, formulario sobre blanco a la derecha
export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className={styles.pantalla}>
      <aside className={styles.marca} aria-label="Acerca de la plataforma">
        <Marca />

        <div className={styles.mensaje}>
          <p className={styles.titular}>Plataforma de cursos</p>
        </div>
      </aside>

      <main className={styles.acceso}>
        <div className={styles.logoMovil}>
          <Marca claro />
        </div>
        <div className={styles.contenido}>{children}</div>
      </main>
    </div>
  );
}
