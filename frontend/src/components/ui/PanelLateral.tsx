import { X } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { useDialogoModal } from '../../hooks/useDialogoModal';
import styles from './PanelLateral.module.css';

export interface PanelLateralProps {
  abierto: boolean;
  titulo: string;
  descripcion?: string;
  alCerrar: () => void;
  children: ReactNode;
}

// Crear o editar sin salir de la pantalla
export function PanelLateral({ abierto, titulo, descripcion, alCerrar, children }: PanelLateralProps) {
  const dialogo = useDialogoModal(abierto);
  const idTitulo = useId();

  return (
    <dialog
      ref={dialogo}
      className={styles.panel}
      aria-labelledby={idTitulo}
      onClose={alCerrar}
      // Escape tambien pasa por alCerrar: asi la pantalla puede pedir confirmar antes de cerrar
      onCancel={(evento) => {
        evento.preventDefault();
        alCerrar();
      }}
      onClick={(evento) => {
        if (evento.target === dialogo.current) alCerrar();
      }}
    >
      {abierto && (
        <div className={styles.contenido}>
          <header className={styles.encabezado}>
            <div>
              <h2 id={idTitulo} className={styles.titulo}>
                {titulo}
              </h2>
              {descripcion && <p className={styles.descripcion}>{descripcion}</p>}
            </div>
            <button type="button" className={styles.cerrar} aria-label="Cerrar" onClick={alCerrar}>
              <X size={20} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </header>
          {children}
        </div>
      )}
    </dialog>
  );
}
