import { LockKeyhole } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router';
import { Alerta } from '../../../components/ui/Alerta';
import { AuthLayout } from '../../../layouts/AuthLayout';
import { rutaInicio } from '../../../utils/rutas';
import { FormularioLogin } from '../components/FormularioLogin';
import type { Perfil } from '../types/auth.types';
import styles from './AuthPages.module.css';

// Un solo acceso para empleados, administradores y superusuario: empresa, numero de empleado y contrasena
export function LoginPage() {
  const navigate = useNavigate();
  const ubicacion = useLocation();

  function alEntrar(usuario: Perfil) {
    const desde = (ubicacion.state as { desde?: string } | null)?.desde;
    if (usuario.debeCambiarPassword) navigate('/cambiar-password', { replace: true });
    else navigate(desde ?? rutaInicio(usuario.rol), { replace: true });
  }

  return (
    <AuthLayout>
      <p className={styles.etiqueta}>Iniciar sesión</p>
      <h1 className={styles.titulo}>
        Te damos la <em>bienvenida</em>
      </h1>
      <p className={styles.bajada}>Ingresa con tu empresa, tu número de empleado y tu contraseña.</p>

      <FormularioLogin alEntrar={alEntrar} />

      <div className={styles.nota}>
        <Alerta tono="nota" icono={LockKeyhole}>
          <strong>¿Olvidaste tu contraseña?</strong> Pide a tu administrador que la restablezca.
        </Alerta>
      </div>
    </AuthLayout>
  );
}
