import { PanelLateral } from '../../../components/ui/PanelLateral';
import type { Area, DatosArea, DatosPuesto, Puesto } from '../types/catalogo.types';
import { FormularioArea } from './FormularioArea';
import { FormularioPuesto } from './FormularioPuesto';

export type PanelCatalogo =
  | { tipo: 'nuevaArea' }
  | { tipo: 'editarArea'; area: Area }
  | { tipo: 'nuevoPuesto' }
  | { tipo: 'editarPuesto'; puesto: Puesto }
  | null;

interface PanelesCatalogoProps {
  panel: PanelCatalogo;
  areas: Area[];
  //el area del filtro de puestos: el puesto nuevo nace en ella si esta activa
  areaInicial?: string;
  alCerrar: () => void;
  alGuardarArea: (area: Area | undefined, datos: DatosArea) => Promise<void>;
  alGuardarPuesto: (puesto: Puesto | undefined, datos: DatosPuesto) => Promise<void>;
}

export function PanelesCatalogo({ panel, areas, areaInicial, alCerrar, alGuardarArea, alGuardarPuesto }: PanelesCatalogoProps) {
  return (
    <>
      <PanelLateral abierto={panel?.tipo === 'nuevaArea'} titulo="Nueva área" alCerrar={alCerrar}>
        <FormularioArea alGuardar={(datos) => alGuardarArea(undefined, datos)} alCancelar={alCerrar} />
      </PanelLateral>

      <PanelLateral abierto={panel?.tipo === 'editarArea'} titulo="Editar área" alCerrar={alCerrar}>
        {panel?.tipo === 'editarArea' && (
          <FormularioArea key={panel.area.id} area={panel.area} alGuardar={(datos) => alGuardarArea(panel.area, datos)} alCancelar={alCerrar} />
        )}
      </PanelLateral>

      <PanelLateral abierto={panel?.tipo === 'nuevoPuesto'} titulo="Nuevo puesto" alCerrar={alCerrar}>
        {panel?.tipo === 'nuevoPuesto' && (
          <FormularioPuesto areas={areas} areaInicial={areaInicial} alGuardar={(datos) => alGuardarPuesto(undefined, datos)} alCancelar={alCerrar} />
        )}
      </PanelLateral>

      <PanelLateral abierto={panel?.tipo === 'editarPuesto'} titulo="Editar puesto" alCerrar={alCerrar}>
        {panel?.tipo === 'editarPuesto' && (
          <FormularioPuesto
            key={panel.puesto.id}
            puesto={panel.puesto}
            areas={areas}
            alGuardar={(datos) => alGuardarPuesto(panel.puesto, datos)}
            alCancelar={alCerrar}
          />
        )}
      </PanelLateral>
    </>
  );
}
