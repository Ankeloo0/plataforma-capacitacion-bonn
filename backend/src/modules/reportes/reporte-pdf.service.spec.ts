import { ConfigService } from '@nestjs/config';
import { extractText } from 'unpdf';
import type { Reporte } from './dto/reporte.dto.js';
import { ReportePdfService, textoCelda } from './reporte-pdf.service.js';

const config = { get: (_: string, porDefecto: string) => porDefecto } as unknown as ConfigService;

function reporte(filas: number): Reporte {
  return {
    titulo: 'Certificados emitidos',
    nombreArchivo: 'reporte-certificados-2026-11-24',
    encabezado: {
      generadoEn: new Date('2026-11-24T18:00:00Z'),
      generadoPor: 'Laura Peña',
      filtros: [['Periodo', '01/11/2026 al 30/11/2026']],
      empresas: ['Grupo Bonn'],
      marcas: ['Volkswagen'],
      sucursales: ['Bonn Oaxaca', 'Bonn Plaza'],
    },
    secciones: [
      { tipo: 'datos', titulo: 'Resumen', datos: [['Certificados', String(filas)]] },
      {
        tipo: 'tabla',
        columnas: [{ titulo: 'Folio' }, { titulo: 'Empleado' }, { titulo: 'Fecha', tipo: 'fecha' }, { titulo: 'Horas', tipo: 'numero' }],
        filas: Array.from({ length: filas }, (_, i) => [`GB-${i}`, 'Ana López Martínez', '2026-11-03', 2.5]),
        vacio: 'No hay certificados emitidos en el periodo.',
      },
    ],
  };
}

describe('ReportePdfService', () => {
  const servicio = new ReportePdfService(config);
  const leer = async (r: Reporte) => {
    const { text, totalPages } = await extractText(new Uint8Array(await servicio.generar(r)), { mergePages: true });
    return { texto: text.replace(/\s+/g, ' '), paginas: totalPages };
  };

  it('el encabezado lleva fecha y hora, quién lo generó, filtros y lo incluido', async () => {
    const { texto } = await leer(reporte(1));
    expect(texto).toContain('Certificados emitidos');
    expect(texto).toContain('24 de noviembre de 2026');
    expect(texto).toContain('por Laura Peña');
    expect(texto).toContain('Periodo: 01/11/2026 al 30/11/2026');
    expect(texto).toContain('Empresas: Grupo Bonn');
    expect(texto).toContain('Marcas: Volkswagen');
    expect(texto).toContain('Sucursales: Bonn Oaxaca, Bonn Plaza');
    expect(texto).toContain('03/11/2026');
    expect(texto).toContain('Página 1 de 1');
  });

  it('una tabla larga sigue en varias páginas y una vacía muestra su mensaje', async () => {
    expect((await leer(reporte(120))).paginas).toBeGreaterThan(1);
    expect((await leer(reporte(0))).texto).toContain('No hay certificados emitidos en el periodo.');
  });

  it('da formato a cada tipo de celda', () => {
    expect(textoCelda(null, 'numero')).toBe('—');
    expect(textoCelda(1234.56, 'numero')).toBe('1,234.6');
    expect(textoCelda(33.3, 'porcentaje')).toBe('33.3 %');
    expect(textoCelda('2026-11-03', 'fecha')).toBe('03/11/2026');
    expect(textoCelda('2026-11', undefined)).toBe('2026-11');
  });
});
