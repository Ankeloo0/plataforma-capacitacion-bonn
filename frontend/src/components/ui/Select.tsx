import type { LucideIcon } from 'lucide-react';
import type { Ref, SelectHTMLAttributes } from 'react';
import { CampoFormulario } from './CampoFormulario';
import styles from './Input.module.css';
import { useCampo } from './useCampo';

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  etiqueta: string;
  ayuda?: string;
  error?: string;
  opciones: { valor: string; etiqueta: string }[];
  // Primera opcion vacia ("Elige una marca")
  textoVacio?: string;
  //icono decorativo a la izquierda
  icono?: LucideIcon;
  ref?: Ref<HTMLSelectElement>;
}

// Misma forma que Input
export function Select({ etiqueta, ayuda, error, opciones, textoVacio, icono: Icono, id, required, className, ref, 'aria-describedby': externo, ...props }: SelectProps) {
  const campo = useCampo(id, ayuda, error, externo);

  return (
    <CampoFormulario {...campo} etiqueta={etiqueta} ayuda={ayuda} error={error} required={required} className={className}>
      <div className={styles.envoltura}>
        {Icono && <Icono className={styles.icono} size={20} strokeWidth={1.75} aria-hidden="true" />}
        <select
          {...props}
          ref={ref}
          id={campo.idCampo}
          required={required}
          className={[styles.control, styles.lista, Icono && styles.conIcono].filter(Boolean).join(' ')}
          aria-invalid={error ? true : undefined}
          aria-describedby={campo.descritoPor}
        >
          {textoVacio !== undefined && <option value="">{textoVacio}</option>}
          {opciones.map((opcion) => (
            <option key={opcion.valor} value={opcion.valor}>
              {opcion.etiqueta}
            </option>
          ))}
        </select>
      </div>
    </CampoFormulario>
  );
}
