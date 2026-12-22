import type { ReactNode } from 'react';
import styles from './AuthLayout.module.css';

//solo lo que la plataforma ya hace
const FUNCIONES: { titulo: string; texto: string }[] = [
  { titulo: 'Cursos y evaluaciones', texto: 'A tu ritmo, desde cualquier sucursal.' },
  { titulo: 'Certificados', texto: 'Al aprobar la evaluación final.' },
  { titulo: 'Cumplimiento', texto: 'Obligatorios y fechas límite al día.' },
];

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
          <p className={styles.titular}>La capacitación de todas las sucursales, en un solo lugar.</p>
          <ul className={styles.funciones}>
            {FUNCIONES.map(({ titulo, texto }) => (
              <li key={titulo}>
                <span className={styles.funcionTitulo}>{titulo}</span>
                <span className={styles.funcionTexto}>{texto}</span>
              </li>
            ))}
          </ul>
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
