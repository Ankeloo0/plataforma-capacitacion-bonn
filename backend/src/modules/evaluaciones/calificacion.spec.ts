import { barajar, calificar, esCorrecta, ordenarOpciones } from './calificacion.js';

describe('esCorrecta (todo o nada)', () => {
  it('exige exactamente las correctas, en cualquier orden', () => {
    expect(esCorrecta(['a', 'b'], ['b', 'a'])).toBe(true);
  });

  it('una de menos o una de más la vuelve incorrecta', () => {
    expect(esCorrecta(['a', 'b'], ['a'])).toBe(false);
    expect(esCorrecta(['a', 'b'], ['a', 'b', 'c'])).toBe(false);
  });

  it('otra opción, o sin responder, es incorrecta', () => {
    expect(esCorrecta(['a'], ['b'])).toBe(false);
    expect(esCorrecta(['a'], [])).toBe(false);
  });
});

describe('calificar', () => {
  const buena = { correctas: ['a'], marcadas: ['a'] };
  const mala = { correctas: ['a'], marcadas: ['b'] };
  const sinResponder = { correctas: ['a'], marcadas: [] };

  it('es la proporción de correctas, de 0 a 100', () => {
    expect(calificar([buena, buena])).toBe(100);
    expect(calificar([buena, mala, sinResponder, mala])).toBe(25);
    expect(calificar([mala, sinResponder])).toBe(0);
  });

  it('redondea a 2 decimales', () => {
    expect(calificar([buena, mala, mala])).toBe(33.33);
    expect(calificar([buena, buena, mala])).toBe(66.67);
  });

  it('un intento sin preguntas vale 0', () => {
    expect(calificar([])).toBe(0);
  });
});

describe('barajar', () => {
  it('conserva los elementos y no cambia la lista original', () => {
    const lista = [1, 2, 3, 4, 5];
    const barajada = barajar(lista);
    expect([...barajada].sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5]);
    expect(lista).toEqual([1, 2, 3, 4, 5]);
  });
});

describe('ordenarOpciones', () => {
  const opciones = ['o1', 'o2', 'o3', 'o4', 'o5', 'o6', 'o7', 'o8'].map((id) => ({ id }));
  const ids = (lista: { id: string }[]) => lista.map((o) => o.id);

  it('da el mismo orden al recargar, aunque lleguen en otro orden', () => {
    expect(ids(ordenarOpciones(opciones, 'intento-1'))).toEqual(ids(ordenarOpciones([...opciones].reverse(), 'intento-1')));
  });

  it('cambia de un intento a otro', () => {
    expect(ids(ordenarOpciones(opciones, 'intento-1'))).not.toEqual(ids(ordenarOpciones(opciones, 'intento-2')));
  });
});
