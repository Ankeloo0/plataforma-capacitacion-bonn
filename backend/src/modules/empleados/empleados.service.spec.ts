import type { UsuarioSesion } from '../../common/interfaces/usuario-sesion.interface.js';
import type { AprendizajeService } from '../aprendizaje/aprendizaje.service.js';
import type { EmpleadosRepository } from './empleados.repository.js';
import { EmpleadosService } from './empleados.service.js';

const sinSucursales: UsuarioSesion = {
  id: 'a1',
  rol: 'ADMIN',
  permisos: [],
  alcance: { sinLimite: false, sucursalIds: [] },
  persona: {} as UsuarioSesion['persona'],
};

describe('EmpleadosService', () => {
  it('a un administrador sin sucursales le devuelve una lista vacía sin consultar', async () => {
    const repo = { listar: vi.fn() };
    const servicio = new EmpleadosService(repo as unknown as EmpleadosRepository, {} as AprendizajeService);
    const respuesta = await servicio.listar({ page: 1, limit: 20, offset: 0 } as never, sinSucursales);
    expect(respuesta.meta.total).toBe(0);
    expect(repo.listar).not.toHaveBeenCalled();
  });
});
