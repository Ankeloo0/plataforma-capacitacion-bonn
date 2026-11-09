import { Clock, Eye, Layers, Send, Settings2 } from 'lucide-react';
import { Link } from 'react-router';
import { Button } from '../../../components/ui/Button';
import { Chip } from '../../../components/ui/Chip';
import { MenuAcciones, type Accion } from '../../../components/ui/MenuAcciones';
import pagina from '../../../components/ui/Pagina.module.css';
import { Skeleton } from '../../../components/ui/Skeleton';
import type { Curso } from '../types/cursos.types';
import { PortadaCurso } from './PortadaCurso';
import { duracion, ESTADO_CURSO } from '../utils/curso';
import styles from '../pages/EditorCursoPage.module.css';

interface EncabezadoEditorCursoProps {
  curso: Curso | null;
  //cuantos temas tiene; sin dato mientras cargan
  totalTemas?: number;
  publicando: boolean;
  acciones: Accion[];
  alVistaPrevia: () => void;
  alEditarDatos: () => void;
  alPublicar: () => void;
}

// Migas, titulo, estado y acciones del curso en su editor
export function EncabezadoEditorCurso({ curso, totalTemas, publicando, acciones, alVistaPrevia, alEditarDatos, alPublicar }: EncabezadoEditorCursoProps) {
  return (
    <>
      <nav aria-label="Ruta" className={pagina.migas}>
        <ol>
          <li>
            <Link to="/cursos">Cursos</Link>
          </li>
          <li aria-current="page">{curso?.titulo ?? '…'}</li>
        </ol>
      </nav>
      {curso ? (
        <Encabezado
          curso={curso}
          totalTemas={totalTemas}
          publicando={publicando}
          acciones={acciones}
          alVistaPrevia={alVistaPrevia}
          alEditarDatos={alEditarDatos}
          alPublicar={alPublicar}
        />
      ) : (
        <div className={styles.cargando} aria-busy="true" aria-label="Cargando curso">
          <Skeleton ancho={420} alto={44} />
          <Skeleton ancho={280} alto={24} />
        </div>
      )}
    </>
  );
}

function Encabezado({ curso, totalTemas, publicando, acciones, alVistaPrevia, alEditarDatos, alPublicar }: EncabezadoEditorCursoProps & { curso: Curso }) {
  const estado = ESTADO_CURSO[curso.estado];
  return (
    <header className={styles.encabezado}>
      <div className={styles.portada}>
        <PortadaCurso src={curso.portadaUrl} titulo={curso.titulo} />
      </div>
      <div className={styles.identidad}>
        <span className="etiqueta-seccion">{curso.esObligatorio ? 'Curso obligatorio' : 'Curso'}</span>
        <h1 className="titulo-pagina">{curso.titulo}</h1>
        <div className={styles.resumen}>
          <Chip tono={estado.tono} icono={estado.icono}>
            {estado.etiqueta}
          </Chip>
          <span className={styles.dato}>
            <Clock size={16} strokeWidth={1.75} aria-hidden="true" />
            <span className="cifras-tabulares">{curso.duracionHoras > 0 ? duracion(curso.duracionHoras) : 'Sin duración'}</span>
          </span>
          {totalTemas !== undefined && (
            <span className={styles.dato}>
              <Layers size={16} strokeWidth={1.75} aria-hidden="true" />
              <span className="cifras-tabulares">{totalTemas === 1 ? '1 tema' : `${totalTemas} temas`}</span>
            </span>
          )}
          {!curso.puedeEditar && <span className={styles.dato}>Solo consulta</span>}
        </div>
      </div>
      <div className={styles.acciones}>
        <Button variante="secundario" icono={Eye} onClick={alVistaPrevia}>
          Vista previa
        </Button>
        {curso.puedeEditar && (
          <Button variante="secundario" icono={Settings2} onClick={alEditarDatos}>
            Datos del curso
          </Button>
        )}
        {curso.estado === 'BORRADOR' && curso.puedePublicar && (
          <Button icono={Send} cargando={publicando} textoCargando="Publicando…" onClick={alPublicar}>
            Publicar
          </Button>
        )}
        {acciones.length > 0 && <MenuAcciones etiqueta="Más acciones del curso" acciones={acciones} />}
      </div>
    </header>
  );
}
