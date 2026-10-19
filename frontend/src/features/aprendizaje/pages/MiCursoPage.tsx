import { BookX, RotateCw } from 'lucide-react';
import { useCallback } from 'react';
import { Link, useParams } from 'react-router';
import { Alerta } from '../../../components/ui/Alerta';
import { Button } from '../../../components/ui/Button';
import { EstadoVacio } from '../../../components/ui/EstadoVacio';
import pagina from '../../../components/ui/Pagina.module.css';
import { useConsulta } from '../../../hooks/useConsulta';
import { CabeceraCurso } from '../../cursos/components/CabeceraCurso';
import { CargandoVisor, PantallaCurso } from '../../cursos/components/PantallaCurso';
import { VisorCurso } from '../../cursos/components/VisorCurso';
import { aprendizajeService } from '../services/aprendizaje.service';
import styles from './MiCursoPage.module.css';

// El curso del empleado a pantalla completa: temas a la izquierda y el material a la derecha.
// Solo llega lo visible; el avance y el desbloqueo de temas llegan despues.
export function MiCursoPage() {
  const { id = '' } = useParams();
  const curso = useConsulta(useCallback(() => aprendizajeService.obtener(id), [id]));
  const datos = curso.datos;

  return (
    <PantallaCurso volverA="/" textoVolver="Mis cursos" titulo={datos?.titulo ?? (curso.estado === 'error' ? '' : undefined)}>
      {curso.estado === 'error' && !datos && curso.error.statusCode === 404 && (
        <EstadoVacio
          icono={BookX}
          titulo="Este curso no existe o ya no lo tienes asignado"
          accion={
            <Link to="/" className={styles.enlace}>
              Ver mis cursos
            </Link>
          }
        >
          <p>Puede que lo hayan archivado o que ya no te corresponda por tu sucursal o tu puesto.</p>
        </EstadoVacio>
      )}

      {curso.estado === 'error' && !datos && curso.error.statusCode !== 404 && (
        <div className={pagina.errorCarga}>
          <Alerta>{curso.error.message}</Alerta>
          <Button variante="secundario" icono={RotateCw} onClick={curso.recargar}>
            Reintentar
          </Button>
        </div>
      )}

      {!datos && curso.estado === 'cargando' && <CargandoVisor />}

      {datos && datos.contenido.length === 0 && (
        <EstadoVacio icono={BookX} titulo="Este curso todavía no tiene contenido visible">
          <p>Vuelve más tarde: quien administra el curso está preparando sus temas.</p>
        </EstadoVacio>
      )}

      {datos && datos.contenido.length > 0 && (
        <VisorCurso
          temas={datos.contenido}
          cabecera={<CabeceraCurso curso={{ ...datos, vencido: datos.estado === 'VENCIDO' }} temas={datos.contenido} />}
        />
      )}
    </PantallaCurso>
  );
}
