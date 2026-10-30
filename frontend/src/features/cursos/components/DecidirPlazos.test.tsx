import { fireEvent, render, screen } from '@testing-library/react';
import type { Destino } from '../types/destinos.types';
import { DecidirPlazos } from './DecidirPlazos';

const empresa: Destino = {
  id: 'd1',
  tipo: 'EMPRESA',
  empresa: { id: 'e1', nombre: 'Grupo Bonn' },
  marca: null,
  sucursal: null,
  empleado: null,
  area: null,
  puesto: null,
  diasParaCompletar: 20,
  empleados: 38,
  puedeRetirar: true,
  creadoEn: '2026-10-15T15:00:00Z',
  creadoPor: 'Superusuario',
};
const sucursal: Destino = { ...empresa, id: 'd2', tipo: 'SUCURSAL', empresa: null, sucursal: { id: 's1', nombre: 'VW Bonn Oaxaca', empresa: 'Grupo Bonn' }, diasParaCompletar: null };

const cambio = {
  total: 40,
  porDestino: [
    { destinoId: 'd1', empleados: 38 },
    { destinoId: 'd2', empleados: 4 },
  ],
  nuevaFecha: '2026-11-09',
};

describe('DecidirPlazos', () => {
  it('dice a cuántos afecta y por qué destino, y por defecto conserva su fecha', () => {
    const alConfirmar = vi.fn();
    render(<DecidirPlazos cambio={cambio} dias={10} destinos={[empresa, sucursal]} cargando={false} error={null} alConfirmar={alConfirmar} alCancelar={vi.fn()} />);

    expect(screen.getByText(/40 empleados ya tienen el curso con otro plazo/)).toBeInTheDocument();
    expect(screen.getByText('38 lo reciben por "Empresa Grupo Bonn" (20 días)')).toBeInTheDocument();
    expect(screen.getByText('4 lo reciben por "VW Bonn Oaxaca · Grupo Bonn" (sin plazo)')).toBeInTheDocument();
    expect(screen.getByLabelText('Conservar la que ya tienen')).toBeChecked();

    fireEvent.click(screen.getByRole('button', { name: 'Guardar destino' }));
    expect(alConfirmar).toHaveBeenCalledWith('CONSERVAR');
  });

  it('cambiar la fecha muestra el día exacto en que vencerá', () => {
    const alConfirmar = vi.fn();
    render(<DecidirPlazos cambio={cambio} dias={10} destinos={[empresa, sucursal]} cargando={false} error={null} alConfirmar={alConfirmar} alCancelar={vi.fn()} />);

    fireEvent.click(screen.getByLabelText('9 nov 2026 (10 días desde hoy)'));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar destino' }));
    expect(alConfirmar).toHaveBeenCalledWith('CAMBIAR');
  });
});
