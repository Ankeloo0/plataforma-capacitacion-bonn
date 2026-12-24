import { BookX, RotateCw } from 'lucide-react';
import { useCallback, useMemo, useRef } from 'react';
import { Link, useParams } from 'react-router';
import { Alerta } from '../../../components/ui/Alerta';
import { Button } from '../../../components/ui/Button';
import { EstadoVacio } from '../../../components/ui/EstadoVacio';
import pagina from '../../../components/ui/Pagina.module.css';
import { mostrarToast } from '../../../components/ui/toast.store';
import { useConsulta } from '../../../hooks/useConsulta';
import type { ApiError } from '../../../services/api/client';
import { CabeceraCurso } from '../../cursos/components/CabeceraCurso';
import { CargandoVisor, PantallaCurso } from '../../cursos/components/PantallaCurso';
import { VisorCurso } from '../../cursos/components/VisorCurso';
import type { ProgresoVisor } from '../../cursos/types/visor.types';
import { useAuthStore } from '../../auth/stores/auth.store';
import { rutaMisCursos } from '../../../utils/rutas';
import { aprendizajeService } from '../services/aprendizaje.service';
import type { MiCursoDetalle } from '../types/aprendizaje.types';
import styles from './MiCursoPage.module.css';

// El curso del empleado a pantalla completa: temas a la izquierda y el material a la derecha.
// Solo llega lo visible, con su avance; al completar un material se vuelve a pedir el curso
// para ver el avance y los temas que se desbloquean.
export function MiCursoPage() {
  const { id = '' } = useParams();
  const curso = useConsulta(useCallback(() => aprendizajeService.obtener(id), [id]));
  const datos = curso.datos;
  const recargar = curso.recargar;
  const soloLectura = useAuthStore((s) => s.usuario?.entradoPor != null);
  const misCursos = rutaMisCursos(useAuthStore((s) => s.usuario?.rol ?? 'EMPLEADO'));

  //si no se registra una consulta no se interrumpe al empleado: solo es el historial.
  //quien entra como el empleado no suma consultas a su historial
  const alAbrir = useCallback(
    (materialId: string) => {
      if (soloLectura) return;
      aprendizajeService.registrarConsulta(materialId).catch(() => undefined);
    },
    [soloLectura],
  );

  //lo guardado en esta visita: el curso no se vuelve a pedir al guardar, y al regresar a un video
  //debe continuar desde ahi y no desde lo que trajo el curso al abrirlo
  const guardadas = useRef(new Map<string, number>());
  const alGuardarPosicion = useCallback(
    (materialId: string, segundos: number) => {
      if (soloLectura) return;
      guardadas.current.set(materialId, segundos);
      aprendizajeService.guardarPosicion(materialId, segundos).catch(() => undefined);
    },
    [soloLectura],
  );

  //lo llama el visor solo, segun el tipo del material
  //true si se guardo; si no, el visor deja volver a intentarlo
  const alCompletar = useCallback(
    async (materialId: string) => {
      let guardado = false;
      try {
        await aprendizajeService.completar(materialId);
        mostrarToast('Material completado');
        guardado = true;
      } catch (error) {
        mostrarToast((error as ApiError).message, 'critico');
      }
      recargar();
      return guardado;
    },
    [recargar],
  );

  const progreso = useMemo<ProgresoVisor | undefined>(() => {
    if (!datos) return undefined;
    const alAbrirCurso = new Map(datos.contenido.flatMap((t) => t.materiales.map((m) => [m.id, m.posicionSegundos] as const)));
    return {
      estados: Object.fromEntries(datos.contenido.map((t) => [t.id, t.estado])),
      completados: new Set(datos.contenido.flatMap((t) => t.materiales.filter((m) => m.completado).map((m) => m.id))),
      bloqueados: new Set(datos.contenido.flatMap((t) => t.materiales.filter((m) => m.bloqueado).map((m) => m.id))),
      alAbrir,
      alCompletar,
      posicionDe: (materialId: string) => guardadas.current.get(materialId) ?? alAbrirCurso.get(materialId) ?? null,
      alGuardarPosicion,
      soloLectura,
    };
  }, [datos, alAbrir, alCompletar, alGuardarPosicion, soloLectura]);

  return (
    <PantallaCurso
      volverA={misCursos}
      textoVolver="Mis cursos"
      titulo={datos?.titulo ?? (curso.estado === 'error' ? '' : undefined)}
      avance={datos?.avance}
    >
      {curso.estado === 'error' && !datos && curso.error.statusCode === 404 && (
        <EstadoVacio
          icono={BookX}
          titulo="Este curso no existe o ya no lo tienes asignado"
          accion={
            <Link to={misCursos} className={styles.enlace}>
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
          progreso={progreso}
          evaluaciones={{
            deTema: Object.fromEntries(datos.contenido.flatMap((t) => (t.evaluacion ? [[t.id, t.evaluacion]] : []))),
            final: datos.evaluacionFinal,
          }}
          cabecera={
            <CabeceraCurso
              curso={{ ...datos, vencido: datos.estado === 'VENCIDO' }}
              temas={datos.contenido}
              avance={{ porcentaje: datos.avance, texto: ubicacion(datos) }}
            />
          }
        />
      )}
    </PantallaCurso>
  );
}

//junto a la barra: cuantos materiales lleva y en cual va, "5 de 12 materiales · vas en el 2.3"
function ubicacion(curso: MiCursoDetalle): string {
  const materiales = curso.contenido.flatMap((t, i) => t.materiales.map((m, j) => ({ ...m, numero: `${i + 1}.${j + 1}` })));
  const hechos = materiales.filter((m) => m.completado).length;
  const actual = materiales.find((m) => !m.completado && !m.bloqueado);
  const cuenta = `${hechos} de ${materiales.length} ${materiales.length === 1 ? 'material' : 'materiales'}`;
  return actual ? `${cuenta} · vas en el ${actual.numero}` : cuenta;
}
