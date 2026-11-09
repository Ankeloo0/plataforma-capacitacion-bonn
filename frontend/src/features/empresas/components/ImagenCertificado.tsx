import { ImageUp, Trash2 } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import type { ApiError } from '../../../services/api/client';
import styles from './ImagenCertificado.module.css';

const TIPOS = ['image/jpeg', 'image/png', 'image/webp'];
const MAXIMO_BYTES = 5 * 1024 * 1024;

// Logotipo o firma de la empresa: se guarda al elegirla. La API vuelve a validar el tipo real.
export function ImagenCertificado({
  etiqueta,
  url,
  textoVacio,
  alCambiar,
  alQuitar,
}: {
  etiqueta: string;
  url: string | null;
  textoVacio: string;
  alCambiar: (archivo: File) => Promise<void>;
  alQuitar: () => Promise<void>;
}) {
  const entrada = useRef<HTMLInputElement>(null);
  const idAyuda = useId();
  const [error, setError] = useState<string | null>(null);
  const [trabajando, setTrabajando] = useState<'subiendo' | 'quitando' | null>(null);

  async function ejecutar(tipo: 'subiendo' | 'quitando', accion: () => Promise<void>) {
    setTrabajando(tipo);
    setError(null);
    try {
      await accion();
    } catch (causa) {
      setError((causa as ApiError).message);
    } finally {
      setTrabajando(null);
    }
  }

  function alElegir(archivo: File | undefined) {
    if (!archivo) return;
    if (!TIPOS.includes(archivo.type)) {
      setError('Elige una imagen JPG, PNG o WebP.');
      return;
    }
    if (archivo.size > MAXIMO_BYTES) {
      setError('La imagen pesa más de 5 MB. Elige una más ligera.');
      return;
    }
    void ejecutar('subiendo', () => alCambiar(archivo));
  }

  return (
    <div className={styles.campo}>
      <span className={styles.etiqueta}>{etiqueta}</span>
      <div className={styles.vista}>{url ? <img src={url} alt={etiqueta} className={styles.imagen} /> : <span className={styles.vacio}>{textoVacio}</span>}</div>
      <div className={styles.botones}>
        <Button
          variante="secundario"
          tamano="compacto"
          icono={ImageUp}
          cargando={trabajando === 'subiendo'}
          textoCargando="Subiendo…"
          disabled={trabajando === 'quitando'}
          onClick={() => entrada.current?.click()}
          aria-describedby={idAyuda}
        >
          {url ? 'Cambiar' : 'Elegir imagen'}
        </Button>
        {url && (
          <Button variante="texto" icono={Trash2} cargando={trabajando === 'quitando'} textoCargando="Quitando…" disabled={trabajando === 'subiendo'} onClick={() => void ejecutar('quitando', alQuitar)}>
            Quitar
          </Button>
        )}
      </div>
      <p id={idAyuda} className={error ? styles.error : styles.ayuda} aria-live="polite">
        {error ?? 'JPG, PNG o WebP de hasta 5 MB, de preferencia con fondo transparente.'}
      </p>
      <input
        ref={entrada}
        type="file"
        accept={TIPOS.join(',')}
        hidden
        aria-label={`Archivo de ${etiqueta.toLowerCase()}`}
        onChange={(e) => {
          alElegir(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
    </div>
  );
}
