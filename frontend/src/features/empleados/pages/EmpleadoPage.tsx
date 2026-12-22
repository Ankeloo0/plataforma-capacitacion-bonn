import { BookPlus, ShieldCheck } from 'lucide-react';
import { useCallback, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Alerta } from '../../../components/ui/Alerta';
import { Avatar } from '../../../components/ui/Avatar';
import { Button } from '../../../components/ui/Button';
import { MenuAcciones } from '../../../components/ui/MenuAcciones';
import pagina from '../../../components/ui/Pagina.module.css';
import { Skeleton } from '../../../components/ui/Skeleton';
import { useConsulta } from '../../../hooks/useConsulta';
import { fechaDia, fechaHora } from '../../../utils/formato';
import { NOMBRE_ROL } from '../../../config/menu.config';
import { puede } from '../../../utils/permisos';
import { useAuthStore } from '../../auth/stores/auth.store';
import { CertificadosEmpleado } from '../../certificados/components/CertificadosEmpleado';
import { HistorialEvaluaciones } from '../../evaluaciones/components/HistorialEvaluaciones';
import { EstadoCuenta } from '../components/EstadoCuenta';
import { GestionEmpleado } from '../components/GestionEmpleado';
import { accionesDeEmpleado, nombreEmpleado, puedeAsignarCursos, puedeMarcarPermisos, type AccionEmpleado } from '../utils/empleado';
import { empleadosService } from '../services/empleados.service';
import { IntentosAgotados } from '../../evaluaciones/components/IntentosAgotados';
import { ResumenCapacitacion } from '../components/ResumenCapacitacion';
import styles from './EmpleadoPage.module.css';

//ficha de una persona de SAB: sus datos, su avance, sus evaluaciones y sus certificados
export function EmpleadoPage() {
  const { id = '' } = useParams();
  const sabUsuarioId = Number(id);
  const navigate = useNavigate();
  const usuario = useAuthStore((s) => s.usuario);
  const detalle = useConsulta(useCallback(() => empleadosService.obtener(sabUsuarioId), [sabUsuarioId]));
  const [accion, setAccion] = useState<AccionEmpleado>(null);

  if (detalle.estado === 'error' && !detalle.datos) {
    return (
      <div className={pagina.errorCarga}>
        <Alerta>{detalle.error.statusCode === 404 ? 'Esta persona no está en SAB o no está en tus sucursales.' : detalle.error.message}</Alerta>
        <Link to="/empleados">Volver a empleados</Link>
      </div>
    );
  }

  const empleado = detalle.datos;
  const acciones = empleado ? accionesDeEmpleado(empleado, usuario, setAccion, detalle.recargar, { asignar: false }) : [];

  return (
    <>
      <nav aria-label="Ruta" className={pagina.migas}>
        <ol>
          <li>
            <Link to="/empleados">Empleados</Link>
          </li>
          <li aria-current="page">{empleado ? nombreEmpleado(empleado) : '…'}</li>
        </ol>
      </nav>

      {!empleado ? (
        <div className={styles.cargando} aria-busy="true" aria-label="Cargando empleado">
          <Skeleton ancho={360} alto={56} />
          <Skeleton alto={180} />
        </div>
      ) : (
        <>
          <header className={styles.encabezado}>
            <Avatar id={String(empleado.sabUsuarioId)} nombres={empleado.nombres} apellidoPaterno={empleado.apellidoPaterno} src={empleado.fotoUrl} tamano={96} decorativo />
            <div className={styles.identidad}>
              <h1 className="titulo-pagina">{nombreEmpleado(empleado)}</h1>
              <div className={styles.identidadDatos}>
                <span className="cifras-tabulares">No. {empleado.numeroEmpleado}</span>
                {empleado.rol !== 'EMPLEADO' && <span>{NOMBRE_ROL[empleado.rol]}</span>}
                {empleado.puesto && <span>{empleado.puesto.nombre}</span>}
                <EstadoCuenta cuenta={empleado} />
              </div>
            </div>
            <div className={pagina.accionesEncabezado}>
              {puedeMarcarPermisos(empleado, usuario) && (
                <Button icono={ShieldCheck} variante="secundario" onClick={() => navigate(`/empleados/${empleado.sabUsuarioId}/permisos`)}>
                  Permisos
                </Button>
              )}
              {puedeAsignarCursos(empleado, usuario) && (
                <Button icono={BookPlus} variante="secundario" onClick={() => setAccion({ tipo: 'asignar', empleado })}>
                  Asignar cursos
                </Button>
              )}
              {acciones.length > 0 && <MenuAcciones etiqueta={`Más acciones de ${nombreEmpleado(empleado)}`} acciones={acciones} />}
            </div>
          </header>

          <ResumenCapacitacion sabUsuarioId={empleado.sabUsuarioId} />

          <section aria-labelledby="titulo-laborales">
            <h2 id="titulo-laborales" className={`${pagina.seccionTitulo} ${styles.tituloSeccion}`}>
              Datos laborales
            </h2>
            <dl className={pagina.datos}>
              <div>
                <dt>Número de empleado</dt>
                <dd className="cifras-tabulares">{empleado.numeroEmpleado}</dd>
              </div>
              <div>
                <dt>Puesto</dt>
                <dd>
                  {empleado.puesto?.nombre ?? <span className={pagina.sinDato}>Sin puesto en SAB</span>}
                  {empleado.area && <span className={pagina.datoSecundario}>{empleado.area.nombre}</span>}
                </dd>
              </div>
              <div>
                <dt>Sucursal</dt>
                <dd>
                  {empleado.sucursal.nombre}
                  <span className={pagina.datoSecundario}>
                    {empleado.empresa.nombre} · {empleado.marca.nombre}
                  </span>
                </dd>
              </div>
              <div>
                <dt>Fecha de ingreso</dt>
                <dd className="cifras-tabulares">{fechaDia(empleado.fechaIngreso)}</dd>
              </div>
            </dl>
          </section>

          {puede(usuario, 'INTENTOS_OTORGAR') && <IntentosAgotados sabUsuarioId={empleado.sabUsuarioId} activo={empleado.activo} />}

          <HistorialEvaluaciones sabUsuarioId={empleado.sabUsuarioId} />

          {puede(usuario, 'CERTIFICADOS_VER') && <CertificadosEmpleado sabUsuarioId={empleado.sabUsuarioId} />}

          <section aria-labelledby="titulo-cuenta">
            <h2 id="titulo-cuenta" className={`${pagina.seccionTitulo} ${styles.tituloSeccion}`}>
              Cuenta
            </h2>
            <dl className={pagina.datos}>
              <div>
                <dt>Inicia sesión con</dt>
                <dd>
                  {empleado.empresa.nombre}
                  <span className={`${pagina.datoSecundario} cifras-tabulares`}>Número {empleado.numeroEmpleado} y su contraseña de SAB</span>
                </dd>
              </div>
              <div>
                <dt>Último acceso</dt>
                <dd className="cifras-tabulares">
                  {empleado.ultimoAccesoEn ? fechaHora(empleado.ultimoAccesoEn) : <span className={pagina.sinDato}>Nunca ha entrado</span>}
                </dd>
              </div>
            </dl>
          </section>
        </>
      )}

      <GestionEmpleado accion={accion} alCerrar={() => setAccion(null)} />
    </>
  );
}
