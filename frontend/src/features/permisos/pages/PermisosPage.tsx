import { Info, RotateCw } from 'lucide-react';
import { useCallback, useId, useState, type ReactNode } from 'react';
import { Link, useBeforeUnload, useBlocker, useParams } from 'react-router';
import { Alerta } from '../../../components/ui/Alerta';
import { Avatar } from '../../../components/ui/Avatar';
import { Button } from '../../../components/ui/Button';
import { Dialogo } from '../../../components/ui/Dialogo';
import pagina from '../../../components/ui/Pagina.module.css';
import { Paginacion } from '../../../components/ui/Paginacion';
import { Skeleton } from '../../../components/ui/Skeleton';
import { mostrarToast } from '../../../components/ui/toast.store';
import { NOMBRE_ROL } from '../../../config/menu.config';
import { useConsulta, type Consulta } from '../../../hooks/useConsulta';
import { usePaginacionLocal } from '../../../hooks/usePaginacionLocal';
import type { ApiError } from '../../../services/api/client';
import type { Permiso } from '../../auth/types/auth.types';
import { permisosService } from '../services/permisos.service';
import type { CatalogoPermisos, DescripcionPermiso, GrupoPermisos, PermisosPersona, PersonaPermisos } from '../types/permisos.types';
import styles from './PermisosPage.module.css';

const GRUPOS: { grupo: GrupoPermisos; titulo: string }[] = [
  { grupo: 'CATALOGOS', titulo: 'Catálogos' },
  { grupo: 'EMPLEADOS', titulo: 'Empleados' },
  { grupo: 'CURSOS', titulo: 'Cursos' },
  { grupo: 'RESULTADOS', titulo: 'Resultados' },
  { grupo: 'ASISTENTE', titulo: 'Asistente' },
];

const mismoConjunto = (a: Permiso[], b: Permiso[]) => a.length === b.length && a.every((x) => b.includes(x));

const nombreCompleto = (p: PersonaPermisos) => [p.nombres, p.apellidoPaterno, p.apellidoMaterno].filter(Boolean).join(' ');

//el rol y las sucursales se asignan en SAB; aqui el superusuario solo marca que puede hacer cada persona
export function PermisosPage() {
  const { sabUsuarioId: param = '' } = useParams();
  const sabUsuarioId = Number(param);
  const persona = useConsulta(useCallback(() => permisosService.persona(sabUsuarioId), [sabUsuarioId]));
  const acceso = useConsulta(useCallback(() => permisosService.obtener(sabUsuarioId), [sabUsuarioId]));
  const catalogo = useConsulta(useCallback(() => permisosService.catalogo(), []));
  //null = sin cambios: se muestra lo guardado
  const [cambios, setCambios] = useState<Permiso[] | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const guardados = acceso.datos?.permisos ?? null;
  const permisos = cambios ?? guardados;
  const hayCambios = cambios !== null && guardados !== null && !mismoConjunto(cambios, guardados);

  const bloqueo = useBlocker(hayCambios);
  useBeforeUnload(
    useCallback(
      (evento: BeforeUnloadEvent) => {
        if (hayCambios) evento.preventDefault();
      },
      [hayCambios],
    ),
  );

  function cambiar(siguiente: Permiso[]) {
    setError(null);
    setCambios(siguiente);
  }

  const alternar = (permiso: Permiso) => {
    if (!permisos) return;
    cambiar(permisos.includes(permiso) ? permisos.filter((p) => p !== permiso) : [...permisos, permiso]);
  };

  async function guardar() {
    if (!cambios) return;
    setGuardando(true);
    setError(null);
    try {
      acceso.reemplazar(await permisosService.guardar(sabUsuarioId, cambios));
      setCambios(null);
      mostrarToast('Permisos guardados');
    } catch (e) {
      setError((e as ApiError).message);
    } finally {
      setGuardando(false);
    }
  }

  const fallo = persona.estado === 'error' ? persona : acceso.estado === 'error' ? acceso : null;
  if (fallo && (!persona.datos || !acceso.datos)) {
    return (
      <div className={pagina.errorCarga}>
        <Alerta>{fallo.error.statusCode === 404 ? 'Esta persona no está en SAB o no está a tu alcance.' : fallo.error.message}</Alerta>
        <Link to="/empleados">Volver a empleados</Link>
      </div>
    );
  }

  const datos = acceso.datos;
  const conPermisos = datos?.rol === 'ADMIN' || datos?.rol === 'INSTRUCTOR';
  const esInstructor = datos?.rol === 'INSTRUCTOR';

  return (
    <>
      <nav aria-label="Ruta" className={pagina.migas}>
        <ol>
          <li>
            <Link to="/empleados">Empleados</Link>
          </li>
          <li>{persona.datos ? <Link to={`/empleados/${sabUsuarioId}`}>{nombreCompleto(persona.datos)}</Link> : '…'}</li>
          <li aria-current="page">Permisos</li>
        </ol>
      </nav>

      <Encabezado persona={persona.datos} acceso={datos} />

      {catalogo.estado === 'error' && (
        <div className={pagina.errorCarga}>
          <Alerta>{mensajeDeError(catalogo)}</Alerta>
          <Button variante="secundario" icono={RotateCw} onClick={catalogo.recargar}>
            Reintentar
          </Button>
        </div>
      )}

      {(!datos || !permisos || !catalogo.datos) && catalogo.estado !== 'error' && (
        <div className={styles.cargando} aria-busy="true" aria-label="Cargando permisos">
          <Skeleton alto={48} />
          <Skeleton alto={220} />
        </div>
      )}

      {datos && !conPermisos && (
        <Alerta tono="info">
          Esta persona no tiene en SAB el rol de administrador ni de instructor, así que no se le marcan permisos. El rol se asigna en SAB, en la
          aplicación de Capacitación.
        </Alerta>
      )}

      {datos && conPermisos && permisos && catalogo.datos && (
        <div className={styles.contenido}>
          <CasillasPermisos
            catalogo={catalogo.datos}
            esInstructor={esInstructor}
            permisos={permisos}
            alUsarPlantilla={cambiar}
            alAlternar={alternar}
          />

          <SucursalesDeSab acceso={datos} />
        </div>
      )}

      {datos && conPermisos && permisos && (
        <BarraGuardar
          total={permisos.length}
          hayCambios={hayCambios}
          guardando={guardando}
          error={error}
          alDescartar={() => setCambios(null)}
          alGuardar={guardar}
        />
      )}

      <Dialogo
        abierto={bloqueo.state === 'blocked'}
        titulo="¿Salir sin guardar?"
        textoConfirmar="Salir sin guardar"
        peligro
        alConfirmar={() => bloqueo.proceed?.()}
        alCancelar={() => bloqueo.reset?.()}
      >
        <p>Los cambios en los permisos de esta persona se perderán.</p>
      </Dialogo>
    </>
  );
}

