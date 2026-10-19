import type { UsuarioSesion } from '../../common/interfaces/usuario-sesion.interface.js';
import { type CursoConDestinos, CursosAccesoService, SIN_DESTINOS } from './cursos-acceso.service.js';

const acceso = new CursosAccesoService();
const superusuario = { id: 's1', rol: 'SUPERUSUARIO', permisos: [] } as unknown as UsuarioSesion;
const admin = (permisos: string[]) => ({ id: 'a1', rol: 'ADMIN', permisos }) as unknown as UsuarioSesion;
const todos = ['CURSOS_GESTIONAR', 'CURSOS_PUBLICAR', 'CURSOS_ASIGNAR'];

const curso = (creadoPor: string, total = 0, enAlcance = 0, llegaAAlcance = false): CursoConDestinos => ({
  creadoPor,
  destinos: { total, enAlcance, llegaAAlcance },
});

describe('CursosAccesoService', () => {
  it('el superusuario ve, edita, publica, archiva y elimina cualquier curso', () => {
    const ajeno = { creadoPor: 'otro', destinos: SIN_DESTINOS };
    expect(acceso.puedeVer(ajeno, superusuario)).toBe(true);
    expect(acceso.puedeEditar(ajeno, superusuario)).toBe(true);
    expect(acceso.puedePublicar(ajeno, superusuario)).toBe(true);
    expect(acceso.puedeArchivar(ajeno, superusuario)).toBe(true);
    expect(acceso.puedeEliminar(ajeno, superusuario)).toBe(true);
  });

  it('un administrador ve lo que creo y lo que llega a sus sucursales', () => {
    const actor = admin(todos);
    expect(acceso.puedeVer(curso('a1'), actor)).toBe(true);
    expect(acceso.puedeVer(curso('otro', 1, 0, true), actor)).toBe(true);
    expect(acceso.puedeVer(curso('otro', 1, 0, false), actor)).toBe(false);
  });

  it('el creador edita siempre, aunque el curso llegue fuera de sus sucursales', () => {
    expect(acceso.puedeEditar(curso('a1', 2, 0, false), admin(['CURSOS_GESTIONAR']))).toBe(true);
    expect(acceso.puedeEditar(curso('a1'), admin(['CURSOS_ASIGNAR']))).toBe(false);
  });

  it('otro administrador edita solo si todos los destinos son de sus sucursales', () => {
    const actor = admin(['CURSOS_GESTIONAR']);
    expect(acceso.puedeEditar(curso('otro', 2, 2, true), actor)).toBe(true);
    expect(acceso.puedeEditar(curso('otro', 2, 1, true), actor)).toBe(false);
    //sin destinos no es de nadie mas que de su creador
    expect(acceso.puedeEditar(curso('otro', 0, 0, false), actor)).toBe(false);
  });

  it('publicar exige que el curso llegue a alguna de sus sucursales', () => {
    const actor = admin(['CURSOS_PUBLICAR']);
    expect(acceso.puedePublicar(curso('a1', 0, 0, false), actor)).toBe(false);
    expect(acceso.leToca(curso('a1', 0, 0, false), actor, 'CURSOS_PUBLICAR')).toBe(true);
    expect(acceso.puedePublicar(curso('a1', 1, 1, true), actor)).toBe(true);
    //un destino de marca del superusuario que llega a su sucursal tambien cuenta
    expect(acceso.puedePublicar(curso('a1', 1, 0, true), actor)).toBe(true);
    expect(acceso.puedePublicar(curso('a1', 1, 1, true), admin(['CURSOS_GESTIONAR']))).toBe(false);
  });

  it('archivar y eliminar: con un destino fuera de sus sucursales, ni el creador', () => {
    const actor = admin(todos);
    expect(acceso.puedeArchivar(curso('a1', 1, 1, true), actor)).toBe(true);
    expect(acceso.puedeArchivar(curso('a1', 2, 1, true), actor)).toBe(false);
    expect(acceso.leToca(curso('a1', 2, 1, true), actor, 'CURSOS_PUBLICAR')).toBe(true);
    expect(acceso.puedeEliminar(curso('a1'), actor)).toBe(true);
    expect(acceso.puedeEliminar(curso('a1', 1, 0, true), actor)).toBe(false);
    expect(acceso.puedeArchivar(curso('a1', 1, 1, true), admin(['CURSOS_GESTIONAR']))).toBe(false);
  });
});
