import { diasEntre, hoyEn, mesEnCurso, periodoAnterior } from './periodo.js';

describe('Periodo del dashboard', () => {
  it('el mes en curso va del día 1 a hoy', () => {
    expect(mesEnCurso('2026-11-09')).toEqual({ desde: '2026-11-01', hasta: '2026-11-09' });
  });

  it('hoy se toma en la zona de la plataforma, no en UTC', () => {
    //5 de noviembre a las 02:00 UTC todavia es 4 de noviembre en la Ciudad de Mexico
    expect(hoyEn('America/Mexico_City', new Date('2026-11-05T02:00:00Z'))).toBe('2026-11-04');
  });

  it.each([
    ['parte del mes en curso, contra los mismos días del mes anterior', '2026-11-01', '2026-11-09', '2026-10-01', '2026-10-09'],
    ['un mes completo, contra el mes anterior completo', '2026-10-01', '2026-10-31', '2026-09-01', '2026-09-30'],
    ['un mes de 31 días con el anterior de 28', '2027-03-01', '2027-03-31', '2027-02-01', '2027-02-28'],
    ['un 31 sin mes anterior de 31 días queda en el último día', '2026-12-01', '2026-12-31', '2026-11-01', '2026-11-30'],
    ['tres meses, contra los tres anteriores', '2026-08-01', '2026-10-31', '2026-05-01', '2026-07-31'],
    ['el año en curso, contra el mismo tramo del año anterior', '2026-01-01', '2026-11-09', '2025-01-01', '2025-11-09'],
    ['enero completo, contra diciembre', '2026-01-01', '2026-01-31', '2025-12-01', '2025-12-31'],
    ['el primer trimestre, contra el último del año anterior', '2026-01-01', '2026-03-31', '2025-10-01', '2025-12-31'],
    ['un rango que no empieza el 1, contra los mismos días justo antes', '2026-10-10', '2026-10-19', '2026-09-30', '2026-10-09'],
  ])('compara %s', (_caso, desde, hasta, anteriorDesde, anteriorHasta) => {
    expect(periodoAnterior({ desde, hasta })).toEqual({ desde: anteriorDesde, hasta: anteriorHasta });
  });

  it('cuenta los días incluyendo ambos extremos, aunque cambie el horario', () => {
    expect(diasEntre({ desde: '2026-03-01', hasta: '2026-03-31' })).toBe(31);
    expect(diasEntre({ desde: '2026-11-09', hasta: '2026-11-09' })).toBe(1);
  });
});
