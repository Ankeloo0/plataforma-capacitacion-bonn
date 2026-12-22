import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { conSesion } from '../../../test/sesion';
import { marcasService } from '../services/marcas.service';
import type { Marca } from '../types/marcas.types';
import { MarcasPage } from './MarcasPage';

const marca = (datos: Partial<Marca> = {}): Marca => ({
  id: 21,
  nombre: 'Volkswagen',
  activo: true,
  sucursales: 4,
  empresas: 2,
  logoUrl: null,
  instruccionesAsistente: null,
  actualizadoEn: null,
  actualizadoPor: null,
  ...datos,
});

describe('Marcas de SAB', () => {
  beforeEach(() => conSesion({ rol: 'SUPERUSUARIO', sucursales: [] }));
  afterEach(() => vi.restoreAllMocks());

  it('lista las marcas de SAB sin ofrecer altas ni bajas', async () => {
    vi.spyOn(marcasService, 'listar').mockResolvedValue([marca(), marca({ id: 22, nombre: 'Seat', activo: false })]);
    render(<MarcasPage />);

    expect(await screen.findByText('Volkswagen')).toBeInTheDocument();
    expect(screen.getByText('Inactiva')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Nueva marca' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Acciones de Volkswagen' }));
    expect(screen.queryByRole('button', { name: 'Desactivar' })).not.toBeInTheDocument();
  });

  it('configura solo las instrucciones del asistente', async () => {
    vi.spyOn(marcasService, 'listar').mockResolvedValue([marca()]);
    const configurar = vi.spyOn(marcasService, 'configurar').mockResolvedValue(marca({ instruccionesAsistente: 'Usa los modelos de VW.' }));
    render(<MarcasPage />);

    fireEvent.click(await screen.findByRole('button', { name: 'Acciones de Volkswagen' }));
    fireEvent.click(screen.getByRole('button', { name: 'Configurar' }));
    const panel = screen.getByRole('dialog', { name: 'Configurar Volkswagen' });
    expect(within(panel).queryByLabelText(/^Nombre/)).not.toBeInTheDocument();
    expect(within(panel).getByText(/afectan a 4 sucursales de 2 empresas/)).toBeInTheDocument();
    fireEvent.change(within(panel).getByLabelText(/^Instrucciones del asistente/), { target: { value: 'Usa los modelos de VW.' } });
    fireEvent.click(within(panel).getByRole('button', { name: 'Guardar cambios' }));

    await waitFor(() => expect(configurar).toHaveBeenCalledWith(21, { instruccionesAsistente: 'Usa los modelos de VW.' }));
  });

  it('filtra por estado en la lista de SAB', async () => {
    vi.spyOn(marcasService, 'listar').mockResolvedValue([marca(), marca({ id: 22, nombre: 'Škoda', activo: false })]);
    render(<MarcasPage />);
    await screen.findByText('Volkswagen');

    fireEvent.click(screen.getByRole('button', { name: 'Inactivas' }));
    expect(screen.queryByText('Volkswagen')).not.toBeInTheDocument();
    expect(screen.getByText('Škoda')).toBeInTheDocument();
  });
});
