import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import ExcelJS from 'exceljs';
import { ZONA_HORARIA_PREDETERMINADA } from '../../config/zona-horaria.js';
import type { Celda, Columna, EncabezadoReporte, Reporte, SeccionDatos, SeccionReporte, SeccionTabla } from './dto/reporte.dto.js';

const AZUL_MARCA = 'FF225380';
const GRIS_600 = 'FF4C535B';
const FONDO_TITULOS = 'FFEEF1F4';
const ANCHO_MAXIMO = 60;
//excel no acepta mas de 31 caracteres ni estos en el nombre de una hoja (el apostrofo, al inicio o al final)
const LARGO_NOMBRE_HOJA = 31;
const PROHIBIDOS_EN_HOJA = /[[\]:*?/\\']/g;

//corta en el ultimo espacio para no dejar una palabra a medias
function recortar(texto: string, largo: number): string {
  if (texto.length <= largo) return texto;
  const corte = texto.slice(0, largo);
  if (!/[\p{L}\p{N}]/u.test(texto[largo])) return corte.trimEnd();
  const espacio = corte.lastIndexOf(' ');
  return (espacio > 0 ? corte.slice(0, espacio) : corte).trimEnd();
}

//numeros y fechas como tales: se pueden sumar, ordenar y filtrar sin arreglarlos
export function valorCelda(valor: Celda, tipo: Columna['tipo']): ExcelJS.CellValue {
  if (valor === null || valor === '') return null;
  if (tipo === 'porcentaje' && typeof valor === 'number') return valor / 100;
  if (tipo === 'fecha' && typeof valor === 'string') return new Date(`${valor}T00:00:00Z`);
  return valor;
}

const FORMATOS: Partial<Record<NonNullable<Columna['tipo']>, string>> = {
  porcentaje: '0.0%',
  fecha: 'dd/mm/yyyy',
};

function nombreDeHoja(titulo: string, usados: Set<string>): string {
  const base = recortar(titulo.replace(PROHIBIDOS_EN_HOJA, ' ').trim(), LARGO_NOMBRE_HOJA) || 'Reporte';
  let nombre = base;
  for (let i = 2; usados.has(nombre.toLowerCase()); i++) {
    const sufijo = ` (${i})`;
    nombre = recortar(base, LARGO_NOMBRE_HOJA - sufijo.length) + sufijo;
  }
  usados.add(nombre.toLowerCase());
  return nombre;
}

//encabezado de cada hoja: si se imprime o se copia una sola, conserva de donde salio
function escribirEncabezado(hoja: ExcelJS.Worksheet, titulo: string, e: EncabezadoReporte, zonaHoraria: string): void {
  const generado = new Intl.DateTimeFormat('es-MX', { dateStyle: 'long', timeStyle: 'short', timeZone: zonaHoraria }).format(e.generadoEn);
  hoja.addRow([titulo]).font = { size: 14, bold: true, color: { argb: AZUL_MARCA } };
  const filas: [string, string][] = [
    ['Generado', `${generado} por ${e.generadoPor}`],
    ...e.filtros,
    ['Empresas', e.empresas.join(', ') || 'Ninguna'],
    ['Marcas', e.marcas.join(', ') || 'Ninguna'],
    ['Sucursales', e.sucursales.join(', ') || 'Ninguna'],
  ];
  for (const [etiqueta, valor] of filas) {
    const fila = hoja.addRow([etiqueta, valor]);
    fila.getCell(1).font = { bold: true, color: { argb: GRIS_600 } };
  }
  hoja.addRow([]);
}

function escribirTitulo(hoja: ExcelJS.Worksheet, titulo: string | undefined): void {
  if (!titulo) return;
  hoja.addRow([titulo]).font = { size: 12, bold: true };
}

function escribirDatos(hoja: ExcelJS.Worksheet, s: SeccionDatos): void {
  escribirTitulo(hoja, s.titulo);
  for (const [etiqueta, valor] of s.datos) {
    hoja.addRow([etiqueta, valor]).getCell(1).font = { color: { argb: GRIS_600 } };
  }
  hoja.addRow([]);
}

//filtros en la fila de titulos cuando la tabla es lo unico de la hoja. sin fijarla: arriba esta el encabezado y quedaria fijo con ella
function escribirTabla(hoja: ExcelJS.Worksheet, s: SeccionTabla, filtrar: boolean): void {
  escribirTitulo(hoja, s.titulo);
  if (!s.filas.length) {
    hoja.addRow([s.vacio]).font = { italic: true, color: { argb: GRIS_600 } };
    hoja.addRow([]);
    return;
  }
  const titulos = hoja.addRow(s.columnas.map((c) => c.titulo));
  titulos.eachCell((celda) => {
    celda.font = { bold: true };
    celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: FONDO_TITULOS } };
  });
  for (const fila of s.filas) {
    const agregada = hoja.addRow(fila.map((valor, i) => valorCelda(valor, s.columnas[i].tipo)));
    s.columnas.forEach((c, i) => {
      const formato = c.tipo && FORMATOS[c.tipo];
      if (formato) agregada.getCell(i + 1).numFmt = formato;
    });
  }
  if (filtrar) {
    hoja.autoFilter = { from: { row: titulos.number, column: 1 }, to: { row: titulos.number + s.filas.length, column: s.columnas.length } };
  }
  hoja.addRow([]);
}

