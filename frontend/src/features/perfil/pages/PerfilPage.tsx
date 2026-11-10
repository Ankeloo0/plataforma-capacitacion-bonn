import { RotateCw } from 'lucide-react';
import { useCallback } from 'react';
import { Alerta } from '../../../components/ui/Alerta';
import { Button } from '../../../components/ui/Button';
import { EncabezadoPagina } from '../../../components/ui/EncabezadoPagina';
import { Skeleton } from '../../../components/ui/Skeleton';
import { useConsulta } from '../../../hooks/useConsulta';
import { useAuthStore } from '../../auth/stores/auth.store';
import type { Perfil } from '../../auth/types/auth.types';
import { DatosPerfil, SeguridadPerfil } from '../components/DatosPerfil';
import { FotoPerfil } from '../components/FotoPerfil';
import { perfilService } from '../services/perfil.service';
import styles from './PerfilPage.module.css';

// datos de solo lectura y foto de perfil
export function PerfilPage() {
  const actualizarUsuario = useAuthStore((s) => s.actualizarUsuario);
  const perfil = useConsulta(useCallback(() => perfilService.obtener(), []));
  const datos = perfil.datos;

  //la foto nueva se refleja en la barra superior y en la lateral
  function alActualizar(actualizado: Perfil) {
    perfil.reemplazar(actualizado);
    actualizarUsuario(actualizado);
  }

  return (
    <>
      <EncabezadoPagina etiqueta="Cuenta" titulo="Mi perfil" descripcion="Tus datos en la plataforma, tu foto y tu contraseña." />

      {perfil.estado === 'error' && !datos && (
        <div className={styles.errorCarga}>
          <Alerta>{perfil.error.message}</Alerta>
          <Button variante="secundario" icono={RotateCw} onClick={perfil.recargar}>
            Reintentar
          </Button>
        </div>
      )}

      {!datos && perfil.estado === 'cargando' && (
        <div className={styles.cargando} aria-busy="true" aria-label="Cargando tu perfil">
          <Skeleton ancho={96} alto={96} />
          <Skeleton ancho="60%" alto={20} />
          <Skeleton ancho="40%" alto={20} />
        </div>
      )}

      {datos && (
        <div className={styles.contenido}>
          <FotoPerfil datos={datos} alActualizar={alActualizar} />
          <DatosPerfil datos={datos} />
          <SeguridadPerfil ultimoAccesoEn={datos.ultimoAccesoEn} />
        </div>
      )}
    </>
  );
}
