import { ChartNoAxesColumn, Table2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Button } from '../../../components/ui/Button';
import styles from './PanelGrafica.module.css';

interface PanelGraficaProps {
  titulo: string;
  //que mide y desde cuando: "A la fecha de hoy", "1–9 nov 2026"
  nota: string;
  grafica: ReactNode;
  tabla: ReactNode;
  //sin datos: el texto que lo explica, en lugar de una grafica vacia
  vacio?: string | null;
  //para llegar con un enlace, como "Ver por area" del hero
  id?: string;
  //debajo de la grafica o la tabla, como la paginacion
  pie?: ReactNode;
}

// Cada grafica tiene "Ver como tabla"
export function PanelGrafica({ titulo, nota, grafica, tabla, vacio, id, pie }: PanelGraficaProps) {
  const [comoTabla, setComoTabla] = useState(false);

  return (
    <section id={id} className={styles.panel} aria-label={titulo}>
      <header className={styles.encabezado}>
        <div>
          <h3 className={styles.titulo}>{titulo}</h3>
          <p className={styles.nota}>{nota}</p>
        </div>
        {!vacio && (
          <Button
            variante="texto"
            tamano="compacto"
            icono={comoTabla ? ChartNoAxesColumn : Table2}
            aria-pressed={comoTabla}
            onClick={() => setComoTabla((t) => !t)}
          >
            {comoTabla ? 'Ver gráfica' : 'Ver como tabla'}
          </Button>
        )}
      </header>
      {vacio ? <p className={styles.vacio}>{vacio}</p> : comoTabla ? tabla : grafica}
      {!vacio && pie}
    </section>
  );
}
