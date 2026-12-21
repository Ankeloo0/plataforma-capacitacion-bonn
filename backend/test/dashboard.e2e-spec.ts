import request from 'supertest';
import { PERMISOS } from '../src/common/constants/permisos.js';
import { crearAppE2e, type AppE2e } from './e2e/app.js';
import { limpiarBase } from './e2e/base-de-datos.js';
import {
  crearAdministrador,
  crearContenidoMinimo,
  crearCurso,
  crearDosSucursales,
  crearEmpleado,
  obtenerSuperusuario,
  PUESTOS,
  type UsuarioCreado,
} from './e2e/fabricas.js';
import { SabRepository } from '../src/modules/sab/sab.repository.js';
import { iniciarSesion } from './e2e/sesion.js';

describe('Dashboard: KPIs y gráficas', () => {
  let e2e: AppE2e;
  let superCookie: string;
  const http = () => request(e2e.app.getHttpServer());
  const ds = () => e2e.dataSource;
  //la consulta a SAB es la real; de lo que devuelve solo se dejan las personas del escenario, para contar a mano
  let incluidas: Set<number>;
  const incluir = (...personas: UsuarioCreado[]) => personas.forEach((p) => incluidas.add(p.sabUsuarioId));

  beforeAll(async () => {
    e2e = await crearAppE2e();
    const sab = e2e.app.get(SabRepository);
    const personasDe = sab.personasDe.bind(sab);
    sab.personasDe = async (...args) => (await personasDe(...args)).filter((p) => incluidas.has(p.idUsuario));
  });

  beforeEach(async () => {
    await limpiarBase(ds());
    incluidas = new Set();
    superCookie = await iniciarSesion(e2e.app, await obtenerSuperusuario(ds()));
  });

  afterAll(async () => {
    await limpiarBase(ds());
    await e2e.app.close();
  });

  const pedir = (ruta: string, cookie: string, query: Record<string, string | number> = {}) => http().get(`/api/v1/dashboard/${ruta}`).query(query).set('Cookie', cookie);

  async function publicarParaTodos(titulo: string, datos: { obligatorio?: boolean; horas?: number; areaId?: number; puestoId?: number } = {}): Promise<string> {
    const curso = await crearCurso(ds(), { titulo });
    await crearContenidoMinimo(ds(), curso.id);
    await ds().query(`UPDATE cursos SET es_obligatorio = $2, duracion_horas = $3 WHERE id = $1`, [curso.id, datos.obligatorio ?? false, datos.horas ?? 0]);
    await http().post(`/api/v1/cursos/${curso.id}/destinos`).set('Cookie', superCookie).send({ tipo: 'TODOS', areaId: datos.areaId, puestoId: datos.puestoId }).expect(201);
    await http().post(`/api/v1/cursos/${curso.id}/publicar`).set('Cookie', superCookie).expect(200);
    return curso.id;
  }

  async function completarMaterial(empleado: UsuarioCreado, cursoId: string): Promise<string> {
    const cookie = await iniciarSesion(e2e.app, empleado);
    const [{ id }] = await ds().query(`SELECT m.id FROM materiales m JOIN temas t ON t.id = m.tema_id WHERE t.curso_id = $1`, [cursoId]);
    await http().post(`/api/v1/mis-cursos/materiales/${id}/completar`).set('Cookie', cookie).expect(204);
    return cookie;
  }

  //con SQL: emitir el certificado se prueba en certificados.e2e-spec.ts
  async function aprobar(empleado: UsuarioCreado, cursoId: string): Promise<void> {
    await completarMaterial(empleado, cursoId);
    await ds().query(
      `INSERT INTO intentos (evaluacion_id, empleado_id, numero, finalizado_en, calificacion, aprobado)
       SELECT id, $2, 1, now(), 100, true FROM evaluaciones WHERE curso_id = $1`,
      [cursoId, empleado.id],
    );
    await ds().query(
      `INSERT INTO certificados (folio, empleado_id, curso_id, nombre_empleado, nombre_empresa, nombre_sucursal, nombre_marca, titulo_curso, duracion_horas, calificacion_final)
       SELECT 'PRUEBA-1', $2, id, 'Persona', 'Empresa', 'Sucursal', 'Marca', titulo, duracion_horas, 100 FROM cursos WHERE id = $1`,
      [cursoId, empleado.id],
    );
  }

  //sucursal A: e1 y e2 en Servicio, e3 en Ventas. Sucursal B: e4 en Ventas.
  //"Seguridad" es obligatorio y vencio ayer: e1 lo aprobo, e2 lo empezo. "Extra" es opcional y nadie lo abre
  async function escenario() {
    const sucursales = await crearDosSucursales(ds());
    const servicio = { id: PUESTOS.jefe.areaId };
    const ventas = { id: PUESTOS.vendedor.areaId };
    const { jefe, vendedor } = PUESTOS;
    const e1 = await crearEmpleado(ds(), { sucursalId: sucursales.sucursalA.id, puestoId: jefe.id });
    const e2 = await crearEmpleado(ds(), { sucursalId: sucursales.sucursalA.id, puestoId: jefe.id });
    const e3 = await crearEmpleado(ds(), { sucursalId: sucursales.sucursalA.id, puestoId: vendedor.id });
    //en la sucursal B no hay vendedores; este puesto tambien es de Ventas
    const e4 = await crearEmpleado(ds(), { sucursalId: sucursales.sucursalB.id, puestoId: 7 });
    incluir(e1, e2, e3, e4);
    const seguridad = await publicarParaTodos('Seguridad', { obligatorio: true, horas: 2.5 });
    const extra = await publicarParaTodos('Extra');
    await aprobar(e1, seguridad);
    await completarMaterial(e2, seguridad);
    await ds().query(`UPDATE cursos SET fecha_limite = (now() AT TIME ZONE 'America/Mexico_City')::date - 1 WHERE id = $1`, [seguridad]);
    return { ...sucursales, servicio, ventas, jefe, vendedor, e1, e2, e3, e4, seguridad, extra };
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

  it('el desglose por área cambia con los filtros', async () => {
    const { sucursalB, extra } = await escenario();
    const areas = (await pedir('desglose', superCookie, { nivel: 'area' }).expect(200)).body;
    expect(areas).toEqual([
      {
        id: PUESTOS.jefe.areaId,
        nombre: 'Servicio',
        cumplimientoObligatorios: { parte: 1, total: 2 },
        vencidas: 1,
        participacion: { parte: 2, total: 2 },
        certificados: 1,
        horas: 2.5,
        aprobacionPrimerIntento: { parte: 1, total: 1 },
        promedioCalificacion: 100,
        intentosCalificados: 1,
      },
      {
        id: PUESTOS.vendedor.areaId,
        nombre: 'Ventas',
        cumplimientoObligatorios: { parte: 0, total: 2 },
        vencidas: 2,
        participacion: { parte: 0, total: 2 },
        certificados: 0,
        horas: 0,
        aprobacionPrimerIntento: { parte: 0, total: 0 },
        promedioCalificacion: null,
        intentosCalificados: 0,
      },
    ]);

    const soloB = (await pedir('desglose', superCookie, { nivel: 'area', sucursalId: sucursalB.id }).expect(200)).body;
    expect(soloB).toEqual([expect.objectContaining({ nombre: 'Ventas', cumplimientoObligatorios: { parte: 0, total: 1 }, participacion: { parte: 0, total: 1 } })]);

    const soloExtra = (await pedir('desglose', superCookie, { nivel: 'area', cursoId: extra }).expect(200)).body;
    expect(soloExtra.map((a: { cumplimientoObligatorios: unknown }) => a.cumplimientoObligatorios)).toEqual([
      { parte: 0, total: 0 },
      { parte: 0, total: 0 },
    ]);
  });

  it('desglose por empresa, sucursal y puesto: los totales cuadran con el consolidado', async () => {
    const { empresaA, empresaB, sucursalA, ventas, vendedor } = await escenario();
    const resumen = (await pedir('resumen', superCookie).expect(200)).body;
    const ids = (filas: { id: number }[]) => filas.map((g) => g.id).sort((a, b) => a - b);
    const empresas = (await pedir('desglose', superCookie, { nivel: 'empresa' }).expect(200)).body;
    expect(ids(empresas)).toEqual([empresaA.id, empresaB.id]);
    const suma = (clave: 'parte' | 'total') => empresas.reduce((t: number, e: { cumplimientoObligatorios: Record<string, number> }) => t + e.cumplimientoObligatorios[clave], 0);
    //se suman conteos, no se promedian porcentajes
    expect({ parte: suma('parte'), total: suma('total') }).toEqual(resumen.cumplimientoObligatorios);
    expect(empresas.find((e: { id: number }) => e.id === empresaA.id)).toMatchObject({ cumplimientoObligatorios: { parte: 1, total: 3 }, vencidas: 2 });

    const sucursales = (await pedir('desglose', superCookie, { nivel: 'sucursal', empresaId: empresaA.id }).expect(200)).body;
    expect(sucursales.map((g: { id: number }) => g.id)).toEqual([sucursalA.id]);

    //el eje no se filtra por si mismo ni por los niveles mas finos
    const todasLasSucursales = ids((await pedir('desglose', superCookie, { nivel: 'sucursal' }).expect(200)).body);
    expect(todasLasSucursales.length).toBeGreaterThan(1);
    expect(ids((await pedir('desglose', superCookie, { nivel: 'sucursal', sucursalId: sucursalA.id }).expect(200)).body)).toEqual(todasLasSucursales);
    expect(ids((await pedir('desglose', superCookie, { nivel: 'empresa', empresaId: empresaA.id }).expect(200)).body)).toEqual([empresaA.id, empresaB.id]);
    const porSucursal = (await pedir('desglose', superCookie, { nivel: 'sucursal' }).expect(200)).body;
    expect((await pedir('desglose', superCookie, { nivel: 'sucursal', areaId: ventas.id, puestoId: vendedor.id }).expect(200)).body).toEqual(porSucursal);

    //el puesto conserva el area elegida e ignora su propio filtro
    const puestos = (await pedir('desglose', superCookie, { nivel: 'puesto', areaId: ventas.id, puestoId: vendedor.id }).expect(200)).body;
    expect(puestos.map((p: { id: number }) => p.id)).toEqual([7, vendedor.id]);
    expect(puestos[1]).toMatchObject({ nombre: vendedor.nombre, cumplimientoObligatorios: { parte: 0, total: 1 } });
  });

  it('el administrador compara sus sucursales, pero no empresas ni marcas', async () => {
    const { adminB, sucursalB } = await escenario();
    const cookie = await iniciarSesion(e2e.app, adminB);
    expect((await pedir('desglose', cookie, { nivel: 'empresa' }).expect(403)).body.code).toBe('NIVEL_NO_PERMITIDO');
    await pedir('desglose', cookie, { nivel: 'marca' }).expect(403);
    const sucursales = (await pedir('desglose', cookie, { nivel: 'sucursal' }).expect(200)).body;
    expect(sucursales.map((g: { id: number }) => g.id)).toEqual([sucursalB.id]);
    await pedir('desglose', cookie, { nivel: 'otro' }).expect(400);
  });

  it('los filtros de área, puesto y curso reducen los indicadores de estado', async () => {
    const { servicio, vendedor, extra } = await escenario();
    const porArea = (await pedir('resumen', superCookie, { areaId: servicio.id }).expect(200)).body;
    expect(porArea.cumplimientoObligatorios).toEqual({ parte: 1, total: 2 });
    expect(porArea.contexto.empleadosActivos).toBe(2);

    const porPuesto = (await pedir('resumen', superCookie, { puestoId: vendedor.id }).expect(200)).body;
    expect(porPuesto.vencidas).toEqual({ asignaciones: 1, empleados: 1 });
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
    expect((await pedir('resumen', superCookie, { desde: '2020-01-01', hasta: '2026-01-01' }).expect(422)).body.code).toBe('PERIODO_DEMASIADO_LARGO');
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
    await ds().query(`UPDATE progreso_materiales SET primera_consulta_en = now() - interval '3 days' WHERE empleado_id = $1`, [e1.id]);
    const resumen = (await pedir('resumen', superCookie).expect(200)).body;
    expect(resumen.diasParaCompletar).toBe(3);
    expect((await pedir('tiempos', superCookie).expect(200)).body).toEqual([{ id: seguridad, titulo: 'Seguridad', diasPromedio: 3, certificados: 1 }]);
  });

  it('las opciones de filtros traen las áreas y puestos con personas y los cursos con datos en el alcance', async () => {
    const { adminB, seguridad, extra } = await escenario();
    const borrador = await crearCurso(ds(), { titulo: 'Sin publicar' });
    const opciones = (await pedir('opciones', await iniciarSesion(e2e.app, adminB)).expect(200)).body;
    expect(opciones.areas).toEqual([{ id: PUESTOS.vendedor.areaId, nombre: 'Ventas' }]);
    expect(opciones.puestos).toEqual([{ id: 7, nombre: expect.any(String), areaIds: [PUESTOS.vendedor.areaId] }]);
    expect(opciones.cursos.map((c: { id: string }) => c.id).sort()).toEqual([seguridad, extra].sort());
    expect(opciones.cursos.map((c: { id: string }) => c.id)).not.toContain(borrador.id);
  });

  it('los cursos de las opciones siguen al área y al puesto elegidos, sin salir del alcance', async () => {
    const { servicio, ventas, jefe, vendedor, sucursalB, seguridad, extra } = await escenario();
    const soloJefes = await publicarParaTodos('Recepción de vehículos', { puestoId: jefe.id });
    const soloVentas = await publicarParaTodos('Cierre de ventas', { areaId: ventas.id });
    const cursos = async (consulta: Record<string, string | number>) =>
      (await pedir('opciones', superCookie, consulta).expect(200)).body.cursos.map((c: { id: string }) => c.id).sort();

    expect(await cursos({})).toEqual([seguridad, extra, soloJefes, soloVentas].sort());
    expect(await cursos({ areaId: servicio.id })).toEqual([seguridad, extra, soloJefes].sort());
    expect(await cursos({ areaId: ventas.id, puestoId: vendedor.id })).toEqual([seguridad, extra, soloVentas].sort());
    //en la sucursal B solo hay alguien de Ventas: los cursos de jefes no aparecen aunque se elija el puesto
    expect(await cursos({ sucursalId: sucursalB.id, puestoId: jefe.id })).toEqual([]);
    //el curso elegido no se filtra a si mismo: la lista sigue completa para cambiarlo
    expect(await cursos({ areaId: servicio.id, cursoId: seguridad })).toEqual([seguridad, extra, soloJefes].sort());
  });

  it('el selector de la barra superior también filtra certificados', async () => {
    const { empresaA, sucursalB } = await escenario();
    const certificados = (consulta: Record<string, string | number>) => http().get('/api/v1/certificados').query(consulta).set('Cookie', superCookie).expect(200);
    expect((await certificados({ empresaId: empresaA.id })).body.meta.total).toBe(1);
    expect((await certificados({ sucursalId: sucursalB.id })).body.meta.total).toBe(0);
  });

  it('los certificados e intentos de quien está de baja cuentan; él ya no', async () => {
    const { e1 } = await escenario();
    const sab = e2e.app.get(SabRepository);
    const personasDe = sab.personasDe.bind(sab);
    const conBaja = vi
      .spyOn(sab, 'personasDe')
      .mockImplementation(async (...args) => (await personasDe(...args)).map((p) => (p.idUsuario === e1.sabUsuarioId ? { ...p, activo: false } : p)));
    const resumen = (await pedir('resumen', superCookie).expect(200)).body;
    const areas = (await pedir('desglose', superCookie, { nivel: 'area' }).expect(200)).body;
    conBaja.mockRestore();
    expect(resumen).toMatchObject({ contexto: { empleadosActivos: 3 }, cumplimientoObligatorios: { parte: 0, total: 3 }, certificados: { actual: 1 } });
    expect(resumen.aprobacionPrimerIntento.actual).toEqual({ parte: 1, total: 1 });
    expect(areas[0]).toMatchObject({ nombre: 'Servicio', participacion: { parte: 1, total: 1 }, certificados: 1, horas: 2.5 });
  });

  describe('Listas para actuar', () => {
    const lista = async (tipo: string, cookie = superCookie, query: Record<string, string | number> = {}) => (await pedir(`listas/${tipo}`, cookie, query).expect(200)).body;

    it('rezagados: obligatorias vencidas o sin iniciar, sin salir del alcance', async () => {
      const { e2, e3, e4, adminB } = await escenario();
      //Seguridad vencio ayer: e2, e3 y e4 lo deben; e1 ya lo aprobo
      const filas = await lista('rezagados');
      expect(filas.map((f: { sabUsuarioId: number }) => f.sabUsuarioId).sort((x: number, y: number) => x - y)).toEqual([e2, e3, e4].map((e) => e.sabUsuarioId).sort((x, y) => x - y));
      expect(filas[0]).toMatchObject({ vencidas: 1, sinIniciar: 0, puesto: expect.any(String), sucursal: expect.any(String) });

      const soloB = await lista('rezagados', await iniciarSesion(e2e.app, adminB));
      expect(soloB.map((f: { sabUsuarioId: number }) => f.sabUsuarioId)).toEqual([e4.sabUsuarioId]);
    });

    it('por vencer: cursos sin completar que vencen en los próximos días del aviso', async () => {
      const { extra } = await escenario();
      await ds().query(`UPDATE cursos SET fecha_limite = (now() AT TIME ZONE 'America/Mexico_City')::date + 3 WHERE id = $1`, [extra]);
      const filas = await lista('por-vencer');
      //Seguridad ya vencio: no esta por vencer
      expect(filas).toEqual([{ id: extra, titulo: 'Extra', venceEl: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), empleados: 4 }]);
    });

    it('menor finalización: solo cursos con al menos 5 asignaciones, de menor a mayor', async () => {
      const { sucursalA, jefe, seguridad, extra } = await escenario();
      expect(await lista('menor-finalizacion')).toEqual([]);
      incluir(await crearEmpleado(ds(), { sucursalId: sucursalA.id, puestoId: jefe.id }));
      expect(await lista('menor-finalizacion')).toEqual([
        { id: extra, titulo: 'Extra', completadas: 0, asignadas: 5 },
        { id: seguridad, titulo: 'Seguridad', completadas: 1, asignadas: 5 },
      ]);
    });

    it('abandono: en proceso y sin actividad en 30 días', async () => {
      const { seguridad, e2 } = await escenario();
      expect(await lista('abandono')).toEqual([]);
      await ds().query(`UPDATE progreso_materiales SET ultima_consulta_en = now() - interval '40 days' WHERE empleado_id = $1`, [e2.id]);
      expect(await lista('abandono')).toEqual([{ id: seguridad, titulo: 'Seguridad', abandonadas: 1, enProceso: 1 }]);
    });

    it('reprobación: evaluaciones con al menos 5 intentos en el periodo', async () => {
      const { seguridad, e2, e3, e4 } = await escenario();
      expect(await lista('reprobacion')).toEqual([]);
      const [{ id: finalId }] = await ds().query(`SELECT id FROM evaluaciones WHERE curso_id = $1`, [seguridad]);
      for (const [empleado, numero] of [[e2, 1], [e2, 2], [e3, 1], [e4, 1]] as const) {
        await ds().query(
          `INSERT INTO intentos (evaluacion_id, empleado_id, numero, finalizado_en, calificacion, aprobado) VALUES ($1, $2, $3, now(), 40, false)`,
          [finalId, empleado.id, numero],
        );
      }
      //el de e1 aprobo al primer intento
      expect(await lista('reprobacion')).toEqual([
        { id: finalId, titulo: expect.any(String), curso: 'Seguridad', intentos: 5, reprobados: 4, intentosParaAprobar: 1 },
      ]);
    });

    it('consultados y mayor avance', async () => {
      const { seguridad, e1, e2 } = await escenario();
      await ds().query(`UPDATE progreso_materiales SET total_consultas = 7 WHERE empleado_id = $1`, [e2.id]);
      const consultados = await lista('consultados');
      expect(consultados[0]).toMatchObject({ curso: 'Seguridad', consultas: 8, empleados: 2 });
      expect(consultados[0].id).toBe((await ds().query(`SELECT m.id FROM materiales m JOIN temas t ON t.id = m.tema_id WHERE t.curso_id = $1`, [seguridad]))[0].id);

      //e1: Seguridad con certificado (100) y Extra sin avance (0)
      const avance = await lista('mayor-avance');
      expect(avance[0]).toMatchObject({ sabUsuarioId: e1.sabUsuarioId, nombre: e1.nombre, avance: 50, cursos: 2 });
      expect(avance.map((f: { sabUsuarioId: number }) => f.sabUsuarioId)).toContain(e2.sabUsuarioId);
    });

    it('resumen del empleado: el suyo en el inicio y el de otro en su ficha, solo en el alcance', async () => {
      const { e1, e2, adminB } = await escenario();
      const cookieE1 = await iniciarSesion(e2e.app, e1);
      const propio = (await http().get('/api/v1/mis-cursos/resumen').set('Cookie', cookieE1).expect(200)).body;
      expect(propio).toEqual({
        obligatorios: 1,
        obligatoriosPendientes: 0,
        proximoVencimiento: null,
        asignados: 2,
        sinIniciar: 1,
        enProceso: 0,
        vencidos: 0,
        completados: 1,
        porVencer: 0,
        certificados: 1,
        horas: 2.5,
      });

      //e2 empezo Seguridad pero ya vencio: cuenta como vencido, no en proceso
      const ficha = (await http().get(`/api/v1/empleados/${e2.sabUsuarioId}/resumen`).set('Cookie', superCookie).expect(200)).body;
      expect(ficha).toMatchObject({ obligatoriosPendientes: 1, vencidos: 1, enProceso: 0, sinIniciar: 1, certificados: 0, horas: 0 });
      expect(ficha.proximoVencimiento).toEqual({ fecha: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), vencido: true });

      const cookieB = await iniciarSesion(e2e.app, adminB);
      await http().get(`/api/v1/empleados/${e2.sabUsuarioId}/resumen`).set('Cookie', cookieB).expect(404);
    });

    it('una lista que no existe es 400', async () => {
      await pedir('listas/otra', superCookie).expect(400);
    });
  });
});
