import { Award, CircleAlert, Layers, Settings2, Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { Chip } from '../../../components/ui/Chip';
import { Button } from '../../../components/ui/Button';
import { MenuAcciones } from '../../../components/ui/MenuAcciones';
import type { Evaluacion } from '../types/evaluaciones.types';
import { faltante, resumenEvaluacion } from '../utils/evaluacion';
import styles from '../pages/EditorEvaluacionPage.module.css';

interface EncabezadoEvaluacionProps {
  evaluacion: Evaluacion;
  //"Tema 2: Seguridad"; null en la final o mientras cargan los temas
  tema: string | null;
  editable: boolean;
  //solo consulta se dice cuando ya se sabe que no puede editar
  soloConsulta: boolean;
  puedeEliminar: boolean;
  botonPregunta: ReactNode;
  alEditarDatos: () => void;
  alEliminar: () => void;
}

// Titulo, tipo, resumen y acciones de la evaluacion en su editor
export function EncabezadoEvaluacion({ evaluacion, tema, editable, soloConsulta, puedeEliminar, botonPregunta, alEditarDatos, alEliminar }: EncabezadoEvaluacionProps) {
  const pendiente = faltante(evaluacion);
  return (
    <header className={styles.encabezado}>
      <div className={styles.identidad}>
        <h1 className="titulo-pagina">{evaluacion.titulo}</h1>
        <div className={styles.resumen}>
          {evaluacion.temaId === null ? (
            <Chip tono="marca" icono={Award}>
              Evaluación final
            </Chip>
          ) : (
            <Chip icono={Layers}>{tema ?? 'Evaluación de tema'}</Chip>
          )}
          <span className={`${styles.dato} cifras-tabulares`}>{resumenEvaluacion(evaluacion)}</span>
          {pendiente && (
            <Chip tono="aviso" icono={CircleAlert}>
              {pendiente}
            </Chip>
          )}
          {soloConsulta && <span className={styles.dato}>Solo consulta</span>}
        </div>
        {evaluacion.instrucciones && <p className={styles.instrucciones}>{evaluacion.instrucciones}</p>}
      </div>
      {editable && (
        <div className={styles.acciones}>
          <Button variante="secundario" icono={Settings2} onClick={alEditarDatos}>
            Datos de la evaluación
          </Button>
          {evaluacion.preguntas.length > 0 && botonPregunta}
          {puedeEliminar && (
            <MenuAcciones
              etiqueta="Más acciones de la evaluación"
              acciones={[{ etiqueta: 'Eliminar evaluación', icono: Trash2, peligro: true, alElegir: alEliminar }]}
            />
          )}
        </div>
      )}
    </header>
  );
}
