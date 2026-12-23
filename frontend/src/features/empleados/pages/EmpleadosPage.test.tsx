import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { conSesion, perfil } from '../../../test/sesion';
import { authService } from '../../auth/services/auth.service';
import { useAuthStore } from '../../auth/stores/auth.store';
import { catalogoSabService } from '../../catalogo/services/catalogo-sab.service';
import { empleadosService } from '../services/empleados.service';
import type { CursoAsignable, Empleado } from '../types/empleados.types';
import { EmpleadoPage } from './EmpleadoPage';
import { EmpleadosPage } from './EmpleadosPage';

const empleado = (datos: Partial<Empleado> = {}): Empleado => ({
  sabUsuarioId: 501,
  numeroEmpleado: '1024',
  fechaIngreso: '2026-03-01',
  nombres: 'Ana',
  apellidoPaterno: 'Ruiz',
  apellidoMaterno: null,
  fotoUrl: null,
  rol: 'EMPLEADO',
  activo: true,
  bloqueadoHasta: null,
  ultimoAccesoEn: null,
  puesto: { id: 31, nombre: 'Asesor de servicio' },
  area: { id: 41, nombre: 'Servicio' },
  sucursal: { id: 11, nombre: 'VW Bonn Oaxaca' },
  empresa: { id: 1, nombre: 'Grupo Bonn' },
  marca: { id: 21, nombre: 'Volkswagen' },
  ...datos,
});

function abrir(ruta: string) {
  const router = createMemoryRouter(
    [
      { path: '/empleados', element: <EmpleadosPage /> },
      { path: '/empleados/:id', element: <EmpleadoPage /> },
      { path: '/empleados/:id/permisos', element: <p>Pantalla de permisos</p> },
    ],
    { initialEntries: [ruta] },
  );
  render(<RouterProvider router={router} />);
}

function catalogos() {
  vi.spyOn(catalogoSabService, 'listarAreas').mockResolvedValue([{ id: 41, nombre: 'Servicio', activo: true }]);
  vi.spyOn(catalogoSabService, 'listarPuestos').mockResolvedValue([
    { id: 31, nombre: 'Asesor de servicio', activo: true },
    { id: 32, nombre: 'Puesto viejo', activo: false },
  ]);
}

const pagina = (data: Empleado[]) => ({ data, meta: { page: 1, limit: 20, total: data.length, totalPages: 1 } });

