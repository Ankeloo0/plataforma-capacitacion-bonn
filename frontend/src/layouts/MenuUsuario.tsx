import { ChevronDown, KeyRound, LogOut, UserRound } from 'lucide-react';
import { useCallback, useId, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Avatar } from '../components/ui/Avatar';
import { NOMBRE_ROL } from '../config/menu.config';
import { useAuthStore } from '../features/auth/stores/auth.store';
import { useCierreExterno } from '../hooks/useCierreExterno';
import styles from './PanelLayout.module.css';

// Boton que muestra y oculta una lista de enlaces (patron disclosure, no role="menu")
export function MenuUsuario() {
  const { usuario, cerrarSesion } = useAuthStore();
  const navigate = useNavigate();
  const [abierto, setAbierto] = useState(false);
  const contenedor = useRef<HTMLDivElement>(null);
  const boton = useRef<HTMLButtonElement>(null);
  const idLista = useId();

  const cerrar = useCallback(() => setAbierto(false), []);
  useCierreExterno(abierto, { contenedor, boton, cerrar });

  if (!usuario) return null;

  async function salir() {
    await cerrarSesion();
    navigate('/login', { replace: true });
  }

  return (
    <div className={styles.usuario} ref={contenedor}>
      <button
        ref={boton}
        type="button"
        className={styles.usuarioBoton}
        aria-expanded={abierto}
        aria-controls={idLista}
        onClick={() => setAbierto((a) => !a)}
      >
        <Avatar id={usuario.id} nombres={usuario.nombres} apellidoPaterno={usuario.apellidoPaterno} src={usuario.fotoUrl} tamano={40} anillo decorativo />
        <span className={styles.usuarioTextos}>
          <span className={styles.usuarioNombre}>
            {usuario.nombres} {usuario.apellidoPaterno}
          </span>
          <span className={styles.usuarioRol}>{NOMBRE_ROL[usuario.rol]}</span>
        </span>
        <span className="solo-lector">Opciones de tu cuenta</span>
        <ChevronDown size={16} strokeWidth={1.75} aria-hidden="true" className={styles.chevron} />
      </button>

      {abierto && (
        <ul id={idLista} className={styles.usuarioLista}>
          <li>
            <Link to="/perfil" className={styles.usuarioOpcion} onClick={() => setAbierto(false)}>
              <UserRound size={20} strokeWidth={1.75} aria-hidden="true" />
              Mi perfil
            </Link>
          </li>
          <li>
            <Link to="/cambiar-password" className={styles.usuarioOpcion} onClick={() => setAbierto(false)}>
              <KeyRound size={20} strokeWidth={1.75} aria-hidden="true" />
              Cambiar contraseña
            </Link>
          </li>
          <li className={styles.separado}>
            <button type="button" className={styles.usuarioOpcion} onClick={salir}>
              <LogOut size={20} strokeWidth={1.75} aria-hidden="true" />
              Cerrar sesión
            </button>
          </li>
        </ul>
      )}
    </div>
  );
}
