import { ArrowLeft, Eye } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '../../../components/ui/Button';
import { mostrarToast } from '../../../components/ui/toast.store';
import type { ApiError } from '../../../services/api/client';
import { useAuthStore } from '../stores/auth.store';
import styles from './BarraEntrandoComo.module.css';

//siempre visible mientras se esta dentro de un empleado, en todas sus pantallas
export function BarraEntrandoComo() {
  const usuario = useAuthStore((s) => s.usuario);
  const volver = useAuthStore((s) => s.volver);
  const navigate = useNavigate();
  const [volviendo, setVolviendo] = useState(false);
  if (!usuario?.entradoPor) return null;

  async function alVolver() {
    setVolviendo(true);
    try {
      await volver();
      navigate('/empleados', { replace: true });
    } catch (error) {
      mostrarToast((error as ApiError).message, 'critico');
      setVolviendo(false);
    }
  }

  const nombre = [usuario.nombres, usuario.apellidoPaterno, usuario.apellidoMaterno].filter(Boolean).join(' ');
  return (
    <div className={styles.barra} role="status">
      <p className={styles.texto}>
        <Eye size={18} strokeWidth={1.75} aria-hidden="true" />
        <span>
          Estás viendo la plataforma como <strong>{nombre}</strong>. Solo puedes ver: no se guarda nada en su nombre.
        </span>
      </p>
      <Button variante="secundario" tamano="compacto" icono={ArrowLeft} cargando={volviendo} textoCargando="Volviendo…" onClick={alVolver}>
        Volver a mi cuenta
      </Button>
    </div>
  );
}
