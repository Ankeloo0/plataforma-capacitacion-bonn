import request from 'supertest';
import { PERMISOS } from '../src/common/constants/permisos.js';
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

describe('Dashboard: KPIs y gráficas', () => {
  let e2e: AppE2e;
  let superCookie: string;
  const http = () => request(e2e.app.getHttpServer());
  const ds = () => e2e.dataSource;

  beforeAll(async () => {
    e2e = await crearAppE2e();
  });

  beforeEach(async () => {
    await limpiarBase(ds());
    superCookie = await iniciarSesion(e2e.app, await obtenerSuperusuario(ds()));
  });

  afterAll(async () => {
    await limpiarBase(ds());
    await e2e.app.close();
  });

  const pedir = (ruta: string, cookie: string, query: Record<string, string> = {}) => http().get(`/api/v1/dashboard/${ruta}`).query(query).set('Cookie', cookie);

  async function publicarParaTodos(titulo: string, datos: { obligatorio?: boolean; horas?: number; areaId?: string; puestoId?: string } = {}): Promise<string> {
    const curso = await crearCurso(ds(), { titulo });
    await crearContenidoMinimo(ds(), curso.id);
    await ds().query(`UPDATE cursos SET es_obligatorio = $2, duracion_horas = $3 WHERE id = $1`, [curso.id, datos.obligatorio ?? false, datos.horas ?? 0]);
    await http().post(`/api/v1/cursos/${curso.id}/destinos`).set('Cookie', superCookie).send({ tipo: 'TODOS', areaId: datos.areaId, puestoId: datos.puestoId }).expect(201);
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
    const servicio = await crearArea(ds(), { nombre: 'Servicio' });
    const ventas = await crearArea(ds(), { nombre: 'Ventas' });
    const asesor = await crearPuesto(ds(), { areaId: servicio.id, nombre: 'Asesor' });
    const vendedor = await crearPuesto(ds(), { areaId: ventas.id, nombre: 'Vendedor' });
    const e1 = await crearEmpleado(ds(), { sucursalId: sucursales.sucursalA.id, puestoId: asesor.id });
    const e2 = await crearEmpleado(ds(), { sucursalId: sucursales.sucursalA.id, puestoId: asesor.id });
    const e3 = await crearEmpleado(ds(), { sucursalId: sucursales.sucursalA.id, puestoId: vendedor.id });
    const e4 = await crearEmpleado(ds(), { sucursalId: sucursales.sucursalB.id, puestoId: vendedor.id });
    const seguridad = await publicarParaTodos('Seguridad', { obligatorio: true, horas: 2.5 });
    const extra = await publicarParaTodos('Extra');
    await aprobar(e1, seguridad);
    await completarMaterial(e2, seguridad);
    await ds().query(`UPDATE cursos SET fecha_limite = (now() AT TIME ZONE 'America/Mexico_City')::date - 1 WHERE id = $1`, [seguridad]);
    return { ...sucursales, servicio, ventas, asesor, vendedor, e1, e2, e3, e4, seguridad, extra };
  }

  it('los KPIs coinciden con el conteo a mano', async () => {
    await escenario();
    const resumen = (await pedir('resumen', superCookie).expect(200)).body;

    //4 empleados x 2 cursos = 8 asignaciones; 4 obligatorias, 1 completada
    expect(resumen.cumplimientoObligatorios).toEqual({ parte: 1, total: 4 });
    expect(resumen.finalizacion).toEqual({ parte: 1, total: 8 });
    //Seguridad sin completar y con la fecha pasada: e2, e3 y e4
    expect(resumen.vencidas).toEqual({ asignaciones: 3, empleados: 3 });
    expect(resumen.estados).toEqual({ sinIniciar: 6, enProceso: 1, completadas: 1, vencidas: 3 });
    expect(resumen.certificados).toEqual({ actual: 1, anterior: 0 });
    expect(resumen.horas).toEqual({ actual: 2.5, anterior: 0 });
    expect(resumen.aprobacionPrimerIntento).toEqual({ actual: { parte: 1, total: 1 }, anterior: { parte: 0, total: 0 } });
    expect(resumen.contexto).toEqual({ empleadosActivos: 4, cursosConAsignaciones: 2, areasConEmpleados: 2 });
    expect(resumen.diasParaCompletar).toBe(0);
  });

  it('las gráficas por área cambian con los filtros', async () => {
    const { sucursalB, extra } = await escenario();
    const areas = (await pedir('areas', superCookie).expect(200)).body;
    expect(areas).toEqual([
      {
        id: expect.any(String),
        nombre: 'Servicio',
        cumplimientoObligatorios: { parte: 1, total: 2 },
        participacion: { parte: 2, total: 2 },
        promedioCalificacion: 100,
        intentosCalificados: 1,
      },
      {
        id: expect.any(String),
        nombre: 'Ventas',
        cumplimientoObligatorios: { parte: 0, total: 2 },
        participacion: { parte: 0, total: 2 },
        promedioCalificacion: null,
        intentosCalificados: 0,
      },
    ]);

    const soloB = (await pedir('areas', superCookie, { sucursalId: sucursalB.id }).expect(200)).body;
    expect(soloB).toEqual([expect.objectContaining({ nombre: 'Ventas', cumplimientoObligatorios: { parte: 0, total: 1 }, participacion: { parte: 0, total: 1 } })]);

    const soloExtra = (await pedir('areas', superCookie, { cursoId: extra }).expect(200)).body;
    expect(soloExtra.map((a: { cumplimientoObligatorios: unknown }) => a.cumplimientoObligatorios)).toEqual([
      { parte: 0, total: 0 },
      { parte: 0, total: 0 },
    ]);
  });

  it('los filtros de área, puesto y curso reducen los indicadores de estado', async () => {
    const { servicio, vendedor, extra } = await escenario();
    const porArea = (await pedir('resumen', superCookie, { areaId: servicio.id }).expect(200)).body;
    expect(porArea.cumplimientoObligatorios).toEqual({ parte: 1, total: 2 });
    expect(porArea.contexto.empleadosActivos).toBe(2);

    const porPuesto = (await pedir('resumen', superCookie, { puestoId: vendedor.id }).expect(200)).body;
    expect(porPuesto.vencidas).toEqual({ asignaciones: 2, empleados: 2 });
    expect(porPuesto.certificados.actual).toBe(0);

    const porCurso = (await pedir('resumen', superCookie, { cursoId: extra }).expect(200)).body;
    expect(porCurso.finalizacion).toEqual({ parte: 0, total: 4 });
    expect(porCurso.cumplimientoObligatorios).toEqual({ parte: 0, total: 0 });
  });

  it('el administrador solo ve sus sucursales, y una sucursal ajena responde 404', async () => {
    const { adminA, sucursalB, empresaB } = await escenario();
    const cookie = await iniciarSesion(e2e.app, adminA);
    const resumen = (await pedir('resumen', cookie).expect(200)).body;
    expect(resumen.cumplimientoObligatorios).toEqual({ parte: 1, total: 3 });
    expect(resumen.vencidas).toEqual({ asignaciones: 2, empleados: 2 });
    expect(resumen.contexto.empleadosActivos).toBe(3);

    //otra empresa solo reduce su alcance: no le muestra nada ajeno
    const ajena = (await pedir('resumen', cookie, { empresaId: empresaB.id }).expect(200)).body;
    expect(ajena.contexto.empleadosActivos).toBe(0);
    expect(ajena.cumplimientoObligatorios).toEqual({ parte: 0, total: 0 });

    const respuesta = await pedir('resumen', cookie, { sucursalId: sucursalB.id }).expect(404);
    expect(respuesta.body.code).toBe('SUCURSAL_NO_ENCONTRADA');
  });

  it('el superusuario consolida por empresa o por marca', async () => {
    const { empresaB, marca } = await escenario();
    const deB = (await pedir('resumen', superCookie, { empresaId: empresaB.id }).expect(200)).body;
    expect(deB.cumplimientoObligatorios).toEqual({ parte: 0, total: 1 });
    const deMarca = (await pedir('resumen', superCookie, { marcaId: marca.id }).expect(200)).body;
    expect(deMarca.cumplimientoObligatorios).toEqual({ parte: 1, total: 4 });
  });

  it('compara certificados y horas con el periodo anterior y arma la tendencia de 12 meses', async () => {
    await escenario();
    //el certificado pasa al mes anterior
    await ds().query(`UPDATE certificados SET emitido_en = emitido_en - interval '1 month'`);
    const resumen = (await pedir('resumen', superCookie).expect(200)).body;
    expect(resumen.certificados).toEqual({ actual: 0, anterior: 1 });
    expect(resumen.horas).toEqual({ actual: 0, anterior: 2.5 });

    const meses = (await pedir('tendencias', superCookie).expect(200)).body;
    expect(meses).toHaveLength(12);
    expect(meses.at(-1).certificados).toBe(0);
    expect(meses.at(-2)).toMatchObject({ certificados: 1, horas: 2.5 });
    expect(meses.reduce((suma: number, m: { certificados: number }) => suma + m.certificados, 0)).toBe(1);
  });

  it('un periodo explícito cuenta solo sus días, y uno inválido se rechaza', async () => {
    await escenario();
    const pasado = (await pedir('resumen', superCookie, { desde: '2020-01-01', hasta: '2020-01-31' }).expect(200)).body;
    expect(pasado.periodo).toEqual({ desde: '2020-01-01', hasta: '2020-01-31' });
    expect(pasado.periodoAnterior).toEqual({ desde: '2019-12-01', hasta: '2019-12-31' });
    expect(pasado.certificados).toEqual({ actual: 0, anterior: 0 });
    //el estado es a hoy aunque se pida otro periodo
    expect(pasado.cumplimientoObligatorios).toEqual({ parte: 1, total: 4 });

    expect((await pedir('resumen', superCookie, { desde: '2026-02-01', hasta: '2026-01-01' }).expect(422)).body.code).toBe('PERIODO_INVALIDO');
    expect((await pedir('resumen', superCookie, { desde: '2026-02-01' }).expect(422)).body.code).toBe('PERIODO_INCOMPLETO');
    await pedir('resumen', superCookie, { desde: '2026-02-30', hasta: '2026-03-01' }).expect(400);
  });

  it('sin "Ver reportes" no hay dashboard; el empleado tampoco lo ve', async () => {
    const { sucursalA, e1 } = await escenario();
    const sinPermiso = await crearAdministrador(ds(), { permisos: [PERMISOS.EMPLEADOS_VER], sucursalIds: [sucursalA.id] });
    await pedir('resumen', await iniciarSesion(e2e.app, sinPermiso)).expect(403);
    await pedir('resumen', await iniciarSesion(e2e.app, e1)).expect(403);
  });

  it('el tiempo para completar y los cursos más lentos usan la primera consulta', async () => {
    const { seguridad, e1 } = await escenario();
    await ds().query(`UPDATE progreso_materiales SET primera_consulta_en = now() - interval '3 days' WHERE empleado_id = $1`, [e1.empleadoId]);
    const resumen = (await pedir('resumen', superCookie).expect(200)).body;
    expect(resumen.diasParaCompletar).toBe(3);
    expect((await pedir('tiempos', superCookie).expect(200)).body).toEqual([{ id: seguridad, titulo: 'Seguridad', diasPromedio: 3, certificados: 1 }]);
  });

  it('las opciones de filtros traen el catálogo activo y los cursos con datos en el alcance', async () => {
    const { adminB, seguridad, extra } = await escenario();
    const borrador = await crearCurso(ds(), { titulo: 'Sin publicar' });
    const opciones = (await pedir('opciones', await iniciarSesion(e2e.app, adminB)).expect(200)).body;
    expect(opciones.areas.map((a: { nombre: string }) => a.nombre)).toEqual(expect.arrayContaining(['Servicio', 'Ventas']));
    expect(opciones.puestos).toEqual(expect.arrayContaining([expect.objectContaining({ nombre: 'Vendedor' })]));
    expect(opciones.cursos.map((c: { id: string }) => c.id).sort()).toEqual([seguridad, extra].sort());
    expect(opciones.cursos.map((c: { id: string }) => c.id)).not.toContain(borrador.id);
  });

  it('los cursos de las opciones siguen al área y al puesto elegidos, sin salir del alcance', async () => {
    const { servicio, ventas, asesor, vendedor, sucursalB, seguridad, extra } = await escenario();
    const soloAsesores = await publicarParaTodos('Recepción de vehículos', { puestoId: asesor.id });
    const soloVentas = await publicarParaTodos('Cierre de ventas', { areaId: ventas.id });
    const cursos = async (consulta: Record<string, string>) =>
      (await pedir('opciones', superCookie, consulta).expect(200)).body.cursos.map((c: { id: string }) => c.id).sort();

    expect(await cursos({})).toEqual([seguridad, extra, soloAsesores, soloVentas].sort());
    expect(await cursos({ areaId: servicio.id })).toEqual([seguridad, extra, soloAsesores].sort());
    expect(await cursos({ areaId: ventas.id, puestoId: vendedor.id })).toEqual([seguridad, extra, soloVentas].sort());
    //en la sucursal B solo hay un vendedor: los cursos de asesores no aparecen aunque se elija el puesto
    expect(await cursos({ sucursalId: sucursalB.id, puestoId: asesor.id })).toEqual([]);
    //el curso elegido no se filtra a si mismo: la lista sigue completa para cambiarlo
    expect(await cursos({ areaId: servicio.id, cursoId: seguridad })).toEqual([seguridad, extra, soloAsesores].sort());
  });

  it('el selector de la barra superior también filtra empleados y certificados', async () => {
    const { empresaA, sucursalB, marca } = await escenario();
    const empleados = (consulta: Record<string, string>) => http().get('/api/v1/empleados').query(consulta).set('Cookie', superCookie).expect(200);
    expect((await empleados({ empresaId: empresaA.id })).body.meta.total).toBe(3);
    expect((await empleados({ marcaId: marca.id })).body.meta.total).toBe(4);
    expect((await empleados({ sucursalId: sucursalB.id })).body.meta.total).toBe(1);

    const certificados = (consulta: Record<string, string>) => http().get('/api/v1/certificados').query(consulta).set('Cookie', superCookie).expect(200);
    expect((await certificados({ empresaId: empresaA.id })).body.meta.total).toBe(1);
    expect((await certificados({ sucursalId: sucursalB.id })).body.meta.total).toBe(0);
  });
});
