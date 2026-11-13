import type { SucursalResumen } from '../../auth/types/auth.types';
import { TODAS } from '../stores/seleccion.store';
import { filtrarOpciones, nombreDeSeleccion, opcionesDe, pestanaDe, seleccionVigente } from './alcance';

const sucursal = (id: string, nombre: string, empresa: [string, string], marca: [string, string]): SucursalResumen => ({
  id,
  nombre,
  empresa: { id: empresa[0], nombre: empresa[1] },
  marca: { id: marca[0], nombre: marca[1] },
});

const sucursales = [
  sucursal('s1', 'VW Oaxaca', ['e1', 'Grupo Bonn'], ['m1', 'Volkswagen']),
  sucursal('s2', 'VW Huatulco', ['e1', 'Grupo Bonn'], ['m1', 'Volkswagen']),
  sucursal('s3', 'Seat Dorada', ['e2', 'Bonn Dorada'], ['m2', 'Seat']),
  sucursal('s4', 'VW Dorada', ['e2', 'Bonn Dorada'], ['m1', 'Volkswagen']),
];

describe('alcance: listas del modal', () => {
  it('cada empresa dice cuántas sucursales tiene, en orden alfabético', () => {
    expect(opcionesDe(sucursales, 'EMPRESA').map((o) => [o.nombre, o.detalle])).toEqual([
      ['Bonn Dorada', '2 sucursales'],
      ['Grupo Bonn', '2 sucursales'],
    ]);
  });

  it('una marca dice en cuántas empresas está solo si está en más de una', () => {
    expect(opcionesDe(sucursales, 'MARCA').map((o) => [o.nombre, o.detalle])).toEqual([
      ['Seat', '1 sucursal'],
      ['Volkswagen', '3 sucursales en 2 empresas'],
    ]);
  });

  it('las sucursales van por empresa y llevan su marca', () => {
    expect(opcionesDe(sucursales, 'SUCURSAL').map((o) => [o.grupo, o.nombre, o.detalle])).toEqual([
      ['Bonn Dorada', 'Seat Dorada', 'Seat'],
      ['Bonn Dorada', 'VW Dorada', 'Volkswagen'],
      ['Grupo Bonn', 'VW Huatulco', 'Volkswagen'],
      ['Grupo Bonn', 'VW Oaxaca', 'Volkswagen'],
    ]);
  });

  it('busca sin acentos ni mayúsculas, y una sucursal también por su empresa o su marca', () => {
    const opciones = opcionesDe(sucursales, 'SUCURSAL');
    expect(filtrarOpciones(opciones, 'oaxaca').map((o) => o.nombre)).toEqual(['VW Oaxaca']);
    expect(filtrarOpciones(opciones, 'grupo').map((o) => o.nombre)).toEqual(['VW Huatulco', 'VW Oaxaca']);
    expect(filtrarOpciones(opciones, 'SEÁT').map((o) => o.nombre)).toEqual(['Seat Dorada']);
    expect(filtrarOpciones(opciones, '  ')).toHaveLength(4);
  });

  it('abre en la pestaña de lo elegido; con todo, en empresas', () => {
    expect(pestanaDe(TODAS)).toBe('EMPRESA');
    expect(pestanaDe({ tipo: 'SUCURSAL', id: 's1', nombre: 'VW Oaxaca' })).toBe('SUCURSAL');
  });

  it('el boton dice lo elegido; sin nada, toda la plataforma o todas mis sucursales', () => {
    expect(nombreDeSeleccion({ tipo: 'EMPRESA', id: 'e1', nombre: 'Grupo Bonn' }, true)).toBe('Grupo Bonn');
    expect(nombreDeSeleccion(TODAS, true)).toBe('Toda la plataforma');
    expect(nombreDeSeleccion(TODAS, false)).toBe('Todas mis sucursales');
  });

  it('lo elegido deja de valer si ya no está entre sus opciones', () => {
    expect(seleccionVigente({ tipo: 'MARCA', id: 'm2', nombre: 'Seat' }, sucursales, true)).toBe(true);
    expect(seleccionVigente({ tipo: 'MARCA', id: 'm2', nombre: 'Seat' }, sucursales, false)).toBe(false);
    expect(seleccionVigente({ tipo: 'SUCURSAL', id: 'otra', nombre: 'X' }, sucursales, true)).toBe(false);
    expect(seleccionVigente(TODAS, [], false)).toBe(true);
  });
});
