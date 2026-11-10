import { ImageUp, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Avatar } from '../../../components/ui/Avatar';
import { Button } from '../../../components/ui/Button';
import { Dialogo } from '../../../components/ui/Dialogo';
import { mostrarToast } from '../../../components/ui/toast.store';
import { NOMBRE_ROL } from '../../../config/menu.config';
import type { ApiError } from '../../../services/api/client';
import type { Perfil } from '../../auth/types/auth.types';
import styles from '../pages/PerfilPage.module.css';
import { perfilService } from '../services/perfil.service';

const TIPOS = ['image/jpeg', 'image/png', 'image/webp'];
const MAXIMO_BYTES = 5 * 1024 * 1024;

function textoAyuda(error: string | null, hayNueva: boolean): string {
  if (error) return error;
  return hayNueva ? 'Así se verá tu foto. Guárdala para que la vean los demás.' : 'JPG, PNG o WebP de hasta 5 MB. Se recorta en cuadrado.';
}

// La foto se ve como vista previa hasta guardarla
export function FotoPerfil({ datos, alActualizar }: { datos: Perfil; alActualizar: (perfil: Perfil) => void }) {
  const entrada = useRef<HTMLInputElement>(null);
  const [nueva, setNueva] = useState<File | null>(null);
  const [errorFoto, setErrorFoto] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [confirmandoQuitar, setConfirmandoQuitar] = useState(false);

  const vistaPrevia = useMemo(() => (nueva ? URL.createObjectURL(nueva) : null), [nueva]);
  useEffect(() => {
    return () => {
      if (vistaPrevia) URL.revokeObjectURL(vistaPrevia);
    };
  }, [vistaPrevia]);

  function aplicar(actualizado: Perfil, mensaje: string) {
    alActualizar(actualizado);
    setNueva(null);
    mostrarToast(mensaje);
  }

  function elegir(archivo: File | undefined) {
    if (!archivo) return;
    if (!TIPOS.includes(archivo.type)) return setErrorFoto('Elige una imagen JPG, PNG o WebP.');
    if (archivo.size > MAXIMO_BYTES) return setErrorFoto('La foto pesa más de 5 MB. Elige una imagen más ligera.');
    setErrorFoto(null);
    setNueva(archivo);
  }

  async function guardarFoto() {
    if (!nueva) return;
    setGuardando(true);
    setErrorFoto(null);
    try {
      aplicar(await perfilService.cambiarFoto(nueva), 'Foto actualizada');
    } catch (error) {
      setErrorFoto((error as ApiError).message);
    } finally {
      setGuardando(false);
    }
  }

  async function quitarFoto() {
    setGuardando(true);
    try {
      aplicar(await perfilService.quitarFoto(), 'Foto eliminada');
    } catch (error) {
      setErrorFoto((error as ApiError).message);
    } finally {
      setConfirmandoQuitar(false);
      setGuardando(false);
    }
  }

  return (
    <section className={styles.foto} aria-labelledby="titulo-foto">
      <h2 id="titulo-foto" className="solo-lector">
        Foto de perfil
      </h2>
      <Avatar id={datos.id} nombres={datos.nombres} apellidoPaterno={datos.apellidoPaterno} src={vistaPrevia ?? datos.fotoUrl} tamano={96} anillo />
      <div className={styles.fotoControles}>
        <p className={styles.nombre}>{[datos.nombres, datos.apellidoPaterno, datos.apellidoMaterno].filter(Boolean).join(' ')}</p>
        <p className={styles.rol}>{NOMBRE_ROL[datos.rol]}</p>
        <div className={styles.botones}>
          {nueva ? (
            <>
              <Button cargando={guardando} textoCargando="Guardando…" onClick={guardarFoto}>
                Guardar foto
              </Button>
              <Button variante="secundario" onClick={() => setNueva(null)} disabled={guardando}>
                Cancelar
              </Button>
            </>
          ) : (
            <>
              <Button variante="secundario" icono={ImageUp} onClick={() => entrada.current?.click()}>
                {datos.fotoUrl ? 'Cambiar foto' : 'Elegir foto'}
              </Button>
              {datos.fotoUrl && (
                <Button variante="texto" icono={Trash2} onClick={() => setConfirmandoQuitar(true)}>
                  Quitar foto
                </Button>
              )}
            </>
          )}
        </div>
        <p className={errorFoto ? styles.error : styles.ayuda} aria-live="polite">
          {textoAyuda(errorFoto, nueva !== null)}
        </p>
        <input
          ref={entrada}
          type="file"
          accept={TIPOS.join(',')}
          hidden
          onChange={(e) => {
            elegir(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </div>

      <Dialogo
        abierto={confirmandoQuitar}
        titulo="¿Quitar tu foto de perfil?"
        textoConfirmar="Quitar foto"
        textoCargando="Quitando…"
        peligro
        cargando={guardando}
        alConfirmar={quitarFoto}
        alCancelar={() => setConfirmandoQuitar(false)}
      >
        <p>En su lugar se mostrarán tus iniciales. Puedes subir otra foto cuando quieras.</p>
      </Dialogo>
    </section>
  );
}
