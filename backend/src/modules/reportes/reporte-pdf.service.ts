import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type pdfmake from 'pdfmake';
import type { Content, TableCell, TDocumentDefinitions } from 'pdfmake/interfaces.js';
import { configurarPdfmake } from '../../common/utils/pdfmake.js';
import { ZONA_HORARIA_PREDETERMINADA } from '../../config/zona-horaria.js';
import type { Celda, Columna, EncabezadoReporte, Reporte, SeccionDatos, SeccionReporte, SeccionTabla } from './dto/reporte.dto.js';

const MARGEN = 36;
const AZUL_MARCA = '#225380';
const GRIS_600 = '#4c535b';
const GRIS_900 = '#131c24';
const GRIS_LINEA = '#d5d9de';
const FONDO_TITULOS = '#eef1f4';

const numero = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 1 });

//fechas AAAA-MM-DD a DD/MM/AAAA; el mes de la tendencia (AAAA-MM) queda como llega
export function textoCelda(valor: Celda, tipo: Columna['tipo']): string {
  if (valor === null || valor === '') return '—';
  if (typeof valor === 'number') return tipo === 'porcentaje' ? `${numero.format(valor)} %` : numero.format(valor);
  if (tipo === 'fecha') return valor.split('-').reverse().join('/');
  return valor;
}

const alineacion = (tipo: Columna['tipo']) => (tipo === 'numero' || tipo === 'porcentaje' ? 'right' : 'left');

function lista(etiqueta: string, nombres: string[]): Content {
  return { text: [{ text: `${etiqueta}: `, color: GRIS_900 }, nombres.length ? nombres.join(', ') : 'Ninguna'], margin: [0, 1, 0, 1] };
}

function encabezado(titulo: string, e: EncabezadoReporte, zonaHoraria: string): Content[] {
  const generado = new Intl.DateTimeFormat('es-MX', { dateStyle: 'long', timeStyle: 'short', timeZone: zonaHoraria }).format(e.generadoEn);
  return [
    { text: 'PLATAFORMA DE CAPACITACIÓN', fontSize: 8, characterSpacing: 1, color: GRIS_600 },
    { text: titulo, font: 'Spectral', fontSize: 20, color: AZUL_MARCA, margin: [0, 2, 0, 8] },
    {
      fontSize: 8.5,
      stack: [
        { text: [{ text: 'Generado: ', color: GRIS_900 }, `${generado} por ${e.generadoPor}`], margin: [0, 1, 0, 1] },
        ...e.filtros.map(([etiqueta, valor]): Content => ({ text: [{ text: `${etiqueta}: `, color: GRIS_900 }, valor], margin: [0, 1, 0, 1] })),
        lista('Empresas', e.empresas),
        lista('Marcas', e.marcas),
        lista('Sucursales', e.sucursales),
      ],
    },
    { canvas: [{ type: 'line', x1: 0, y1: 0, x2: 770, y2: 0, lineWidth: 1.5, lineColor: AZUL_MARCA }], margin: [0, 8, 0, 4] },
  ];
}

function tituloSeccion(titulo: string | undefined): Content[] {
  return titulo ? [{ text: titulo, font: 'Spectral', fontSize: 12.5, color: GRIS_900, margin: [0, 12, 0, 6] }] : [];
}

function tabla(s: SeccionTabla): Content[] {
  if (!s.filas.length) return [...tituloSeccion(s.titulo), { text: s.vacio, color: GRIS_600, margin: [0, 6, 0, 0] }];
  const titulos: TableCell[] = s.columnas.map((c) => ({ text: c.titulo, color: GRIS_900, fillColor: FONDO_TITULOS, alignment: alineacion(c.tipo) }));
  const filas: TableCell[][] = s.filas.map((fila) =>
    fila.map((valor, i): TableCell => ({ text: textoCelda(valor, s.columnas[i].tipo), alignment: alineacion(s.columnas[i].tipo) })),
  );
  return [
    ...tituloSeccion(s.titulo),
    {
      fontSize: 8,
      table: {
        //la fila de titulos se repite en cada pagina
        headerRows: 1,
        dontBreakRows: true,
        widths: s.columnas.map((c) => (c.tipo === 'texto' || c.tipo === undefined ? '*' : 'auto')),
        body: [titulos, ...filas],
      },
      layout: {
        hLineWidth: (i) => (i === 0 ? 0 : 0.5),
        vLineWidth: () => 0,
        hLineColor: () => GRIS_LINEA,
        paddingTop: () => 3,
        paddingBottom: () => 3,
      },
    },
  ];
}

function datos(s: SeccionDatos): Content[] {
  return [
    ...tituloSeccion(s.titulo),
    {
      fontSize: 9,
      table: { widths: [190, '*'], body: s.datos.map(([etiqueta, valor]) => [{ text: etiqueta, color: GRIS_600 }, { text: valor, color: GRIS_900 }]) },
      layout: {
        hLineWidth: (i, nodo) => (i === 0 || i === nodo.table.body.length ? 0 : 0.5),
        vLineWidth: () => 0,
        hLineColor: () => GRIS_LINEA,
        paddingTop: () => 3,
        paddingBottom: () => 3,
      },
    },
  ];
}

const seccion = (s: SeccionReporte): Content[] => (s.tipo === 'tabla' ? tabla(s) : datos(s));

export function plantillaReporte(r: Reporte, zonaHoraria: string): TDocumentDefinitions {
  return {
    pageSize: 'A4',
    pageOrientation: 'landscape',
    pageMargins: [MARGEN, MARGEN, MARGEN, MARGEN + 8],
    info: { title: r.titulo },
    defaultStyle: { font: 'Figtree', fontSize: 9, color: GRIS_600 },
    footer: (pagina, paginas) => ({
      margin: [MARGEN, 14, MARGEN, 0],
      fontSize: 7.5,
      columns: [{ text: r.titulo }, { text: `Página ${pagina} de ${paginas}`, alignment: 'right' }],
    }),
    content: [...encabezado(r.titulo, r.encabezado, zonaHoraria), ...r.secciones.flatMap(seccion)],
  };
}

@Injectable()
export class ReportePdfService {
  private readonly zonaHoraria: string;
  private readonly pdfmake: typeof pdfmake;

  constructor(config: ConfigService) {
    this.zonaHoraria = config.get<string>('zonaHoraria', ZONA_HORARIA_PREDETERMINADA);
    this.pdfmake = configurarPdfmake();
  }

  generar(reporte: Reporte): Promise<Buffer> {
    return this.pdfmake.createPdf(plantillaReporte(reporte, this.zonaHoraria)).getBuffer();
  }
}