//ancho de cada columna por su texto mas largo, sin contar el encabezado (sus textos largos se desbordan a la derecha)
function ajustarAnchos(hoja: ExcelJS.Worksheet, desdeFila: number): void {
  hoja.columns.forEach((columna) => {
    let ancho = 10;
    columna.eachCell?.({ includeEmpty: false }, (celda) => {
      if (Number(celda.row) < desdeFila) return;
      //aqui solo hay texto, numeros y fechas
      const valor = celda.value;
      const largo = valor instanceof Date ? 10 : typeof valor === 'string' || typeof valor === 'number' ? String(valor).length : 0;
      ancho = Math.max(ancho, largo + 2);
    });
    columna.width = Math.min(ancho, ANCHO_MAXIMO);
  });
}

function escribirSecciones(hoja: ExcelJS.Worksheet, secciones: SeccionReporte[]): void {
  const inicio = hoja.rowCount + 1;
  const tablas = secciones.filter((s) => s.tipo === 'tabla').length;
  for (const s of secciones) {
    if (s.tipo === 'tabla') escribirTabla(hoja, s, tablas === 1);
    else escribirDatos(hoja, s);
  }
  ajustarAnchos(hoja, inicio);
}

//con una sola tabla, todo va en una hoja; con varias (ejecutivo e historial), una hoja por seccion
function libroReporte(r: Reporte, zonaHoraria: string): ExcelJS.Workbook {
  const libro = new ExcelJS.Workbook();
  libro.creator = r.encabezado.generadoPor;
  libro.created = r.encabezado.generadoEn;
  const usados = new Set<string>();
  const tablas = r.secciones.filter((s) => s.tipo === 'tabla').length;
  const grupos: { nombre: string; secciones: SeccionReporte[] }[] =
    tablas > 1 ? r.secciones.map((s) => ({ nombre: s.titulo ?? r.titulo, secciones: [s] })) : [{ nombre: r.titulo, secciones: r.secciones }];
  for (const grupo of grupos) {
    const hoja = libro.addWorksheet(nombreDeHoja(grupo.nombre, usados));
    escribirEncabezado(hoja, r.titulo, r.encabezado, zonaHoraria);
    escribirSecciones(hoja, grupo.secciones);
  }
  return libro;
}

@Injectable()
export class ReporteExcelService {
  private readonly zonaHoraria: string;

  constructor(config: ConfigService) {
    this.zonaHoraria = config.get<string>('zonaHoraria', ZONA_HORARIA_PREDETERMINADA);
  }

  async generar(reporte: Reporte): Promise<Buffer> {
    return Buffer.from(await libroReporte(reporte, this.zonaHoraria).xlsx.writeBuffer());
  }
}
