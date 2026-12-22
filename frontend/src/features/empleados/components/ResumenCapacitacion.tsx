import { RotateCw } from 'lucide-react';
import { useCallback } from 'react';
import { AnilloAvance } from '../../../components/ui/AnilloAvance';
import { Button } from '../../../components/ui/Button';
import { Skeleton } from '../../../components/ui/Skeleton';
import { useConsulta } from '../../../hooks/useConsulta';
import { fechaDia } from '../../../utils/formato';
import type { ResumenEmpleado } from '../../aprendizaje/types/aprendizaje.types';
import { empleadosService } from '../services/empleados.service';
import styles from './ResumenCapacitacion.module.css';

//la ficha muestra su avance en lugar de filtrar el dashboard por empleado
export function ResumenCapacitacion({ sabUsuarioId }: { sabUsuarioId: number }) {
  const resumen = useConsulta(useCallback(() => empleadosService.resumen(sabUsuarioId), [sabUsuarioId]));
  const datos = resumen.datos;

  return (
    <section className={styles.resumen} aria-labelledby="titulo-capacitacion">
      <div className={styles.encabezado}>
        <span className="etiqueta-seccion">A la fecha de hoy</span>
        <h2 id="titulo-capacitacion" className={styles.titulo}>
          Capacitación
        </h2>
      </div>

      {resumen.estado === 'error' && !datos && (
        <div className={styles.error}>
          <p>No se pudo cargar su avance.</p>
          <Button variante="texto" tamano="compacto" icono={RotateCw} onClick={resumen.recargar}>
            Reintentar
          </Button>
        </div>
      )}
      {!datos && resumen.estado === 'cargando' && <Skeleton alto={120} />}
      {datos && <Contenido datos={datos} />}
    </section>
  );
}

function Contenido({ datos }: { datos: ResumenEmpleado }) {
  if (datos.asignados === 0 && datos.certificados === 0) {
    return <p className={styles.vacio}>Todavía no recibe cursos.</p>;
  }
  const cumplidos = datos.obligatorios - datos.obligatoriosPendientes;
  const cifras: { etiqueta: string; valor: string; alerta?: boolean }[] = [
    { etiqueta: 'Asignados', valor: String(datos.asignados) },
    { etiqueta: 'Completados', valor: String(datos.completados) },
    { etiqueta: 'En proceso', valor: String(datos.enProceso) },
    { etiqueta: 'Sin iniciar', valor: String(datos.sinIniciar) },
    { etiqueta: 'Vencidos', valor: String(datos.vencidos), alerta: datos.vencidos > 0 },
    { etiqueta: 'Certificados', valor: String(datos.certificados) },
    { etiqueta: 'Horas', valor: `${datos.horas} h` },
  ];

  return (
    <div className={styles.cuerpo}>
      {datos.obligatorios > 0 && (
        <div className={styles.obligatorios}>
          <AnilloAvance valor={(cumplidos / datos.obligatorios) * 100} etiqueta="Obligatorios completados" tamano="chico" />
          <p className={styles.textoObligatorios}>
            <strong className="cifras-tabulares">
              {cumplidos} de {datos.obligatorios}
            </strong>{' '}
            obligatorios completados
            {datos.proximoVencimiento && (
              <span className={`${styles.vence} ${datos.proximoVencimiento.vencido ? styles.vencido : ''} cifras-tabulares`}>
                {datos.proximoVencimiento.vencido ? 'Uno venció el' : 'El próximo vence el'} {fechaDia(datos.proximoVencimiento.fecha)}
              </span>
            )}
          </p>
        </div>
      )}
      <dl className={styles.cifras}>
        {cifras.map((c) => (
          <div key={c.etiqueta} className={c.alerta ? styles.alerta : undefined}>
            <dt>{c.etiqueta}</dt>
            <dd className="cifras-tabulares">{c.valor}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
