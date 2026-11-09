import { CircleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import styles from './Input.module.css';

export interface CampoFormularioProps {
  idCampo: string;
  idAyuda: string;
  idError: string;
  etiqueta: string;
  ayuda?: string;
  error?: string;
  required?: boolean;
  className?: string;
  //el control: input, select o textarea
  children: ReactNode;
}

// Lo que comparten Input, Select y AreaTexto: etiqueta visible con asterisco, ayuda debajo
// y el error en una region viva que el lector de pantalla anuncia en cuanto aparece
export function CampoFormulario({ idCampo, idAyuda, idError, etiqueta, ayuda, error, required, className, children }: CampoFormularioProps) {
  return (
    <div className={[styles.campo, className].filter(Boolean).join(' ')}>
      <label htmlFor={idCampo} className={styles.etiqueta}>
        {etiqueta}
        {required && <span aria-hidden="true"> *</span>}
      </label>
      {children}
      {ayuda && !error && (
        <p id={idAyuda} className={styles.ayuda}>
          {ayuda}
        </p>
      )}
      <div aria-live="polite">
        {error && (
          <p id={idError} className={styles.error}>
            <CircleAlert size={16} strokeWidth={1.75} aria-hidden="true" />
            <span>{error}</span>
          </p>
        )}
      </div>
    </div>
  );
}
