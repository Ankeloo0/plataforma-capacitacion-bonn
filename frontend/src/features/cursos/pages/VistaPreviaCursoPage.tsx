import { Eye, EyeOff, RotateCw } from 'lucide-react';
import { useCallback } from 'react';
import { Link, useParams } from 'react-router';
import { Alerta } from '../../../components/ui/Alerta';
import { Button } from '../../../components/ui/Button';
import { EstadoVacio } from '../../../components/ui/EstadoVacio';
import pagina from '../../../components/ui/Pagina.module.css';
import { useConsulta } from '../../../hooks/useConsulta';
import { CabeceraCurso } from '../components/CabeceraCurso';
import { CargandoVisor, PantallaCurso } from '../components/PantallaCurso';
import { VisorCurso } from '../components/VisorCurso';
import { contenidoService } from '../services/contenido.service';
import { cursosService } from '../services/cursos.service';
import styles from './VistaPreviaCursoPage.module.css';

//el curso como lo vera un empleado, sin registrar avance y sin el menu del panel
export function VistaPreviaCursoPage() {
  const { id = '' } = useParams();
  const curso = useConsulta(useCallback(() => cursosService.obtener(id), [id]));
  const temas = useConsulta(useCallback(() => contenidoService.listarTemas(id), [id]));
  const editor = `/cursos/${id}/editar`;

  if (curso.estado === 'error' && !curso.datos) {
    return (
      <PantallaCurso volverA="/cursos" textoVolver="Cursos" titulo="">
        <div className={pagina.errorCarga}>
          <Alerta>{curso.error.statusCode === 404 ? 'Este curso no existe o no puedes verlo.' : curso.error.message}</Alerta>
          <Link to="/cursos">Volver a cursos</Link>
        </div>
      </PantallaCurso>
    );
  }

  const datos = curso.datos;
  //el empleado no ve lo oculto
  const visibles = temas.datos?.filter((t) => t.activo).map((t) => ({ ...t, materiales: t.materiales.filter((m) => m.activo) }));

  return (
    <PantallaCurso
      volverA={editor}
      textoVolver="Volver al editor"
      titulo={datos?.titulo}
      etiqueta={
        <>
          <Eye size={16} strokeWidth={1.75} aria-hidden="true" />
          Vista previa
        </>
      }
    >
      <div className={styles.aviso}>
        <Alerta tono="info">Vista previa: así verá el curso un empleado. Aquí no se registra avance.</Alerta>
      </div>

      {temas.estado === 'error' && !visibles && (
        <div className={pagina.errorCarga}>
          <Alerta>{temas.error.message}</Alerta>
          <Button variante="secundario" icono={RotateCw} onClick={temas.recargar}>
            Reintentar
          </Button>
        </div>
      )}

      {!visibles && temas.estado === 'cargando' && <CargandoVisor />}

      {visibles && visibles.length === 0 && (
        <EstadoVacio
          icono={EyeOff}
          titulo="Este curso todavía no tiene contenido visible"
          accion={
            <Link to={editor} className={styles.enlaceEditor}>
              Volver al editor
            </Link>
          }
        >
          <p>Agrega temas y materiales, o muestra los que están ocultos, para que el empleado los vea.</p>
        </EstadoVacio>
      )}

      {visibles && visibles.length > 0 && <VisorCurso temas={visibles} cabecera={<CabeceraCurso curso={datos} temas={visibles} />} />}
    </PantallaCurso>
  );
}
