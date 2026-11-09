import { comparar, cifra, porcentaje } from './cifras';
import { hoy, periodoDeAtajo, textoMes, textoPeriodo } from './periodo';

describe('Periodo del dashboard', () => {
  const sinRango = { desde: '', hasta: '' };

  it.each([
    ['mes', { desde: '2026-11-01', hasta: '2026-11-09' }],
    ['mes-anterior', { desde: '2026-10-01', hasta: '2026-10-31' }],
    ['tres-meses', { desde: '2026-09-01', hasta: '2026-11-09' }],
    ['ano', { desde: '2026-01-01', hasta: '2026-11-09' }],
  ] as const)('"%s" se calcula a partir de hoy', (atajo, esperado) => {
    expect(periodoDeAtajo(atajo, '2026-11-09', sinRango)).toEqual(esperado);
  });

  it('en enero, el mes anterior es diciembre del año pasado y tres meses empiezan en noviembre', () => {
    expect(periodoDeAtajo('mes-anterior', '2027-01-15', sinRango)).toEqual({ desde: '2026-12-01', hasta: '2026-12-31' });
    expect(periodoDeAtajo('tres-meses', '2027-01-15', sinRango)).toEqual({ desde: '2026-11-01', hasta: '2027-01-15' });
  });

  it('un rango válido se respeta; uno incompleto o al revés vuelve al mes en curso', () => {
    expect(periodoDeAtajo('rango', '2026-11-09', { desde: '2026-03-05', hasta: '2026-04-10' })).toEqual({ desde: '2026-03-05', hasta: '2026-04-10' });
    expect(periodoDeAtajo('rango', '2026-11-09', { desde: '2026-03-05', hasta: '' })).toEqual({ desde: '2026-11-01', hasta: '2026-11-09' });
    expect(periodoDeAtajo('rango', '2026-11-09', { desde: '2026-05-01', hasta: '2026-04-01' })).toEqual({ desde: '2026-11-01', hasta: '2026-11-09' });
  });

  it('hoy usa la fecha local, no la de UTC', () => {
    expect(hoy(new Date(2026, 10, 9, 23, 30))).toBe('2026-11-09');
  });

  it('escribe los periodos y los meses de forma corta', () => {
    expect(textoPeriodo({ desde: '2026-11-01', hasta: '2026-11-09' })).toBe('1–9 nov 2026');
    expect(textoPeriodo({ desde: '2026-09-01', hasta: '2026-10-31' })).toBe('1 sep – 31 oct 2026');
    expect(textoPeriodo({ desde: '2025-12-01', hasta: '2026-01-09' })).toBe('1 dic 2025 – 9 ene 2026');
    expect(textoMes('2026-11')).toBe('nov 2026');
    expect(textoMes('2026-11', false)).toBe('nov');
  });
});

describe('Cifras del dashboard', () => {
  it('sin denominador el porcentaje es "—", nunca 0 % ni 100 %', () => {
    expect(porcentaje({ parte: 0, total: 0 })).toBeNull();
    expect(cifra(porcentaje({ parte: 0, total: 0 }), ' %')).toBe('—');
    expect(porcentaje({ parte: 1, total: 3 })).toBe(33.3);
    expect(cifra(1234.5, ' h')).toBe('1,234.5 h');
  });

  it('compara con signo, unidad y periodo; sin dato anterior no compara', () => {
    expect(comparar(37, 25, '', 'oct')).toEqual({ direccion: 'mejora', texto: '+12 vs. oct' });
    expect(comparar(80, 86.5, ' pts', 'oct')).toEqual({ direccion: 'empeora', texto: '−6.5 pts vs. oct' });
    expect(comparar(5, 5, '', 'oct')).toEqual({ direccion: 'igual', texto: 'Sin cambio vs. oct' });
    expect(comparar(50, null, ' pts', 'oct')).toBeNull();
  });
});
