import { useEffect, type RefObject } from 'react';

interface OpcionesCierre {
  //lo que cuenta como "adentro": un clic ahi no cierra
  contenedor: RefObject<HTMLElement | null>;
  //recibe el foco de vuelta al cerrar con Escape
  boton: RefObject<HTMLElement | null>;
  cerrar: () => void;
  //para listas con posicion fija, que quedarian flotando al desplazar la pagina
  alDesplazar?: boolean;
}

// Un menu desplegable abierto se cierra al hacer clic afuera o con Escape
export function useCierreExterno(abierto: boolean, { contenedor, boton, cerrar, alDesplazar = false }: OpcionesCierre) {
  useEffect(() => {
    if (!abierto) return;
    function alPresionar(evento: MouseEvent) {
      if (!contenedor.current?.contains(evento.target as Node)) cerrar();
    }
    function alTeclear(evento: KeyboardEvent) {
      if (evento.key === 'Escape') {
        cerrar();
        boton.current?.focus();
      }
    }
    document.addEventListener('mousedown', alPresionar);
    document.addEventListener('keydown', alTeclear);
    if (alDesplazar) {
      window.addEventListener('scroll', cerrar, true);
      window.addEventListener('resize', cerrar);
    }
    return () => {
      document.removeEventListener('mousedown', alPresionar);
      document.removeEventListener('keydown', alTeclear);
      window.removeEventListener('scroll', cerrar, true);
      window.removeEventListener('resize', cerrar);
    };
  }, [abierto, contenedor, boton, cerrar, alDesplazar]);
}
