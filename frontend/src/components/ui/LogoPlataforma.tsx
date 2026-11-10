import styles from './LogoPlataforma.module.css';

interface LogoPlataformaProps {
  //alto del espacio reservado en px; el nombre se ajusta a el
  alto?: number;
  //blanco sobre la barra lateral azul noche
  tono?: 'marca' | 'blanco';
  //completa: monograma dorado, nombre y linea en versalitas; monograma: solo el cuadro dorado
  variante?: 'nombre' | 'completa' | 'monograma';
  className?: string;
}

// Mientras no exista el logotipo de la plataforma, su lugar lo ocupa el nombre provisional.
// Cuando llegue, se cambia solo aqui
export function LogoPlataforma({ alto = 40, tono = 'marca', variante = 'nombre', className }: LogoPlataformaProps) {
  const clases = [styles.logo, tono === 'blanco' && styles.blanco, className].filter(Boolean).join(' ');

  if (variante === 'monograma') {
    return (
      <span className={`${clases} ${styles.completa}`} style={{ ['--alto-logo' as string]: `${alto}px` }} aria-hidden="true">
        <span className={styles.monograma}>C</span>
      </span>
    );
  }

  if (variante === 'completa') {
    return (
      <span className={`${clases} ${styles.completa}`} style={{ ['--alto-logo' as string]: `${alto}px` }}>
        <span className={styles.monograma} aria-hidden="true">
          C
        </span>
        <span className={styles.textos}>
          <span className={styles.nombre}>Cursos</span>
          <span className={styles.linea} aria-hidden="true">
            Capacitación
          </span>
        </span>
      </span>
    );
  }

  return (
    <span className={clases} style={{ fontSize: `${Math.round(alto * 0.8)}px` }}>
      Cursos
    </span>
  );
}
