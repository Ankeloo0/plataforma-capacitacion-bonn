import { ListTree, Plus, RotateCw } from 'lucide-react';
import { Alerta } from '../../../components/ui/Alerta';
import { Button } from '../../../components/ui/Button';
import { EstadoVacio } from '../../../components/ui/EstadoVacio';
import type { Accion } from '../../../components/ui/MenuAcciones';
import pagina from '../../../components/ui/Pagina.module.css';
import { Skeleton } from '../../../components/ui/Skeleton';
import type { Consulta } from '../../../hooks/useConsulta';
import { EvaluacionFinal } from '../../evaluaciones/components/EvaluacionFinal';
import type { EvaluacionResumen } from '../../evaluaciones/types/evaluaciones.types';
import type { Material, Tema } from '../types/contenido.types';
import styles from '../pages/EditorCursoPage.module.css';
import { PlanDeEstudios } from './PlanDeEstudios';

interface SeccionPlanProps {
  temas: Consulta<Tema[]> & { recargar: () => void };
  evaluaciones: EvaluacionResumen[] | null;
  editable: boolean;
  accionesTema: (tema: Tema) => Accion[];
  accionesMaterial: (material: Material) => Accion[];
  alAgregarTema: () => void;
  alAgregarMaterial: (tema: Tema) => void;
  alAgregarEvaluacion: (tema?: Tema) => void;
  alReordenarTemas: (ids: string[]) => void;
  alReordenarMateriales: (temaId: string, ids: string[]) => void;
}

// Pestana "Plan de estudios" del editor: temas, materiales y evaluaciones, con sus estados de carga
export function SeccionPlan({ temas, evaluaciones, editable, alAgregarTema, alAgregarEvaluacion, ...plan }: SeccionPlanProps) {
  const lista = temas.datos;
  const botonTema = (
    <Button icono={Plus} onClick={alAgregarTema}>
      Agregar tema
    </Button>
  );

  if (!lista) {
    if (temas.estado === 'error') {
      return (
        <div className={pagina.errorCarga}>
          <Alerta>{temas.error.message}</Alerta>
          <Button variante="secundario" icono={RotateCw} onClick={temas.recargar}>
            Reintentar
          </Button>
        </div>
      );
    }
    return (
      <div className={styles.cargandoPlan} aria-busy="true" aria-label="Cargando temas">
        {[1, 2].map((n) => (
          <Skeleton key={n} alto={180} />
        ))}
      </div>
    );
  }

  if (lista.length === 0) {
    return (
      <EstadoVacio icono={ListTree} titulo="Este curso todavía no tiene temas" accion={editable ? botonTema : undefined}>
        <p>
          {editable
            ? 'Organiza el curso en temas y agrega a cada uno sus videos, PDF, imágenes, documentos o enlaces. La duración se calcula sola con los videos.'
            : 'Cuando se le agreguen temas, aparecerán aquí.'}
        </p>
      </EstadoVacio>
    );
  }

  return (
    <section className={styles.plan} aria-label="Plan de estudios" aria-busy={temas.estado === 'cargando'}>
      <PlanDeEstudios
        temas={lista}
        editable={editable}
        accionesTema={plan.accionesTema}
        accionesMaterial={plan.accionesMaterial}
        alAgregarMaterial={plan.alAgregarMaterial}
        evaluaciones={evaluaciones ?? []}
        alAgregarEvaluacion={alAgregarEvaluacion}
        alReordenarTemas={plan.alReordenarTemas}
        alReordenarMateriales={plan.alReordenarMateriales}
      />
      {editable && <div className={styles.agregarTema}>{botonTema}</div>}
      {evaluaciones && (
        <EvaluacionFinal evaluacion={evaluaciones.find((e) => e.temaId === null)} editable={editable} alCrear={() => alAgregarEvaluacion()} />
      )}
    </section>
  );
}
