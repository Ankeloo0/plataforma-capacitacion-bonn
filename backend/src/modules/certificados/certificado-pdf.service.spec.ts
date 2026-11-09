import { ConfigService } from '@nestjs/config';
import sharp from 'sharp';
import { extractText } from 'unpdf';
import { CertificadoPdfService, type DatosCertificadoPdf } from './certificado-pdf.service.js';

const datos: DatosCertificadoPdf = {
  folio: 'GB-2026-000123',
  emitidoEn: new Date('2026-09-30T18:00:00Z'),
  nombreEmpleado: 'Ana López Martínez',
  nombreEmpresa: 'Grupo Bonn',
  nombreSucursal: 'Volkswagen Bonn Oaxaca',
  nombreMarca: 'Volkswagen',
  tituloCurso: 'Atención al cliente',
  duracionHoras: 3.5,
  firmanteNombre: 'Laura Peña',
  firmanteCargo: 'Dirección de RH',
  logo: null,
  firma: null,
};

describe('CertificadoPdfService', () => {
  const servicio = new CertificadoPdfService({ get: (_: string, porDefecto: string) => porDefecto } as unknown as ConfigService);
  const leer = async (d: DatosCertificadoPdf) => {
    const { text, totalPages } = await extractText(new Uint8Array(await servicio.generar(d)), { mergePages: true });
    return { texto: text.replace(/\s+/g, ' '), paginas: totalPages };
  };

  it('lleva todos los datos, con acentos y en una hoja', async () => {
    const { texto, paginas } = await leer(datos);
    expect(paginas).toBe(1);
    for (const esperado of ['Grupo Bonn otorga', 'Ana López Martínez', 'Volkswagen Bonn Oaxaca · Volkswagen', 'Atención al cliente', '3.5 horas', '30 de septiembre de 2026', 'Laura Peña', 'Dirección de RH', 'GB-2026-000123']) {
      expect(texto).toContain(esperado);
    }
  });

  it('sin firmante omite el bloque de firma, aunque haya imagen', async () => {
    const firma = await sharp({ create: { width: 20, height: 10, channels: 4, background: '#000' } }).png().toBuffer();
    const { texto } = await leer({ ...datos, firmanteNombre: null, firmanteCargo: null, firma });
    expect(texto).not.toContain('Laura Peña');
  });

  it('un curso sin duración no menciona horas, y una hora va en singular', async () => {
    expect((await leer({ ...datos, duracionHoras: 0 })).texto).not.toContain('duración');
    expect((await leer({ ...datos, duracionHoras: 1 })).texto).toContain('1 hora');
  });

  it('con logotipo y firma, y con los textos más largos, sigue en una hoja', async () => {
    const png = await sharp({ create: { width: 1200, height: 800, channels: 4, background: '#225380' } }).png().toBuffer();
    const { paginas } = await leer({ ...datos, logo: png, firma: png, nombreEmpleado: 'Nombre '.repeat(28).trim(), tituloCurso: 'Curso '.repeat(25).trim(), nombreSucursal: 'S'.repeat(120), firmanteCargo: 'Cargo '.repeat(25).trim() });
    expect(paginas).toBe(1);
  });
});
