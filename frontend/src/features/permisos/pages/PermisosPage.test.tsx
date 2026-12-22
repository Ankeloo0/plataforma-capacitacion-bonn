import { fireEvent, render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { conSesion } from '../../../test/sesion';
import { permisosService } from '../services/permisos.service';
import type { CatalogoPermisos, PermisosPersona, PersonaPermisos } from '../types/permisos.types';
import { PermisosPage } from './PermisosPage';

const persona: PersonaPermisos = {
  sabUsuarioId: 501,
  numeroEmpleado: '100',
  nombres: 'Juan',
  apellidoPaterno: 'Pérez',
  apellidoMaterno: null,
  fotoUrl: null,
  activo: true,
  empresa: { id: 1, nombre: 'Grupo Bonn' },
};

const SUCURSAL = { id: 11, nombre: 'VW Bonn Oaxaca', empresa: { id: 1, nombre: 'Grupo Bonn' }, marca: { id: 21, nombre: 'Volkswagen' } };

const acceso = (datos: Partial<PermisosPersona> = {}): PermisosPersona => ({ rol: 'ADMIN', permisos: [], sucursales: [SUCURSAL], ...datos });

const catalogo: CatalogoPermisos = {
  permisos: [
    { permiso: 'MARCAS_GESTIONAR', grupo: 'CATALOGOS', nombre: 'Gestionar marcas', descripcion: 'Instrucciones del asistente.', alcance: 'TODA_LA_PLATAFORMA' },
    { permiso: 'EMPLEADOS_VER', grupo: 'EMPLEADOS', nombre: 'Ver empleados', descripcion: 'Ver empleados.', alcance: 'SUS_SUCURSALES' },
    { permiso: 'REPORTES_VER', grupo: 'RESULTADOS', nombre: 'Ver reportes', descripcion: 'Dashboard y reportes.', alcance: 'SUS_SUCURSALES' },
  ],
  plantillas: [{ clave: 'SOLO_REPORTES', nombre: 'Solo reportes', permisos: ['REPORTES_VER'] }],
  permisosInstructor: ['EMPLEADOS_VER', 'REPORTES_VER'],
};

function abrir(datos: PermisosPersona) {
  vi.spyOn(permisosService, 'persona').mockResolvedValue(persona);
  vi.spyOn(permisosService, 'obtener').mockResolvedValue(datos);
  vi.spyOn(permisosService, 'catalogo').mockResolvedValue(catalogo);
  const router = createMemoryRouter([{ path: '/empleados/:sabUsuarioId/permisos', element: <PermisosPage /> }], {
    initialEntries: ['/empleados/501/permisos'],
  });
  render(<RouterProvider router={router} />);
}

describe('Permisos por persona', () => {
  beforeEach(() => conSesion({ rol: 'SUPERUSUARIO', sucursales: [] }));
  afterEach(() => vi.restoreAllMocks());

  it('muestra a la persona con su rol de SAB y, sin permisos, lo avisa', async () => {
    abrir(acceso());
    expect(await screen.findByRole('heading', { name: 'Juan Pérez' })).toBeInTheDocument();
    expect(screen.getByText('Administrador')).toBeInTheDocument();
    expect(screen.getByText(/no puede hacer nada todavía/)).toBeInTheDocument();
    expect(screen.getByText('0 permisos')).toBeInTheDocument();
  });

  it('marca con una plantilla y casillas y guarda la lista completa con su id de SAB', async () => {
    const guardar = vi.spyOn(permisosService, 'guardar').mockResolvedValue(acceso({ permisos: ['REPORTES_VER', 'EMPLEADOS_VER'] }));
    abrir(acceso());

    fireEvent.click(await screen.findByRole('button', { name: 'Solo reportes' }));
    fireEvent.click(screen.getByRole('checkbox', { name: /Ver empleados/ }));
    expect(screen.getByText(/Cambios sin guardar/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    expect(await screen.findByText('2 permisos')).toBeInTheDocument();
    expect(guardar).toHaveBeenCalledWith(501, ['REPORTES_VER', 'EMPLEADOS_VER']);
  });

  it('las sucursales vienen de SAB y no se pueden marcar', async () => {
    abrir(acceso());
    expect(await screen.findByText('VW Bonn Oaxaca')).toBeInTheDocument();
    expect(screen.getByText(/Se asignan en SAB/)).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: /VW Bonn Oaxaca/ })).not.toBeInTheDocument();
  });

  it('sin sucursales en SAB avisa que sus permisos no aplican en ninguna', async () => {
    abrir(acceso({ sucursales: [] }));
    expect(await screen.findByText(/No tiene sucursales marcadas en SAB/)).toBeInTheDocument();
  });

  it('a un instructor solo le ofrece sus permisos, sin plantillas', async () => {
    abrir(acceso({ rol: 'INSTRUCTOR', permisos: ['EMPLEADOS_VER'] }));
    expect(await screen.findByRole('checkbox', { name: /Ver empleados/ })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: /Ver reportes/ })).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: /Gestionar marcas/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Solo reportes' })).not.toBeInTheDocument();
  });

  it('a quien no tiene rol en SAB no le ofrece casillas', async () => {
    abrir(acceso({ rol: 'EMPLEADO', sucursales: [] }));
    expect(await screen.findByText(/no tiene en SAB el rol de administrador ni de instructor/)).toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Guardar cambios' })).not.toBeInTheDocument();
  });

  it('muestra el mensaje de la API si no se pudo guardar', async () => {
    vi.spyOn(permisosService, 'guardar').mockRejectedValue({ statusCode: 422, message: 'Un instructor no puede tener uno de los permisos elegidos.' });
    abrir(acceso());
    fireEvent.click(await screen.findByRole('checkbox', { name: /Ver empleados/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Un instructor no puede tener uno de los permisos elegidos.');
  });
});
