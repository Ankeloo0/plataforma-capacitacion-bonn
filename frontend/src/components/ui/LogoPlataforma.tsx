import styles from './LogoPlataforma.module.css';

interface LogoPlataformaProps {
  //alto del espacio reservado en px; el nombre se ajusta a el
  alto?: number;
  //blanco sobre la barra lateral azul
  tono?: 'marca' | 'blanco';
  className?: string;
}

// Mientras no exista el logotipo de la plataforma, su lugar lo ocupa el nombre provisional.
// Cuando llegue, se cambia solo aqui
export function LogoPlataforma({ alto = 40, tono = 'marca', className }: LogoPlataformaProps) {
  return (
    <span
      className={[styles.logo, tono === 'blanco' && styles.blanco, className].filter(Boolean).join(' ')}
      style={{ fontSize: `${Math.round(alto * 0.8)}px` }}
    >
      Cursos
    </span>
  );
}
