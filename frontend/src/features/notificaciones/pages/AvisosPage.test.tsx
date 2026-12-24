import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router';
import { conSesion } from '../../../test/sesion';
import { CampanaAvisos } from '../components/CampanaAvisos';
import { notificacionesService } from '../services/notificaciones.service';
import { useNotificacionesStore } from '../stores/notificaciones.store';
import type { Notificacion } from '../types/notificaciones.types';
import { AvisosPage } from './AvisosPage';

const aviso = (datos: Partial<Notificacion> = {}): Notificacion => ({
  id: 'n1',
  tipo: 'CURSO_ASIGNADO',
  titulo: 'Nuevo curso asignado',
  mensaje: '«Atención al cliente» ya está en Mis cursos.',
  cursoId: 'c1',
  leida: false,
  creadoEn: '2026-11-09T15:00:00Z',
  ...datos,
});
const pagina = (data: Notificacion[]) => ({ data, meta: { page: 1, limit: 20, total: data.length, totalPages: 1 } });

function abrir(elemento: React.ReactNode) {
  const router = createMemoryRouter(
    [
      { path: '/', element: elemento },
      { path: '/mis-cursos/:id', element: <p>Visor del curso</p> },
    ],
    { initialEntries: ['/'] },
  );
  render(<RouterProvider router={router} />);
}

