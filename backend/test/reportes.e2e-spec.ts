import ExcelJS from 'exceljs';
import request from 'supertest';
import { PERMISOS } from '../src/common/constants/permisos.js';
import { ROLES } from '../src/common/constants/roles.js';
import type { UsuarioSesion } from '../src/common/interfaces/usuario-sesion.interface.js';
import type { ReporteQueryDto, SeccionDatos, SeccionTabla, TipoReporte } from '../src/modules/reportes/dto/reporte.dto.js';
import { ReportesService } from '../src/modules/reportes/reportes.service.js';
import { crearAppE2e, type AppE2e } from './e2e/app.js';
import { limpiarBase } from './e2e/base-de-datos.js';
import { PERSONAS } from './e2e/personas-sab.js';
import {
  crearAdministrador,
  crearContenidoMinimo,
  crearCurso,
  crearDosSucursales,
  crearEmpleado,
  obtenerSuperusuario,
  PUESTOS,
  registrarAprobacion,
  soloEstasPersonas,
  type UsuarioCreado,
} from './e2e/fabricas.js';
import { SabRepository } from '../src/modules/sab/sab.repository.js';
import { iniciarSesion } from './e2e/sesion.js';

describe('Reportes en PDF y Excel', () => {
  let e2e: AppE2e;
  let superCookie: string;
  let superusuario: UsuarioSesion;
  let personas: ReturnType<typeof soloEstasPersonas>;
  const http = () => request(e2e.app.getHttpServer());
  const ds = () => e2e.dataSource;
  const servicio = () => e2e.app.get(ReportesService);

  beforeAll(async () => {
    e2e = await crearAppE2e();
    personas = soloEstasPersonas(e2e.app);
  });

  beforeEach(async () => {
    await limpiarBase(ds());
    personas.reiniciar();
    const su = await obtenerSuperusuario(ds());
    superCookie = await iniciarSesion(e2e.app, su);
    superusuario = await sesion(su, ROLES.SUPERUSUARIO, { sinLimite: true, sucursalIds: [] });
  });

  afterAll(async () => {
    await limpiarBase(ds());
    await e2e.app.close();
  });

  async function sesion(
    { id, sabUsuarioId }: { id: string; sabUsuarioId: number },
    rol: UsuarioSesion['rol'],
    alcance: UsuarioSesion['alcance'],
  ): Promise<UsuarioSesion> {
    const persona = await e2e.app.get(SabRepository).buscarPersonaPorId(sabUsuarioId);
    return { id, rol, alcance, permisos: [], persona: persona! };
  }

  const descargar = (tipo: string, cookie: string, query: Record<string, string | number> = {}) =>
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

  async function completarMaterial(empleado: UsuarioCreado, cursoId: string): Promise<string> {
    const cookie = await iniciarSesion(e2e.app, empleado);
    const [{ id }] = await ds().query(`SELECT m.id FROM materiales m JOIN temas t ON t.id = m.tema_id WHERE t.curso_id = $1`, [cursoId]);
    await http().post(`/api/v1/mis-cursos/materiales/${id}/completar`).set('Cookie', cookie).expect(204);
    return cookie;
  }

  async function aprobar(empleado: UsuarioCreado, cursoId: string): Promise<void> {
    await completarMaterial(empleado, cursoId);
    await registrarAprobacion(ds(), empleado, cursoId);
  }

  //sucursal A: e1 y e2 en Servicio, e3 en Ventas. Sucursal B: e4.
  //"Seguridad" es obligatorio y vencio ayer: e1 lo aprobo, e2 lo empezo. "Extra" es opcional y nadie lo abre
  async function escenario() {
    const sucursales = await crearDosSucursales(ds());
    const e1 = await crearEmpleado(ds(), { sucursalId: sucursales.sucursalA.id, puestoId: PUESTOS.jefe.id });
    const e2 = await crearEmpleado(ds(), { sucursalId: sucursales.sucursalA.id, puestoId: PUESTOS.jefe.id });
    const e3 = await crearEmpleado(ds(), { sucursalId: sucursales.sucursalA.id, puestoId: PUESTOS.vendedor.id });
    const e4 = await crearEmpleado(ds(), { sucursalId: sucursales.sucursalB.id });
    personas.incluir(e1, e2, e3, e4);
    const seguridad = await publicarParaTodos('Seguridad', { obligatorio: true, horas: 2.5 });
    const extra = await publicarParaTodos('Extra');
    await aprobar(e1, seguridad);
    await completarMaterial(e2, seguridad);
    await ds().query(`UPDATE cursos SET fecha_limite = (now() AT TIME ZONE 'America/Mexico_City')::date - 1 WHERE id = $1`, [seguridad]);
    const adminA = await sesion(sucursales.adminA, ROLES.ADMIN, { sinLimite: false, sucursalIds: [sucursales.sucursalA.id] });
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
    const historial = await descargar('historial-empleado', superCookie, { sabUsuarioId: e1.sabUsuarioId }).expect(200);
    expect((historial.body as Buffer).subarray(0, 4).toString()).toBe('%PDF');
  });

  it('el historial de alguien sin fecha de ingreso en SAB sale en PDF y en Excel', async () => {
    personas.incluir(PERSONAS.sinFechaIngreso as Parameters<typeof personas.incluir>[0]);
    for (const formato of ['pdf', 'xlsx']) {
      await descargar('historial-empleado', superCookie, { sabUsuarioId: PERSONAS.sinFechaIngreso.sabUsuarioId, formato }).expect(200);
    }
  });

  it('los mismos reportes salen en Excel; el ejecutivo, una hoja por sección', async () => {
    const { e1 } = await escenario();
    const tipos = ['ejecutivo', 'avance-empleados', 'avance-areas', 'evaluaciones', 'cursos-completados', 'pendientes', 'certificados', 'comparativo'];
    const leer = async (tipo: string, query: Record<string, string | number> = {}) => {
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
      'Cursos por vencer en los',
      'Empleados rezagados',
      'Cursos con menor finalización',
      'Cursos con abandono (en proceso',
      'Evaluaciones con más',
      'Materiales más consultados',
      'Empleados con mayor avance',
    ]);
    expect((await leer('historial-empleado', { sabUsuarioId: e1.sabUsuarioId })).worksheets).toHaveLength(5);

    const hoja = (await leer('certificados')).worksheets[0];
    const titulos = Number(/\d+/.exec(hoja.autoFilter as string)?.[0]);
    expect(hoja.getRow(titulos + 1).getCell(7).value).toBe(2.5);
  });

  it('el encabezado lleva quién lo generó, los filtros y las empresas, marcas y sucursales incluidas', async () => {
    const { adminA } = await escenario();
    const reporte = await datos('certificados', adminA, { desde: '2026-01-01', hasta: '2026-12-31' });
    expect(reporte.titulo).toBe('Certificados emitidos');
    expect(reporte.encabezado.generadoPor).toBe([adminA.persona.nombres, adminA.persona.apellidoPaterno, adminA.persona.apellidoMaterno].filter(Boolean).join(' '));
    expect(reporte.encabezado.filtros).toEqual([
      ['Periodo', '01/01/2026 al 31/12/2026'],
      ['Empleados dados de baja', 'No incluidos'],
    ]);
    expect(reporte.encabezado.empresas).toEqual(['Automotriz Bonn']);
    expect(reporte.encabezado.marcas).toEqual(['Volkswagen']);
    expect(reporte.encabezado.sucursales).toEqual(['Volkswagen Bonn Oaxaca']);
  });

  it('avance por empleado: una fila por empleado activo, con el avance como lo ve el empleado', async () => {
    const { e1, e2, e3 } = await escenario();
    const [tabla] = tablas((await datos('avance-empleados', superusuario)).secciones);
    //num, empleado, sucursal, area, puesto, asignados, completados, en proceso, sin iniciar, vencidos, avance
    const porNumero = Object.fromEntries(tabla.filas.map((f) => [f[0], f.slice(5)]));
    expect(porNumero[e1.numeroEmpleado]).toEqual([2, 1, 0, 1, 0, 50]);
    expect(porNumero[e2.numeroEmpleado]).toEqual([2, 0, 1, 1, 1, 25]);
    expect(porNumero[e3.numeroEmpleado]).toEqual([2, 0, 0, 2, 1, 0]);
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

    personas.darDeBaja(e1);
    expect(await resumenCertificados()).toEqual({ Certificados: '0', Horas: '0' });
    expect(await resumenCertificados(true)).toEqual({ Certificados: '1', Horas: '2.5' });

    const [sinBajas] = tablas((await datos('evaluaciones', superusuario)).secciones);
    const [conBajas] = tablas((await datos('evaluaciones', superusuario, { incluirBajas: true })).secciones);
    expect(sinBajas.filas).toHaveLength(0);
    expect(conBajas.filas.map((f) => [f[0], f[4], f[6], f[7], f[8]])).toEqual([[e1.numeroEmpleado, 'Evaluación final', 1, 100, 'Aprobado']]);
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

  it('el historial de quien nunca ha entrado sale con sus cursos, y los filtros llevan su nombre de SAB', async () => {
    await escenario();
    const historial = await datos('historial-empleado', superusuario, { sabUsuarioId: 9001 });
    expect(pares(historial.secciones[1])).toMatchObject({ 'Cursos asignados': '2', Certificados: '0' });
    const { encabezado } = await datos('pendientes', superusuario, { areaId: PUESTOS.vendedor.areaId, puestoId: PUESTOS.vendedor.id });
    expect(encabezado.filtros).toEqual([
      ['Área', 'Ventas'],
      ['Puesto', PUESTOS.vendedor.nombre],
    ]);
  });

  it('historial de un empleado, también dado de baja; fuera del alcance es 404', async () => {
    const { e1, e4, adminA } = await escenario();
    personas.darDeBaja(e1);
    const reporte = await datos('historial-empleado', adminA, { sabUsuarioId: e1.sabUsuarioId });
    expect(pares(reporte.secciones[0])).toEqual(expect.objectContaining({ 'Número de empleado': e1.numeroEmpleado, Estado: 'Dado de baja' }));
    expect(pares(reporte.secciones[1])).toEqual(expect.objectContaining({ Certificados: '1', 'Horas acumuladas': '2.5', 'Cursos asignados': '0' }));
    const [cursos, intentos, certificados] = tablas(reporte.secciones);
    expect(cursos.filas).toEqual([]);
    expect(intentos.filas).toHaveLength(1);
    expect(certificados.filas.map((f) => f[1])).toEqual(['Seguridad']);
    expect(reporte.encabezado.filtros).toEqual([]);

    await expect(datos('historial-empleado', adminA, { sabUsuarioId: e4.sabUsuarioId })).rejects.toMatchObject({ status: 404 });
    await expect(datos('historial-empleado', adminA)).rejects.toMatchObject({ status: 422 });
  });

  it('el administrador solo obtiene sus sucursales; una sucursal ajena es 404 y el comparativo, 403', async () => {
    const { adminA, cookieA, sucursalB, e1, e2, e3 } = await escenario();
    const [tabla] = tablas((await datos('avance-empleados', adminA)).secciones);
    expect(new Set(tabla.filas.map((f) => f[0]))).toEqual(new Set([e1, e2, e3].map((e) => e.numeroEmpleado)));

    await descargar('avance-empleados', cookieA, { sucursalId: sucursalB.id }).expect(404);
    const res = await http().get('/api/v1/reportes/comparativo').query({ formato: 'pdf' }).set('Cookie', cookieA).expect(403);
    expect(res.body.code).toBe('REPORTE_NO_PERMITIDO');
    await descargar('historial-empleado', cookieA, { sabUsuarioId: e1.sabUsuarioId }).expect(200);
  });

  it('comparativo del superusuario por empresa, marca o sucursal', async () => {
    const { empresaA, empresaB } = await escenario();
    const porEmpresa = await datos('comparativo', superusuario);
    expect(porEmpresa.titulo).toBe('Comparativo entre empresas');
    const nombres = new Map((await e2e.app.get(SabRepository).listarEmpresas()).map((e) => [e.id, e.nombre]));
    expect(new Map(tablas(porEmpresa.secciones)[0].filas.map((f) => [f[0], f[1]]))).toEqual(
      new Map([
        [nombres.get(empresaA.id), 3],
        [nombres.get(empresaB.id), 1],
      ]),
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
    const { cookieA, sucursalB } = await escenario();
    const buscar = (query: Record<string, string | number>) => http().get('/api/v1/reportes/empleados').query(query).set('Cookie', cookieA);
    //las personas de prueba con ese nombre trabajan en varias sucursales; en la A, dos activas y una baja
    const encontrados = (await buscar({ buscar: 'Capacitación' }).expect(200)).body as { sabUsuarioId: number }[];
    expect(encontrados.map((e) => e.sabUsuarioId)).toEqual([9016, 9017, 9023]);
    //los activos primero; la baja, al final
    expect(encontrados[2]).toEqual({ sabUsuarioId: 9023, numero: '9023', nombre: 'Capacitación Administrador de baja', sucursal: 'Volkswagen Bonn Oaxaca', activo: false });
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
