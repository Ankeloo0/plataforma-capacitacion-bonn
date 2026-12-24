import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, Link, RouterProvider } from 'react-router';
import { authService } from '../features/auth/services/auth.service';
import { asistenteService } from '../features/asistente/services/asistente.service';
import { alcanceService } from '../features/selector-sucursales/services/alcance.service';
import { conSesion } from '../test/sesion';
import { PanelLayout } from './PanelLayout';

function abrir(ruta: string) {
  const router = createMemoryRouter(
    [
      {
        element: <PanelLayout />,
        children: [
          { path: '/panel', element: <p>Inicio admin</p> },
          { path: '/empresas', element: <p>Página de empresas</p> },
          { path: '/empleados', element: <Link to="/empresas">Ir a empresas</Link> },
          { path: '/perfil', element: <p>Perfil</p> },
        ],
      },
      { path: '/login', element: <p>Pantalla de login</p> },
    ],
    { initialEntries: [ruta] },
  );
  render(<RouterProvider router={router} />);
}

const menuLateral = () => within(screen.getAllByRole('navigation', { name: 'Menú principal' })[0]);

describe('PanelLayout', () => {
  afterEach(() => vi.restoreAllMocks());

  it('muestra el menú del superusuario, con su propio aprendizaje, y marca la página actual', () => {
    conSesion({ rol: 'SUPERUSUARIO', sucursales: [] });
    abrir('/empresas');

    const opciones = menuLateral().getAllByRole('link').map((o) => o.textContent);
    expect(opciones).toEqual(['Dashboard', 'Reportes', 'Empresas', 'Empleados', 'Marcas', 'Cursos', 'Certificados', 'Mis cursos', 'Mis certificados', 'Asistente', 'Mi perfil']);
    expect(menuLateral().getByRole('link', { name: 'Empresas' })).toHaveAttribute('aria-current', 'page');
  });

  it('el instructor ve cursos y seguimiento, aunque trajera permisos de administrador', () => {
    conSesion({ rol: 'INSTRUCTOR', permisos: ['EMPLEADOS_VER', 'REPORTES_VER', 'CERTIFICADOS_VER', 'CURSOS_GESTIONAR', 'MARCAS_GESTIONAR'] });
    abrir('/panel');

    expect(menuLateral().getAllByRole('link').map((o) => o.textContent)).toEqual(['Dashboard', 'Reportes', 'Empleados', 'Cursos', 'Certificados', 'Mis cursos', 'Mis certificados', 'Mi perfil']);
    expect(screen.getAllByText('Instructor')[0]).toBeInTheDocument();
    expect(screen.getAllByText('Sucursal Centro')[0]).toBeInTheDocument();
  });

  it('el administrador ve las opciones de sus permisos y su sucursal junto a su nombre', () => {
    conSesion({ rol: 'ADMIN' });
    abrir('/panel');

    expect(menuLateral().getAllByRole('link').map((o) => o.textContent)).toEqual(['Inicio', 'Mis cursos', 'Mis certificados', 'Mi perfil']);
    expect(screen.getAllByText('Administrador')[0]).toBeInTheDocument();
    expect(screen.getAllByText('Sucursal Centro')[0]).toBeInTheDocument();
  });

  it('con "Ver reportes" el inicio del administrador es el Dashboard', () => {
    conSesion({ rol: 'ADMIN', permisos: ['REPORTES_VER'] });
    abrir('/panel');
    expect(menuLateral().getAllByRole('link').map((o) => o.textContent)).toEqual(['Dashboard', 'Reportes', 'Mis cursos', 'Mis certificados', 'Mi perfil']);
  });

  it('con "Usar el asistente" la opción solo aparece mientras está encendido', async () => {
    const disponible = vi.spyOn(asistenteService, 'disponible').mockResolvedValue(true);
    conSesion({ rol: 'ADMIN', permisos: ['ASISTENTE_USAR', 'EMPLEADOS_VER'] });
    abrir('/empleados');
    expect((await screen.findAllByRole('link', { name: 'Asistente' }))[0]).toHaveAttribute('href', '/asistente');

    disponible.mockResolvedValue(false);
    fireEvent.click(menuLateral().getByRole('link', { name: 'Inicio' }));
    await waitFor(() => expect(screen.queryByRole('link', { name: 'Asistente' })).not.toBeInTheDocument());
  });

  it('con "Gestionar marcas" el administrador ve la opción Marcas', () => {
    conSesion({ rol: 'ADMIN', permisos: ['MARCAS_GESTIONAR'] });
    abrir('/panel');
    expect(menuLateral().getAllByRole('link').map((o) => o.textContent)).toEqual(['Inicio', 'Marcas', 'Mis cursos', 'Mis certificados', 'Mi perfil']);
  });

  it('con "Ver empleados" ve Empleados; áreas y puestos ya no tienen pantalla, vienen de SAB', () => {
    conSesion({ rol: 'ADMIN', permisos: ['EMPLEADOS_VER'] });
    abrir('/panel');
    expect(menuLateral().getAllByRole('link').map((o) => o.textContent)).toEqual(['Inicio', 'Empleados', 'Mis cursos', 'Mis certificados', 'Mi perfil']);
  });

  it('el menú de usuario se abre, se cierra con Escape y devuelve el foco al botón', () => {
    conSesion();
    abrir('/panel');
    const boton = screen.getByRole('button', { name: /Opciones de tu cuenta/ });

    fireEvent.click(boton);
    expect(boton).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: 'Cerrar sesión' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Cambiar contraseña' })).not.toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(boton).toHaveAttribute('aria-expanded', 'false');
    expect(boton).toHaveFocus();
  });

  it('cerrar sesión lleva al inicio de sesión', async () => {
    vi.spyOn(authService, 'cerrarSesion').mockResolvedValue();
    conSesion();
    abrir('/panel');

    fireEvent.click(screen.getByRole('button', { name: /Opciones de tu cuenta/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }));
    expect(await screen.findByText('Pantalla de login')).toBeInTheDocument();
  });

  it('ofrece saltar al contenido como primer enlace', () => {
    conSesion();
    abrir('/panel');
    expect(screen.getAllByRole('link')[0]).toHaveTextContent('Saltar al contenido');
  });

  it('el selector de alcance solo aparece donde filtra, y al volver trae las empresas nuevas', async () => {
    conSesion({ rol: 'SUPERUSUARIO', sucursales: [] });
    const sucursal = (id: number, empresaId: number, empresa: string) => ({ id, nombre: `Sucursal ${id}`, empresa: { id: empresaId, nombre: empresa }, marca: { id: 21, nombre: 'Volkswagen' } });
    const listar = vi
      .spyOn(alcanceService, 'listarSucursales')
      .mockResolvedValueOnce([sucursal(11, 1, 'Grupo Bonn')])
      .mockResolvedValueOnce([sucursal(11, 1, 'Grupo Bonn'), sucursal(12, 2, 'Bonn Dorada')]);
    abrir('/empleados');
    fireEvent.click(await screen.findByRole('button', { name: /Alcance/ }));
    expect(within(screen.getByRole('dialog')).getByRole('radio', { name: /Grupo Bonn/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));

    fireEvent.click(screen.getByRole('link', { name: 'Ir a empresas' }));
    expect(await screen.findByText('Página de empresas')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Alcance/ })).not.toBeInTheDocument();

    menuLateral().getByRole('link', { name: 'Empleados' }).click();
    fireEvent.click(await screen.findByRole('button', { name: /Alcance/ }));
    expect(await within(screen.getByRole('dialog')).findByRole('radio', { name: /Bonn Dorada/ })).toBeInTheDocument();
    expect(listar).toHaveBeenCalledTimes(2);
  });
  it('junto a la foto van el nombre completo y el puesto; sin puesto, el rol', () => {
    conSesion({ rol: 'ADMIN', apellidoMaterno: 'López', puesto: { id: 7, nombre: 'Gerente de servicio' } });
    abrir('/panel');
    const cuenta = screen.getByRole('button', { name: /Opciones de tu cuenta/ });
    expect(cuenta).toHaveTextContent('Juan Pérez López');
    expect(cuenta).toHaveTextContent('Gerente de servicio');
    expect(cuenta).not.toHaveTextContent('Administrador');
  });

  it('sin puesto en SAB, junto al nombre va el rol', () => {
    conSesion({ rol: 'INSTRUCTOR' });
    abrir('/panel');
    expect(screen.getByRole('button', { name: /Opciones de tu cuenta/ })).toHaveTextContent('Instructor');
  });
});
