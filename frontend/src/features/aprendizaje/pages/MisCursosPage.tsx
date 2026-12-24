import { EncabezadoPagina } from '../../../components/ui/EncabezadoPagina';
import { ListaMisCursos } from '../components/ListaMisCursos';
import { useFiltrosMisCursos } from '../hooks/useFiltrosMisCursos';

// Mis cursos de administradores e instructores, dentro del panel; el empleado los ve en su inicio
export function MisCursosPage() {
  const { filtros, cambiarFiltros, limpiar } = useFiltrosMisCursos();
  return (
    <>
      <EncabezadoPagina titulo="Mis cursos" descripcion="Los cursos que te asignaron." />
      <ListaMisCursos filtros={filtros} cambiarFiltros={cambiarFiltros} limpiar={limpiar} />
    </>
  );
}
