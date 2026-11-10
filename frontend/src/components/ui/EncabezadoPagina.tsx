import { Sparkles } from 'lucide-react';
import type { ReactNode } from 'react';
import styles from './EncabezadoPagina.module.css';

export interface EncabezadoPaginaProps {
  //versalitas encima del titulo: el grupo del menu ("Formacion")
  etiqueta?: string;
  titulo: ReactNode;
  descripcion?: ReactNode;
  //accion primaria y secundarias, a la derecha
  acciones?: ReactNode;
  //migas de pan u otro contenido encima de todo
  antes?: ReactNode;
}

// Encabezado de cada pagina del panel
export function EncabezadoPagina({ etiqueta, titulo, descripcion, acciones, antes }: EncabezadoPaginaProps) {
  return (
    <header className={styles.encabezado}>
      {antes}
      <div className={styles.fila}>
        <div className={styles.textos}>
          {etiqueta && (
            <span className={styles.etiqueta}>
              <Sparkles size={16} strokeWidth={1.75} aria-hidden="true" />
              {etiqueta}
            </span>
          )}
          <h1 className="titulo-pagina">{titulo}</h1>
          {descripcion && <p className={styles.descripcion}>{descripcion}</p>}
        </div>
        {acciones && <div className={styles.acciones}>{acciones}</div>}
      </div>
    </header>
  );
}
