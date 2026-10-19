import { render, screen, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { conSesion } from '../../../test/sesion';
import type { Material, Tema } from '../../cursos/types/contenido.types';
import { aprendizajeService } from '../services/aprendizaje.service';
import type { MiCursoDetalle } from '../types/aprendizaje.types';
import { MiCursoPage } from './MiCursoPage';

const material: Material = {
  id: 'm1',
  temaId: 't1',
  titulo: 'Antes de empezar',
  descripcion: null,
  tipo: 'ENLACE',
  orden: 1,
  activo: true,
  duracionSegundos: 0,
  archivo: null,
  urlExterna: 'https://www.vw.com.mx/manual',
  contenido: null,
  actualizadoEn: '2026-10-08T15:00:00Z',
};

const tema: Tema = {
  id: 't1',
  cursoId: 'c1',
  titulo: 'Introducción',
  descripcion: null,
  orden: 1,
  activo: true,
  actualizadoEn: '2026-10-08T15:00:00Z',
  materiales: [material],
};

const detalle: MiCursoDetalle = {
  id: 'c1',
  titulo: 'Seguridad en el taller',
  descripcion: 'Lo básico para trabajar seguro.',
  portadaUrl: null,
  duracionHoras: 0,
  esObligatorio: true,
  fechaLimite: '2026-11-18',
  asignadoEn: '2026-10-19T15:00:00Z',
  temas: 1,
  estado: 'NO_INICIADO',
  contenido: [tema],
};

function abrir() {
  const router = createMemoryRouter([{ path: '/mis-cursos/:id', element: <MiCursoPage /> }], { initialEntries: ['/mis-cursos/c1'] });
  render(<RouterProvider router={router} />);
}

describe('Curso del empleado', () => {
  afterEach(() => vi.restoreAllMocks());

  it('abre el curso con sus temas y el primer material, y vuelve a mis cursos', async () => {
    conSesion({ rol: 'EMPLEADO' });
    vi.spyOn(aprendizajeService, 'obtener').mockResolvedValue(detalle);
    abrir();

    expect(await screen.findByRole('heading', { name: '1.1 Antes de empezar' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Seguridad en el taller' })).toBeInTheDocument();
    expect(screen.getByText('Vence 18 nov 2026')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Mis cursos' })).toHaveAttribute('href', '/');
    const navegacion = screen.getByRole('navigation', { name: 'Temas del curso' });
    expect(within(navegacion).getByRole('button', { name: /Introducción/ })).toHaveAttribute('aria-current', 'step');
    expect(screen.getByRole('link', { name: 'Abrir enlace (se abre en otra pestaña)' })).toHaveAttribute('href', 'https://www.vw.com.mx/manual');
  });

  it('un curso que ya no tiene asignado explica por qué y lleva a sus cursos', async () => {
    conSesion({ rol: 'EMPLEADO' });
    vi.spyOn(aprendizajeService, 'obtener').mockRejectedValue({ statusCode: 404, code: 'CURSO_NO_ENCONTRADO', message: 'No existe' });
    abrir();
    expect(await screen.findByText('Este curso no existe o ya no lo tienes asignado')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver mis cursos' })).toHaveAttribute('href', '/');
  });
});
