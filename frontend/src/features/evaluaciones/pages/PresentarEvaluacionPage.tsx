import { BookX, CircleCheck, CircleX, Lock, RotateCw } from 'lucide-react';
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
import { PantallaCurso } from '../../cursos/components/PantallaCurso';
import { ExamenEvaluacion } from '../components/ExamenEvaluacion';
import { intentosService } from '../services/intentos.service';
import type { Intento, MiEvaluacion, ResultadoIntento } from '../types/intentos.types';
import { calificacion, textoIntentos } from '../utils/evaluacion';
import { DescargarCertificado } from '../../certificados/components/DescargarCertificado';
import styles from './PresentarEvaluacionPage.module.css';

// El intento solo empieza con "Comenzar": abrir la pagina no gasta intentos ni pone a correr el tiempo
export function PresentarEvaluacionPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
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

  const volverA = datos ? `/mis-cursos/${datos.cursoId}` : '/';

  return (
    <PantallaCurso volverA={volverA} textoVolver={datos ? 'Volver al curso' : 'Mis cursos'} titulo={datos?.tituloCurso ?? (evaluacion.estado === 'error' ? '' : undefined)}>
      {evaluacion.estado === 'error' && !datos && evaluacion.error.statusCode === 404 && (
        <EstadoVacio
          icono={BookX}
          titulo="Esta evaluación no existe o ya no está disponible"
          accion={
            <Link to="/" className={styles.enlace}>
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
  const { estado, tiempoLimiteMinutos: tiempo } = evaluacion;
  const puede = estado === 'DISPONIBLE' || estado === 'EN_CURSO';

  return (
    <section className={styles.panel}>
      <h1 className={styles.titulo}>{evaluacion.titulo}</h1>
      {evaluacion.instrucciones && <p className={styles.instrucciones}>{evaluacion.instrucciones}</p>}

      <dl className={styles.datos}>
        <div>
          <dt>Preguntas</dt>
          <dd className="cifras-tabulares">{evaluacion.preguntas}</dd>
        </div>
        <div>
          <dt>Tiempo</dt>
          <dd className="cifras-tabulares">{tiempo ? `${tiempo} min` : 'Sin límite'}</dd>
        </div>
        <div>
          <dt>Para aprobar</dt>
          <dd className="cifras-tabulares">{calificacion(evaluacion.calificacionMinima)}</dd>
        </div>
        <div>
          <dt>Intentos</dt>
          <dd className="cifras-tabulares">{evaluacion.intentosRestantes === null ? 'Ilimitados' : `${evaluacion.intentosRestantes} disponibles`}</dd>
        </div>
      </dl>

      {evaluacion.ultimaCalificacion !== null && estado !== 'APROBADA' && (
        <p className={`${styles.nota} cifras-tabulares`}>Tu última calificación: {calificacion(evaluacion.ultimaCalificacion)}</p>
      )}

      {error && <Alerta>{error}</Alerta>}

      {soloLectura && <Alerta tono="info">Estás viendo la plataforma como este empleado: no se guarda nada en su nombre.</Alerta>}

      {!soloLectura && estado === 'BLOQUEADA' && (
        <p className={styles.motivo}>
          <Lock size={20} strokeWidth={1.75} aria-hidden="true" />
          {evaluacion.temaId ? 'Completa los materiales de este tema para presentarla.' : 'Completa todos los temas para presentar la evaluación final.'}
        </p>
      )}

      {estado === 'APROBADA' && (
        <div className={styles.aprobada}>
          <Chip tono="exito" icono={CircleCheck}>
            Aprobada
          </Chip>
          {evaluacion.ultimaCalificacion !== null && <span className="cifras-tabulares">Calificación: {calificacion(evaluacion.ultimaCalificacion)}</span>}
          {evaluacion.certificado && <span className="cifras-tabulares">Folio {evaluacion.certificado.folio}</span>}
        </div>
      )}

      {!soloLectura && estado === 'AGOTADA' && <Alerta>Ya usaste todos tus intentos. Pide a tu administrador que te otorgue más.</Alerta>}

      {!soloLectura && puede && tiempo !== null && estado === 'DISPONIBLE' && (
        <p className={styles.nota}>Al comenzar empieza a correr el tiempo y se usa un intento, aunque salgas de la evaluación.</p>
      )}

      <div className={styles.acciones}>
        <Link to={volverA} className={styles.enlace}>
          Volver al curso
        </Link>
        {evaluacion.certificado && <DescargarCertificado id={evaluacion.certificado.id} />}
        {!soloLectura && puede && (
          <Button onClick={alComenzar} cargando={iniciando} textoCargando={estado === 'EN_CURSO' ? 'Abriendo…' : 'Comenzando…'}>
            {estado === 'EN_CURSO' ? 'Continuar' : 'Comenzar'}
          </Button>
        )}
      </div>
    </section>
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
        <strong className="cifras-tabulares">{calificacion(resultado.calificacion)}</strong>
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
        <Link to={volverA} className={puedeRepetir || certificado ? styles.enlace : styles.enlaceFuerte}>
          Volver al curso
        </Link>
        {certificado && <DescargarCertificado id={certificado.id} />}
        {puedeRepetir && <Button onClick={alRepetir}>Presentar otra vez</Button>}
      </div>
    </section>
  );
}
