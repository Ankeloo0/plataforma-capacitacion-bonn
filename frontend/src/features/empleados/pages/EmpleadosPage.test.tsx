import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { conSesion, perfil } from '../../../test/sesion';
import { authService } from '../../auth/services/auth.service';
import { useAuthStore } from '../../auth/stores/auth.store';
import { catalogoService } from '../../catalogo/services/catalogo.service';
import type { Puesto } from '../../catalogo/types/catalogo.types';
import { sucursalesService } from '../../empresas/services/sucursales.service';
import type { Sucursal } from '../../empresas/types/empresas.types';
import { empleadosService } from '../services/empleados.service';
import type { CursoAsignable, Empleado } from '../types/empleados.types';
import { EmpleadoPage } from './EmpleadoPage';
import { EmpleadosPage } from './EmpleadosPage';

const auditoria = { creadoEn: '2026-10-06T20:00:00Z', creadoPor: 'Juan Pérez', actualizadoEn: '2026-10-06T20:00:00Z', actualizadoPor: null };

const empleado = (datos: Partial<Empleado> = {}): Empleado => ({
  id: 'e1',
  usuarioId: 'u1',
  numeroEmpleado: '1024',
  fechaIngreso: '2026-03-01',
  nombres: 'Ana',
  apellidoPaterno: 'Ruiz',
  apellidoMaterno: null,
  fotoUrl: null,
  activo: true,
  bloqueadoHasta: null,
  debeCambiarPassword: false,
  ultimoAccesoEn: null,
  puesto: { id: 'p1', nombre: 'Asesor de servicio' },
  area: { id: 'a1', nombre: 'Servicio' },
  sucursal: { id: 's1', nombre: 'VW Bonn Oaxaca', activo: true },
  empresa: { id: 'g1', nombre: 'Grupo Bonn' },
  marca: { id: 'm1', nombre: 'Volkswagen' },
  ...auditoria,
  ...datos,
});

const sucursal: Sucursal = {
  id: 's1',
  nombre: 'VW Bonn Oaxaca',
  direccion: null,
  activo: true,
  empresa: { id: 'g1', nombre: 'Grupo Bonn', activo: true },
  marca: { id: 'm1', nombre: 'Volkswagen' },
  administradores: [],
  empleadosActivos: 0,
  ...auditoria,
};

const puesto: Puesto = {
  id: 'p1',
  area: { id: 'a1', nombre: 'Servicio', activo: true },
  nombre: 'Asesor de servicio',
  descripcion: null,
  activo: true,
  uso: { empleados: 0, sucursales: 0, empresas: 0 },
  ...auditoria,
};

function abrir(ruta: string) {
  const router = createMemoryRouter(
    [
      { path: '/empleados', element: <EmpleadosPage /> },
      { path: '/empleados/:id', element: <EmpleadoPage /> },
    ],
    { initialEntries: [ruta] },
  );
  render(<RouterProvider router={router} />);
}

function catalogos() {
  vi.spyOn(sucursalesService, 'listarEnAlcance').mockResolvedValue([sucursal]);
  vi.spyOn(catalogoService, 'listarAreas').mockResolvedValue([]);
  vi.spyOn(catalogoService, 'listarPuestos').mockResolvedValue([puesto]);
}

const pagina = (data: Empleado[]) => ({ data, meta: { page: 1, limit: 20, total: data.length, totalPages: 1 } });