describe('Avisos', () => {
  beforeEach(() => {
    conSesion({ rol: 'EMPLEADO' });
    useNotificacionesStore.setState({ noLeidas: 0, desde: null });
  });
  afterEach(() => vi.restoreAllMocks());

  it('la campana muestra cuántos avisos hay sin leer, con máximo "9+"', async () => {
    vi.spyOn(notificacionesService, 'noLeidas').mockResolvedValue(12);
    abrir(<CampanaAvisos />);
    const campana = await screen.findByRole('link', { name: '12 avisos sin leer' });
    expect(campana).toHaveAttribute('href', '/avisos');
    expect(campana).toHaveTextContent('9+');
  });

  it('sin avisos sin leer, la campana no muestra número', async () => {
    const noLeidas = vi.spyOn(notificacionesService, 'noLeidas').mockResolvedValue(0);
    abrir(<CampanaAvisos />);
    await waitFor(() => expect(noLeidas).toHaveBeenCalled());
    expect(screen.getByRole('link', { name: 'Avisos' })).toHaveTextContent('');
  });

  it('marca un aviso como leído y actualiza el contador', async () => {
    vi.spyOn(notificacionesService, 'listar').mockResolvedValue(pagina([aviso(), aviso({ id: 'n2', tipo: 'PASSWORD_RESTABLECIDA', titulo: 'Contraseña restablecida', cursoId: null, leida: true })]));
    const leer = vi.spyOn(notificacionesService, 'leer').mockResolvedValue();
    vi.spyOn(notificacionesService, 'noLeidas').mockResolvedValue(0);
    abrir(<AvisosPage />);

    expect(await screen.findByRole('heading', { name: /^Nuevo curso asignado ?\(sin leer\)$/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Contraseña restablecida' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Marcar como leído: Nuevo curso asignado' }));

    expect(await screen.findByRole('heading', { name: 'Nuevo curso asignado' })).toBeInTheDocument();
    expect(leer).toHaveBeenCalledWith('n1');
    expect(screen.queryByRole('button', { name: /Marcar como leído/ })).not.toBeInTheDocument();
  });

  it('abrir el aviso de un curso lo marca como leído y lleva al curso', async () => {
    vi.spyOn(notificacionesService, 'listar').mockResolvedValue(pagina([aviso()]));
    const leer = vi.spyOn(notificacionesService, 'leer').mockResolvedValue();
    vi.spyOn(notificacionesService, 'noLeidas').mockResolvedValue(0);
    abrir(<AvisosPage />);

    fireEvent.click(await screen.findByRole('link', { name: 'Ir al curso' }));
    expect(leer).toHaveBeenCalledWith('n1');
    expect(await screen.findByText('Visor del curso')).toBeInTheDocument();
  });

  it('marca todos como leídos', async () => {
    useNotificacionesStore.setState({ noLeidas: 2 });
    vi.spyOn(notificacionesService, 'listar').mockResolvedValue(pagina([aviso(), aviso({ id: 'n2', tipo: 'CERTIFICADO_EMITIDO', titulo: 'Certificado emitido' })]));
    const leerTodas = vi.spyOn(notificacionesService, 'leerTodas').mockResolvedValue();
    abrir(<AvisosPage />);

    fireEvent.click(await screen.findByRole('button', { name: 'Marcar todos como leídos' }));
    await waitFor(() => expect(useNotificacionesStore.getState().noLeidas).toBe(0));
    expect(leerTodas).toHaveBeenCalled();
    expect(screen.queryByText('(sin leer)', { exact: false })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver mis certificados' })).toHaveAttribute('href', '/mis-certificados');
  });

  it('quien entra como el empleado ve sus avisos pero no los marca', async () => {
    conSesion({ rol: 'EMPLEADO', entradoPor: { id: 's1', nombre: 'Superusuario' } });
    useNotificacionesStore.setState({ noLeidas: 1 });
    vi.spyOn(notificacionesService, 'listar').mockResolvedValue(pagina([aviso()]));
    const leer = vi.spyOn(notificacionesService, 'leer');
    abrir(<AvisosPage />);

    fireEvent.click(await screen.findByRole('link', { name: 'Ir al curso' }));
    expect(screen.queryByRole('button', { name: /Marcar/ })).not.toBeInTheDocument();
    expect(leer).not.toHaveBeenCalled();
    expect(await screen.findByText('Visor del curso')).toBeInTheDocument();
  });

  it('sin avisos, explica cuándo llegan', async () => {
    vi.spyOn(notificacionesService, 'listar').mockResolvedValue(pagina([]));
    abrir(<AvisosPage />);
    expect(await screen.findByText('No tienes avisos')).toBeInTheDocument();
  });
  describe('salir de los avisos', () => {
    function abrirConCampana(ruta: string) {
      const router = createMemoryRouter(
        [
          {
            element: (
              <>
                <CampanaAvisos />
                <Outlet />
              </>
            ),
            children: [
              { path: '/', element: <p>Inicio del empleado</p> },
              { path: '/mis-certificados', element: <p>Mis certificados</p> },
              { path: '/avisos', element: <AvisosPage /> },
            ],
          },
        ],
        { initialEntries: [ruta] },
      );
      render(<RouterProvider router={router} />);
    }

    beforeEach(() => {
      vi.spyOn(notificacionesService, 'noLeidas').mockResolvedValue(0);
      vi.spyOn(notificacionesService, 'listar').mockResolvedValue(pagina([]));
    });

    it('la X regresa a la pantalla desde la que se abrieron', async () => {
      abrirConCampana('/mis-certificados');
      fireEvent.click(screen.getByRole('link', { name: 'Avisos' }));
      fireEvent.click(await screen.findByRole('button', { name: 'Cerrar avisos' }));
      expect(await screen.findByText('Mis certificados')).toBeInTheDocument();
    });

    it('otro clic en la campana también los cierra', async () => {
      abrirConCampana('/mis-certificados');
      fireEvent.click(screen.getByRole('link', { name: 'Avisos' }));
      await screen.findByText('No tienes avisos');
      fireEvent.click(screen.getByRole('link', { name: 'Avisos. Cerrar avisos' }));
      expect(await screen.findByText('Mis certificados')).toBeInTheDocument();
    });

    it('si se entró directo a los avisos, la X lleva al inicio', async () => {
      abrirConCampana('/avisos');
      fireEvent.click(await screen.findByRole('button', { name: 'Cerrar avisos' }));
      expect(await screen.findByText('Inicio del empleado')).toBeInTheDocument();
    });
  });
});
