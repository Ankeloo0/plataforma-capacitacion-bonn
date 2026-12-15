import { KeyRound } from 'lucide-react';
import { Link } from 'react-router';
import { fechaDia, fechaHora } from '../../../utils/formato';
import { usaPermisos } from '../../../utils/permisos';
import type { Perfil } from '../../auth/types/auth.types';
import styles from '../pages/PerfilPage.module.css';

const NOTA: Partial<Record<Perfil['rol'], string>> = {
  ADMIN: 'Si un dato es incorrecto o necesitas otros permisos, pídeselo al superusuario.',
  INSTRUCTOR: 'Si un dato es incorrecto o necesitas otros permisos, pídeselo al superusuario.',
  EMPLEADO: 'Si un dato es incorrecto, pide a tu administrador que lo corrija.',
};

// Datos de solo lectura de la cuenta
export function DatosPerfil({ datos }: { datos: Perfil }) {
  return (
    <section aria-labelledby="titulo-datos">
      <h2 id="titulo-datos" className={styles.seccionTitulo}>
        Tus datos
      </h2>
      <dl className={styles.datos}>
        {datos.numeroEmpleado && (
          <div>
            <dt>Número de empleado</dt>
            <dd>
              <span className="cifras-tabulares">{datos.numeroEmpleado}</span>
              {datos.empresa && <span className={styles.secundario}>{datos.empresa.nombre}</span>}
            </dd>
          </div>
        )}
        <DatosDelRol datos={datos} />
      </dl>
      {NOTA[datos.rol] && <p className={styles.nota}>{NOTA[datos.rol]}</p>}
    </section>
  );
}

//lo que cambia segun el rol: puesto del empleado, alcance del superusuario o sucursales del administrador o instructor
function DatosDelRol({ datos }: { datos: Perfil }) {
  return (
    <>
      {datos.empleado && (
        <>
          <div>
            <dt>Puesto</dt>
            <dd>
              {datos.empleado.puesto.nombre}
              <span className={styles.secundario}>{datos.empleado.area.nombre}</span>
            </dd>
          </div>
          <div>
            <dt>Fecha de ingreso</dt>
            <dd className="cifras-tabulares">{fechaDia(datos.empleado.fechaIngreso)}</dd>
          </div>
        </>
      )}
      {datos.rol === 'SUPERUSUARIO' && (
        <div>
          <dt>Alcance</dt>
          <dd>Toda la plataforma</dd>
        </div>
      )}
      {datos.sucursal && (
        <div>
          <dt>Sucursal</dt>
          <dd>
            {datos.sucursal.nombre}
            <span className={styles.secundario}>
              {datos.sucursal.empresa.nombre} · {datos.sucursal.marca.nombre}
            </span>
          </dd>
        </div>
      )}
      {usaPermisos(datos.rol) && (
        <div>
          <dt>Sucursales a tu cargo</dt>
          <dd>
            {datos.sucursales.length === 0 ? (
              'Ninguna todavía'
            ) : (
              <ul className={styles.lista}>
                {datos.sucursales.map((s) => (
                  <li key={s.id}>
                    {s.nombre}
                    <span className={styles.secundario}>
                      {s.empresa.nombre} · {s.marca.nombre}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </dd>
        </div>
      )}
    </>
  );
}

export function SeguridadPerfil({ ultimoAccesoEn }: { ultimoAccesoEn: string | null }) {
  return (
    <section aria-labelledby="titulo-seguridad">
      <h2 id="titulo-seguridad" className={styles.seccionTitulo}>
        Seguridad
      </h2>
      <dl className={styles.datos}>
        <div>
          <dt>Último inicio de sesión</dt>
          <dd className="cifras-tabulares">{ultimoAccesoEn ? fechaHora(ultimoAccesoEn) : 'Sin registro'}</dd>
        </div>
      </dl>
      <Link to="/cambiar-password" className={styles.enlaceBoton}>
        <KeyRound size={20} strokeWidth={1.75} aria-hidden="true" />
        Cambiar contraseña
      </Link>
    </section>
  );
}
