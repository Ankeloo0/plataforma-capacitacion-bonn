import { BriefcaseBusiness, Layers, Plus, SearchX } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { EstadoVacio } from '../../../components/ui/EstadoVacio';
import type { Area } from '../types/catalogo.types';

interface VacioCatalogoProps {
  vista: 'areas' | 'puestos';
  hayFiltros: boolean;
  //el area elegida en el filtro de puestos, si solo se filtra por ella
  soloArea: Area | undefined;
  sinAreasActivas: boolean;
  alCrear: () => void;
  alLimpiar: () => void;
}

// Que decir cuando la lista sale vacia: aun no hay nada, el area elegida no tiene puestos o nada coincide
export function VacioCatalogo({ vista, hayFiltros, soloArea, sinAreasActivas, alCrear, alLimpiar }: VacioCatalogoProps) {
  if (vista === 'areas' && !hayFiltros) {
    return (
      <EstadoVacio
        icono={Layers}
        titulo="Aún no hay áreas"
        accion={
          <Button icono={Plus} onClick={alCrear}>
            Nueva área
          </Button>
        }
      >
        <p>Las áreas agrupan los puestos, por ejemplo Servicio, Ventas o Refacciones.</p>
      </EstadoVacio>
    );
  }

  if (vista === 'puestos' && (!hayFiltros || soloArea)) {
    return (
      <EstadoVacio
        icono={BriefcaseBusiness}
        titulo={soloArea ? `Aún no hay puestos en ${soloArea.nombre}` : 'Aún no hay puestos'}
        accion={
          !sinAreasActivas && (
            <Button icono={Plus} onClick={alCrear}>
              Crear puesto
            </Button>
          )
        }
      >
        <p>
          {sinAreasActivas
            ? 'Primero crea un área en la pestaña Áreas.'
            : 'Los puestos definen qué cursos recibe cada empleado, por ejemplo Asesor de servicio.'}
        </p>
      </EstadoVacio>
    );
  }

  return (
    <EstadoVacio
      icono={SearchX}
      titulo="Nada coincide con la búsqueda"
      accion={
        <Button variante="secundario" onClick={alLimpiar}>
          Limpiar filtros
        </Button>
      }
    >
      <p>Revisa el texto o cambia los filtros.</p>
    </EstadoVacio>
  );
}
