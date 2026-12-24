import { useAuthStore } from '../../auth/stores/auth.store';
import type { Perfil } from '../../auth/types/auth.types';
import { ListaMisCursos } from '../../aprendizaje/components/ListaMisCursos';
import { useFiltrosMisCursos } from '../../aprendizaje/hooks/useFiltrosMisCursos';
import { aprendizajeService } from '../../aprendizaje/services/aprendizaje.service';
import { useConsulta } from '../../../hooks/useConsulta';
import { HeroEmpleado } from '../components/HeroEmpleado';
import styles from './InicioEmpleadoPage.module.css';

// Inicio del empleado: su saludo, lo obligatorio pendiente y sus cursos en tarjetas
export function InicioEmpleadoPage() {
  const usuario = useAuthStore((s) => s.usuario);
  const { filtros, cambiarFiltros, limpiar } = useFiltrosMisCursos();
  //el resumen en una sola consulta
  const resumen = useConsulta(aprendizajeService.resumen);

  if (!usuario) return null;

  return (
    <>
      <HeroEmpleado
        nombre={usuario.nombres}
        alcance={alcanceDelEmpleado(usuario)}
        resumen={resumen.datos}
        alFiltrar={(filtro) => cambiarFiltros({ filtro, search: '' })}
      />

      <section aria-labelledby="mis-cursos">
        <div className={styles.encabezadoSeccion}>
          <h2 id="mis-cursos" className={styles.tituloSeccion}>
            Mis cursos
          </h2>
        </div>
        <ListaMisCursos filtros={filtros} cambiarFiltros={cambiarFiltros} limpiar={limpiar} />
      </section>
    </>
  );
}

//"Asesor de servicio · VW Bonn Oaxaca · Grupo Bonn"
function alcanceDelEmpleado({ sucursal, puesto }: Perfil): string {
  return `${puesto ? `${puesto.nombre} · ` : ''}${sucursal.nombre} · ${sucursal.empresa.nombre}`;
}
