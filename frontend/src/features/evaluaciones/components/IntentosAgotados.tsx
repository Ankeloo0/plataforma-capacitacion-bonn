import { RotateCw } from 'lucide-react';
import { useCallback, useState } from 'react';
import { Alerta } from '../../../components/ui/Alerta';
import { Button } from '../../../components/ui/Button';
import { Dialogo } from '../../../components/ui/Dialogo';
import { Input } from '../../../components/ui/Input';
import pagina from '../../../components/ui/Pagina.module.css';
import { mostrarToast } from '../../../components/ui/toast.store';
import { useConsulta } from '../../../hooks/useConsulta';
import type { ApiError } from '../../../services/api/client';
import { intentosService } from '../services/intentos.service';
import type { EvaluacionAgotada } from '../types/intentos.types';
import { calificacion } from '../utils/evaluacion';
import styles from './IntentosAgotados.module.css';

// En la ficha del empleado: solo aparece si tiene evaluaciones sin intentos
export function IntentosAgotados({ sabUsuarioId, activo }: { sabUsuarioId: number; activo: boolean }) {
  const agotadas = useConsulta(useCallback(() => intentosService.agotadas(sabUsuarioId), [sabUsuarioId]));
  const [elegida, setElegida] = useState<EvaluacionAgotada | null>(null);
  const [cantidad, setCantidad] = useState('1');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const numero = Number(cantidad);
  const valida = Number.isInteger(numero) && numero >= 1 && numero <= 10;

  async function otorgar() {
    if (!elegida || !valida) {
      setError('Escribe un número entero del 1 al 10.');
      return;
    }
    setGuardando(true);
    setError(null);
    try {
      await intentosService.otorgar(elegida.evaluacionId, sabUsuarioId, numero);
      mostrarToast(numero === 1 ? 'Se otorgó 1 intento' : `Se otorgaron ${numero} intentos`);
      setElegida(null);
      agotadas.recargar();
    } catch (causa) {
      setError((causa as ApiError).message);
    } finally {
      setGuardando(false);
    }
  }

  if (agotadas.estado === 'error' && !agotadas.datos) {
    return (
      <section aria-labelledby="titulo-agotadas" className={styles.seccion}>
        <h2 id="titulo-agotadas" className={pagina.seccionTitulo}>
          Evaluaciones con intentos agotados
        </h2>
        <Alerta>{agotadas.error.message}</Alerta>
        <Button variante="secundario" icono={RotateCw} onClick={agotadas.recargar}>
          Reintentar
        </Button>
      </section>
    );
  }

  if (!agotadas.datos || agotadas.datos.length === 0) return null;

  return (
    <section aria-labelledby="titulo-agotadas" className={styles.seccion}>
      <h2 id="titulo-agotadas" className={pagina.seccionTitulo}>
        Evaluaciones con intentos agotados
      </h2>
      <ul className={styles.lista}>
        {agotadas.datos.map((e) => (
          <li key={e.evaluacionId} className={styles.fila}>
            <div className={styles.datos}>
              <span className={styles.titulo}>{e.titulo}</span>
              <span className={`${styles.detalle} cifras-tabulares`}>
                {e.curso} · {e.tema ?? 'Evaluación final'} · {e.usados === 1 ? '1 intento usado' : `${e.usados} intentos usados`}
                {e.ultimaCalificacion !== null && ` · Última calificación: ${calificacion(e.ultimaCalificacion)}`}
              </span>
            </div>
            {activo && (
              <Button
                variante="secundario"
                tamano="compacto"
                aria-label={`Otorgar intentos en ${e.titulo}`}
                onClick={() => {
                  setCantidad('1');
                  setError(null);
                  setElegida(e);
                }}
              >
                Otorgar intentos
              </Button>
            )}
          </li>
        ))}
      </ul>

      <Dialogo
        abierto={elegida !== null}
        titulo="Otorgar intentos"
        textoConfirmar="Otorgar intentos"
        textoCargando="Otorgando…"
        cargando={guardando}
        error={error}
        alConfirmar={() => void otorgar()}
        alCancelar={() => setElegida(null)}
      >
        <p>{elegida ? `Evaluación: ${elegida.titulo}, del curso ${elegida.curso}.` : ''}</p>
        <Input etiqueta="Cantidad de intentos" type="number" min={1} max={10} value={cantidad} onChange={(evento) => setCantidad(evento.target.value)} />
      </Dialogo>
    </section>
  );
}
