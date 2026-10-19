import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { conSesion } from '../../../test/sesion';
import { aprendizajeService } from '../../aprendizaje/services/aprendizaje.service';
import type { FiltrosMisCursos, MiCurso } from '../../aprendizaje/types/aprendizaje.types';
import { InicioEmpleadoPage } from './InicioEmpleadoPage';

const curso = (datos: Partial<MiCurso>): MiCurso => ({
  id: 'c1',
  titulo: 'Seguridad en el taller',
  descripcion: null,
  portadaUrl: null,
  duracionHoras: 1.5,
  esObligatorio: false,
  fechaLimite: null,
  asignadoEn: '2026-10-10T15:00:00Z',
  temas: 3,
  estado: 'NO_INICIADO',
  ...datos,
});

const pagina = (data: MiCurso[]) => ({ data, meta: { page: 1, limit: 20, total: data.length, totalPages: 1 } });

function empleado() {
  conSesion({
    rol: 'EMPLEADO',
    nombres: 'Ana',
    sucursales: [],
    sucursal: { id: 's1', nombre: 'VW Bonn Oaxaca', empresa: { id: 'e1', nombre: 'Grupo Bonn' }, marca: { id: 'm1', nombre: 'Volkswagen' } },
    empleado: { fechaIngreso: '2026-01-15', puesto: { id: 'p1', nombre: 'Asesor de servicio' }, area: { id: 'a1', nombre: 'Servicio' } },
  });
}

function abrir() {
  const router = createMemoryRouter([{ path: '/', element: <InicioEmpleadoPage /> }], { initialEntries: ['/'] });
  render(<RouterProvider router={router} />);
}

describe('Inicio del empleado con sus cursos', () => {
  afterEach(() => vi.restoreAllMocks());

  it('muestra sus cursos en tarjetas, con lo obligatorio pendiente arriba', async () => {
    empleado();
    const vencido = curso({ id: 'c2', titulo: 'Recepción del vehículo', esObligatorio: true, fechaLimite: '2026-10-01', estado: 'VENCIDO' });
    vi.spyOn(aprendizajeService, 'listar').mockImplementation(async (f: FiltrosMisCursos) =>
      f.filtro === 'obligatorios' ? { ...pagina([vencido]), meta: { page: 1, limit: 1, total: 2, totalPages: 2 } } : pagina([vencido, curso({})]),
    );
    abrir();

    expect(await screen.findByText('Tienes 2 cursos obligatorios pendientes. Uno venció el 1 oct 2026.')).toBeInTheDocument();
    expect(screen.getByText('Asesor de servicio · VW Bonn Oaxaca · Grupo Bonn')).toBeInTheDocument();
    const lista = screen.getByRole('list', { name: 'Mis cursos' });
    const [primera, segunda] = within(lista).getAllByRole('listitem');
    expect(within(primera).getByRole('heading', { name: 'Recepción del vehículo' })).toBeInTheDocument();
    expect(within(primera).getByText('Venció el 1 oct 2026')).toBeInTheDocument();
    expect(within(primera).getByText('Vencido')).toBeInTheDocument();
    expect(within(segunda).getByText('Sin iniciar')).toBeInTheDocument();
    expect(within(segunda).getByText('3 temas')).toBeInTheDocument();
    expect(within(segunda).getByRole('link', { name: 'Iniciar Seguridad en el taller' })).toHaveAttribute('href', '/mis-cursos/c1');
  });

  it('filtra por obligatorios y por vencer', async () => {
    empleado();
    const listar = vi.spyOn(aprendizajeService, 'listar').mockResolvedValue(pagina([curso({})]));
    abrir();
    await screen.findByRole('list', { name: 'Mis cursos' });

    fireEvent.click(screen.getByRole('button', { name: 'Por vencer' }));
    await waitFor(() => expect(listar).toHaveBeenLastCalledWith(expect.objectContaining({ filtro: 'porVencer', page: 1 })));
    fireEvent.click(screen.getByRole('button', { name: 'Obligatorios' }));
    await waitFor(() => expect(listar).toHaveBeenLastCalledWith(expect.objectContaining({ filtro: 'obligatorios' })));
  });

  it('sin cursos explica que aparecerán cuando se los asignen', async () => {
    empleado();
    vi.spyOn(aprendizajeService, 'listar').mockResolvedValue(pagina([]));
    abrir();
    expect(await screen.findByText('Aún no tienes cursos asignados')).toBeInTheDocument();
    expect(screen.getByText('No tienes cursos obligatorios pendientes.')).toBeInTheDocument();
  });
});
