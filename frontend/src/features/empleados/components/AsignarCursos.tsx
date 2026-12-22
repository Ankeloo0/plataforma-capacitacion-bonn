import { CalendarClock, CircleCheck, CircleDot } from 'lucide-react';
import { useCallback, useState, type FormEvent } from 'react';
import { Alerta } from '../../../components/ui/Alerta';
import { Button } from '../../../components/ui/Button';
import { CampoBusqueda } from '../../../components/ui/CampoBusqueda';
import { Chip } from '../../../components/ui/Chip';
import formulario from '../../../components/ui/Formulario.module.css';
import { Input } from '../../../components/ui/Input';
import { Skeleton } from '../../../components/ui/Skeleton';
import { useConsulta, type Consulta } from '../../../hooks/useConsulta';
import type { ApiError } from '../../../services/api/client';
import type { Paginado } from '../../../types/api.types';
import { fechaDia } from '../../../utils/formato';
import { duracion } from '../../cursos/utils/curso';
import { empleadosService } from '../services/empleados.service';
import type { CursoAsignable, Empleado } from '../types/empleados.types';
import styles from './AsignarCursos.module.css';

//los que caben en el panel; para otro, se busca por titulo
const LIMITE = 50;

// Asignar cursos desde el empleado: cada curso elegido le llega por un destino propio.
// Solo aparecen los publicados que quien asigna puede ver; los que ya recibe no se eligen.
export function AsignarCursos({
  empleado,
  alGuardar,
  alCancelar,
}: {
  empleado: Empleado;
  alGuardar: (cursoIds: string[], diasParaCompletar?: number) => Promise<void>;
  alCancelar: () => void;
}) {
  const [busqueda, setBusqueda] = useState('');
  //se conservan al buscar otro titulo
  const [elegidos, setElegidos] = useState<string[]>([]);
  const [dias, setDias] = useState('');
  const [errorDias, setErrorDias] = useState<string | null>(null);
  const [errorServidor, setErrorServidor] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const cursos = useConsulta(useCallback(() => empleadosService.cursosAsignables(empleado.sabUsuarioId, busqueda, LIMITE), [empleado.sabUsuarioId, busqueda]));

  const alternar = (id: string) => setElegidos((actuales) => (actuales.includes(id) ? actuales.filter((e) => e !== id) : [...actuales, id]));

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    //Enter en la busqueda tambien envia el formulario
    if (elegidos.length === 0) return;
    const texto = dias.trim();
    if (texto && (!/^\d{1,3}$/.test(texto) || Number(texto) < 1)) {
      setErrorDias('Escribe un número de días de 1 a 999.');
      return;
    }
    setErrorDias(null);
    setErrorServidor(null);
    setGuardando(true);
    try {
      await alGuardar(elegidos, texto ? Number(texto) : undefined);
    } catch (error) {
      setErrorServidor((error as ApiError).message);
    } finally {
      setGuardando(false);
    }
  }

  const total = cursos.datos?.meta.total ?? 0;

  return (
    <form className={formulario.formulario} onSubmit={enviar} noValidate>
      <div className={formulario.grupo}>
        <CampoBusqueda etiqueta="Buscar curso" placeholder="Buscar por título" valor={busqueda} alBuscar={setBusqueda} />
        <fieldset className={styles.cursos} aria-busy={cursos.estado === 'cargando'}>
          <legend className="solo-lector">Cursos publicados</legend>
          <ListaCursos consulta={cursos} busqueda={busqueda} elegidos={elegidos} alAlternar={alternar} />
        </fieldset>
        {total > LIMITE && (
          <p className={formulario.aviso}>
            Se muestran {LIMITE} de {total} cursos. Busca por título para encontrar otro.
          </p>
        )}
      </div>

      <Input
        etiqueta="Días para completarlos"
        inputMode="numeric"
        autoComplete="off"
        value={dias}
        onChange={(e) => setDias(e.target.value)}
        ayuda="Opcional. Se cuentan desde hoy. Los cursos con fecha límite fija conservan su fecha."
        error={errorDias ?? undefined}
      />

      {errorServidor && <Alerta>{errorServidor}</Alerta>}
      <div className={formulario.acciones}>
        <Button
          type="submit"
          cargando={guardando}
          textoCargando="Asignando…"
          disabled={elegidos.length === 0}
          motivoDeshabilitado="Elige al menos un curso"
        >
          {elegidos.length > 1 ? `Asignar ${elegidos.length} cursos` : 'Asignar curso'}
        </Button>
        <Button variante="secundario" onClick={alCancelar}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}

function ListaCursos({
  consulta,
  busqueda,
  elegidos,
  alAlternar,
}: {
  consulta: Consulta<Paginado<CursoAsignable>>;
  busqueda: string;
  elegidos: string[];
  alAlternar: (id: string) => void;
}) {
  if (consulta.estado === 'error' && !consulta.datos) return <Alerta>{consulta.error.message}</Alerta>;
  if (!consulta.datos) {
    return (
      <div className={styles.cargando}>
        <Skeleton alto={56} />
        <Skeleton alto={56} />
        <Skeleton alto={56} />
      </div>
    );
  }
  if (consulta.datos.data.length === 0) {
    return (
      <p className={styles.vacio}>
        {busqueda ? 'Ningún curso publicado coincide con la búsqueda.' : 'No hay cursos publicados que puedas asignar.'}
      </p>
    );
  }
  return consulta.datos.data.map((curso) => (
    <label key={curso.id} className={styles.casilla}>
      <input
        type="checkbox"
        checked={curso.asignado || elegidos.includes(curso.id)}
        disabled={curso.asignado}
        onChange={() => alAlternar(curso.id)}
      />
      <span className={styles.casillaTexto}>
        <span className={styles.casillaNombre}>
          {curso.titulo}
          {curso.asignado && (
            <Chip tono="exito" icono={CircleCheck}>
              Ya lo recibe
            </Chip>
          )}
          {curso.esObligatorio && (
            <Chip tono="marca" icono={CircleDot}>
              Obligatorio
            </Chip>
          )}
        </span>
        <span className={styles.casillaDescripcion}>
          {curso.duracionHoras > 0 ? <span className="cifras-tabulares">{duracion(curso.duracionHoras)}</span> : 'Sin duración'}
          {curso.fechaLimite && (
            <span className={styles.fechaFija}>
              <CalendarClock size={14} strokeWidth={1.75} aria-hidden="true" />
              <span className="cifras-tabulares">Fecha límite fija: {fechaDia(curso.fechaLimite)}</span>
            </span>
          )}
        </span>
      </span>
    </label>
  ));
}
