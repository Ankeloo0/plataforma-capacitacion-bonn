import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { conSesion } from '../../../test/sesion';
import { alcanceService } from '../../selector-sucursales/services/alcance.service';
import { empresasService } from '../services/empresas.service';
import type { Empresa } from '../types/empresas.types';
import { EmpresaDetallePage } from './EmpresaDetallePage';
import { EmpresasPage } from './EmpresasPage';

const empresa = (datos: Partial<Empresa> = {}): Empresa => ({
  id: 1,
  nombre: 'Grupo Bonn',
  activo: true,
  sucursalesActivas: 2,
  empleadosActivos: 1841,
  prefijoFolio: 'GB',
  logoUrl: null,
  firmaUrl: null,
  firmanteNombre: null,
  firmanteCargo: null,
  actualizadoEn: '2026-12-21T20:00:00Z',
  actualizadoPor: 'Laura Peña',
  ...datos,
});

const sucursal = (id: number, nombre: string, empresaId: number) => ({
  id,
  nombre,
  empresa: { id: empresaId, nombre: empresaId === 1 ? 'Grupo Bonn' : 'Bonn Dorada' },
  marca: { id: 21, nombre: 'Volkswagen' },
});

function abrir(ruta: string) {
  const router = createMemoryRouter(
    [
      { path: '/empresas', element: <EmpresasPage /> },
      { path: '/empresas/:id', element: <EmpresaDetallePage /> },
    ],
    { initialEntries: [ruta] },
  );
  render(<RouterProvider router={router} />);
}

describe('Empresas de SAB', () => {
  beforeEach(() => conSesion({ rol: 'SUPERUSUARIO', sucursales: [] }));
  afterEach(() => vi.restoreAllMocks());

  it('con muchas empresas la tabla va por páginas', async () => {
    vi.spyOn(empresasService, 'listar').mockResolvedValue(Array.from({ length: 12 }, (_, i) => empresa({ id: i + 1, nombre: `Empresa ${i + 1}` })));
    abrir('/empresas');
    const tabla = await screen.findByRole('table', { name: 'Empresas de SAB' });
    expect(within(tabla).getAllByRole('row')).toHaveLength(11);
    expect(screen.getByText('de 12 empresas')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Página 2' }));
    expect(within(tabla).getByRole('link', { name: 'Empresa 12' })).toBeInTheDocument();
    expect(within(tabla).queryByRole('link', { name: 'Empresa 1' })).not.toBeInTheDocument();
  });

  it('lista las empresas de SAB sin ofrecer altas, y marca las que no se han configurado', async () => {
    vi.spyOn(empresasService, 'listar').mockResolvedValue([empresa(), empresa({ id: 2, nombre: 'Bonn Dorada', prefijoFolio: 'E2', actualizadoEn: null })]);
    abrir('/empresas');

    const fila = (await screen.findByRole('link', { name: 'Bonn Dorada' })).closest('tr')!;
    expect(within(fila).getByText('E2')).toBeInTheDocument();
    expect(within(fila).getByText('Sin configurar')).toBeInTheDocument();
    expect(screen.getAllByText('1,841')).toHaveLength(2);
    expect(screen.queryByRole('button', { name: 'Nueva empresa' })).not.toBeInTheDocument();
  });

  it('busca por nombre o prefijo, sin acentos, y filtra por estado', async () => {
    vi.spyOn(empresasService, 'listar').mockResolvedValue([
      empresa(),
      empresa({ id: 2, nombre: 'Bonn Dorada Álamos', prefijoFolio: 'BD', activo: false }),
    ]);
    abrir('/empresas');
    await screen.findByRole('link', { name: 'Grupo Bonn' });

    fireEvent.change(screen.getByLabelText('Buscar empresas'), { target: { value: 'alamos' } });
    await waitFor(() => expect(screen.queryByRole('link', { name: 'Grupo Bonn' })).not.toBeInTheDocument());
    expect(screen.getByRole('link', { name: 'Bonn Dorada Álamos' })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Buscar empresas'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Activas' }));
    expect(await screen.findByRole('link', { name: 'Grupo Bonn' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Bonn Dorada Álamos' })).not.toBeInTheDocument();
  });

  it('la ficha configura prefijo y firmante, y muestra sus sucursales activas de SAB', async () => {
    vi.spyOn(empresasService, 'obtener').mockResolvedValue(empresa());
    vi.spyOn(alcanceService, 'listarSucursales').mockResolvedValue([sucursal(11, 'VW Bonn Oaxaca', 1), sucursal(12, 'Seat Dorada', 2)]);
    const configurar = vi.spyOn(empresasService, 'configurar').mockResolvedValue(empresa({ prefijoFolio: 'GBN', firmanteNombre: 'Laura Peña' }));
    abrir('/empresas/1');

    expect(await screen.findByText('VW Bonn Oaxaca')).toBeInTheDocument();
    expect(screen.queryByText('Seat Dorada')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Desactivar/ })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Configurar' }));
    const panel = screen.getByRole('dialog', { name: 'Configurar empresa' });
    fireEvent.change(within(panel).getByLabelText(/^Prefijo del folio/), { target: { value: 'gbn' } });
    fireEvent.change(within(panel).getByLabelText(/^Firmante del certificado/), { target: { value: 'Laura Peña' } });
    fireEvent.click(within(panel).getByRole('button', { name: 'Guardar cambios' }));

    expect(await screen.findByText('Firma Laura Peña.', { exact: false })).toBeInTheDocument();
    expect(configurar).toHaveBeenCalledWith(1, { prefijoFolio: 'GBN', firmanteNombre: 'Laura Peña', firmanteCargo: null });
  });

  it('un prefijo ocupado se marca en su campo', async () => {
    vi.spyOn(empresasService, 'obtener').mockResolvedValue(empresa());
    vi.spyOn(alcanceService, 'listarSucursales').mockResolvedValue([]);
    vi.spyOn(empresasService, 'configurar').mockRejectedValue({ statusCode: 409, code: 'EMPRESA_PREFIJO_DUPLICADO', message: 'Ese prefijo ya lo usa otra empresa.' });
    abrir('/empresas/1');

    fireEvent.click(await screen.findByRole('button', { name: 'Configurar' }));
    const panel = screen.getByRole('dialog', { name: 'Configurar empresa' });
    fireEvent.click(within(panel).getByRole('button', { name: 'Guardar cambios' }));
    expect(await within(panel).findByText('Ese prefijo ya lo usa otra empresa.')).toBeInTheDocument();
  });

  it('una empresa sin configurar avisa que su prefijo es provisional', async () => {
    vi.spyOn(empresasService, 'obtener').mockResolvedValue(empresa({ prefijoFolio: 'E1', actualizadoEn: null, actualizadoPor: null }));
    vi.spyOn(alcanceService, 'listarSucursales').mockResolvedValue([]);
    abrir('/empresas/1');
    expect(await screen.findByText(/Provisional/)).toBeInTheDocument();
    expect(screen.getByText('Esta empresa no tiene sucursales activas en SAB')).toBeInTheDocument();
  });
});
