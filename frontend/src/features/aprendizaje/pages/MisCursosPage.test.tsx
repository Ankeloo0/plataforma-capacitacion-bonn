import { fireEvent, render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { conSesion } from '../../../test/sesion';
import { aprendizajeService } from '../services/aprendizaje.service';
import type { MiCurso } from '../types/aprendizaje.types';
import { MisCursosPage } from './MisCursosPage';

const curso: MiCurso = {
  id: 'c1',
  titulo: 'Seguridad en el taller',
  descripcion: null,
  portadaUrl: null,
  duracionHoras: 1.5,
  esObligatorio: true,
  fechaLimite: null,
  asignadoEn: '2026-10-10T15:00:00Z',
  temas: 3,
  temasCompletados: 0,
  avance: 0,
  estado: 'NO_INICIADO',
};

function abrir() {
  const router = createMemoryRouter([{ path: '/mis-cursos', element: <MisCursosPage /> }], { initialEntries: ['/mis-cursos'] });
  render(<RouterProvider router={router} />);
}

describe('Mis cursos del administrador e instructor', () => {
  beforeEach(() => conSesion({ rol: 'ADMIN' }));
  afterEach(() => vi.restoreAllMocks());

  it('lista los cursos que le asignaron y cada uno lleva a su curso', async () => {
    vi.spyOn(aprendizajeService, 'listar').mockResolvedValue({ data: [curso], meta: { page: 1, limit: 20, total: 1, totalPages: 1 } });
    abrir();

    expect(screen.getByRole('heading', { level: 1, name: 'Mis cursos' })).toBeInTheDocument();
    expect(await screen.findByText('Seguridad en el taller')).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Mis cursos' })).toBeInTheDocument();
  });

  it('filtra con los mismos chips que el empleado', async () => {
    const listar = vi.spyOn(aprendizajeService, 'listar').mockResolvedValue({ data: [], meta: { page: 1, limit: 20, total: 0, totalPages: 0 } });
    abrir();

    expect(await screen.findByText('Aún no tienes cursos asignados')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Obligatorios' }));
    expect(listar).toHaveBeenLastCalledWith(expect.objectContaining({ filtro: 'obligatorios' }));
  });
});
