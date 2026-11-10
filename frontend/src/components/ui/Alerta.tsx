import { CircleAlert, CircleCheck, Info, Lightbulb, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import styles from './Alerta.module.css';

//nota: aviso crema para orientar, sin urgencia
export type TonoAlerta = 'critico' | 'exito' | 'info' | 'nota';

const ICONOS: Record<TonoAlerta, LucideIcon> = { critico: CircleAlert, exito: CircleCheck, info: Info, nota: Lightbulb };

export interface AlertaProps {
  tono?: TonoAlerta;
  //sustituye al icono del tono cuando el mensaje lo pide (un candado para la contrasena)
  icono?: LucideIcon;
  children: ReactNode;
}

// Mensaje de la pagina o del formulario completo. Los errores de un campo van junto al campo.
export function Alerta({ tono = 'critico', icono, children }: AlertaProps) {
  const Icono = icono ?? ICONOS[tono];
  return (
    <div className={`${styles.alerta} ${styles[tono]}`} role={tono === 'critico' ? 'alert' : 'status'}>
      <Icono size={20} strokeWidth={1.75} aria-hidden="true" />
      <p>{children}</p>
    </div>
  );
}