//las casillas por grupo; el instructor solo ve los permisos que su rol admite
function CasillasPermisos({
  catalogo,
  esInstructor,
  permisos,
  alUsarPlantilla,
  alAlternar,
}: {
  catalogo: CatalogoPermisos;
  esInstructor: boolean;
  permisos: Permiso[];
  alUsarPlantilla: (permisos: Permiso[]) => void;
  alAlternar: (permiso: Permiso) => void;
}) {
  const posibles = catalogo.permisos.filter((p) => !esInstructor || catalogo.permisosInstructor.includes(p.permiso));
  return (
    <section aria-labelledby="titulo-permisos" className={styles.seccion}>
      <div className={styles.seccionEncabezado}>
        <h2 id="titulo-permisos" className={pagina.seccionTitulo}>
          ¿Qué puede hacer?
        </h2>
        {!esInstructor && (
          <div className={styles.plantillas} role="group" aria-label="Plantillas de permisos">
            <span className={styles.plantillasEtiqueta}>Plantillas:</span>
            {catalogo.plantillas.map((plantilla) => (
              <Button key={plantilla.clave} variante="secundario" tamano="compacto" onClick={() => alUsarPlantilla(plantilla.permisos)}>
                {plantilla.nombre}
              </Button>
            ))}
          </div>
        )}
      </div>
      <p className={styles.ayuda}>
        {esInstructor
          ? 'Un instructor crea cursos y da seguimiento: estos son los únicos permisos que puede tener.'
          : 'Una plantilla marca varias casillas a la vez; después puedes ajustarlas una por una.'}
      </p>

      {permisos.length === 0 && <Alerta tono="info">Esta persona no puede hacer nada todavía. Marca al menos un permiso.</Alerta>}

      <div className={styles.grupos}>
        {GRUPOS.map(({ grupo, titulo }) => {
          const delGrupo = posibles.filter((p) => p.grupo === grupo);
          if (delGrupo.length === 0) return null;
          return (
            <GrupoCasillas key={grupo} titulo={titulo}>
              {delGrupo.map((p) => (
                <CasillaPermiso key={p.permiso} permiso={p} marcado={permisos.includes(p.permiso)} alCambiar={() => alAlternar(p.permiso)} />
              ))}
            </GrupoCasillas>
          );
        })}
      </div>
    </section>
  );
}

