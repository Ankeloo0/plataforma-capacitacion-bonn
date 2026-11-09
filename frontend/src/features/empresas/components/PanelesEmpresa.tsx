import { Link } from 'react-router';
import { Alerta } from '../../../components/ui/Alerta';
import { Dialogo } from '../../../components/ui/Dialogo';
import { PanelLateral } from '../../../components/ui/PanelLateral';
import type { Marca } from '../../marcas/types/marcas.types';
import type { DatosEmpresa, DatosSucursal, Empresa, Sucursal } from '../types/empresas.types';
import { FormularioEmpresa } from './FormularioEmpresa';
import { FormularioSucursal } from './FormularioSucursal';

export type PanelEmpresa = { tipo: 'editar-empresa' } | { tipo: 'nueva-sucursal' } | { tipo: 'editar-sucursal'; sucursal: Sucursal } | null;

export type ConfirmacionEmpresa = { tipo: 'desactivar-empresa' } | { tipo: 'desactivar-sucursal'; sucursal: Sucursal } | null;

interface PanelesEmpresaProps {
  panel: PanelEmpresa;
  empresa: Empresa | null;
  marcas: Marca[];
  sinMarcasActivas: boolean;
  alCerrar: () => void;
  alEditarEmpresa: (datos: DatosEmpresa) => Promise<void>;
  alCrearSucursal: (datos: DatosSucursal) => Promise<void>;
  alEditarSucursal: (sucursal: Sucursal, datos: DatosSucursal) => Promise<void>;
}

// Editar la empresa y crear o editar sus sucursales
export function PanelesEmpresa({ panel, empresa, marcas, sinMarcasActivas, alCerrar, ...guardar }: PanelesEmpresaProps) {
  return (
    <>
      <PanelLateral abierto={panel?.tipo === 'editar-empresa'} titulo="Editar empresa" alCerrar={alCerrar}>
        {empresa && <FormularioEmpresa empresa={empresa} alGuardar={guardar.alEditarEmpresa} alCancelar={alCerrar} />}
      </PanelLateral>

      <PanelLateral
        abierto={panel?.tipo === 'nueva-sucursal'}
        titulo="Nueva sucursal"
        descripcion={empresa ? `Sucursal de ${empresa.nombre}.` : undefined}
        alCerrar={alCerrar}
      >
        {sinMarcasActivas ? (
          <Alerta>
            No hay marcas activas. <Link to="/marcas">Registra la marca</Link> que vende la sucursal antes de crearla.
          </Alerta>
        ) : (
          <FormularioSucursal marcas={marcas} alGuardar={guardar.alCrearSucursal} alCancelar={alCerrar} />
        )}
      </PanelLateral>

      <PanelLateral abierto={panel?.tipo === 'editar-sucursal'} titulo="Editar sucursal" alCerrar={alCerrar}>
        {panel?.tipo === 'editar-sucursal' && (
          <FormularioSucursal
            key={panel.sucursal.id}
            sucursal={panel.sucursal}
            marcas={marcas}
            alGuardar={(cambios) => guardar.alEditarSucursal(panel.sucursal, cambios)}
            alCancelar={alCerrar}
          />
        )}
      </PanelLateral>
    </>
  );
}

interface DialogosEmpresaProps {
  confirmacion: ConfirmacionEmpresa;
  empresa: Empresa | null;
  cargando: boolean;
  error: string | null;
  alDesactivarEmpresa: () => void;
  alDesactivarSucursal: (sucursal: Sucursal) => void;
  alCancelar: () => void;
}

// Confirmar que se desactiva la empresa o una de sus sucursales
export function DialogosEmpresa({ confirmacion, empresa, cargando, error, alDesactivarEmpresa, alDesactivarSucursal, alCancelar }: DialogosEmpresaProps) {
  const sucursal = confirmacion?.tipo === 'desactivar-sucursal' ? confirmacion.sucursal : null;
  return (
    <>
      <Dialogo
        abierto={confirmacion?.tipo === 'desactivar-empresa'}
        titulo={`¿Desactivar ${empresa?.nombre ?? 'la empresa'}?`}
        textoConfirmar="Desactivar empresa"
        textoCargando="Desactivando…"
        peligro
        cargando={cargando}
        error={error}
        alConfirmar={alDesactivarEmpresa}
        alCancelar={alCancelar}
      >
        <p>
          Sus {empresa?.empleadosActivos ?? 0} empleados activos no podrán iniciar sesión, y sus {empresa?.sucursalesActivas ?? 0} sucursales
          dejarán de aparecer a sus administradores.
        </p>
        <p>Sus datos se conservan; puedes activarla de nuevo cuando quieras.</p>
      </Dialogo>

      <Dialogo
        abierto={sucursal !== null}
        titulo={sucursal ? `¿Desactivar ${sucursal.nombre}?` : ''}
        textoConfirmar="Desactivar sucursal"
        textoCargando="Desactivando…"
        peligro
        cargando={cargando}
        error={error}
        alConfirmar={() => sucursal && alDesactivarSucursal(sucursal)}
        alCancelar={alCancelar}
      >
        <p>
          Sus {sucursal?.empleadosActivos ?? 0} empleados activos no podrán iniciar sesión y sus administradores dejarán de operarla. Sus datos se
          conservan.
        </p>
      </Dialogo>
    </>
  );
}