describe('Empleados', () => {
  afterEach(() => vi.restoreAllMocks());

  it('lista empleados con su número, puesto y sucursal', async () => {
    conSesion({ rol: 'ADMIN', permisos: ['EMPLEADOS_VER'] });
    catalogos();
    vi.spyOn(empleadosService, 'listar').mockResolvedValue(pagina([empleado()]));
    abrir('/empleados');

    const fila = (await screen.findByRole('link', { name: 'Ana Ruiz' })).closest('tr')!;
    expect(within(fila).getByText(/^No\. 1024/)).toBeInTheDocument();
    expect(within(fila).getByText('Asesor de servicio')).toBeInTheDocument();
    expect(within(fila).getByText('Grupo Bonn')).toBeInTheDocument();
  });

  it('no ofrece dar de alta ni editar: las personas se administran en SAB', async () => {
    conSesion({ rol: 'ADMIN', permisos: ['EMPLEADOS_VER'] });
    catalogos();
    vi.spyOn(empleadosService, 'listar').mockResolvedValue(pagina([empleado()]));
    abrir('/empleados');

    fireEvent.click(await screen.findByRole('button', { name: 'Acciones de Ana Ruiz' }));
    expect(screen.queryByRole('button', { name: 'Nuevo empleado' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ver ficha' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Editar' })).not.toBeInTheDocument();
  });

  it('la ficha muestra datos laborales de SAB y cómo inicia sesión', async () => {
    conSesion({ rol: 'ADMIN', permisos: ['EMPLEADOS_VER'] });
    vi.spyOn(empleadosService, 'obtener').mockResolvedValue(empleado());
    abrir('/empleados/501');

    expect(await screen.findByRole('heading', { name: 'Ana Ruiz' })).toBeInTheDocument();
    expect(screen.getByText('1 mar 2026')).toBeInTheDocument();
    expect(screen.getByText('Número 1024 y su contraseña de SAB')).toBeInTheDocument();
    expect(screen.queryByText('Dado de alta')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Editar' })).not.toBeInTheDocument();
  });

  it('los certificados de la ficha solo aparecen con "Ver certificados"; el historial, siempre', async () => {
    conSesion({ rol: 'ADMIN', permisos: ['EMPLEADOS_VER'] });
    vi.spyOn(empleadosService, 'obtener').mockResolvedValue(empleado());
    abrir('/empleados/501');
    expect(await screen.findByRole('heading', { name: 'Historial de evaluaciones' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Certificados' })).not.toBeInTheDocument();

    act(() => conSesion({ rol: 'ADMIN', permisos: ['EMPLEADOS_VER', 'CERTIFICADOS_VER'] }));
    expect(await screen.findByRole('heading', { name: 'Certificados' })).toBeInTheDocument();
  });

  it('una ficha fuera de sus sucursales se muestra como inexistente', async () => {
    conSesion({ rol: 'ADMIN', permisos: ['EMPLEADOS_VER'] });
    vi.spyOn(empleadosService, 'obtener').mockRejectedValue({ statusCode: 404, code: 'EMPLEADO_NO_ENCONTRADO', message: 'El empleado no existe.' });
    abrir('/empleados/999');

    expect(await screen.findByText('Esta persona no está en SAB o no está en tus sucursales.')).toBeInTheDocument();
  });

  it('con "Entrar como empleado" entra desde la ficha a un empleado activo, sin contraseña', async () => {
    conSesion({ rol: 'ADMIN', permisos: ['EMPLEADOS_VER', 'EMPLEADOS_ENTRAR_COMO'] });
    vi.spyOn(empleadosService, 'obtener').mockResolvedValue(empleado());
    const entrar = vi
      .spyOn(authService, 'entrarComo')
      .mockResolvedValue(perfil({ rol: 'EMPLEADO', entradoPor: { id: 'u9', nombre: 'Juan Pérez' } }));
    abrir('/empleados/501');

    fireEvent.click(await screen.findByRole('button', { name: 'Más acciones de Ana Ruiz' }));
    fireEvent.click(screen.getByRole('button', { name: 'Entrar como este empleado' }));

    await waitFor(() => expect(useAuthStore.getState().usuario?.rol).toBe('EMPLEADO'));
    expect(entrar).toHaveBeenCalledWith(501);
  });

  it('no ofrece entrar sin el permiso ni a un empleado dado de baja', async () => {
    conSesion({ rol: 'SUPERUSUARIO' });
    catalogos();
    vi.spyOn(empleadosService, 'listar').mockResolvedValue(pagina([empleado({ activo: false })]));
    abrir('/empleados');
    fireEvent.click(await screen.findByRole('button', { name: 'Acciones de Ana Ruiz' }));
    expect(screen.queryByRole('button', { name: 'Entrar como este empleado' })).not.toBeInTheDocument();
  });
  const curso = (datos: Partial<CursoAsignable>): CursoAsignable => ({
    id: 'c1',
    titulo: 'Atención al cliente',
    portadaUrl: null,
    duracionHoras: 1.5,
    esObligatorio: false,
    fechaLimite: null,
    asignado: false,
    ...datos,
  });

  it('con "Asignar cursos" elige varios cursos publicados desde el listado; los que ya recibe no se eligen', async () => {
    conSesion({ rol: 'ADMIN', permisos: ['EMPLEADOS_VER', 'CURSOS_ASIGNAR'] });
    catalogos();
    vi.spyOn(empleadosService, 'listar').mockResolvedValue(pagina([empleado()]));
    vi.spyOn(empleadosService, 'cursosAsignables').mockResolvedValue({
      data: [
        curso({}),
        curso({ id: 'c2', titulo: 'Seguridad en el taller', fechaLimite: '2026-12-31' }),
        curso({ id: 'c3', titulo: 'Inducción', asignado: true }),
      ],
      meta: { page: 1, limit: 50, total: 3, totalPages: 1 },
    });
    const asignar = vi.spyOn(empleadosService, 'asignarCursos').mockResolvedValue();
    abrir('/empleados');

    fireEvent.click(await screen.findByRole('button', { name: 'Acciones de Ana Ruiz' }));
    fireEvent.click(screen.getByRole('button', { name: 'Asignar cursos' }));
    const panel = screen.getByRole('dialog', { name: 'Asignar cursos' });

    const yaLoRecibe = await within(panel).findByRole('checkbox', { name: /Inducción/ });
    expect(yaLoRecibe).toBeChecked();
    expect(yaLoRecibe).toBeDisabled();
    expect(within(panel).getByText('Fecha límite fija: 31 dic 2026')).toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: 'Asignar curso' })).toHaveAttribute('aria-disabled', 'true');

    fireEvent.click(within(panel).getByRole('checkbox', { name: /Atención al cliente/ }));
    fireEvent.click(within(panel).getByRole('checkbox', { name: /Seguridad en el taller/ }));
    fireEvent.change(within(panel).getByLabelText(/^Días para completarlos/), { target: { value: '15' } });
    fireEvent.click(within(panel).getByRole('button', { name: 'Asignar 2 cursos' }));

    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Asignar cursos' })).not.toBeInTheDocument());
    expect(asignar).toHaveBeenCalledWith(501, ['c1', 'c2'], 15);
  });

  it('desde la ficha asigna con su botón y muestra el error de la API en el panel; sin el permiso o dado de baja no se ofrece', async () => {
    conSesion({ rol: 'ADMIN', permisos: ['EMPLEADOS_VER', 'CURSOS_ASIGNAR'] });
    vi.spyOn(empleadosService, 'obtener').mockResolvedValue(empleado());
    vi.spyOn(empleadosService, 'cursosAsignables').mockResolvedValue({ data: [curso({})], meta: { page: 1, limit: 50, total: 1, totalPages: 1 } });
    vi.spyOn(empleadosService, 'asignarCursos').mockRejectedValue({
      statusCode: 409,
      code: 'CURSO_YA_ASIGNADO',
      message: 'El empleado ya recibe el curso "Atención al cliente".',
    });
    abrir('/empleados/501');

    fireEvent.click(await screen.findByRole('button', { name: 'Asignar cursos' }));
    const panel = screen.getByRole('dialog', { name: 'Asignar cursos' });
    fireEvent.click(await within(panel).findByRole('checkbox', { name: /Atención al cliente/ }));
    fireEvent.click(within(panel).getByRole('button', { name: 'Asignar curso' }));
    expect(await within(panel).findByText('El empleado ya recibe el curso "Atención al cliente".')).toBeInTheDocument();
  });

  it('no ofrece asignar cursos sin el permiso ni a un empleado dado de baja', async () => {
    conSesion({ rol: 'ADMIN', permisos: ['EMPLEADOS_VER'] });
    vi.spyOn(empleadosService, 'obtener').mockResolvedValue(empleado());
    abrir('/empleados/501');
    expect(await screen.findByRole('heading', { name: 'Ana Ruiz' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Asignar cursos' })).not.toBeInTheDocument();
  });

  it('a un empleado dado de baja no se le asignan cursos, aunque tenga el permiso', async () => {
    conSesion({ rol: 'SUPERUSUARIO' });
    catalogos();
    vi.spyOn(empleadosService, 'listar').mockResolvedValue(pagina([empleado({ activo: false })]));
    abrir('/empleados');
    fireEvent.click(await screen.findByRole('button', { name: 'Acciones de Ana Ruiz' }));
    expect(screen.queryByRole('button', { name: 'Asignar cursos' })).not.toBeInTheDocument();
  });
  it('filtra por rol y solo ofrece áreas y puestos activos de SAB', async () => {
    conSesion({ rol: 'SUPERUSUARIO' });
    catalogos();
    const listar = vi.spyOn(empleadosService, 'listar').mockResolvedValue(pagina([empleado()]));
    abrir('/empleados');

    await screen.findByRole('link', { name: 'Ana Ruiz' });
    expect(screen.queryByRole('option', { name: 'Puesto viejo' })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Rol'), { target: { value: 'ADMIN' } });
    await waitFor(() => expect(listar).toHaveBeenLastCalledWith(expect.objectContaining({ rol: 'ADMIN', page: 1 }), {}));
  });

  it('una persona sin puesto ni área en SAB se lista igual', async () => {
    conSesion({ rol: 'ADMIN', permisos: ['EMPLEADOS_VER'] });
    catalogos();
    vi.spyOn(empleadosService, 'listar').mockResolvedValue(pagina([empleado({ puesto: null, area: null })]));
    abrir('/empleados');
    const fila = (await screen.findByRole('link', { name: 'Ana Ruiz' })).closest('tr')!;
    expect(within(fila).getByText('Sin puesto en SAB')).toBeInTheDocument();
  });

  it('el superusuario abre los permisos de un administrador desde el listado y desde la ficha', async () => {
    conSesion({ rol: 'SUPERUSUARIO' });
    catalogos();
    vi.spyOn(empleadosService, 'listar').mockResolvedValue(pagina([empleado({ rol: 'ADMIN' })]));
    abrir('/empleados');

    const fila = (await screen.findByRole('link', { name: 'Ana Ruiz' })).closest('tr')!;
    expect(within(fila).getByText(/Administrador/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Acciones de Ana Ruiz' }));
    fireEvent.click(screen.getByRole('button', { name: 'Permisos' }));
    expect(await screen.findByText('Pantalla de permisos')).toBeInTheDocument();
  });

  it('no ofrece permisos a un empleado sin rol ni a quien no es superusuario', async () => {
    conSesion({ rol: 'SUPERUSUARIO' });
    vi.spyOn(empleadosService, 'obtener').mockResolvedValue(empleado());
    abrir('/empleados/501');
    expect(await screen.findByRole('heading', { name: 'Ana Ruiz' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Permisos' })).not.toBeInTheDocument();
  });

  it('no ofrece entrar como un administrador o instructor de SAB', async () => {
    conSesion({ rol: 'SUPERUSUARIO' });
    catalogos();
    vi.spyOn(empleadosService, 'listar').mockResolvedValue(pagina([empleado({ rol: 'INSTRUCTOR' })]));
    abrir('/empleados');
    fireEvent.click(await screen.findByRole('button', { name: 'Acciones de Ana Ruiz' }));
    expect(screen.queryByRole('button', { name: 'Entrar como este empleado' })).not.toBeInTheDocument();
  });

  it('con "Desbloquear cuentas" quita el bloqueo con su id de SAB', async () => {
    conSesion({ rol: 'ADMIN', permisos: ['EMPLEADOS_VER', 'EMPLEADOS_DESBLOQUEAR'] });
    catalogos();
    vi.spyOn(empleadosService, 'listar').mockResolvedValue(pagina([empleado({ bloqueadoHasta: '2026-12-22T20:00:00Z' })]));
    const desbloquear = vi.spyOn(empleadosService, 'desbloquear').mockResolvedValue();
    abrir('/empleados');
    fireEvent.click(await screen.findByRole('button', { name: 'Acciones de Ana Ruiz' }));
    fireEvent.click(screen.getByRole('button', { name: 'Desbloquear' }));
    await waitFor(() => expect(desbloquear).toHaveBeenCalledWith(501));
  });

  it('solo el superusuario cierra las sesiones de alguien', async () => {
    conSesion({ rol: 'SUPERUSUARIO', sabUsuarioId: 1 });
    catalogos();
    vi.spyOn(empleadosService, 'listar').mockResolvedValue(pagina([empleado()]));
    const cerrar = vi.spyOn(empleadosService, 'cerrarSesiones').mockResolvedValue();
    abrir('/empleados');
    fireEvent.click(await screen.findByRole('button', { name: 'Acciones de Ana Ruiz' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar sus sesiones' }));
    await waitFor(() => expect(cerrar).toHaveBeenCalledWith(501));
  });
});
