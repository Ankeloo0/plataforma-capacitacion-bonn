import { fireEvent, render, screen, within } from '@testing-library/react';
import { conSesion } from '../../../test/sesion';
import type { SucursalResumen } from '../../auth/types/auth.types';
import { alcanceService } from '../services/alcance.service';
import { TODAS, useSeleccionStore } from '../stores/seleccion.store';
import { SelectorSucursales } from './SelectorSucursales';

const sucursal = (id: number, nombre: string, empresa: [number, string], marca: [number, string]): SucursalResumen => ({
  id,
  nombre,
  empresa: { id: empresa[0], nombre: empresa[1] },
  marca: { id: marca[0], nombre: marca[1] },
});

const resumen = (id: number, nombre: string, empresa: [number, string] = [1, 'Grupo Bonn']) => ({
  id,
  nombre,
  empresa: { id: empresa[0], nombre: empresa[1] },
  marca: { id: 21, nombre: 'Volkswagen' },
});

function comoSuperusuario() {
  conSesion({ rol: 'SUPERUSUARIO', sucursales: [] });
  vi.spyOn(alcanceService, 'listarSucursales').mockResolvedValue([
    sucursal(11, 'VW Oaxaca', [1, 'Grupo Bonn'], [21, 'Volkswagen']),
    sucursal(12, 'Seat Dorada', [2, 'Bonn Dorada'], [22, 'Seat']),
  ]);
}

async function abrir() {
  fireEvent.click(await screen.findByRole('button', { name: /Alcance/ }));
  return screen.getByRole('dialog', { name: 'Elegir alcance' });
}

const opciones = (modal: HTMLElement) => within(modal).getAllByRole('radio').map((r) => r.closest('label')!.querySelector('span')!.textContent);

describe('Selector de alcance de la barra superior', () => {
  beforeEach(() => useSeleccionStore.setState({ seleccion: TODAS }));
  afterEach(() => vi.restoreAllMocks());

  it('el superusuario filtra por empresa, marca o sucursal, y el cambio solo se guarda al aplicar', async () => {
    comoSuperusuario();
    render(<SelectorSucursales />);
    const modal = await abrir();

    expect(within(modal).getByRole('tab', { name: 'Empresa' })).toHaveAttribute('aria-selected', 'true');
    expect(opciones(modal)).toEqual(['Toda la plataforma', 'Bonn Dorada', 'Grupo Bonn']);
    const aplicar = within(modal).getByRole('button', { name: 'Aplicar' });
    expect(aplicar).toHaveAttribute('aria-disabled', 'true');

    fireEvent.click(within(modal).getByRole('tab', { name: 'Marca' }));
    fireEvent.click(within(modal).getByRole('radio', { name: /Seat/ }));
    expect(useSeleccionStore.getState().seleccion).toEqual(TODAS);

    fireEvent.click(aplicar);
    expect(useSeleccionStore.getState().seleccion).toEqual({ tipo: 'MARCA', id: 22, nombre: 'Seat' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Alcance/ })).toHaveTextContent('Seat');
  });

  it('cancelar no cambia el alcance', async () => {
    comoSuperusuario();
    render(<SelectorSucursales />);
    const modal = await abrir();
    fireEvent.click(within(modal).getByRole('radio', { name: /Grupo Bonn/ }));
    fireEvent.click(within(modal).getByRole('button', { name: 'Cancelar' }));
    expect(useSeleccionStore.getState().seleccion).toEqual(TODAS);
  });

  it('las sucursales van por empresa y se encuentran con el buscador', async () => {
    comoSuperusuario();
    render(<SelectorSucursales />);
    const modal = await abrir();
    fireEvent.click(within(modal).getByRole('tab', { name: 'Sucursal' }));
    expect(within(modal).getByText('Bonn Dorada')).toBeInTheDocument();
    expect(within(modal).getByText('Grupo Bonn')).toBeInTheDocument();

    fireEvent.change(within(modal).getByRole('searchbox'), { target: { value: 'oaxa' } });
    expect(await within(modal).findByText('VW Oaxaca')).toBeInTheDocument();
    await vi.waitFor(() => expect(opciones(modal)).toEqual(['VW Oaxaca']));

    fireEvent.change(within(modal).getByRole('searchbox'), { target: { value: 'zzz' } });
    expect(await within(modal).findByText('No hay resultados para «zzz».')).toBeInTheDocument();
  });

  it('abre en la pestaña de lo elegido, con eso marcado', async () => {
    useSeleccionStore.setState({ seleccion: { tipo: 'SUCURSAL', id: 12, nombre: 'Seat Dorada' } });
    comoSuperusuario();
    render(<SelectorSucursales />);
    const modal = await abrir();
    expect(within(modal).getByRole('tab', { name: 'Sucursal' })).toHaveAttribute('aria-selected', 'true');
    expect(within(modal).getByRole('radio', { name: /Seat Dorada/ })).toBeChecked();
  });

  it('el administrador con varias sucursales solo ve las suyas, sin pestañas', async () => {
    conSesion({ rol: 'ADMIN', sucursales: [resumen(11, 'VW Oaxaca'), resumen(12, 'VW Huatulco')] });
    render(<SelectorSucursales />);
    expect(await screen.findByRole('button', { name: /Alcance/ })).toHaveTextContent('Todas mis sucursales');
    const modal = await abrir();
    expect(within(modal).queryByRole('tab')).not.toBeInTheDocument();
    expect(opciones(modal)).toEqual(['Todas mis sucursales', 'VW Huatulco', 'VW Oaxaca']);
  });

  it('con una sola sucursal no hay selector: solo se dice cuál es', async () => {
    conSesion({ rol: 'ADMIN', sucursales: [resumen(11, 'VW Oaxaca')] });
    render(<SelectorSucursales />);
    expect(await screen.findByText('VW Oaxaca · Grupo Bonn')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Alcance/ })).not.toBeInTheDocument();
  });

  it('si lo elegido ya no está entre sus opciones, vuelve a todas', async () => {
    useSeleccionStore.setState({ seleccion: { tipo: 'SUCURSAL', id: 99, nombre: 'De otra sesión' } });
    conSesion({ rol: 'ADMIN', sucursales: [resumen(11, 'VW Oaxaca'), resumen(12, 'VW Huatulco')] });
    render(<SelectorSucursales />);
    expect(await screen.findByRole('button', { name: /Alcance/ })).toHaveTextContent('Todas mis sucursales');
    expect(useSeleccionStore.getState().seleccion).toEqual(TODAS);
  });
});
