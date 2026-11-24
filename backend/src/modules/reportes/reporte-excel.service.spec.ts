import { ConfigService } from '@nestjs/config';
import ExcelJS from 'exceljs';
import type { Reporte, SeccionReporte } from './dto/reporte.dto.js';
import { ReporteExcelService, valorCelda } from './reporte-excel.service.js';

const config = { get: (_: string, porDefecto: string) => porDefecto } as unknown as ConfigService;

function reporte(secciones: SeccionReporte[], titulo = 'Certificados emitidos'): Reporte {
  return {
    titulo,
    nombreArchivo: 'reporte',
    encabezado: {
      generadoEn: new Date('2026-11-24T18:00:00Z'),
      generadoPor: 'Laura Peña',
      filtros: [['Periodo', '01/11/2026 al 30/11/2026']],
      empresas: ['Grupo Bonn'],
      marcas: ['Volkswagen'],
      sucursales: ['Bonn Oaxaca'],
    },
    secciones,
  };
}

const certificados: SeccionReporte = {
  tipo: 'tabla',
  columnas: [{ titulo: 'Núm.' }, { titulo: 'Fecha', tipo: 'fecha' }, { titulo: 'Horas', tipo: 'numero' }, { titulo: 'Aprobación', tipo: 'porcentaje' }],
  filas: [
    ['00123', '2026-11-03', 2.5, 87.5],
    ['00124', '2026-11-04', null, null],
  ],
  vacio: 'Sin certificados.',
};

describe('ReporteExcelService', () => {
  const servicio = new ReporteExcelService(config);
  const leer = async (r: Reporte) => {
    const libro = new ExcelJS.Workbook();
    //los tipos de exceljs son anteriores al Buffer actual de node
    await libro.xlsx.load((await servicio.generar(r)) as unknown as ExcelJS.Buffer);
    return libro;
  };
  const textos = (hoja: ExcelJS.Worksheet) => hoja.getSheetValues().flat().filter((v) => typeof v === 'string');

  it('una tabla va en una hoja con el encabezado, la fila de títulos fija y filtros', async () => {
    const libro = await leer(reporte([{ tipo: 'datos', titulo: 'Resumen', datos: [['Certificados', '2']] }, certificados]));
    expect(libro.worksheets.map((h) => h.name)).toEqual(['Certificados emitidos']);
    const hoja = libro.worksheets[0];
    expect(textos(hoja)).toEqual(
      expect.arrayContaining(['Certificados emitidos', 'Generado', 'Periodo', '01/11/2026 al 30/11/2026', 'Empresas', 'Grupo Bonn', 'Sucursales', 'Bonn Oaxaca', 'Resumen']),
    );
    expect(textos(hoja).find((t) => t.includes('Laura Peña'))).toContain('24 de noviembre de 2026');
    const filaTitulos = hoja.views[0] as { state: string; ySplit: number };
    expect(filaTitulos.state).toBe('frozen');
    expect(hoja.getRow(filaTitulos.ySplit).getCell(1).value).toBe('Núm.');
    expect(hoja.autoFilter).toBeTruthy();
  });

  it('el número de empleado sigue siendo texto; fechas, números y porcentajes van como tales', async () => {
    const hoja = (await leer(reporte([certificados]))).worksheets[0];
    const fila = hoja.getRow((hoja.views[0] as { ySplit: number }).ySplit + 1);
    expect(fila.getCell(1).value).toBe('00123');
    expect(fila.getCell(2).value).toEqual(new Date('2026-11-03T00:00:00Z'));
    expect(fila.getCell(2).numFmt).toBe('dd/mm/yyyy');
    expect(fila.getCell(3).value).toBe(2.5);
    expect(fila.getCell(4).value).toBe(0.875);
    expect(fila.getCell(4).numFmt).toBe('0.0%');
  });

  it('con varias tablas, una hoja por sección con nombres válidos y sin repetir', async () => {
    const tabla = (titulo: string): SeccionReporte => ({ ...certificados, titulo } as SeccionReporte);
    const libro = await leer(
      reporte([
        { tipo: 'datos', titulo: 'Indicadores', datos: [['Empleados activos', '3']] },
        tabla('Cursos con abandono (en proceso, sin actividad en 30 días)'),
        tabla('Cursos con abandono (en proceso, sin actividad en 30 días)'),
        tabla('Avance: 1/2'),
      ]),
    );
    const nombres = libro.worksheets.map((h) => h.name);
    expect(nombres).toEqual(['Indicadores', 'Cursos con abandono (en proceso', 'Cursos con abandono (en pro (2)', 'Avance  1 2']);
    expect(nombres.every((n) => n.length <= 31)).toBe(true);
  });

  it('una tabla vacía muestra su mensaje', async () => {
    const hoja = (await leer(reporte([{ ...certificados, filas: [] } as SeccionReporte]))).worksheets[0];
    expect(textos(hoja)).toContain('Sin certificados.');
  });

  it('convierte cada tipo de celda', () => {
    expect(valorCelda(null, 'numero')).toBeNull();
    expect(valorCelda(50, 'porcentaje')).toBe(0.5);
    expect(valorCelda('2026-11', undefined)).toBe('2026-11');
  });
});
