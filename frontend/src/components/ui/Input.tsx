import type { LucideIcon } from 'lucide-react';
import type { InputHTMLAttributes, ReactNode, Ref } from 'react';
import { CampoFormulario } from './CampoFormulario';
import styles from './Input.module.css';
import { useCampo } from './useCampo';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  // Siempre visible. El placeholder nunca sustituye a la etiqueta; solo da un ejemplo ("p. ej. jperez").
  etiqueta: string;
  // Texto de ayuda debajo del campo ("Unico dentro de la empresa.").
  ayuda?: string;
  // Que paso y como arreglarlo. Reemplaza a la ayuda mientras exista.
  error?: string;
  // Control dentro del campo, a la derecha (p. ej. el boton para mostrar la contrasena)
  final?: ReactNode;
  //icono decorativo a la izquierda (p. ej. el gafete del numero de empleado)
  icono?: LucideIcon;
  ref?: Ref<HTMLInputElement>;
}

// Campo de formulario: fondo gris claro y linea inferior,
// la forma del sitio de referencia reforzada para uso administrativo.
//
// `required` agrega el asterisco. Funciona con react-hook-form: `<Input {...register('numeroEmpleado')} />`.
export function Input({ etiqueta, ayuda, error, final, icono: Icono, id, required, className, ref, 'aria-describedby': externo, ...props }: InputProps) {
  const campo = useCampo(id, ayuda, error, externo);

  return (
    <CampoFormulario {...campo} etiqueta={etiqueta} ayuda={ayuda} error={error} required={required} className={className}>
      <div className={styles.envoltura}>
        {Icono && <Icono className={styles.icono} size={20} strokeWidth={1.75} aria-hidden="true" />}
        <input
          {...props}
          ref={ref}
          id={campo.idCampo}
          required={required}
          className={[styles.control, final && styles.conFinal, Icono && styles.conIcono].filter(Boolean).join(' ')}
          aria-invalid={error ? true : undefined}
          aria-describedby={campo.descritoPor}
        />
        {final && <div className={styles.final}>{final}</div>}
      </div>
    </CampoFormulario>
  );
}
