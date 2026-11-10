import { Award, GraduationCap, ShieldCheck, Sparkles, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { LogoPlataforma } from '../components/ui/LogoPlataforma';
import styles from './AuthLayout.module.css';

//solo lo que la plataforma ya hace
const FUNCIONES: { icono: LucideIcon; titulo: string; texto: string }[] = [
  { icono: GraduationCap, titulo: 'Cursos y evaluaciones', texto: 'Aprende a tu ritmo desde cualquier sucursal.' },
  { icono: Award, titulo: 'Certificados', texto: 'Descarga tu certificado al aprobar cada curso.' },
  { icono: ShieldCheck, titulo: 'Cumplimiento al día', texto: 'Sigue tus capacitaciones obligatorias y sus fechas.' },
];

// Inicio de sesion y cambio de contrasena: marca en azul noche a la izquierda, tarjeta de acceso a la derecha
export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className={styles.pantalla}>
      <aside className={styles.marca} aria-label="Acerca de la plataforma">
        <LogoPlataforma variante="completa" tono="blanco" alto={56} />

        <div className={styles.mensaje}>
          <span className={styles.chip}>
            <Sparkles size={16} strokeWidth={1.75} aria-hidden="true" />
            Plataforma de capacitación
          </span>
          <p className={styles.titular}>
            Plataforma que <em>impulsa</em> la capacitación.
          </p>
          <p className={styles.bajada}>Cursos, evaluaciones y certificados de todas las sucursales.</p>

          <ul className={styles.funciones}>
            {FUNCIONES.map(({ icono: Icono, titulo, texto }) => (
              <li key={titulo} className={styles.funcion}>
                <span className={styles.funcionIcono}>
                  <Icono size={22} strokeWidth={1.75} aria-hidden="true" />
                </span>
                <span>
                  <span className={styles.funcionTitulo}>{titulo}</span>
                  <span className={styles.funcionTexto}>{texto}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </aside>

      <main className={styles.acceso}>
        <LogoPlataforma variante="completa" alto={48} className={styles.logoMovil} />
        <div className={styles.tarjeta}>{children}</div>
      </main>
    </div>
  );
}
