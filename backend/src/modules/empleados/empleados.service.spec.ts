import type { UsuarioSesion } from '../../common/interfaces/usuario-sesion.interface.js';
import type { AprendizajeService } from '../aprendizaje/aprendizaje.service.js';
import type { SabRepository } from '../sab/sab.repository.js';
import type { UsuariosService } from '../usuarios/usuarios.service.js';
import { EmpleadosService } from './empleados.service.js';

const actor = { alcance: { sinLimite: true, sucursalIds: [] } } as unknown as UsuarioSesion;

describe('EmpleadosService', () => {
  const listarPersonas = vi.fn().mockResolvedValue({ personas: [], total: 0 });
  const sab = {
    listarPersonas,
    //el 3 tiene los dos roles; el 4 y el 5 son superusuarios, y el 4 tambien administrador
    listarRoles: () =>
      Promise.resolve([
        { idUsuario: 1, rol: 'ADMIN' },
        { idUsuario: 2, rol: 'INSTRUCTOR' },
        { idUsuario: 3, rol: 'ADMIN' },
        { idUsuario: 3, rol: 'INSTRUCTOR' },
        { idUsuario: 4, rol: 'ADMIN' },
      ]),
    listarSuperusuarios: () => Promise.resolve([4, 5]),
  };
  const usuarios = { buscarPorSabIds: () => Promise.resolve([]) };
  const servicio = new EmpleadosService(
    sab as unknown as SabRepository,
    usuarios as unknown as UsuariosService,
    {} as AprendizajeService,
  );

  it.each([
    ['ADMIN', { ids: [1, 3] }],
    ['INSTRUCTOR', { ids: [2] }],
    ['EMPLEADO', { sinIds: [1, 2, 3, 4, 5] }],
    ['SUPERUSUARIO', { ids: [4, 5] }],
  ])('filtra por rol %s con el rol que aplica a cada persona', async (rol, esperado) => {
    await servicio.listar({ page: 1, limit: 20, offset: 0, rol } as never, actor);
    expect(listarPersonas).toHaveBeenLastCalledWith(expect.objectContaining(esperado), actor.alcance, { offset: 0, limit: 20 });
  });
});
