import { useLocation, useNavigate } from 'react-router';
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
      <h1 className={styles.titulo}>Iniciar sesión</h1>
      <p className={styles.bajada}>Ingresa con tu empresa, tu número de empleado y la misma contraseña que usas en SAB.</p>

      <FormularioLogin alEntrar={alEntrar} />

      <p className={styles.nota}>
        <strong>¿Olvidaste tu contraseña?</strong> Es la de SAB: pide ayuda al área de sistemas de tu empresa.
      </p>
    </AuthLayout>
  );
}
