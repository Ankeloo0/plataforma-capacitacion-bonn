import type { Ref, TextareaHTMLAttributes } from 'react';
import { CampoFormulario } from './CampoFormulario';
import styles from './Input.module.css';
import { useCampo } from './useCampo';

export interface AreaTextoProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  etiqueta: string;
  ayuda?: string;
  error?: string;
  ref?: Ref<HTMLTextAreaElement>;
}

export function AreaTexto({ etiqueta, ayuda, error, id, required, className, ref, rows = 5, 'aria-describedby': externo, ...props }: AreaTextoProps) {
  const campo = useCampo(id, ayuda, error, externo);

  return (
    <CampoFormulario {...campo} etiqueta={etiqueta} ayuda={ayuda} error={error} required={required} className={className}>
      <textarea
        {...props}
        ref={ref}
        id={campo.idCampo}
        rows={rows}
        required={required}
        className={`${styles.control} ${styles.area}`}
        aria-invalid={error ? true : undefined}
        aria-describedby={campo.descritoPor}
      />
    </CampoFormulario>
  );
}
