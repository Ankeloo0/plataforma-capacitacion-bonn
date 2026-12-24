import { BookX, CircleCheck, CircleHelp, CircleX, Clock, Lock, RefreshCw, RotateCw, Target, type LucideIcon } from 'lucide-react';
import { useCallback, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Alerta } from '../../../components/ui/Alerta';
import { Button } from '../../../components/ui/Button';
import { Chip } from '../../../components/ui/Chip';
import { EstadoVacio } from '../../../components/ui/EstadoVacio';
import pagina from '../../../components/ui/Pagina.module.css';
import { Skeleton } from '../../../components/ui/Skeleton';
import { useConsulta } from '../../../hooks/useConsulta';
import type { ApiError } from '../../../services/api/client';
import { useAuthStore } from '../../auth/stores/auth.store';
import { rutaMisCursos } from '../../../utils/rutas';
import { PantallaCurso } from '../../cursos/components/PantallaCurso';
import { ExamenEvaluacion } from '../components/ExamenEvaluacion';
import { intentosService } from '../services/intentos.service';
import type { Intento, MiEvaluacion, ResultadoIntento } from '../types/intentos.types';
import { calificacion, textoIntentos } from '../utils/evaluacion';
import { DescargarCertificado } from '../../certificados/components/DescargarCertificado';
import styles from './PresentarEvaluacionPage.module.css';

// El intento solo empieza con "Iniciar evaluación": abrir la pagina no gasta intentos ni pone a correr el tiempo
export function PresentarEvaluacionPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const misCursos = rutaMisCursos(useAuthStore((s) => s.usuario?.rol ?? 'EMPLEADO'));
  const soloLectura = useAuthStore((s) => s.usuario?.entradoPor != null);
  const evaluacion = useConsulta(useCallback(() => intentosService.miEvaluacion(id), [id]));
  const [intento, setIntento] = useState<Intento | null>(null);
  const [resultado, setResultado] = useState<ResultadoIntento | null>(null);
  const [iniciando, setIniciando] = useState(false);
  const [errorInicio, setErrorInicio] = useState<string | null>(null);
  const datos = evaluacion.datos;
  const recargar = evaluacion.recargar;

  const alTerminar = useCallback((final: ResultadoIntento) => {
    setResultado(final);
    setIntento(null);
    //lo que muestra la siguiente pantalla: estado y calificacion nuevos
    recargar();
  }, [recargar]);

  async function comenzar() {
    setIniciando(true);
    setErrorInicio(null);
    try {
      const nuevo = await intentosService.iniciar(id);
      if (nuevo.resultado) alTerminar(nuevo.resultado);
      else setIntento(nuevo);
    } catch (error) {
      setErrorInicio((error as ApiError).message);
      recargar();
    } finally {
      setIniciando(false);
    }
  }

  if (intento && datos) {
    return (
      <ExamenEvaluacion
        intento={intento}
        encabezado={`${intento.titulo} · ${datos.tituloCurso}`}
        alTerminar={alTerminar}
        alSalir={() => void navigate(`/mis-cursos/${datos.cursoId}`)}
      />
    );
  }

  const volverA = datos ? `/mis-cursos/${datos.cursoId}` : misCursos;

  return (
    <PantallaCurso
      volverA={volverA}
      textoVolver={datos ? 'Volver al curso' : 'Mis cursos'}
      titulo={datos?.tituloCurso ?? (evaluacion.estado === 'error' ? '' : undefined)}
      seccion="Evaluación"
    >
      {evaluacion.estado === 'error' && !datos && evaluacion.error.statusCode === 404 && (
        <EstadoVacio
          icono={BookX}
          titulo="Esta evaluación no existe o ya no está disponible"
          accion={
            <Link to={misCursos} className={styles.enlace}>
              Ver mis cursos
            </Link>
          }
        >
          <p>Puede que el curso ya no te corresponda o que estén cambiando su contenido.</p>
        </EstadoVacio>
      )}

      {evaluacion.estado === 'error' && !datos && evaluacion.error.statusCode !== 404 && (
        <div className={pagina.errorCarga}>
          <Alerta>{evaluacion.error.message}</Alerta>
          <Button variante="secundario" icono={RotateCw} onClick={recargar}>
            Reintentar
          </Button>
        </div>
      )}

      {!datos && evaluacion.estado === 'cargando' && (
        <div className={styles.panel} aria-busy="true" aria-label="Cargando evaluación">
          <Skeleton ancho={320} alto={36} />
          <Skeleton alto={160} />
        </div>
      )}

      {datos && resultado && (
        <Resultado
          resultado={resultado}
          titulo={datos.titulo}
          volverA={volverA}
          alRepetir={() => setResultado(null)}
        />
      )}

      {datos && !resultado && (
        <Presentacion evaluacion={datos} soloLectura={soloLectura} iniciando={iniciando} error={errorInicio} alComenzar={() => void comenzar()} volverA={volverA} />
      )}
    </PantallaCurso>
  );
}