describe('Empleados', () => {
  afterEach(() => vi.restoreAllMocks());

  it('lista empleados con su número, puesto y sucursal', async () => {
    conSesion({ rol: 'ADMIN', permisos: ['EMPLEADOS_VER', 'EMPLEADOS_GESTIONAR'] });
    catalogos();
    vi.spyOn(empleadosService, 'listar').mockResolvedValue(pagina([empleado()]));
    abrir('/empleados');

    const fila = (await screen.findByRole('link', { name: 'Ana Ruiz' })).closest('tr')!;
    expect(within(fila).getByText(/^No\. 1024/)).toBeInTheDocument();
    expect(within(fila).getByText('Asesor de servicio')).toBeInTheDocument();
    expect(within(fila).getByText('Grupo Bonn')).toBeInTheDocument();
  });

  it('con solo "Ver empleados" no ofrece dar de alta ni editar', async () => {
    conSesion({ rol: 'ADMIN', permisos: ['EMPLEADOS_VER'] });
    catalogos();
    vi.spyOn(empleadosService, 'listar').mockResolvedValue(pagina([empleado()]));
    abrir('/empleados');

    fireEvent.click(await screen.findByRole('button', { name: 'Acciones de Ana Ruiz' }));
    expect(screen.queryByRole('button', { name: 'Nuevo empleado' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ver ficha' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Editar' })).not.toBeInTheDocument();
  });

  it('da de alta sin usuario, con empresa y número; un número repetido se marca en su campo', async () => {
    conSesion({ rol: 'ADMIN', permisos: ['EMPLEADOS_VER', 'EMPLEADOS_GESTIONAR'] });
    catalogos();
    vi.spyOn(empleadosService, 'listar').mockResolvedValue(pagina([]));
    const crear = vi.spyOn(empleadosService, 'crear').mockRejectedValueOnce({
      statusCode: 409,
      code: 'EMPLEADO_NUMERO_DUPLICADO',
      message: 'Ese número de empleado ya existe en la empresa. Revisa el número.',
    });
    abrir('/empleados');

    fireEvent.click((await screen.findAllByRole('button', { name: 'Nuevo empleado' }))[0]);
    const panel = screen.getByRole('dialog', { name: 'Nuevo empleado' });
    expect(within(panel).queryByLabelText(/Usuario/)).not.toBeInTheDocument();
    // Con una sola sucursal en su alcance, ya viene elegida
    expect(within(panel).getByLabelText(/^Sucursal/)).toHaveValue('s1');

    fireEvent.change(within(panel).getByLabelText(/^Número de empleado/), { target: { value: '1024' } });
    fireEvent.change(within(panel).getByLabelText(/^Nombres/), { target: { value: 'Ana' } });
    fireEvent.change(within(panel).getByLabelText(/^Apellido paterno/), { target: { value: 'Ruiz' } });
    fireEvent.change(within(panel).getByLabelText(/^Puesto/), { target: { value: 'p1' } });
    fireEvent.change(within(panel).getByLabelText(/^Fecha de ingreso/), { target: { value: '2026-03-01' } });
    fireEvent.change(within(panel).getByLabelText(/^Contraseña temporal/), { target: { value: 'Temporal2026' } });
    fireEvent.click(within(panel).getByRole('button', { name: 'Dar de alta' }));

    expect(await within(panel).findByText('Ese número de empleado ya existe en la empresa. Revisa el número.')).toBeInTheDocument();
    expect(crear).toHaveBeenCalledWith({
      sucursalId: 's1',
      numeroEmpleado: '1024',
      nombres: 'Ana',
      apellidoPaterno: 'Ruiz',
      apellidoMaterno: null,
      puestoId: 'p1',
      fechaIngreso: '2026-03-01',
      passwordTemporal: 'Temporal2026',
    });
  });

  it('la ficha muestra datos laborales, cómo inicia sesión y quién lo dio de alta', async () => {
    conSesion({ rol: 'ADMIN', permisos: ['EMPLEADOS_VER'] });
    vi.spyOn(empleadosService, 'obtener').mockResolvedValue(empleado());
    abrir('/empleados/e1');

    expect(await screen.findByRole('heading', { name: 'Ana Ruiz' })).toBeInTheDocument();
    expect(screen.getByText('1 mar 2026')).toBeInTheDocument();
    expect(screen.getByText('Número 1024 y su contraseña')).toBeInTheDocument();
    expect(screen.getByText('por Juan Pérez')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Editar' })).not.toBeInTheDocument();
  });

  it('los certificados de la ficha solo aparecen con "Ver certificados"; el historial, siempre', async () => {
    conSesion({ rol: 'ADMIN', permisos: ['EMPLEADOS_VER'] });
    vi.spyOn(empleadosService, 'obtener').mockResolvedValue(empleado());
    abrir('/empleados/e1');
    expect(await screen.findByRole('heading', { name: 'Historial de evaluaciones' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Certificados' })).not.toBeInTheDocument();

    act(() => conSesion({ rol: 'ADMIN', permisos: ['EMPLEADOS_VER', 'CERTIFICADOS_VER'] }));
    expect(await screen.findByRole('heading', { name: 'Certificados' })).toBeInTheDocument();
  });

  it('una ficha fuera de sus sucursales se muestra como inexistente', async () => {
    conSesion({ rol: 'ADMIN', permisos: ['EMPLEADOS_VER'] });
    vi.spyOn(empleadosService, 'obtener').mockRejectedValue({ statusCode: 404, code: 'EMPLEADO_NO_ENCONTRADO', message: 'El empleado no existe.' });
    abrir('/empleados/otro');

    expect(await screen.findByText('Este empleado no existe o no está en tus sucursales.')).toBeInTheDocument();
  });

  it('con "Entrar como empleado" entra desde la ficha a un empleado activo, sin contraseña', async () => {
    conSesion({ rol: 'ADMIN', permisos: ['EMPLEADOS_VER', 'EMPLEADOS_ENTRAR_COMO'] });
    vi.spyOn(empleadosService, 'obtener').mockResolvedValue(empleado());
    const entrar = vi
      .spyOn(authService, 'entrarComo')
      .mockResolvedValue(perfil({ rol: 'EMPLEADO', entradoPor: { id: 'u9', nombre: 'Juan Pérez' } }));
    abrir('/empleados/e1');

    fireEvent.click(await screen.findByRole('button', { name: 'Más acciones de Ana Ruiz' }));
    fireEvent.click(screen.getByRole('button', { name: 'Entrar como este empleado' }));

    await waitFor(() => expect(useAuthStore.getState().usuario?.rol).toBe('EMPLEADO'));
    expect(entrar).toHaveBeenCalledWith('e1');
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
    expect(asignar).toHaveBeenCalledWith('e1', ['c1', 'c2'], 15);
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
    abrir('/empleados/e1');

    fireEvent.click(await screen.findByRole('button', { name: 'Asignar cursos' }));
    const panel = screen.getByRole('dialog', { name: 'Asignar cursos' });
    fireEvent.click(await within(panel).findByRole('checkbox', { name: /Atención al cliente/ }));
    fireEvent.click(within(panel).getByRole('button', { name: 'Asignar curso' }));
    expect(await within(panel).findByText('El empleado ya recibe el curso "Atención al cliente".')).toBeInTheDocument();
  });

  it('no ofrece asignar cursos sin el permiso ni a un empleado dado de baja', async () => {
    conSesion({ rol: 'ADMIN', permisos: ['EMPLEADOS_VER'] });
    vi.spyOn(empleadosService, 'obtener').mockResolvedValue(empleado());
    abrir('/empleados/e1');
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
});
