import { fechaDia, fechaHora } from '../../../utils/formato';
import { usaPermisos } from '../../../utils/permisos';
import type { Perfil } from '../../auth/types/auth.types';
import styles from '../pages/PerfilPage.module.css';

//los datos vienen de SAB y ahi se corrigen; los permisos se marcan en la plataforma
const NOTA_SAB = 'Tus datos vienen de SAB. Si alguno es incorrecto, pide al área de sistemas que lo corrija ahí.';
const NOTA_PERMISOS = 'Si necesitas otros permisos, pídeselo al superusuario.';

// Datos de solo lectura de la cuenta
export function DatosPerfil({ datos }: { datos: Perfil }) {
  return (
    <section aria-labelledby="titulo-datos">
      <h2 id="titulo-datos" className={styles.seccionTitulo}>
        Tus datos
      </h2>
      <dl className={styles.datos}>
        <div>
          <dt>Número de empleado</dt>
          <dd>
            <span className="cifras-tabulares">{datos.numeroEmpleado}</span>
            <span className={styles.secundario}>{datos.sucursal.empresa.nombre}</span>
          </dd>
        </div>
        <DatosDelRol datos={datos} />
      </dl>
      <p className={styles.nota}>
        {NOTA_SAB}
        {usaPermisos(datos.rol) && ` ${NOTA_PERMISOS}`}
      </p>
    </section>
  );
}

//todos trabajan en una sucursal; el superusuario ve toda la plataforma y el administrador o instructor sus sucursales
function DatosDelRol({ datos }: { datos: Perfil }) {
  return (
    <>
      {(datos.puesto || datos.area) && (
        <div>
          <dt>Puesto</dt>
          <dd>
            {datos.puesto?.nombre ?? 'Sin puesto en SAB'}
            {datos.area && <span className={styles.secundario}>{datos.area.nombre}</span>}
          </dd>
        </div>
      )}
      <div>
        <dt>Fecha de ingreso</dt>
        <dd className="cifras-tabulares">{fechaDia(datos.fechaIngreso)}</dd>
      </div>
      {datos.rol === 'SUPERUSUARIO' && (
        <div>
          <dt>Alcance</dt>
          <dd>Toda la plataforma</dd>
        </div>
      )}
      <div>
        <dt>Sucursal</dt>
        <dd>
          {datos.sucursal.nombre}
          <span className={styles.secundario}>
            {datos.sucursal.empresa.nombre} · {datos.sucursal.marca.nombre}
          </span>
        </dd>
      </div>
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
      <p className={styles.nota}>Tu contraseña es la de SAB; aquí no se cambia.</p>
    </section>
  );
}
