import { LockKeyhole } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router';
import { Alerta } from '../../../components/ui/Alerta';
import { AuthLayout } from '../../../layouts/AuthLayout';
import { rutaInicio } from '../../../utils/rutas';
import { FormularioLogin } from '../components/FormularioLogin';
import type { Perfil } from '../types/auth.types';
import styles from './AuthPages.module.css';

//un solo acceso para todos los roles: empresa, numero de empleado y contrasena de SAB
export function LoginPage() {
  const navigate = useNavigate();
  const ubicacion = useLocation();

  function alEntrar(usuario: Perfil) {
    const desde = (ubicacion.state as { desde?: string } | null)?.desde;
    navigate(desde ?? rutaInicio(usuario.rol), { replace: true });
  }

  return (
    <AuthLayout>
      <p className={styles.etiqueta}>Iniciar sesión</p>
      <h1 className={styles.titulo}>
        Te damos la <em>bienvenida</em>
      </h1>
      <p className={styles.bajada}>Ingresa con tu empresa, tu número de empleado y la misma contraseña que usas en SAB.</p>

      <FormularioLogin alEntrar={alEntrar} />

      <div className={styles.nota}>
        <Alerta tono="nota" icono={LockKeyhole}>
          <strong>¿Olvidaste tu contraseña?</strong> Es la de SAB: pide ayuda al área de sistemas de tu empresa.
        </Alerta>
      </div>
    </AuthLayout>
  );
}
