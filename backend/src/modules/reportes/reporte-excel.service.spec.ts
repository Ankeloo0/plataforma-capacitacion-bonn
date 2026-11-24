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
  //leido del archivo, el filtro llega como texto: A12:G14
  const filaTitulos = (hoja: ExcelJS.Worksheet) => Number(/\d+/.exec(hoja.autoFilter as string)?.[0]);
  const textos = (hoja: ExcelJS.Worksheet) => hoja.getSheetValues().flat().filter((v) => typeof v === 'string');

  it('una tabla va en una hoja con el encabezado y filtros en la fila de títulos, sin fijarla', async () => {
    const libro = await leer(reporte([{ tipo: 'datos', titulo: 'Resumen', datos: [['Certificados', '2']] }, certificados]));
    expect(libro.worksheets.map((h) => h.name)).toEqual(['Certificados emitidos']);
    const hoja = libro.worksheets[0];
    expect(textos(hoja)).toEqual(
      expect.arrayContaining(['Certificados emitidos', 'Generado', 'Periodo', '01/11/2026 al 30/11/2026', 'Empresas', 'Grupo Bonn', 'Sucursales', 'Bonn Oaxaca', 'Resumen']),
    );
    expect(textos(hoja).find((t) => t.includes('Laura Peña'))).toContain('24 de noviembre de 2026');
    expect(hoja.views ?? []).toEqual([]);
    expect(hoja.getRow(filaTitulos(hoja)).getCell(1).value).toBe('Núm.');
  });

  it('el número de empleado sigue siendo texto; fechas, números y porcentajes van como tales', async () => {
    const hoja = (await leer(reporte([certificados]))).worksheets[0];
    const fila = hoja.getRow(filaTitulos(hoja) + 1);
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
        tabla("'Cursos' de Juan"),
      ]),
    );
    const nombres = libro.worksheets.map((h) => h.name);
    expect(nombres).toEqual(['Indicadores', 'Cursos con abandono (en proceso', 'Cursos con abandono (en (2)', 'Avance  1 2', 'Cursos  de Juan']);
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
