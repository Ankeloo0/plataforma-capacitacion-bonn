import { TODAS } from '../../selector-sucursales/stores/seleccion.store';
import { cambiosAlBajar, nivelDe, siguienteNivel, type Contexto } from './desglose';

const contexto = (datos: Partial<Contexto> = {}): Contexto => ({
  seleccion: TODAS,
  areaId: '',
  puestoId: '',
  esSuperusuario: true,
  sucursalesDelAdmin: 0,
  por: 'empresa',
  ...datos,
});

describe('desglose: el nivel baja con lo elegido', () => {
  it('el superusuario en toda la plataforma compara empresas o marcas', () => {
    expect(nivelDe(contexto())).toBe('empresa');
    expect(nivelDe(contexto({ por: 'marca' }))).toBe('marca');
  });

  it('una empresa o una marca, por sucursal; una sucursal, por área; un área, por puesto; un puesto, sin desglose', () => {
    expect(nivelDe(contexto({ seleccion: { tipo: 'EMPRESA', id: 'e1', nombre: 'Grupo Bonn' } }))).toBe('sucursal');
    expect(nivelDe(contexto({ seleccion: { tipo: 'MARCA', id: 'm1', nombre: 'Volkswagen' } }))).toBe('sucursal');
    expect(nivelDe(contexto({ seleccion: { tipo: 'SUCURSAL', id: 's1', nombre: 'Centro' } }))).toBe('area');
    expect(nivelDe(contexto({ areaId: 'a1' }))).toBe('puesto');
    expect(nivelDe(contexto({ areaId: 'a1', puestoId: 'p1' }))).toBeNull();
  });

  it('el administrador empieza por sus sucursales, o por áreas si solo tiene una', () => {
    expect(nivelDe(contexto({ esSuperusuario: false, sucursalesDelAdmin: 3 }))).toBe('sucursal');
    expect(nivelDe(contexto({ esSuperusuario: false, sucursalesDelAdmin: 1 }))).toBe('area');
  });

  it('con un solo grupo se pasa al siguiente nivel', () => {
    expect(siguienteNivel('empresa')).toBe('sucursal');
    expect(siguienteNivel('sucursal')).toBe('area');
    expect(siguienteNivel('area')).toBe('puesto');
    expect(siguienteNivel('puesto')).toBeNull();
  });

  it('al bajar se elige el grupo tocado y los niveles de un solo grupo que se saltaron', () => {
    expect(cambiosAlBajar([{ nivel: 'empresa', id: 'e1', nombre: 'Grupo Bonn' }])).toEqual({ seleccion: { tipo: 'EMPRESA', id: 'e1', nombre: 'Grupo Bonn' } });
    //el puesto solo cambia el puesto: el area ya estaba elegida
    expect(cambiosAlBajar([{ nivel: 'puesto', id: 'p1', nombre: 'Vendedor' }])).toEqual({ filtros: { puestoId: 'p1' } });
    //empresa con una sola sucursal y esa sucursal con una sola area: se elige el puesto con su sucursal y su area
    expect(
      cambiosAlBajar([
        { nivel: 'empresa', id: 'e1', nombre: 'Grupo Bonn' },
        { nivel: 'sucursal', id: 's1', nombre: 'Centro' },
        { nivel: 'area', id: 'a1', nombre: 'Ventas' },
        { nivel: 'puesto', id: 'p1', nombre: 'Vendedor' },
      ]),
    ).toEqual({ seleccion: { tipo: 'SUCURSAL', id: 's1', nombre: 'Centro' }, filtros: { areaId: 'a1', puestoId: 'p1' } });
  });
});
