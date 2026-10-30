import { estadoDeTemas, materialesBloqueados, porcentajeAvance } from './avance.js';

const conteo = (materiales: number, completados: number, evaluaciones = 0, aprobadas = 0) => ({
  materiales,
  completados,
  evaluaciones,
  aprobadas,
  temasCompletados: 0,
});

describe('porcentajeAvance', () => {
  it('suma materiales completados y evaluaciones aprobadas sobre el total', () => {
    expect(porcentajeAvance(conteo(4, 2))).toBe(50);
    expect(porcentajeAvance(conteo(3, 3, 1, 0))).toBe(75);
    expect(porcentajeAvance(conteo(3, 3, 1, 1))).toBe(100);
  });

  it('redondea hacia abajo: no muestra 100 % antes de terminar', () => {
    expect(porcentajeAvance(conteo(199, 198, 1, 0))).toBe(99);
    expect(porcentajeAvance(conteo(3, 1))).toBe(33);
  });

  it('un curso sin nada que completar va en 0', () => {
    expect(porcentajeAvance(conteo(0, 0))).toBe(0);
  });
});

describe('estadoDeTemas', () => {
  const temas = [
    { id: 't1', materiales: [{ id: 'm1' }, { id: 'm2' }] },
    { id: 't2', materiales: [{ id: 'm3' }] },
    { id: 't3', materiales: [{ id: 'm4' }] },
  ];

  it('sin avance, solo el primero está disponible', () => {
    expect([...estadoDeTemas(temas, new Set()).values()]).toEqual(['DISPONIBLE', 'BLOQUEADO', 'BLOQUEADO']);
  });

  it('completar un tema desbloquea el siguiente, no los demás', () => {
    expect([...estadoDeTemas(temas, new Set(['m1', 'm2'])).values()]).toEqual(['COMPLETADO', 'DISPONIBLE', 'BLOQUEADO']);
    expect([...estadoDeTemas(temas, new Set(['m1'])).values()]).toEqual(['DISPONIBLE', 'BLOQUEADO', 'BLOQUEADO']);
  });

  it('un tema ya completado sigue completado aunque a uno anterior le agreguen un material', () => {
    expect([...estadoDeTemas(temas, new Set(['m1', 'm3'])).values()]).toEqual(['DISPONIBLE', 'COMPLETADO', 'BLOQUEADO']);
  });

  it('un tema sin materiales visibles cuenta como completado', () => {
    const conVacio = [{ id: 't1', materiales: [] }, { id: 't2', materiales: [{ id: 'm1' }] }];
    expect([...estadoDeTemas(conVacio, new Set()).values()]).toEqual(['COMPLETADO', 'DISPONIBLE']);
  });
});

describe('materialesBloqueados', () => {
  const temas = [
    { id: 't1', materiales: [{ id: 'm1' }, { id: 'm2' }, { id: 'm3' }] },
    { id: 't2', materiales: [{ id: 'm4' }] },
  ];
  const bloqueados = (completados: string[]) => {
    const hechos = new Set(completados);
    return [...materialesBloqueados(temas, estadoDeTemas(temas, hechos), hechos)];
  };

  it('dentro del tema se abre uno tras otro; el tema bloqueado tiene todo bloqueado', () => {
    expect(bloqueados([])).toEqual(['m2', 'm3', 'm4']);
    expect(bloqueados(['m1'])).toEqual(['m3', 'm4']);
    expect(bloqueados(['m1', 'm2', 'm3'])).toEqual([]);
  });

  it('un material nuevo antes de otros ya completados queda abierto y los completados siguen abiertos', () => {
    expect(bloqueados(['m2', 'm3'])).toEqual(['m4']);
  });
});
