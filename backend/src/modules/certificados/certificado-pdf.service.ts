import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import path from 'node:path';
import pdfmake from 'pdfmake';
import type { Column, TDocumentDefinitions } from 'pdfmake/interfaces.js';
import { ZONA_HORARIA_PREDETERMINADA } from '../../config/zona-horaria.js';

export interface DatosCertificadoPdf {
  folio: string;
  emitidoEn: Date;
  nombreEmpleado: string;
  nombreEmpresa: string;
  nombreSucursal: string;
  nombreMarca: string;
  tituloCurso: string;
  duracionHoras: number;
  firmanteNombre: string | null;
  firmanteCargo: string | null;
  //png
  logo: Buffer | null;
  firma: Buffer | null;
}

const MM = 72 / 25.4;
const MARGEN = 20 * MM;
const ANCHO_PAGINA = 297 * MM;
const ALTO_PAGINA = 210 * MM;
const ANCHO_UTIL = ANCHO_PAGINA - 2 * MARGEN;

const AZUL_MARCA = '#225380';
const GRIS_600 = '#4c535b';
const GRIS_900 = '#131c24';
//el mismo degradado de la interfaz, con sus colores a la misma distancia
const DEGRADADO = ['#9f472a', '#c47844', '#c5925f', '#497398', '#6aa9d3', '#652b46'];

const FUENTES = path.resolve('assets/fonts');

const imagen = (contenido: Buffer) => `data:image/png;base64,${contenido.toString('base64')}`;

//un nombre o un curso largos se achican: el certificado siempre cabe en una hoja
function tamanoPorLargo(texto: string, tamanos: [largo: number, tamano: number][], minimo: number): number {
  return tamanos.find(([largo]) => texto.length <= largo)?.[1] ?? minimo;
}

function textoHoras(horas: number): string | null {
  if (horas <= 0) return null;
  return `con duración de ${horas} ${horas === 1 ? 'hora' : 'horas'}`;
}

function bloqueFirma(d: DatosCertificadoPdf): Column {
  if (!d.firmanteNombre) return { text: '' };
  return {
    width: 220,
    stack: [
      d.firma ? { image: imagen(d.firma), fit: [180, 48], alignment: 'center' } : { text: '', margin: [0, 48, 0, 0] },
      { canvas: [{ type: 'line', x1: 0, y1: 0, x2: 220, y2: 0, lineWidth: 0.75, lineColor: GRIS_600 }], margin: [0, 2, 0, 4] },
      { text: d.firmanteNombre, alignment: 'center', color: GRIS_900, fontSize: 11 },
      ...(d.firmanteCargo ? [{ text: d.firmanteCargo, alignment: 'center' as const, color: GRIS_600, fontSize: 10 }] : []),
    ],
  };
}

//una sola plantilla para todas las empresas: solo cambian los datos
export function plantillaCertificado(d: DatosCertificadoPdf, zonaHoraria: string): TDocumentDefinitions {
  const horas = textoHoras(d.duracionHoras);
  const fecha = new Intl.DateTimeFormat('es-MX', { dateStyle: 'long', timeZone: zonaHoraria }).format(d.emitidoEn);
  return {
    pageSize: 'A4',
    pageOrientation: 'landscape',
    pageMargins: [MARGEN, MARGEN, MARGEN, MARGEN + 30],
    info: { title: `Certificado ${d.folio}` },
    defaultStyle: { font: 'Figtree', fontSize: 12, color: GRIS_600 },
    //pie y trazo en un lugar fijo: no los mueve el largo de los textos
    background: () => ({
      canvas: [{ type: 'rect', x: MARGEN, y: ALTO_PAGINA - MARGEN, w: ANCHO_UTIL, h: 3, linearGradient: DEGRADADO }],
    }),
    footer: () => ({ text: `Folio ${d.folio}`, fontSize: 9, margin: [MARGEN, 12, MARGEN, 0] }),
    content: [
      d.logo
        ? { image: imagen(d.logo), fit: [190, 64], alignment: 'center', margin: [0, 0, 0, 14] }
        : { text: d.nombreEmpresa, font: 'Spectral', fontSize: 24, color: GRIS_900, alignment: 'center', margin: [0, 16, 0, 14] },
      { text: `${d.nombreEmpresa} otorga el presente certificado a`, alignment: 'center', margin: [0, 0, 0, 8] },
      { text: d.nombreEmpleado, font: 'Spectral', fontSize: tamanoPorLargo(d.nombreEmpleado, [[42, 38], [80, 26]], 18), color: AZUL_MARCA, alignment: 'center' },
      { text: `${d.nombreSucursal} · ${d.nombreMarca}`, alignment: 'center', margin: [0, 2, 0, 16] },
      { text: 'por haber acreditado satisfactoriamente el curso', alignment: 'center', margin: [0, 0, 0, 4] },
      { text: d.tituloCurso, font: 'Spectral', fontSize: tamanoPorLargo(d.tituloCurso, [[70, 22], [110, 16]], 14), color: GRIS_900, alignment: 'center' },
      ...(horas ? [{ text: horas, alignment: 'center' as const, margin: [0, 4, 0, 0] as [number, number, number, number] }] : []),
      {
        margin: [0, 16, 0, 0],
        unbreakable: true,
        columns: [{ width: '*', text: fecha, margin: [0, 62, 0, 0] }, bloqueFirma(d)],
      },
    ],
  };
}

@Injectable()
export class CertificadoPdfService {
  private readonly zonaHoraria: string;

  constructor(config: ConfigService) {
    this.zonaHoraria = config.get<string>('zonaHoraria', ZONA_HORARIA_PREDETERMINADA);
    //las imagenes van en la plantilla: nada de lo que lleva un certificado puede pedir una url o un archivo
    pdfmake.setUrlAccessPolicy(() => false);
    pdfmake.setLocalAccessPolicy((ruta) => path.resolve(ruta).startsWith(FUENTES));
    pdfmake.setFonts({
      Figtree: { normal: path.join(FUENTES, 'Figtree-Regular.ttf') },
      Spectral: { normal: path.join(FUENTES, 'Spectral-Medium.ttf') },
    });
  }

  //se genera en memoria y no se guarda
  generar(datos: DatosCertificadoPdf): Promise<Buffer> {
    return pdfmake.createPdf(plantillaCertificado(datos, this.zonaHoraria)).getBuffer();
  }
}
