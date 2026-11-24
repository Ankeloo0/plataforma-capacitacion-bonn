import ExcelJS from 'exceljs';
import request from 'supertest';
import { PERMISOS } from '../src/common/constants/permisos.js';
import { ROLES } from '../src/common/constants/roles.js';
import type { UsuarioSesion } from '../src/common/interfaces/usuario-sesion.interface.js';
import type { ReporteQueryDto, SeccionDatos, SeccionTabla, TipoReporte } from '../src/modules/reportes/dto/reporte.dto.js';
import { ReportesService } from '../src/modules/reportes/reportes.service.js';
import { crearAppE2e, type AppE2e } from './e2e/app.js';
import { limpiarBase } from './e2e/base-de-datos.js';
import {
  crearAdministrador,
  crearArea,
  crearContenidoMinimo,
  crearCurso,
  crearDosSucursales,
  crearEmpleado,
  crearPuesto,
  obtenerSuperusuario,
  type EmpleadoCreado,
} from './e2e/fabricas.js';
import { iniciarSesion } from './e2e/sesion.js';

describe('Reportes en PDF y Excel', () => {
  let e2e: AppE2e;
  let superCookie: string;
  let superusuario: UsuarioSesion;
  const http = () => request(e2e.app.getHttpServer());
  const ds = () => e2e.dataSource;
  const servicio = () => e2e.app.get(ReportesService);

  beforeAll(async () => {
    e2e = await crearAppE2e();
  });

  beforeEach(async () => {
    await limpiarBase(ds());
    const su = await obtenerSuperusuario(ds());
    superCookie = await iniciarSesion(e2e.app, su);
    superusuario = sesion(su.id, ROLES.SUPERUSUARIO, { sinLimite: true, sucursalIds: [] });
  });

  afterAll(async () => {
    await limpiarBase(ds());
    await e2e.app.close();
  });

  function sesion(id: string, rol: UsuarioSesion['rol'], alcance: UsuarioSesion['alcance']): UsuarioSesion {
    return { id, rol, alcance, permisos: [], debeCambiarPassword: false, sucursalId: null };
  }

  const descargar = (tipo: string, cookie: string, query: Record<string, string> = {}) =>
    http()
      .get(`/api/v1/reportes/${tipo}`)
      .query({ formato: 'pdf', ...query })
      .set('Cookie', cookie)
      .buffer(true)
      .parse((res, fin) => {
        const partes: Buffer[] = [];
        res.on('data', (parte: Buffer) => partes.push(parte));
        res.on('end', () => fin(null, Buffer.concat(partes)));
      });

  const datos = (tipo: TipoReporte, actor: UsuarioSesion, filtros: Partial<ReporteQueryDto> = {}) =>
    servicio().datos(tipo, { formato: 'pdf', ...filtros }, actor);

  const tablas = (secciones: { tipo: string }[]) => secciones.filter((s): s is SeccionTabla => s.tipo === 'tabla');
  const pares = (seccion: { tipo: string }) => Object.fromEntries((seccion as SeccionDatos).datos);

  async function publicarParaTodos(titulo: string, datosCurso: { obligatorio?: boolean; horas?: number } = {}): Promise<string> {
    const curso = await crearCurso(ds(), { titulo });
    await crearContenidoMinimo(ds(), curso.id);
    await ds().query(`UPDATE cursos SET es_obligatorio = $2, duracion_horas = $3 WHERE id = $1`, [curso.id, datosCurso.obligatorio ?? false, datosCurso.horas ?? 0]);
    await http().post(`/api/v1/cursos/${curso.id}/destinos`).set('Cookie', superCookie).send({ tipo: 'TODOS' }).expect(201);
    await http().post(`/api/v1/cursos/${curso.id}/publicar`).set('Cookie', superCookie).expect(200);
    return curso.id;
  }

  async function completarMaterial(empleado: EmpleadoCreado, cursoId: string): Promise<string> {
    const cookie = await iniciarSesion(e2e.app, empleado);
    const [{ id }] = await ds().query(`SELECT m.id FROM materiales m JOIN temas t ON t.id = m.tema_id WHERE t.curso_id = $1`, [cursoId]);
    await http().post(`/api/v1/mis-cursos/materiales/${id}/completar`).set('Cookie', cookie).expect(204);
    return cookie;
  }

  async function aprobar(empleado: EmpleadoCreado, cursoId: string): Promise<void> {
    const cookie = await completarMaterial(empleado, cursoId);
    const [{ id: finalId }] = await ds().query(`SELECT id FROM evaluaciones WHERE curso_id = $1`, [cursoId]);
    const intento = (await http().post(`/api/v1/evaluaciones/${finalId}/intentos`).set('Cookie', cookie).expect(201)).body;
    for (const p of intento.preguntas as { id: string; opciones: { id: string; texto: string }[] }[]) {
      const correcta = p.opciones.find((o) => o.texto === 'Sí')!;
      await http().put(`/api/v1/intentos/${intento.id}/respuestas/${p.id}`).set('Cookie', cookie).send({ opcionIds: [correcta.id] }).expect(204);
    }
    await http().post(`/api/v1/intentos/${intento.id}/enviar`).set('Cookie', cookie).expect(200);
  }

  //sucursal A: e1 y e2 en Servicio, e3 en Ventas. Sucursal B: e4 en Ventas.
  //"Seguridad" es obligatorio y vencio ayer: e1 lo aprobo, e2 lo empezo. "Extra" es opcional y nadie lo abre
  async function escenario() {
    const sucursales = await crearDosSucursales(ds());
    const servicioArea = await crearArea(ds(), { nombre: 'Servicio' });
    const ventas = await crearArea(ds(), { nombre: 'Ventas' });
    const asesor = await crearPuesto(ds(), { areaId: servicioArea.id, nombre: 'Asesor' });
    const vendedor = await crearPuesto(ds(), { areaId: ventas.id, nombre: 'Vendedor' });
    const e1 = await crearEmpleado(ds(), { sucursalId: sucursales.sucursalA.id, puestoId: asesor.id, numeroEmpleado: '101' });
    const e2 = await crearEmpleado(ds(), { sucursalId: sucursales.sucursalA.id, puestoId: asesor.id, numeroEmpleado: '102' });
    const e3 = await crearEmpleado(ds(), { sucursalId: sucursales.sucursalA.id, puestoId: vendedor.id, numeroEmpleado: '103' });
    const e4 = await crearEmpleado(ds(), { sucursalId: sucursales.sucursalB.id, puestoId: vendedor.id, numeroEmpleado: '104' });
    const seguridad = await publicarParaTodos('Seguridad', { obligatorio: true, horas: 2.5 });
    const extra = await publicarParaTodos('Extra');
    await aprobar(e1, seguridad);
    await completarMaterial(e2, seguridad);
    await ds().query(`UPDATE cursos SET fecha_limite = (now() AT TIME ZONE 'America/Mexico_City')::date - 1 WHERE id = $1`, [seguridad]);
    const adminA = sesion(sucursales.adminA.id, ROLES.ADMIN, { sinLimite: false, sucursalIds: [sucursales.sucursalA.id] });
    return { ...sucursales, adminA, cookieA: await iniciarSesion(e2e.app, sucursales.adminA), e1, e2, e3, e4, seguridad, extra };
  }

  it('los 9 reportes se descargan en PDF', async () => {
    const { e1 } = await escenario();
    const tipos = ['ejecutivo', 'avance-empleados', 'avance-areas', 'evaluaciones', 'cursos-completados', 'pendientes', 'certificados', 'comparativo'];
    for (const tipo of tipos) {
      const res = await descargar(tipo, superCookie).expect(200);
      expect(res.headers['content-type']).toBe('application/pdf');
      expect(res.headers['content-disposition']).toMatch(new RegExp(`^attachment; filename="reporte-${tipo}-\\d{4}-\\d{2}-\\d{2}\\.pdf"$`));
      expect((res.body as Buffer).subarray(0, 4).toString()).toBe('%PDF');
    }
    const historial = await descargar('historial-empleado', superCookie, { empleadoId: e1.empleadoId }).expect(200);
    expect((historial.body as Buffer).subarray(0, 4).toString()).toBe('%PDF');
  });

  it('los mismos reportes salen en Excel; el ejecutivo, una hoja por sección', async () => {
    const { e1 } = await escenario();
    const tipos = ['ejecutivo', 'avance-empleados', 'avance-areas', 'evaluaciones', 'cursos-completados', 'pendientes', 'certificados', 'comparativo'];
    const leer = async (tipo: string, query: Record<string, string> = {}) => {
      const res = await descargar(tipo, superCookie, { formato: 'xlsx', ...query }).expect(200);
      expect(res.headers['content-type']).toBe('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      expect(res.headers['content-disposition']).toMatch(new RegExp(`filename="reporte-${tipo}-\\d{4}-\\d{2}-\\d{2}\\.xlsx"$`));
      const libro = new ExcelJS.Workbook();
      //los tipos de exceljs son anteriores al Buffer actual de node
      await libro.xlsx.load(res.body as ExcelJS.Buffer);
      return libro;
    };
    for (const tipo of tipos) await leer(tipo);

    expect((await leer('ejecutivo')).worksheets.map((h) => h.name)).toEqual([
      'Indicadores',
      'Por empresa',
      'Certificados y horas por mes',
      'Cursos por vencer en los próxim',
      'Empleados rezagados',
      'Cursos con menor finalización',
      'Cursos con abandono (en proceso',
      'Evaluaciones con más reprobació',
      'Materiales más consultados',
      'Empleados con mayor avance',
    ]);
    expect((await leer('historial-empleado', { empleadoId: e1.empleadoId })).worksheets).toHaveLength(5);

    const hoja = (await leer('certificados')).worksheets[0];
    const titulos = (hoja.views[0] as { ySplit: number }).ySplit;
    expect(hoja.getRow(titulos + 1).getCell(7).value).toBe(2.5);
  });

  it('el encabezado lleva quién lo generó, los filtros y las empresas, marcas y sucursales incluidas', async () => {
    const { empresaA, marca, sucursalA, adminA } = await escenario();
    const reporte = await datos('certificados', adminA, { desde: '2026-01-01', hasta: '2026-12-31' });
    expect(reporte.titulo).toBe('Certificados emitidos');
    expect(reporte.encabezado.generadoPor).toEqual(expect.any(String));
    expect(reporte.encabezado.filtros).toEqual([
      ['Periodo', '01/01/2026 al 31/12/2026'],
      ['Empleados dados de baja', 'No incluidos'],
    ]);
    expect(reporte.encabezado.empresas).toEqual([empresaA.nombre]);
    expect(reporte.encabezado.marcas).toEqual([marca.nombre]);
    expect(reporte.encabezado.sucursales).toEqual([sucursalA.nombre]);
  });

  it('avance por empleado: una fila por empleado activo, con el avance como lo ve el empleado', async () => {
    await escenario();
    const [tabla] = tablas((await datos('avance-empleados', superusuario)).secciones);
    //num, empleado, sucursal, area, puesto, asignados, completados, en proceso, sin iniciar, vencidos, avance
    const porNumero = Object.fromEntries(tabla.filas.map((f) => [f[0], f.slice(5)]));
    expect(porNumero['101']).toEqual([2, 1, 0, 1, 0, 50]);
    expect(porNumero['102']).toEqual([2, 0, 1, 1, 1, 25]);
    expect(porNumero['103']).toEqual([2, 0, 0, 2, 1, 0]);
    expect(tabla.filas).toHaveLength(4);
  });

  it('pendientes y vencidos: primero los vencidos, con sus días de atraso', async () => {
    await escenario();
    const [tabla] = tablas((await datos('pendientes', superusuario)).secciones);
    expect(tabla.filas).toHaveLength(7);
    //estado, fecha limite, dias de atraso
    expect(tabla.filas.slice(0, 3).map((f) => [f[4], f[6], f[8]])).toEqual([
      ['Seguridad', 'Vencido', 1],
      ['Seguridad', 'Vencido', 1],
      ['Seguridad', 'Vencido', 1],
    ]);
    expect(tabla.filas.slice(3).every((f) => f[4] === 'Extra' && f[6] === 'Sin iniciar' && f[8] === null)).toBe(true);
  });

  it('certificados y evaluaciones no incluyen a los dados de baja, salvo que se pida', async () => {
    const { e1 } = await escenario();
    const resumenCertificados = async (incluirBajas?: boolean) => pares((await datos('certificados', superusuario, { incluirBajas })).secciones[0]);
    expect(await resumenCertificados()).toEqual({ Certificados: '1', Horas: '2.5' });

    await ds().query(`UPDATE usuarios SET activo = false WHERE id = $1`, [e1.id]);
    expect(await resumenCertificados()).toEqual({ Certificados: '0', Horas: '0' });
    expect(await resumenCertificados(true)).toEqual({ Certificados: '1', Horas: '2.5' });

    const [sinBajas] = tablas((await datos('evaluaciones', superusuario)).secciones);
    const [conBajas] = tablas((await datos('evaluaciones', superusuario, { incluirBajas: true })).secciones);
    expect(sinBajas.filas).toHaveLength(0);
    expect(conBajas.filas.map((f) => [f[0], f[4], f[6], f[7], f[8]])).toEqual([['101', 'Evaluación final', 1, 100, 'Aprobado']]);
  });

  it('cursos completados: finalización a hoy y certificados del periodo', async () => {
    await escenario();
    const [tabla] = tablas((await datos('cursos-completados', superusuario)).secciones);
    //curso, asignados, completados, finalizacion, certificados del periodo, dias promedio
    expect(tabla.filas).toEqual([
      ['Extra', 4, 0, 0, 0, null],
      ['Seguridad', 4, 1, 25, 1, 0],
    ]);
  });

  it('historial de un empleado, también dado de baja; fuera del alcance es 404', async () => {
    const { e1, e4, adminA } = await escenario();
    await ds().query(`UPDATE usuarios SET activo = false WHERE id = $1`, [e1.id]);
    const reporte = await datos('historial-empleado', adminA, { empleadoId: e1.empleadoId });
    expect(pares(reporte.secciones[0])).toEqual(expect.objectContaining({ 'Número de empleado': '101', Estado: 'Dado de baja' }));
    expect(pares(reporte.secciones[1])).toEqual(expect.objectContaining({ Certificados: '1', 'Horas acumuladas': '2.5', 'Cursos asignados': '0' }));
    const [cursos, intentos, certificados] = tablas(reporte.secciones);
    expect(cursos.filas).toEqual([]);
    expect(intentos.filas).toHaveLength(1);
    expect(certificados.filas.map((f) => f[1])).toEqual(['Seguridad']);
    expect(reporte.encabezado.filtros).toEqual([]);

    await expect(datos('historial-empleado', adminA, { empleadoId: e4.empleadoId })).rejects.toMatchObject({ status: 404 });
    await expect(datos('historial-empleado', adminA)).rejects.toMatchObject({ status: 422 });
  });

  it('el administrador solo obtiene sus sucursales; una sucursal ajena es 404 y el comparativo, 403', async () => {
    const { adminA, cookieA, sucursalB, e1 } = await escenario();
    const [tabla] = tablas((await datos('avance-empleados', adminA)).secciones);
    expect(tabla.filas.map((f) => String(f[0])).sort((a, b) => a.localeCompare(b))).toEqual(['101', '102', '103']);

    await descargar('avance-empleados', cookieA, { sucursalId: sucursalB.id }).expect(404);
    const res = await http().get('/api/v1/reportes/comparativo').query({ formato: 'pdf' }).set('Cookie', cookieA).expect(403);
    expect(res.body.code).toBe('REPORTE_NO_PERMITIDO');
    await descargar('historial-empleado', cookieA, { empleadoId: e1.empleadoId }).expect(200);
  });

  it('comparativo del superusuario por empresa, marca o sucursal', async () => {
    const { empresaA, empresaB } = await escenario();
    const porEmpresa = await datos('comparativo', superusuario);
    expect(porEmpresa.titulo).toBe('Comparativo entre empresas');
    expect(tablas(porEmpresa.secciones)[0].filas.map((f) => [f[0], f[1]])).toEqual(
      [
        [empresaA.nombre, 3],
        [empresaB.nombre, 1],
      ].sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
    );
    const porSucursal = await datos('comparativo', superusuario, { nivel: 'sucursal', empresaId: empresaA.id });
    expect(porSucursal.titulo).toBe('Comparativo entre sucursales');
    expect(tablas(porSucursal.secciones)[0].filas).toHaveLength(1);
  });

  it('el ejecutivo lleva indicadores, desglose, tendencia y las listas para actuar', async () => {
    const { adminA } = await escenario();
    const reporte = await datos('ejecutivo', adminA);
    expect(pares(reporte.secciones[0])).toEqual(expect.objectContaining({ 'Empleados activos': '3', 'Cumplimiento de obligatorios': '33.3 % (1 de 3)' }));
    expect(reporte.secciones.map((s) => s.titulo)).toEqual([
      'Indicadores',
      'Por sucursal',
      'Certificados y horas por mes',
      'Cursos por vencer en los próximos 7 días',
      'Empleados rezagados',
      'Cursos con menor finalización',
      'Cursos con abandono (en proceso, sin actividad en 30 días)',
      'Evaluaciones con más reprobación en el periodo',
      'Materiales más consultados',
      'Empleados con mayor avance',
    ]);
  });

  it('el buscador del historial solo encuentra empleados del alcance, también dados de baja', async () => {
    const { cookieA, sucursalB, e3 } = await escenario();
    await ds().query(`UPDATE usuarios SET activo = false WHERE id = $1`, [e3.id]);
    const buscar = (query: Record<string, string>) => http().get('/api/v1/reportes/empleados').query(query).set('Cookie', cookieA);
    const encontrados = (await buscar({ buscar: '10' }).expect(200)).body as { numero: string; activo: boolean }[];
    //los activos primero; la baja, al final
    expect(encontrados.at(-1)).toMatchObject({ numero: '103', activo: false });
    expect(encontrados.map((e) => e.numero).sort((a, b) => a.localeCompare(b))).toEqual(['101', '102', '103']);
    await buscar({ buscar: '10', sucursalId: sucursalB.id }).expect(404);
    await buscar({ buscar: 'a' }).expect(400);
  });

  it('sin "Ver reportes" no hay reportes; un tipo o un formato que no existen son 400', async () => {
    const { sucursalA, e1 } = await escenario();
    const sinPermiso = await crearAdministrador(ds(), { permisos: [PERMISOS.EMPLEADOS_VER], sucursalIds: [sucursalA.id] });
    await descargar('ejecutivo', await iniciarSesion(e2e.app, sinPermiso)).expect(403);
    await descargar('ejecutivo', await iniciarSesion(e2e.app, e1)).expect(403);
    await descargar('inventado', superCookie).expect(400);
    await http().get('/api/v1/reportes/ejecutivo').query({ formato: 'docx' }).set('Cookie', superCookie).expect(400);
    await descargar('historial-empleado', superCookie).expect(422);
  });
});