function Presentacion({
  evaluacion,
  soloLectura,
  iniciando,
  error,
  alComenzar,
  volverA,
}: {
  evaluacion: MiEvaluacion;
  soloLectura: boolean;
  iniciando: boolean;
  error: string | null;
  alComenzar: () => void;
  volverA: string;
}) {
  const { estado, tiempoLimiteMinutos: tiempo, intentosRestantes } = evaluacion;
  const puede = estado === 'DISPONIBLE' || estado === 'EN_CURSO';
  const cerrada = estado === 'BLOQUEADA' || estado === 'AGOTADA';
  const motivoBloqueo = evaluacion.temaId ? 'Completa los materiales de este tema para presentarla.' : 'Completa todos los temas para presentar la evaluación final.';

  return (
    <section className={`${styles.panel} ${styles.presentacion}`} aria-labelledby="titulo-evaluacion">
      <header className={styles.cabecera}>
        <p className={styles.tipo}>{evaluacion.temaId ? 'Evaluación de tema' : 'Evaluación final'}</p>
        <h1 id="titulo-evaluacion" className={styles.titulo}>
          {evaluacion.titulo}
        </h1>
        {evaluacion.instrucciones && <p className={styles.instrucciones}>{evaluacion.instrucciones}</p>}
      </header>

      <dl className={styles.datos}>
        <Dato icono={CircleHelp} etiqueta="Preguntas" valor={String(evaluacion.preguntas)} />
        <Dato icono={Clock} etiqueta="Tiempo límite" valor={tiempo ? `${tiempo} min` : 'Sin límite'} />
        <Dato icono={Target} etiqueta="Para aprobar" valor={`${calificacion(evaluacion.calificacionMinima)} / 100`} />
        <Dato
          icono={RefreshCw}
          etiqueta="Intentos"
          valor={intentosRestantes === null ? 'Ilimitados' : `${intentosRestantes} ${intentosRestantes === 1 ? 'disponible' : 'disponibles'}`}
          critico={intentosRestantes === 0}
        />
      </dl>

      <div className={styles.cuerpo}>
        {evaluacion.ultimaCalificacion !== null && estado !== 'APROBADA' && (
          <p className={styles.ultima}>
            <span>Tu última calificación</span>
            <strong className="cifras-tabulares">{calificacion(evaluacion.ultimaCalificacion)} / 100</strong>
          </p>
        )}

        {estado === 'APROBADA' && (
          <div className={styles.aprobada}>
            <Chip tono="exito" icono={CircleCheck}>
              Aprobada
            </Chip>
            {evaluacion.ultimaCalificacion !== null && <span className="cifras-tabulares">Calificación: {calificacion(evaluacion.ultimaCalificacion)} / 100</span>}
            {evaluacion.certificado && <span className="cifras-tabulares">Folio {evaluacion.certificado.folio}</span>}
          </div>
        )}

        {error && <Alerta>{error}</Alerta>}

        {soloLectura && <Alerta tono="info">Estás viendo la plataforma como este empleado: no se guarda nada en su nombre.</Alerta>}

        {!soloLectura && estado === 'BLOQUEADA' && (
          <Alerta tono="info" icono={Lock}>
            <strong className={styles.tituloAlerta}>Evaluación bloqueada</strong>
            {motivoBloqueo}
          </Alerta>
        )}

        {!soloLectura && estado === 'AGOTADA' && (
          <Alerta>
            <strong className={styles.tituloAlerta}>Sin intentos disponibles</strong>
            Ya usaste todos tus intentos. Pide a tu administrador que te otorgue más.
          </Alerta>
        )}

        {!soloLectura && tiempo !== null && estado === 'DISPONIBLE' && (
          <p className={styles.nota}>Al iniciar empieza a correr el tiempo y se usa un intento, aunque salgas de la evaluación.</p>
        )}

        <div className={styles.acciones}>
          <Link to={volverA} className={styles.enlaceSecundario}>
            Volver al curso
          </Link>
          {evaluacion.certificado && <DescargarCertificado id={evaluacion.certificado.id} />}
          {!soloLectura && (puede || cerrada) && (
            <Button
              tamano="grande"
              onClick={alComenzar}
              cargando={iniciando}
              textoCargando={estado === 'EN_CURSO' ? 'Abriendo…' : 'Iniciando…'}
              disabled={cerrada}
              motivoDeshabilitado={estado === 'BLOQUEADA' ? motivoBloqueo : 'Ya no tienes intentos disponibles.'}
            >
              {estado === 'EN_CURSO' ? 'Continuar evaluación' : 'Iniciar evaluación'}
            </Button>
          )}
        </div>
      </div>
    </section>
  );
}

