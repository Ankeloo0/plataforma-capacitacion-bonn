import { Dialogo } from '../../../components/ui/Dialogo';
import type { Material, Tema } from '../types/contenido.types';

export type ConfirmacionEditor =
  | { tipo: 'tema'; tema: Tema }
  | { tipo: 'material'; material: Material }
  | { tipo: 'archivar' }
  | { tipo: 'eliminarCurso' }
  | null;

type TipoConfirmacion = NonNullable<ConfirmacionEditor>['tipo'];

const BOTON_CONFIRMACION: Record<TipoConfirmacion, string> = {
  tema: 'Eliminar tema',
  material: 'Eliminar material',
  archivar: 'Archivar curso',
  eliminarCurso: 'Eliminar borrador',
};

interface ConfirmacionEditorCursoProps {
  confirmacion: ConfirmacionEditor;
  evaluaciones: { temaId: string | null }[];
  cargando: boolean;
  error: string | null;
  alConfirmar: () => void;
  alCancelar: () => void;
}

// Confirmacion de archivar el curso, eliminar el borrador, un tema o un material
export function ConfirmacionEditorCurso({ confirmacion, evaluaciones, cargando, error, alConfirmar, alCancelar }: ConfirmacionEditorCursoProps) {
  return (
    <Dialogo
      abierto={confirmacion !== null}
      titulo={tituloConfirmacion(confirmacion)}
      textoConfirmar={confirmacion ? BOTON_CONFIRMACION[confirmacion.tipo] : ''}
      textoCargando={confirmacion?.tipo === 'archivar' ? 'Archivando…' : 'Eliminando…'}
      peligro
      cargando={cargando}
      error={error}
      alConfirmar={alConfirmar}
      alCancelar={alCancelar}
    >
      {confirmacion && <p>{textoConfirmacion(confirmacion, evaluaciones)}</p>}
    </Dialogo>
  );
}

function tituloConfirmacion(confirmacion: ConfirmacionEditor): string {
  if (confirmacion?.tipo === 'tema') return `¿Eliminar el tema "${confirmacion.tema.titulo}"?`;
  if (confirmacion?.tipo === 'archivar') return '¿Archivar el curso?';
  if (confirmacion?.tipo === 'eliminarCurso') return '¿Eliminar el borrador?';
  return '¿Eliminar este material?';
}

function textoConfirmacion(confirmacion: NonNullable<ConfirmacionEditor>, evaluaciones: { temaId: string | null }[]): string {
  switch (confirmacion.tipo) {
    case 'archivar':
      return 'Deja de estar pendiente para los empleados; quien lo completó conserva su certificado. Puedes reactivarlo después.';
    case 'eliminarCurso':
      return 'Se eliminan sus temas, materiales y archivos. No se puede deshacer.';
    case 'tema':
      return avisoEliminarTema(confirmacion.tema, evaluaciones);
    case 'material':
      return `Se elimina "${confirmacion.material.titulo}" con su archivo. No se puede deshacer. Si solo quieres que deje de verse, ocúltalo.`;
  }
}

//lo que se va con el tema: sus materiales con sus archivos y su evaluacion
function avisoEliminarTema(tema: Tema, evaluaciones: { temaId: string | null }[]): string {
  const total = tema.materiales.length;
  const partes = total === 0 ? [] : [total === 1 ? 'su material con su archivo' : `sus ${total} materiales con sus archivos`];
  if (evaluaciones.some((e) => e.temaId === tema.id)) partes.push('su evaluación');
  return partes.length === 0 ? 'No se puede deshacer.' : `Se eliminan también ${partes.join(' y ')}. No se puede deshacer.`;
}
