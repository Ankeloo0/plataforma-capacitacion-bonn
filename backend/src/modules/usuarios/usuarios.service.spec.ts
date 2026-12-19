import type { ArchivosService } from '../archivos/archivos.service.js';
import type { SabRepository } from '../sab/sab.repository.js';
import type { AlcanceService } from './alcance.service.js';
import type { Usuario } from './entities/usuario.entity.js';
import type { UsuariosRepository } from './usuarios.repository.js';
import { UsuariosService } from './usuarios.service.js';

function crear() {
  const repo = { guardar: vi.fn((u: Usuario) => Promise.resolve(u)) };
  const archivos = { guardarFoto: vi.fn().mockResolvedValue({ id: 'nueva' }), eliminar: vi.fn() };
  const servicio = new UsuariosService(
    repo as unknown as UsuariosRepository,
    {} as SabRepository,
    {} as AlcanceService,
    archivos as unknown as ArchivosService,
  );
  return { servicio, repo, archivos };
}

const conFoto = () => ({ id: 'u1', fotoArchivoId: 'anterior' }) as Usuario;

describe('UsuariosService: foto', () => {
  it('al cambiarla borra la anterior', async () => {
    const { servicio, archivos } = crear();
    expect(await servicio.cambiarFoto(conFoto(), undefined, 'u1')).toMatchObject({ fotoArchivoId: 'nueva', actualizadoPor: 'u1' });
    expect(archivos.eliminar).toHaveBeenCalledExactlyOnceWith('anterior');
  });

  it('si no se puede guardar borra la nueva y conserva la anterior', async () => {
    const { servicio, repo, archivos } = crear();
    repo.guardar.mockRejectedValue(new Error('base caída'));
    await expect(servicio.cambiarFoto(conFoto(), undefined, 'u1')).rejects.toThrow('base caída');
    expect(archivos.eliminar).toHaveBeenCalledExactlyOnceWith('nueva');
  });
});
