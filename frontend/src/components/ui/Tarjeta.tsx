import { useId, type ReactNode } from 'react';
import styles from './Tarjeta.module.css';

export interface TarjetaProps {
  //versalitas encima del titulo ("Catalogo")
  etiqueta?: string;
  titulo?: ReactNode;
  //enlace o boton a la derecha del titulo ("Ver todos")
  accion?: ReactNode;
  //el contenido llega a los bordes: tablas y listas con sus propias lineas
  pegada?: boolean;
  className?: string;
  children: ReactNode;
}

// Contenedor blanco de contenido, con su encabezado editorial
export function Tarjeta({ etiqueta, titulo, accion, pegada = false, className, children }: TarjetaProps) {
  const idTitulo = useId();
  const conEncabezado = Boolean(etiqueta || titulo || accion);

  return (
    <section
      className={[styles.tarjeta, pegada && styles.pegada, className].filter(Boolean).join(' ')}
      aria-labelledby={titulo ? idTitulo : undefined}
    >
      {conEncabezado && (
        <header className={styles.encabezado}>
          <div className={styles.textos}>
            {etiqueta && <span className="etiqueta-seccion">{etiqueta}</span>}
            {titulo && (
              <h2 id={idTitulo} className={styles.titulo}>
                {titulo}
              </h2>
            )}
          </div>
          {accion && <div className={styles.accion}>{accion}</div>}
        </header>
      )}
      <div className={styles.cuerpo}>{children}</div>
    </section>
  );
}
