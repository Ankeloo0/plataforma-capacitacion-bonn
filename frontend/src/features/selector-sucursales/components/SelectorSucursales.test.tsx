import { fireEvent, render, screen, within } from '@testing-library/react';
import { conSesion } from '../../../test/sesion';
import { sucursalesService } from '../../empresas/services/sucursales.service';
import type { Sucursal } from '../../empresas/types/empresas.types';
import { TODAS, useSeleccionStore } from '../stores/seleccion.store';
import { SelectorSucursales } from './SelectorSucursales';

const sucursal = (id: string, nombre: string, empresa: [string, string], marca: [string, string]): Sucursal => ({
  id,
  nombre,
  direccion: null,
  activo: true,
  empresa: { id: empresa[0], nombre: empresa[1], activo: true },
  marca: { id: marca[0], nombre: marca[1] },
  administradores: [],
  empleadosActivos: 0,
  creadoEn: '2026-01-01T00:00:00Z',
  creadoPor: null,
  actualizadoEn: '2026-01-01T00:00:00Z',
  actualizadoPor: null,
});

const resumen = (id: string, nombre: string) => ({ id, nombre, empresa: { id: 'e1', nombre: 'Grupo Bonn' }, marca: { id: 'm1', nombre: 'Volkswagen' } });

describe('Selector de sucursales de la barra superior', () => {
  beforeEach(() => useSeleccionStore.setState({ seleccion: TODAS }));
  afterEach(() => vi.restoreAllMocks());

  it('el superusuario elige toda la plataforma, una empresa, una marca o una sucursal agrupada por empresa', async () => {
    conSesion({ rol: 'SUPERUSUARIO', sucursales: [] });
    vi.spyOn(sucursalesService, 'listarEnAlcance').mockResolvedValue([
      sucursal('s1', 'VW Oaxaca', ['e1', 'Grupo Bonn'], ['m1', 'Volkswagen']),
      sucursal('s2', 'Seat Dorada', ['e2', 'Bonn Dorada'], ['m2', 'Seat']),
    ]);
    render(<SelectorSucursales />);

    const lista = await screen.findByLabelText('Ver datos de');
    expect(lista).toHaveDisplayValue('Toda la plataforma');
    const grupos = within(lista).getAllByRole('group').map((g) => g.getAttribute('label'));
    expect(grupos).toEqual(['Empresas', 'Marcas', 'Sucursales de Bonn Dorada', 'Sucursales de Grupo Bonn']);

    fireEvent.change(lista, { target: { value: 'MARCA:m2' } });
    expect(useSeleccionStore.getState().seleccion).toEqual({ tipo: 'MARCA', id: 'm2', nombre: 'Seat' });
  });

  it('el administrador con varias sucursales solo ve las suyas, sin empresas ni marcas', async () => {
    conSesion({ rol: 'ADMIN', sucursales: [resumen('s1', 'VW Oaxaca'), resumen('s2', 'VW Huatulco')] });
    render(<SelectorSucursales />);
    const lista = await screen.findByLabelText('Ver datos de');
    expect(lista).toHaveDisplayValue('Todas mis sucursales');
    expect(within(lista).getAllByRole('group').map((g) => g.getAttribute('label'))).toEqual(['Sucursales de Grupo Bonn']);
  });

  it('con una sola sucursal no hay selector: solo se dice cuál es', async () => {
    conSesion({ rol: 'ADMIN', sucursales: [resumen('s1', 'VW Oaxaca')] });
    render(<SelectorSucursales />);
    expect(await screen.findByText('VW Oaxaca · Grupo Bonn')).toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });

  it('si lo elegido ya no está entre sus opciones, vuelve a todas', async () => {
    useSeleccionStore.setState({ seleccion: { tipo: 'SUCURSAL', id: 'otra', nombre: 'De otra sesión' } });
    conSesion({ rol: 'ADMIN', sucursales: [resumen('s1', 'VW Oaxaca'), resumen('s2', 'VW Huatulco')] });
    render(<SelectorSucursales />);
    expect(await screen.findByLabelText('Ver datos de')).toHaveDisplayValue('Todas mis sucursales');
    expect(useSeleccionStore.getState().seleccion).toEqual(TODAS);
  });
});
