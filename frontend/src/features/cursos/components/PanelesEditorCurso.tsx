import { PanelLateral } from '../../../components/ui/PanelLateral';
import { FormularioEvaluacion } from '../../evaluaciones/components/FormularioEvaluacion';
import type { DatosEvaluacion } from '../../evaluaciones/types/evaluaciones.types';
import type { DatosMaterial, DatosTema, Material, Tema, TipoMaterial } from '../types/contenido.types';
import type { Curso } from '../types/cursos.types';
import { FormularioCurso, type CambiosCurso } from './FormularioCurso';
import { FormularioMaterial } from './FormularioMaterial';
import { FormularioTema } from './FormularioTema';

export type PanelEditor =
  | { tipo: 'curso' }
  | { tipo: 'tema'; tema?: Tema }
  | { tipo: 'material'; tema: Tema; material?: Material }
  // sin tema, la evaluacion final
  | { tipo: 'evaluacion'; tema?: Tema }
  | null;

interface PanelesEditorCursoProps {
  panel: PanelEditor;
  curso: Curso | null;
  alCerrar: () => void;
  //el panel de material pide confirmar si hay una subida en curso
  alPedirCierre: () => void;
  alCambiarSubiendo: (subiendo: boolean) => void;
  alGuardarCurso: (cambios: CambiosCurso) => Promise<void>;
  alGuardarTema: (tema: Tema | undefined, datos: DatosTema) => Promise<void>;
  alGuardarMaterial: (tema: Tema, material: Material | undefined, tipo: TipoMaterial, datos: DatosMaterial) => Promise<void>;
  alCrearEvaluacion: (tema: Tema | undefined, datos: DatosEvaluacion) => Promise<void>;
}

// Paneles laterales del editor: datos del curso, tema, material y evaluacion nueva
export function PanelesEditorCurso({ panel, curso, alCerrar, alPedirCierre, alCambiarSubiendo, ...guardar }: PanelesEditorCursoProps) {
  return (
    <>
      <PanelLateral abierto={panel?.tipo === 'curso'} titulo="Datos del curso" alCerrar={alCerrar}>
        {panel?.tipo === 'curso' && curso && <FormularioCurso curso={curso} alGuardar={guardar.alGuardarCurso} alCancelar={alCerrar} />}
      </PanelLateral>

      <PanelLateral
        abierto={panel?.tipo === 'tema'}
        titulo={panel?.tipo === 'tema' && panel.tema ? 'Editar tema' : 'Nuevo tema'}
        descripcion={panel?.tipo === 'tema' && !panel.tema ? 'Se agrega al final del curso; después puedes moverlo.' : undefined}
        alCerrar={alCerrar}
      >
        {panel?.tipo === 'tema' && <FormularioTema tema={panel.tema} alGuardar={(d) => guardar.alGuardarTema(panel.tema, d)} alCancelar={alCerrar} />}
      </PanelLateral>

      <PanelLateral
        abierto={panel?.tipo === 'material'}
        titulo={panel?.tipo === 'material' && panel.material ? 'Editar material' : 'Nuevo material'}
        descripcion={panel?.tipo === 'material' ? `Tema: ${panel.tema.titulo}` : undefined}
        alCerrar={alPedirCierre}
      >
        {panel?.tipo === 'material' && (
          <FormularioMaterial
            material={panel.material}
            alGuardar={(tipo, d) => guardar.alGuardarMaterial(panel.tema, panel.material, tipo, d)}
            alCancelar={alPedirCierre}
            alCambiarSubiendo={alCambiarSubiendo}
          />
        )}
      </PanelLateral>

      <PanelLateral
        abierto={panel?.tipo === 'evaluacion'}
        titulo={panel?.tipo === 'evaluacion' && panel.tema ? 'Nueva evaluación del tema' : 'Nueva evaluación final'}
        descripcion={panel?.tipo === 'evaluacion' ? descripcionEvaluacion(panel.tema) : undefined}
        alCerrar={alCerrar}
      >
        {panel?.tipo === 'evaluacion' && (
          <FormularioEvaluacion
            tituloSugerido={panel.tema ? `Evaluación: ${panel.tema.titulo}`.slice(0, 150) : 'Evaluación final'}
            alGuardar={(d) => guardar.alCrearEvaluacion(panel.tema, d)}
            alCancelar={alCerrar}
          />
        )}
      </PanelLateral>
    </>
  );
}

function descripcionEvaluacion(tema: Tema | undefined): string {
  return tema
    ? `Tema: ${tema.titulo}. Opcional: si existe, el empleado debe aprobarla para pasar al siguiente tema.`
    : 'Obligatoria para publicar el curso.';
}
