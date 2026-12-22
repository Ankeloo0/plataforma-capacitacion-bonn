import { CircleCheck, CircleX, Clock, RotateCw } from 'lucide-react';
import { useCallback, useState } from 'react';
import { Alerta } from '../../../components/ui/Alerta';
import { Button } from '../../../components/ui/Button';
import { Chip } from '../../../components/ui/Chip';
import pagina from '../../../components/ui/Pagina.module.css';
import { Paginacion } from '../../../components/ui/Paginacion';
import { Skeleton } from '../../../components/ui/Skeleton';
import { Tabla } from '../../../components/ui/Tabla';
import { clasesTabla } from '../../../components/ui/tabla.clases';
import { useConsulta } from '../../../hooks/useConsulta';
import { fechaHora } from '../../../utils/formato';
import { intentosService } from '../services/intentos.service';
import type { IntentoDelHistorial } from '../types/intentos.types';
import { calificacion } from '../utils/evaluacion';

// En la ficha del empleado: todos sus intentos, del mas reciente al mas antiguo
export function HistorialEvaluaciones({ sabUsuarioId }: { sabUsuarioId: number }) {
  const [{ page, limit }, setPaginacion] = useState({ page: 1, limit: 10 });
  const historial = useConsulta(useCallback(() => intentosService.historial(sabUsuarioId, page, limit), [sabUsuarioId, page, limit]));
  const datos = historial.datos;

  return (
    <section aria-labelledby="titulo-historial" aria-busy={historial.estado === 'cargando'} className={pagina.bloque}>
      <h2 id="titulo-historial" className={pagina.seccionTitulo}>
        Historial de evaluaciones
      </h2>

      {historial.estado === 'error' && (
        <div className={pagina.errorCarga}>
          <Alerta>{historial.error.message}</Alerta>
          <Button variante="secundario" icono={RotateCw} onClick={historial.recargar}>
            Reintentar
          </Button>
        </div>
      )}
      {!datos && historial.estado === 'cargando' && <Skeleton alto={120} />}
      {datos?.meta.total === 0 && <p className={pagina.sinDato}>Todavía no presenta evaluaciones.</p>}

      {datos && datos.meta.total > 0 && (
        <div>
          <Tabla titulo="Historial de evaluaciones">
            <thead>
              <tr>
                <th scope="col">Evaluación</th>
                <th scope="col">Intento</th>
                <th scope="col">Fecha</th>
                <th scope="col">Calificación</th>
                <th scope="col">Resultado</th>
              </tr>
            </thead>
            <tbody>
              {datos.data.map((i) => (
                <tr key={i.id}>
                  <td>
                    <strong>{i.evaluacion}</strong>
                    <span className={clasesTabla.secundario}>
                      {i.curso} · {i.tema ?? 'Evaluación final'}
                    </span>
                  </td>
                  <td data-etiqueta="Intento" className="cifras-tabulares">
                    {i.numero}
                  </td>
                  <td data-etiqueta="Fecha" className="cifras-tabulares">
                    {fechaHora(i.finalizadoEn ?? i.iniciadoEn)}
                  </td>
                  <td data-etiqueta="Calificación" className="cifras-tabulares">
                    {i.calificacion === null ? <span className={pagina.sinDato}>Sin calificar</span> : calificacion(i.calificacion)}
                  </td>
                  <td data-etiqueta="Resultado">
                    <Resultado aprobado={i.aprobado} />
                  </td>
                </tr>
              ))}
            </tbody>
          </Tabla>
          <Paginacion
            meta={datos.meta}
            nombre="intentos"
            alCambiarPagina={(nueva) => setPaginacion({ page: nueva, limit })}
            alCambiarLimite={(nuevo) => setPaginacion({ page: 1, limit: nuevo })}
          />
        </div>
      )}
    </section>
  );
}

function Resultado({ aprobado }: Pick<IntentoDelHistorial, 'aprobado'>) {
  if (aprobado === null) {
    return (
      <Chip tono="info" icono={Clock}>
        En curso
      </Chip>
    );
  }
  return aprobado ? (
    <Chip tono="exito" icono={CircleCheck}>
      Aprobado
    </Chip>
  ) : (
    <Chip tono="critico" icono={CircleX}>
      Reprobado
    </Chip>
  );
}