//un dato de la franja: icono y etiqueta arriba, el valor grande debajo
function Dato({ icono: Icono, etiqueta, valor, critico = false }: { icono: LucideIcon; etiqueta: string; valor: string; critico?: boolean }) {
  return (
    <div className={styles.dato}>
      <dt>
        <Icono size={18} strokeWidth={1.75} aria-hidden="true" />
        {etiqueta}
      </dt>
      <dd className={`cifras-tabulares ${critico ? styles.critico : ''}`}>{valor}</dd>
    </div>
  );
}

function Resultado({ resultado, titulo, volverA, alRepetir }: { resultado: ResultadoIntento; titulo: string; volverA: string; alRepetir: () => void }) {
  const { aprobado, intentosRestantes } = resultado;
  const puedeRepetir = !aprobado && intentosRestantes !== 0;
  const { certificado } = resultado;

  return (
    <section className={certificado ? `${styles.panel} ${styles.completado}` : styles.panel} aria-labelledby="titulo-resultado">
      {certificado && <span className={styles.trazo} aria-hidden="true" />}
      <h1 id="titulo-resultado" className={styles.titulo}>
        {titulo}
      </h1>
      <div className={styles.calificacion}>
        <strong className="cifras-tabulares">
          {calificacion(resultado.calificacion)}
          <span className={styles.deCien}> / 100</span>
        </strong>
        <Chip tono={aprobado ? 'exito' : 'critico'} icono={aprobado ? CircleCheck : CircleX}>
          {aprobado ? 'Aprobado' : 'Reprobado'}
        </Chip>
      </div>
      <p className={`${styles.siguiente} cifras-tabulares`}>
        {aprobado
          ? resultado.esFinal
            ? certificado
              ? `Curso completado. Certificado emitido · Folio ${certificado.folio}`
              : 'Aprobaste la evaluación final del curso.'
            : 'Ya puedes continuar con el curso.'
          : `Necesitas ${calificacion(resultado.calificacionMinima)} para aprobar. ${textoIntentos(intentosRestantes)}`}
      </p>
      <div className={styles.acciones}>
        <Link to={volverA} className={puedeRepetir || certificado ? styles.enlaceSecundario : styles.enlaceFuerte}>
          Volver al curso
        </Link>
        {certificado && <DescargarCertificado id={certificado.id} />}
        {puedeRepetir && (
          <Button tamano="grande" onClick={alRepetir}>
            Presentar otra vez
          </Button>
        )}
      </div>
    </section>
  );
}
