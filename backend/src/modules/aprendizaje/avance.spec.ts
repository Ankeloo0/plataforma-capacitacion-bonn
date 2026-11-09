import { estadoDeEvaluacion, estadoDeTemas, evaluacionHabilitada, intentosRestantes, materialesBloqueados, porcentajeAvance } from './avance.js';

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

describe('estadoDeTemas con evaluaciones pendientes', () => {
  const temas = [
    { id: 't1', materiales: [{ id: 'm1' }] },
    { id: 't2', materiales: [{ id: 'm2' }] },
  ];

  it('con sus materiales completos, un tema con evaluacion pendiente sigue disponible y bloquea el siguiente', () => {
    const estados = estadoDeTemas(temas, new Set(['m1']), new Set(['t1']));
    expect(estados.get('t1')).toBe('DISPONIBLE');
    expect(estados.get('t2')).toBe('BLOQUEADO');
  });

  it('sin evaluacion pendiente, se completa con sus materiales', () => {
    const estados = estadoDeTemas(temas, new Set(['m1']));
    expect(estados.get('t1')).toBe('COMPLETADO');
    expect(estados.get('t2')).toBe('DISPONIBLE');
  });
});

describe('intentosRestantes', () => {
  it('sin maximo son ilimitados', () => {
    expect(intentosRestantes({ maxIntentos: null, adicionales: 0, usados: 9 })).toBeNull();
  });

  it('suma los adicionales y no queda en negativo si bajan el maximo', () => {
    expect(intentosRestantes({ maxIntentos: 2, adicionales: 1, usados: 2 })).toBe(1);
    expect(intentosRestantes({ maxIntentos: 1, adicionales: 0, usados: 3 })).toBe(0);
  });
});

describe('evaluacionHabilitada', () => {
  const temas = [
    { id: 't1', materiales: [{ id: 'm1' }] },
    { id: 't2', materiales: [{ id: 'm2' }] },
  ];

  it('la de un tema, al completar sus materiales y si el tema no esta bloqueado', () => {
    const estados = new Map([['t1', 'DISPONIBLE'], ['t2', 'BLOQUEADO']] as const);
    expect(evaluacionHabilitada('t1', temas, estados, new Set())).toBe(false);
    expect(evaluacionHabilitada('t1', temas, estados, new Set(['m1']))).toBe(true);
    expect(evaluacionHabilitada('t2', temas, estados, new Set(['m2']))).toBe(false);
  });

  it('la final, al completar todos los temas', () => {
    expect(evaluacionHabilitada(null, temas, new Map([['t1', 'COMPLETADO'], ['t2', 'DISPONIBLE']] as const), new Set(['m1', 'm2']))).toBe(false);
    expect(evaluacionHabilitada(null, temas, new Map([['t1', 'COMPLETADO'], ['t2', 'COMPLETADO']] as const), new Set(['m1', 'm2']))).toBe(true);
  });
});

describe('estadoDeEvaluacion', () => {
  const base = { id: 'e1', temaId: null, titulo: 'x', tiempoLimiteMinutos: null, maxIntentos: 1, preguntas: 1, usados: 0, adicionales: 0, aprobada: false, intentoAbiertoId: null, ultimaCalificacion: null };

  it('aprobada manda sobre todo lo demas', () => {
    expect(estadoDeEvaluacion({ ...base, aprobada: true, usados: 1 }, false)).toBe('APROBADA');
  });

  it('un intento abierto se puede terminar aunque ya no este habilitada', () => {
    expect(estadoDeEvaluacion({ ...base, intentoAbiertoId: 'i1', usados: 1 }, false)).toBe('EN_CURSO');
  });

  it('bloqueada, agotada o disponible', () => {
    expect(estadoDeEvaluacion(base, false)).toBe('BLOQUEADA');
    expect(estadoDeEvaluacion({ ...base, usados: 1 }, true)).toBe('AGOTADA');
    expect(estadoDeEvaluacion(base, true)).toBe('DISPONIBLE');
  });
});
