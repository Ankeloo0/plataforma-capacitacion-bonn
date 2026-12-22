import { render, screen } from '@testing-library/react';
import type { Destino } from '../types/destinos.types';
import { AvisoRepetidos } from './AvisoRepetidos';

const marca: Destino = {
  id: 'd1',
  tipo: 'MARCA',
  empresa: null,
  marca: { id: 21, nombre: 'Volkswagen' },
  sucursal: null,
  empleado: null,
  area: null,
  puesto: null,
  diasParaCompletar: null,
  empleados: 40,
  puedeRetirar: true,
  creadoEn: '2026-10-15T15:00:00Z',
  creadoPor: 'Superusuario',
};

describe('AvisoRepetidos', () => {
  it('lista a quien recibe el curso por varios destinos, por cuáles y cuántos faltan por mostrar', () => {
    render(
      <AvisoRepetidos
        repetidos={{
          total: 3,
          empleados: [{ sabUsuarioId: 501, nombre: 'Ana Ruiz', numeroEmpleado: '120', sucursal: 'VW Oaxaca', destinoIds: ['d1', 'd2'] }],
        }}
        destinos={[marca, { ...marca, id: 'd2', tipo: 'SUCURSAL', marca: null, sucursal: { id: 11, nombre: 'VW Oaxaca', empresa: 'Grupo Bonn' } }]}
      />,
    );

    expect(screen.getByText('3 empleados reciben este curso por más de un destino.')).toBeInTheDocument();
    expect(screen.getByText(/Ana Ruiz · No\. 120 · VW Oaxaca/)).toBeInTheDocument();
    expect(screen.getByText('Le llega por: Marca Volkswagen (sin plazo), VW Oaxaca · Grupo Bonn (sin plazo)')).toBeInTheDocument();
    expect(screen.getByText('Y 2 más.')).toBeInTheDocument();
  });
});