function BarraGuardar({
  total,
  hayCambios,
  guardando,
  error,
  alDescartar,
  alGuardar,
}: {
  total: number;
  hayCambios: boolean;
  guardando: boolean;
  error: string | null;
  alDescartar: () => void;
  alGuardar: () => void;
}) {
  return (
    <div className={styles.barra} role="region" aria-label="Guardar cambios">
      <p className={`cifras-tabulares ${styles.resumen}`}>
        {total} {total === 1 ? 'permiso' : 'permisos'}
        {hayCambios && <span className={styles.pendiente}> · Cambios sin guardar</span>}
      </p>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      <div className={styles.barraAcciones}>
        <Button variante="secundario" disabled={!hayCambios || guardando} motivoDeshabilitado="No hay cambios" onClick={alDescartar}>
          Descartar
        </Button>
        <Button disabled={!hayCambios} motivoDeshabilitado="No hay cambios" cargando={guardando} textoCargando="Guardando…" onClick={alGuardar}>
          Guardar cambios
        </Button>
      </div>
    </div>
  );
}

//de solo lectura: las sucursales donde opera se marcan en SAB
function SucursalesDeSab({ acceso }: { acceso: PermisosPersona }) {
  const { pagina: sucursales, paginacion } = usePaginacionLocal(acceso.sucursales);
  return (
    <section aria-labelledby="titulo-sucursales" className={styles.seccion}>
      <div className={styles.seccionEncabezado}>
        <h2 id="titulo-sucursales" className={pagina.seccionTitulo}>
          ¿En qué sucursales?
        </h2>
      </div>
      <p className={styles.ayuda}>
        {acceso.rol === 'INSTRUCTOR'
          ? 'Sus permisos aplican solo en estas sucursales.'
          : 'Sus permisos aplican solo en estas sucursales, salvo los que dicen “En toda la plataforma”.'}{' '}
        Se asignan en SAB y aquí solo se consultan.
      </p>
      {acceso.sucursales.length === 0 ? (
        <Alerta tono="info">No tiene sucursales marcadas en SAB: sus permisos no aplican en ninguna hasta que se le asignen ahí.</Alerta>
      ) : (
        <>
          <ul className={styles.grupo}>
            {sucursales.map((s) => (
              <li key={s.id} className={styles.sucursal}>
                <span className={styles.casillaNombre}>{s.nombre}</span>
                <span className={styles.casillaDescripcion}>
                  {s.empresa.nombre} · {s.marca.nombre}
                </span>
              </li>
            ))}
          </ul>
          {acceso.sucursales.length > 10 && <Paginacion {...paginacion} nombre="sucursales" />}
        </>
      )}
    </section>
  );
}

function GrupoCasillas({ titulo, children }: { titulo: string; children: ReactNode }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className={styles.grupo}>
      <h3 id={id} className={styles.grupoTitulo}>
        {titulo}
      </h3>
      <div className={styles.casillas}>{children}</div>
    </div>
  );
}

function CasillaPermiso({ permiso, marcado, alCambiar }: { permiso: DescripcionPermiso; marcado: boolean; alCambiar: () => void }) {
  return (
    <label className={styles.casilla}>
      <input type="checkbox" checked={marcado} onChange={alCambiar} />
      <span className={styles.casillaTexto}>
        <span className={styles.casillaNombre}>{permiso.nombre}</span>
        <span className={styles.casillaDescripcion}>{permiso.descripcion}</span>
        {permiso.alcance === 'TODA_LA_PLATAFORMA' && (
          <span className={styles.casillaAlcance}>
            <Info size={14} strokeWidth={1.75} aria-hidden="true" />
            En toda la plataforma
          </span>
        )}
      </span>
    </label>
  );
}

function Encabezado({ persona, acceso }: { persona: PersonaPermisos | null; acceso: PermisosPersona | null }) {
  if (!persona || !acceso) {
    return (
      <header className={styles.encabezado}>
        <Skeleton ancho={360} alto={56} />
      </header>
    );
  }
  return (
    <header className={styles.encabezado}>
      <Avatar
        id={String(persona.sabUsuarioId)}
        nombres={persona.nombres}
        apellidoPaterno={persona.apellidoPaterno}
        src={persona.fotoUrl}
        tamano={40}
        decorativo
      />
      <div className={styles.identidad}>
        <h1 className="titulo-pagina">{nombreCompleto(persona)}</h1>
        <div className={styles.identidadDatos}>
          <span>{NOMBRE_ROL[acceso.rol]}</span>
          <span>
            <span className="cifras-tabulares">No. {persona.numeroEmpleado}</span> · {persona.empresa.nombre}
          </span>
        </div>
      </div>
    </header>
  );
}

function mensajeDeError(consulta: Consulta<unknown>): string | null {
  return consulta.estado === 'error' ? consulta.error.message : null;
}
