import request from 'supertest';
import { PERMISOS } from '../src/common/constants/permisos.js';
import { AsignacionesService } from '../src/modules/asignaciones/asignaciones.service.js';
import { crearAppE2e, type AppE2e } from './e2e/app.js';
import { limpiarBase } from './e2e/base-de-datos.js';
import {
  crearAdministrador,
  crearArea,
  crearContenidoMinimo,
  crearCurso,
  crearDosSucursales,
  crearEmpleado,
  crearEmpresa,
  crearMarca,
  crearPuesto,
  crearSucursal,
  obtenerSuperusuario,
} from './e2e/fabricas.js';
import { iniciarSesion } from './e2e/sesion.js';

describe('Destinos y plazos', () => {
  let e2e: AppE2e;
  let superCookie: string;
  const http = () => request(e2e.app.getHttpServer());

  beforeAll(async () => {
    e2e = await crearAppE2e();
  });

  beforeEach(async () => {
    await limpiarBase(e2e.dataSource);
    superCookie = await iniciarSesion(e2e.app, await obtenerSuperusuario(e2e.dataSource));
  });

  afterAll(async () => {
    await limpiarBase(e2e.dataSource);
    await e2e.app.close();
  });

  // "Hoy + dias" en la zona de la plataforma, igual que lo calcula la API
  async function hoyMas(dias: number): Promise<string> {
    const [{ fecha }] = await e2e.dataSource.query(`SELECT to_char((now() AT TIME ZONE $1)::date + $2::int, 'YYYY-MM-DD') AS fecha`, [
      process.env.TZ ?? 'America/Mexico_City',
      dias,
    ]);
    return fecha;
  }

  async function cursoConContenido() {
    const curso = await crearCurso(e2e.dataSource);
    await crearContenidoMinimo(e2e.dataSource, curso.id);
    return curso;
  }

  const agregar = (cursoId: string, datos: Record<string, unknown>, cookie = superCookie) =>
    http().post(`/api/v1/cursos/${cursoId}/destinos`).set('Cookie', cookie).send(datos);

  const publicar = (cursoId: string) => http().post(`/api/v1/cursos/${cursoId}/publicar`).set('Cookie', superCookie).expect(200);

  async function asignaciones(cursoId: string): Promise<Record<string, { asignadoEn: Date; fechaLimite: string | null }>> {
    const filas: { empleado_id: string; asignado_en: Date; fecha_limite: string | null }[] = await e2e.dataSource.query(
      `SELECT empleado_id, asignado_en, to_char(fecha_limite, 'YYYY-MM-DD') AS fecha_limite FROM cursos_asignaciones WHERE curso_id = $1`,
      [cursoId],
    );
    return Object.fromEntries(filas.map((f) => [f.empleado_id, { asignadoEn: f.asignado_en, fechaLimite: f.fecha_limite }]));
  }

  describe('Agregar y ver destinos', () => {
    it('el superusuario agrega destinos de cada tipo y ve a cuántos empleados activos llega cada uno, aun en borrador', async () => {
      const { empresaA, marca, sucursalA, sucursalB } = await crearDosSucursales(e2e.dataSource);
      const asesor = await crearPuesto(e2e.dataSource, { nombre: 'Asesor de servicio' });
      const vendedor = await crearPuesto(e2e.dataSource, { nombre: 'Vendedor' });
      const asesorA = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id, puestoId: asesor.id });
      await crearEmpleado(e2e.dataSource, { sucursalId: sucursalB.id, puestoId: asesor.id });
      await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id, puestoId: vendedor.id });
      const curso = await crearCurso(e2e.dataSource);

      const marcaAsesor = await agregar(curso.id, { tipo: 'MARCA', marcaId: marca.id, puestoId: asesor.id, diasParaCompletar: 30 }).expect(201);
      expect(marcaAsesor.body).toMatchObject({
        tipo: 'MARCA',
        marca: { id: marca.id, nombre: marca.nombre },
        puesto: { id: asesor.id, nombre: 'Asesor de servicio' },
        empresa: null,
        sucursal: null,
        diasParaCompletar: 30,
        empleados: 2,
        puedeRetirar: true,
        creadoPor: 'Superusuario Pruebas',
      });
      await agregar(curso.id, { tipo: 'TODOS' }).expect(201);
      await agregar(curso.id, { tipo: 'EMPRESA', empresaId: empresaA.id }).expect(201);
      await agregar(curso.id, { tipo: 'SUCURSAL', sucursalId: sucursalA.id, areaId: vendedor.areaId }).expect(201);
      await agregar(curso.id, { tipo: 'EMPLEADO', empleadoId: asesorA.empleadoId }).expect(201);

      const lista = await http().get(`/api/v1/cursos/${curso.id}/destinos`).set('Cookie', superCookie).expect(200);
      expect(lista.body.map((d: { tipo: string; empleados: number }) => [d.tipo, d.empleados])).toEqual([
        ['MARCA', 2],
        ['TODOS', 3],
        ['EMPRESA', 2],
        ['SUCURSAL', 1],
        ['EMPLEADO', 1],
      ]);
      expect(lista.body[2].empresa).toEqual({ id: empresaA.id, nombre: empresaA.nombre });
      expect(lista.body[3].sucursal).toMatchObject({ id: sucursalA.id, empresa: empresaA.nombre });
      expect(lista.body[4].empleado).toMatchObject({ id: asesorA.empleadoId, numeroEmpleado: asesorA.numeroEmpleado });

      //en borrador todavia no llega a nadie
      const asignados = await http().get(`/api/v1/cursos/${curso.id}/asignados`).set('Cookie', superCookie).expect(200);
      expect(asignados.body.meta.total).toBe(0);
    });

    it('rechaza el tipo sin su dato, datos de otro tipo, área y puesto juntos y filtro en un empleado (400)', async () => {
      const { marca, sucursalA } = await crearDosSucursales(e2e.dataSource);
      const puesto = await crearPuesto(e2e.dataSource);
      const empleado = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id });
      const curso = await crearCurso(e2e.dataSource);

      for (const datos of [
        { tipo: 'MARCA' },
        { tipo: 'TODOS', marcaId: marca.id },
        { tipo: 'SUCURSAL', sucursalId: sucursalA.id, marcaId: marca.id },
        { tipo: 'MARCA', marcaId: marca.id, areaId: puesto.areaId, puestoId: puesto.id },
        { tipo: 'EMPLEADO', empleadoId: empleado.empleadoId, puestoId: puesto.id },
      ]) {
        const respuesta = await agregar(curso.id, datos).expect(400);
        expect(respuesta.body.code).toBe('DESTINO_INVALIDO');
      }
      await agregar(curso.id, { tipo: 'OTRO' }).expect(400);
      await agregar(curso.id, { tipo: 'TODOS', diasParaCompletar: 0 }).expect(400);
      await agregar(curso.id, { tipo: 'TODOS', creadoPor: 'otro' }).expect(400);
    });

    it('rechaza referencias que no existen o están inactivas, y áreas o puestos inactivos (422)', async () => {
      const curso = await crearCurso(e2e.dataSource);
      const empresa = await crearEmpresa(e2e.dataSource, { activo: false });
      const marca = await crearMarca(e2e.dataSource, { activo: false });
      const area = await crearArea(e2e.dataSource, { activo: false });
      const puesto = await crearPuesto(e2e.dataSource, { activo: false });

      const codigo = async (datos: Record<string, unknown>) => (await agregar(curso.id, datos).expect(422)).body.code;
      expect(await codigo({ tipo: 'EMPRESA', empresaId: empresa.id })).toBe('EMPRESA_INACTIVA');
      expect(await codigo({ tipo: 'MARCA', marcaId: marca.id })).toBe('MARCA_INACTIVA');
      expect(await codigo({ tipo: 'MARCA', marcaId: '00000000-0000-4000-8000-000000000000' })).toBe('MARCA_NO_ENCONTRADA');
      expect(await codigo({ tipo: 'TODOS', areaId: area.id })).toBe('AREA_INACTIVA');
      expect(await codigo({ tipo: 'TODOS', puestoId: puesto.id })).toBe('PUESTO_INACTIVO');
    });

    it('no repite un destino, aunque cambien sus días (409 DESTINO_DUPLICADO)', async () => {
      const { marca } = await crearDosSucursales(e2e.dataSource);
      const curso = await crearCurso(e2e.dataSource);
      await agregar(curso.id, { tipo: 'MARCA', marcaId: marca.id, diasParaCompletar: 30 }).expect(201);
      const repetido = await agregar(curso.id, { tipo: 'MARCA', marcaId: marca.id, diasParaCompletar: 15 }).expect(409);
      expect(repetido.body.code).toBe('DESTINO_DUPLICADO');
    });

    it('un curso usa fecha fija o días por destino, nunca las dos', async () => {
      const curso = await crearCurso(e2e.dataSource);
      //se lee antes de armar la peticion: supertest no admite otra peticion a medio armar
      const fecha = async (fechaLimite: string | null, estado: number) => {
        const { actualizadoEn } = (await http().get(`/api/v1/cursos/${curso.id}`).set('Cookie', superCookie).expect(200)).body;
        return http().patch(`/api/v1/cursos/${curso.id}`).set('Cookie', superCookie).send({ fechaLimite, actualizadoEn }).expect(estado);
      };

      await fecha('2026-12-31', 200);
      const conDias = await agregar(curso.id, { tipo: 'TODOS', diasParaCompletar: 30 }).expect(422);
      expect(conDias.body.code).toBe('DESTINO_DIAS_CON_FECHA_FIJA');
      const destino = await agregar(curso.id, { tipo: 'TODOS' }).expect(201);
      await http().delete(`/api/v1/destinos/${destino.body.id}`).set('Cookie', superCookie).expect(204);

      await fecha(null, 200);
      await agregar(curso.id, { tipo: 'TODOS', diasParaCompletar: 30 }).expect(201);
      const fija = await fecha('2026-12-31', 422);
      expect(fija.body.code).toBe('CURSO_FECHA_LIMITE_CON_DIAS');
    });
  });

  describe('A quién llega y su plazo', () => {
    it('"marca Volkswagen, puesto Asesor de servicio" con 30 días llega a los asesores de las dos empresas y no a los vendedores; un asesor dado de alta después tiene sus 30 días completos', async () => {
      const { marca, sucursalA, sucursalB } = await crearDosSucursales(e2e.dataSource);
      const asesor = await crearPuesto(e2e.dataSource, { nombre: 'Asesor de servicio' });
      const vendedor = await crearPuesto(e2e.dataSource, { nombre: 'Vendedor' });
      const asesorA = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id, puestoId: asesor.id });
      const asesorB = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalB.id, puestoId: asesor.id });
      await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id, puestoId: vendedor.id });
      const curso = await cursoConContenido();
      const destino = await agregar(curso.id, { tipo: 'MARCA', marcaId: marca.id, puestoId: asesor.id, diasParaCompletar: 30 }).expect(201);

      await publicar(curso.id);
      const asignados = await http().get(`/api/v1/cursos/${curso.id}/asignados`).set('Cookie', superCookie).expect(200);
      expect(asignados.body.meta.total).toBe(2);
      expect(asignados.body.data.map((a: { empleadoId: string }) => a.empleadoId).sort()).toEqual(
        [asesorA.empleadoId, asesorB.empleadoId].sort(),
      );
      expect(asignados.body.data[0]).toMatchObject({ fechaLimite: await hoyMas(30), destinoIds: [destino.body.id], puesto: 'Asesor de servicio' });
      expect(asignados.body.data[0].asignadoEn).toEqual(expect.any(String));

      //el primero lo recibio hace 20 dias: le quedan 10
      await e2e.dataSource.query(
        `UPDATE cursos_asignaciones SET asignado_en = now() - interval '20 days', fecha_limite = $1 WHERE empleado_id = $2`,
        [await hoyMas(10), asesorA.empleadoId],
      );
      const nuevo = await http()
        .post('/api/v1/empleados')
        .set('Cookie', superCookie)
        .send({
          sucursalId: sucursalA.id,
          puestoId: asesor.id,
          nombres: 'Nuevo',
          apellidoPaterno: 'Asesor',
          numeroEmpleado: 'N-1',
          fechaIngreso: '2026-10-01',
          passwordTemporal: 'Temporal2026',
        })
        .expect(201);
      const fechas = await asignaciones(curso.id);
      expect(fechas[nuevo.body.id].fechaLimite).toBe(await hoyMas(30));
      expect(fechas[asesorA.empleadoId].fechaLimite).toBe(await hoyMas(10));
    });

    it('con varios destinos con días vale el más corto para quien recibe el curso por primera vez', async () => {
      const { marca, sucursalA } = await crearDosSucursales(e2e.dataSource);
      const empleado = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id });
      const curso = await cursoConContenido();
      await agregar(curso.id, { tipo: 'MARCA', marcaId: marca.id, diasParaCompletar: 30 }).expect(201);
      await agregar(curso.id, { tipo: 'SUCURSAL', sucursalId: sucursalA.id, diasParaCompletar: 20 }).expect(201);
      await publicar(curso.id);
      expect((await asignaciones(curso.id))[empleado.empleadoId].fechaLimite).toBe(await hoyMas(20));
    });

    it('un destino que cambia el plazo de quien ya tiene el curso pide decidir: 409 con a quiénes afecta y por qué destino', async () => {
      const { marca, sucursalA, sucursalB } = await crearDosSucursales(e2e.dataSource);
      const empleadoA = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id });
      await crearEmpleado(e2e.dataSource, { sucursalId: sucursalB.id });
      const curso = await cursoConContenido();
      const porMarca = await agregar(curso.id, { tipo: 'MARCA', marcaId: marca.id, diasParaCompletar: 20 }).expect(201);
      await publicar(curso.id);

      const conflicto = await agregar(curso.id, { tipo: 'SUCURSAL', sucursalId: sucursalA.id, diasParaCompletar: 10 }).expect(409);
      expect(conflicto.body).toMatchObject({
        code: 'DESTINO_CAMBIA_PLAZOS',
        detalle: { total: 1, porDestino: [{ destinoId: porMarca.body.id, empleados: 1 }], nuevaFecha: await hoyMas(10) },
      });
      //no se guardo nada
      const destinos = await http().get(`/api/v1/cursos/${curso.id}/destinos`).set('Cookie', superCookie).expect(200);
      expect(destinos.body).toHaveLength(1);
      expect((await asignaciones(curso.id))[empleadoA.empleadoId].fechaLimite).toBe(await hoyMas(20));
    });

    it('CONSERVAR deja la fecha de quien ya tiene el curso y CAMBIAR le da los días desde hoy; a los demás no los toca', async () => {
      const { marca, sucursalA, sucursalB } = await crearDosSucursales(e2e.dataSource);
      const empleadoA = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id });
      const empleadoB = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalB.id });
      const curso = await cursoConContenido();
      await agregar(curso.id, { tipo: 'MARCA', marcaId: marca.id, diasParaCompletar: 20 }).expect(201);
      await publicar(curso.id);
      //lo recibio hace 15 dias: le quedan 5
      await e2e.dataSource.query(
        `UPDATE cursos_asignaciones SET asignado_en = now() - interval '15 days', fecha_limite = $1::date WHERE curso_id = $2`,
        [await hoyMas(5), curso.id],
      );

      await agregar(curso.id, { tipo: 'SUCURSAL', sucursalId: sucursalA.id, diasParaCompletar: 10, plazoExistente: 'CONSERVAR' }).expect(201);
      expect((await asignaciones(curso.id))[empleadoA.empleadoId].fechaLimite).toBe(await hoyMas(5));

      await agregar(curso.id, { tipo: 'EMPLEADO', empleadoId: empleadoA.empleadoId, diasParaCompletar: 10, plazoExistente: 'CAMBIAR' }).expect(201);
      const fechas = await asignaciones(curso.id);
      expect(fechas[empleadoA.empleadoId].fechaLimite).toBe(await hoyMas(10));
      expect(fechas[empleadoB.empleadoId].fechaLimite).toBe(await hoyMas(5));
    });

    it('no pide decidir si el curso está en borrador, si el destino no tiene días o si da el mismo plazo', async () => {
      const { marca, sucursalA } = await crearDosSucursales(e2e.dataSource);
      const empleado = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id });
      const curso = await cursoConContenido();
      await agregar(curso.id, { tipo: 'MARCA', marcaId: marca.id, diasParaCompletar: 20 }).expect(201);
      await agregar(curso.id, { tipo: 'SUCURSAL', sucursalId: sucursalA.id, diasParaCompletar: 10 }).expect(201);
      await publicar(curso.id);

      await agregar(curso.id, { tipo: 'EMPLEADO', empleadoId: empleado.empleadoId }).expect(201);
      await agregar(curso.id, { tipo: 'TODOS', diasParaCompletar: 10 }).expect(201);
      expect((await asignaciones(curso.id))[empleado.empleadoId].fechaLimite).toBe(await hoyMas(10));
    });

    describe('Igualar los destinos que chocan', () => {
      //centro: el que choca y otro que solo esta en su sucursal; pedro: lo recibe por el destino nuevo
      async function choque(diasCentro: number | null) {
        const { sucursalA, sucursalB, marca } = await crearDosSucursales(e2e.dataSource);
        const puesto = await crearPuesto(e2e.dataSource);
        const juan = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id, puestoId: puesto.id });
        const ana = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id });
        const pedro = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalB.id, puestoId: puesto.id });
        const curso = await cursoConContenido();
        const centro = await agregar(curso.id, {
          tipo: 'SUCURSAL',
          sucursalId: sucursalA.id,
          ...(diasCentro === null ? {} : { diasParaCompletar: diasCentro }),
        }).expect(201);
        await publicar(curso.id);
        //ya lo tenian desde hace 20 dias
        await e2e.dataSource.query(`UPDATE cursos_asignaciones SET asignado_en = now() - interval '20 days' WHERE curso_id = $1`, [curso.id]);
        const vendedor = { tipo: 'MARCA', marcaId: marca.id, puestoId: puesto.id, diasParaCompletar: 15 };
        return { sucursalA, puesto, juan, ana, pedro, curso, centro, vendedor };
      }

      const diasDe = async (cursoId: string) => {
        const { body } = await http().get(`/api/v1/cursos/${cursoId}/destinos`).set('Cookie', superCookie).expect(200);
        return (body as { diasParaCompletar: number | null }[]).map((d) => d.diasParaCompletar);
      };

      it('el 409 dice cuántos destinos cambian y a cuántos empleados más afecta', async () => {
        const { curso, vendedor } = await choque(30);
        const conflicto = await agregar(curso.id, vendedor).expect(409);
        expect(conflicto.body.detalle).toMatchObject({ total: 1, igualar: { destinos: 1, otrosEmpleados: 1, permitido: true } });
      });

      it('deja a los destinos con los mismos días y a todos sus empleados con esos días desde hoy', async () => {
        const { curso, vendedor, juan, ana } = await choque(30);
        await agregar(curso.id, { ...vendedor, plazoExistente: 'IGUALAR' }).expect(201);

        expect(await diasDe(curso.id)).toEqual([15, 15]);
        const fechas = await asignaciones(curso.id);
        expect(fechas[juan.empleadoId].fechaLimite).toBe(await hoyMas(15));
        expect(fechas[ana.empleadoId].fechaLimite).toBe(await hoyMas(15));
      });

      it('también iguala a un destino con más tiempo que el nuevo: mandan los días del nuevo', async () => {
        const { curso, vendedor, ana } = await choque(5);
        await agregar(curso.id, { ...vendedor, plazoExistente: 'IGUALAR' }).expect(201);

        expect(await diasDe(curso.id)).toEqual([15, 15]);
        expect((await asignaciones(curso.id))[ana.empleadoId].fechaLimite).toBe(await hoyMas(15));
      });

      it('a un destino sin plazo le pone los días y sus empleados reciben fecha límite', async () => {
        const { curso, vendedor, ana } = await choque(null);
        expect((await asignaciones(curso.id))[ana.empleadoId].fechaLimite).toBeNull();

        await agregar(curso.id, { ...vendedor, plazoExistente: 'IGUALAR' }).expect(201);

        expect(await diasDe(curso.id)).toEqual([15, 15]);
        expect((await asignaciones(curso.id))[ana.empleadoId].fechaLimite).toBe(await hoyMas(15));
      });

      it('no toca los destinos que no chocan ni a sus empleados', async () => {
        const { curso, vendedor, juan } = await choque(30);
        const { sucursalB } = await crearDosSucursales(e2e.dataSource);
        const otro = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalB.id });
        const aparte = await agregar(curso.id, { tipo: 'EMPLEADO', empleadoId: otro.empleadoId, diasParaCompletar: 40 }).expect(201);
        const fechaOtro = (await asignaciones(curso.id))[otro.empleadoId].fechaLimite;

        await agregar(curso.id, { ...vendedor, plazoExistente: 'IGUALAR' }).expect(201);

        const { body } = await http().get(`/api/v1/cursos/${curso.id}/destinos`).set('Cookie', superCookie).expect(200);
        expect((body as { id: string; diasParaCompletar: number }[]).find((d) => d.id === aparte.body.id)?.diasParaCompletar).toBe(40);
        const fechas = await asignaciones(curso.id);
        expect(fechas[otro.empleadoId].fechaLimite).toBe(fechaOtro);
        expect(fechas[juan.empleadoId].fechaLimite).toBe(await hoyMas(15));
      });

      it('un administrador no iguala si choca con un destino del superusuario: permitido false y 403 sin guardar nada', async () => {
        const { sucursalA, puesto, curso, juan } = await choque(30);
        const admin = await crearAdministrador(e2e.dataSource, {
          permisos: [PERMISOS.CURSOS_GESTIONAR, PERMISOS.CURSOS_ASIGNAR],
          sucursalIds: [sucursalA.id],
        });
        const cookie = await iniciarSesion(e2e.app, admin);
        const datos = { tipo: 'SUCURSAL', sucursalId: sucursalA.id, puestoId: puesto.id, diasParaCompletar: 15 };
        const antes = (await asignaciones(curso.id))[juan.empleadoId].fechaLimite;

        const conflicto = await agregar(curso.id, datos, cookie).expect(409);
        expect(conflicto.body.detalle.igualar.permitido).toBe(false);

        const prohibido = await agregar(curso.id, { ...datos, plazoExistente: 'IGUALAR' }, cookie).expect(403);
        expect(prohibido.body.code).toBe('DESTINO_NO_IGUALABLE');
        expect(await diasDe(curso.id)).toEqual([30]);
        expect((await asignaciones(curso.id))[juan.empleadoId].fechaLimite).toBe(antes);

        await agregar(curso.id, { ...datos, plazoExistente: 'CAMBIAR' }, cookie).expect(201);
      });

      it('un administrador iguala si todos los destinos que chocan son suyos', async () => {
        const { sucursalA } = await crearDosSucursales(e2e.dataSource);
        const puesto = await crearPuesto(e2e.dataSource);
        const juan = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id, puestoId: puesto.id });
        const admin = await crearAdministrador(e2e.dataSource, {
          permisos: [PERMISOS.CURSOS_GESTIONAR, PERMISOS.CURSOS_ASIGNAR],
          sucursalIds: [sucursalA.id],
        });
        const cookie = await iniciarSesion(e2e.app, admin);
        const curso = await crearCurso(e2e.dataSource, { creadoPor: admin.id });
        await crearContenidoMinimo(e2e.dataSource, curso.id);
        await agregar(curso.id, { tipo: 'SUCURSAL', sucursalId: sucursalA.id, diasParaCompletar: 30 }, cookie).expect(201);
        await publicar(curso.id);

        const datos = { tipo: 'SUCURSAL', sucursalId: sucursalA.id, puestoId: puesto.id, diasParaCompletar: 15 };
        const conflicto = await agregar(curso.id, datos, cookie).expect(409);
        expect(conflicto.body.detalle.igualar.permitido).toBe(true);

        await agregar(curso.id, { ...datos, plazoExistente: 'IGUALAR' }, cookie).expect(201);
        expect(await diasDe(curso.id)).toEqual([15, 15]);
        expect((await asignaciones(curso.id))[juan.empleadoId].fechaLimite).toBe(await hoyMas(15));
      });
    });

    it('plazoExistente inválido responde 400', async () => {
      const curso = await cursoConContenido();
      await agregar(curso.id, { tipo: 'TODOS', diasParaCompletar: 10, plazoExistente: 'RECORTAR' }).expect(400);
    });

    it('con fecha fija del curso la asignación no guarda plazo y la lista muestra la del curso; sin días ni fecha no vence', async () => {
      const { sucursalA } = await crearDosSucursales(e2e.dataSource);
      const empleado = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id });
      const fijo = await cursoConContenido();
      await e2e.dataSource.query(`UPDATE cursos SET fecha_limite = '2026-12-31' WHERE id = $1`, [fijo.id]);
      const libre = await cursoConContenido();
      for (const curso of [fijo, libre]) {
        await agregar(curso.id, { tipo: 'TODOS' }).expect(201);
        await publicar(curso.id);
      }

      expect((await asignaciones(fijo.id))[empleado.empleadoId].fechaLimite).toBeNull();
      const asignados = await http().get(`/api/v1/cursos/${fijo.id}/asignados`).set('Cookie', superCookie).expect(200);
      expect(asignados.body.data[0].fechaLimite).toBe('2026-12-31');
      expect((await asignaciones(libre.id))[empleado.empleadoId].fechaLimite).toBeNull();
    });

    it('retirar el destino quita la asignación de quien ya no coincide; si vuelve a recibirlo, su plazo empieza de nuevo', async () => {
      const { sucursalA, sucursalB } = await crearDosSucursales(e2e.dataSource);
      const empleadoA = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id });
      const empleadoB = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalB.id });
      const curso = await cursoConContenido();
      const destinoA = await agregar(curso.id, { tipo: 'SUCURSAL', sucursalId: sucursalA.id, diasParaCompletar: 30 }).expect(201);
      await agregar(curso.id, { tipo: 'SUCURSAL', sucursalId: sucursalB.id }).expect(201);
      await publicar(curso.id);
      await e2e.dataSource.query(`UPDATE cursos_asignaciones SET asignado_en = now() - interval '20 days' WHERE empleado_id = $1`, [
        empleadoA.empleadoId,
      ]);

      await http().delete(`/api/v1/destinos/${destinoA.body.id}`).set('Cookie', superCookie).expect(204);
      expect(Object.keys(await asignaciones(curso.id))).toEqual([empleadoB.empleadoId]);

      await agregar(curso.id, { tipo: 'SUCURSAL', sucursalId: sucursalA.id, diasParaCompletar: 30 }).expect(201);
      const nueva = (await asignaciones(curso.id))[empleadoA.empleadoId];
      expect(nueva.fechaLimite).toBe(await hoyMas(30));
      expect(Date.now() - nueva.asignadoEn.getTime()).toBeLessThan(60_000);
    });

    it('archivar y reactivar el curso conserva la fecha de asignación', async () => {
      const { sucursalA } = await crearDosSucursales(e2e.dataSource);
      const empleado = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id });
      const curso = await cursoConContenido();
      await agregar(curso.id, { tipo: 'TODOS', diasParaCompletar: 30 }).expect(201);
      await publicar(curso.id);
      await e2e.dataSource.query(`UPDATE cursos_asignaciones SET fecha_limite = '2026-11-01' WHERE empleado_id = $1`, [empleado.empleadoId]);

      await http().post(`/api/v1/cursos/${curso.id}/archivar`).set('Cookie', superCookie).expect(200);
      await http().post(`/api/v1/cursos/${curso.id}/reactivar`).set('Cookie', superCookie).expect(200);
      expect((await asignaciones(curso.id))[empleado.empleadoId].fechaLimite).toBe('2026-11-01');
    });

    it('cambiar de puesto, cambiar la marca de la sucursal o reactivar a un empleado actualiza sus cursos', async () => {
      const { marca, sucursalA } = await crearDosSucursales(e2e.dataSource);
      const asesor = await crearPuesto(e2e.dataSource);
      const vendedor = await crearPuesto(e2e.dataSource);
      const empleado = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id, puestoId: vendedor.id });
      const curso = await cursoConContenido();
      await agregar(curso.id, { tipo: 'MARCA', marcaId: marca.id, puestoId: asesor.id, diasParaCompletar: 15 }).expect(201);
      await publicar(curso.id);
      expect(await asignaciones(curso.id)).toEqual({});

      await http().patch(`/api/v1/empleados/${empleado.empleadoId}`).set('Cookie', superCookie).send({ puestoId: asesor.id }).expect(200);
      expect((await asignaciones(curso.id))[empleado.empleadoId].fechaLimite).toBe(await hoyMas(15));

      const otraMarca = await crearMarca(e2e.dataSource);
      await http().patch(`/api/v1/sucursales/${sucursalA.id}`).set('Cookie', superCookie).send({ marcaId: otraMarca.id }).expect(200);
      expect(await asignaciones(curso.id)).toEqual({});

      await http().patch(`/api/v1/sucursales/${sucursalA.id}`).set('Cookie', superCookie).send({ marcaId: marca.id }).expect(200);
      await http().post(`/api/v1/usuarios/${empleado.id}/desactivar`).set('Cookie', superCookie).expect(200);
      //una baja conserva la fecha; al reactivarlo sigue igual
      const antes = (await asignaciones(curso.id))[empleado.empleadoId];
      await http().post(`/api/v1/usuarios/${empleado.id}/activar`).set('Cookie', superCookie).expect(200);
      expect((await asignaciones(curso.id))[empleado.empleadoId]).toEqual(antes);
    });

    it('la tarea diaria agrega la fecha que falte', async () => {
      const { sucursalA } = await crearDosSucursales(e2e.dataSource);
      const empleado = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id });
      const curso = await cursoConContenido();
      await agregar(curso.id, { tipo: 'TODOS', diasParaCompletar: 7 }).expect(201);
      await publicar(curso.id);
      await e2e.dataSource.query(`DELETE FROM cursos_asignaciones`);

      await e2e.app.get(AsignacionesService).sincronizarTodo();
      expect((await asignaciones(curso.id))[empleado.empleadoId].fechaLimite).toBe(await hoyMas(7));
    });

    it('no se desactiva un puesto con destinos', async () => {
      const puesto = await crearPuesto(e2e.dataSource);
      const curso = await crearCurso(e2e.dataSource);
      await agregar(curso.id, { tipo: 'TODOS', puestoId: puesto.id }).expect(201);
      const respuesta = await http().post(`/api/v1/puestos/${puesto.id}/desactivar`).set('Cookie', superCookie).expect(409);
      expect(respuesta.body.code).toBe('PUESTO_CON_DESTINOS');
    });
  });

  describe('Permisos y alcance del administrador', () => {
    async function asignador() {
      const escenario = await crearDosSucursales(e2e.dataSource);
      const admin = await crearAdministrador(e2e.dataSource, {
        permisos: [PERMISOS.CURSOS_GESTIONAR, PERMISOS.CURSOS_ASIGNAR],
        sucursalIds: [escenario.sucursalA.id],
      });
      const curso = await crearCurso(e2e.dataSource, { creadoPor: admin.id });
      return { ...escenario, admin, curso, cookie: await iniciarSesion(e2e.app, admin) };
    }

    it('sin "Asignar cursos" no ve ni agrega destinos (403)', async () => {
      const { sucursalA } = await crearDosSucursales(e2e.dataSource);
      const admin = await crearAdministrador(e2e.dataSource, { permisos: [PERMISOS.CURSOS_GESTIONAR], sucursalIds: [sucursalA.id] });
      const curso = await crearCurso(e2e.dataSource, { creadoPor: admin.id });
      const cookie = await iniciarSesion(e2e.app, admin);
      await http().get(`/api/v1/cursos/${curso.id}/destinos`).set('Cookie', cookie).expect(403);
      await agregar(curso.id, { tipo: 'SUCURSAL', sucursalId: sucursalA.id }, cookie).expect(403);
      await http().get(`/api/v1/cursos/${curso.id}/asignados`).set('Cookie', cookie).expect(403);
    });

    it('solo crea destinos de sus sucursales y de sus empleados; nunca todos, empresa ni marca', async () => {
      const { cookie, curso, empresaA, marca, sucursalA, sucursalB } = await asignador();
      const propio = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id });
      const ajeno = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalB.id });

      for (const datos of [{ tipo: 'TODOS' }, { tipo: 'EMPRESA', empresaId: empresaA.id }, { tipo: 'MARCA', marcaId: marca.id }]) {
        expect((await agregar(curso.id, datos, cookie).expect(403)).body.code).toBe('DESTINO_FUERA_DE_ALCANCE');
      }
      expect((await agregar(curso.id, { tipo: 'SUCURSAL', sucursalId: sucursalB.id }, cookie).expect(404)).body.code).toBe(
        'SUCURSAL_NO_ENCONTRADA',
      );
      expect((await agregar(curso.id, { tipo: 'EMPLEADO', empleadoId: ajeno.empleadoId }, cookie).expect(404)).body.code).toBe(
        'EMPLEADO_NO_ENCONTRADO',
      );
      await agregar(curso.id, { tipo: 'SUCURSAL', sucursalId: sucursalA.id }, cookie).expect(201);
      await agregar(curso.id, { tipo: 'EMPLEADO', empleadoId: propio.empleadoId }, cookie).expect(201);
    });

    it('no ve los destinos de un curso que no llega a sus sucursales (404); cuando llega, lo ve', async () => {
      const { cookie, sucursalA } = await asignador();
      const ajeno = await crearCurso(e2e.dataSource);
      await http().get(`/api/v1/cursos/${ajeno.id}/destinos`).set('Cookie', cookie).expect(404);
      await agregar(ajeno.id, { tipo: 'SUCURSAL', sucursalId: sucursalA.id }, cookie).expect(404);
      const destino = await agregar(ajeno.id, { tipo: 'SUCURSAL', sucursalId: sucursalA.id }).expect(201);
      await http().get(`/api/v1/cursos/${ajeno.id}/destinos`).set('Cookie', cookie).expect(200);
      expect((await http().delete(`/api/v1/destinos/${destino.body.id}`).set('Cookie', cookie).expect(403)).body.code).toBe(
        'DESTINO_NO_RETIRABLE',
      );
    });

    it('retira los destinos de sus sucursales que puso un administrador, pero no los del superusuario', async () => {
      const { cookie, curso, sucursalA } = await asignador();
      const empleado = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id });
      const propio = await agregar(curso.id, { tipo: 'SUCURSAL', sucursalId: sucursalA.id }, cookie).expect(201);
      const delSuper = await agregar(curso.id, { tipo: 'EMPLEADO', empleadoId: empleado.empleadoId }).expect(201);

      const lista = await http().get(`/api/v1/cursos/${curso.id}/destinos`).set('Cookie', cookie).expect(200);
      expect(lista.body.map((d: { puedeRetirar: boolean }) => d.puedeRetirar)).toEqual([true, false]);

      const rechazo = await http().delete(`/api/v1/destinos/${delSuper.body.id}`).set('Cookie', cookie).expect(403);
      expect(rechazo.body.code).toBe('DESTINO_NO_RETIRABLE');
      await http().delete(`/api/v1/destinos/${propio.body.id}`).set('Cookie', cookie).expect(204);
    });

    it('a quién llega y el conteo de cada destino solo incluyen sus sucursales', async () => {
      const { admin, cookie, marca, sucursalA, sucursalB } = await asignador();
      await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id });
      await crearEmpleado(e2e.dataSource, { sucursalId: sucursalB.id });
      const otra = await crearSucursal(e2e.dataSource, { empresaId: sucursalA.empresaId, marcaId: marca.id });
      await crearEmpleado(e2e.dataSource, { sucursalId: otra.id });
      const curso = await cursoConContenido();
      await e2e.dataSource.query(`UPDATE cursos SET creado_por = $1 WHERE id = $2`, [admin.id, curso.id]);
      await agregar(curso.id, { tipo: 'MARCA', marcaId: marca.id }).expect(201);
      await publicar(curso.id);

      const destinos = await http().get(`/api/v1/cursos/${curso.id}/destinos`).set('Cookie', cookie).expect(200);
      expect(destinos.body[0].empleados).toBe(1);
      const delSuper = await http().get(`/api/v1/cursos/${curso.id}/destinos`).set('Cookie', superCookie).expect(200);
      expect(delSuper.body[0].empleados).toBe(3);

      const asignados = await http().get(`/api/v1/cursos/${curso.id}/asignados`).set('Cookie', cookie).expect(200);
      expect(asignados.body.meta.total).toBe(1);
      expect(asignados.body.data[0].sucursal).toBe('Sucursal A');
    });
  });
  describe('Asignar cursos desde el empleado', () => {
    const asignables = (empleadoId: string, cookie = superCookie, query = '') =>
      http().get(`/api/v1/empleados/${empleadoId}/cursos-asignables${query}`).set('Cookie', cookie);
    const asignar = (empleadoId: string, datos: Record<string, unknown>, cookie = superCookie) =>
      http().post(`/api/v1/empleados/${empleadoId}/cursos`).set('Cookie', cookie).send(datos);

    it('lista solo los publicados, marca los que ya recibe y asigna varios a la vez con su plazo; la fecha fija se conserva', async () => {
      const { sucursalA } = await crearDosSucursales(e2e.dataSource);
      const empleado = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id });
      const conDias = await crearCurso(e2e.dataSource, { titulo: 'Atención al cliente', estado: 'PUBLICADO' });
      const conFecha = await crearCurso(e2e.dataSource, { titulo: 'Seguridad en el taller', estado: 'PUBLICADO' });
      await e2e.dataSource.query(`UPDATE cursos SET fecha_limite = '2030-12-31' WHERE id = $1`, [conFecha.id]);
      const yaLoTiene = await crearCurso(e2e.dataSource, { titulo: 'Inducción', estado: 'PUBLICADO' });
      await agregar(yaLoTiene.id, { tipo: 'SUCURSAL', sucursalId: sucursalA.id }).expect(201);
      const borrador = await crearCurso(e2e.dataSource, { titulo: 'Borrador' });

      const antes = await asignables(empleado.empleadoId).expect(200);
      expect(antes.body.meta.total).toBe(3);
      const asignado = Object.fromEntries(antes.body.data.map((c: { id: string; asignado: boolean }) => [c.id, c.asignado]));
      expect(asignado).toEqual({ [conDias.id]: false, [conFecha.id]: false, [yaLoTiene.id]: true });
      const buscado = await asignables(empleado.empleadoId, superCookie, '?search=taller').expect(200);
      expect(buscado.body.data.map((c: { id: string }) => c.id)).toEqual([conFecha.id]);

      await asignar(empleado.empleadoId, { cursoIds: [conDias.id, conFecha.id], diasParaCompletar: 15 }).expect(204);
      expect((await asignaciones(conDias.id))[empleado.empleadoId].fechaLimite).toBe(await hoyMas(15));
      expect((await asignaciones(conFecha.id))[empleado.empleadoId].fechaLimite).toBeNull();
      const destinos = await http().get(`/api/v1/cursos/${conFecha.id}/destinos`).set('Cookie', superCookie).expect(200);
      expect(destinos.body).toEqual([expect.objectContaining({ tipo: 'EMPLEADO', diasParaCompletar: null, empleados: 1 })]);

      const despues = await asignables(empleado.empleadoId).expect(200);
      expect(despues.body.data.every((c: { asignado: boolean }) => c.asignado)).toBe(true);

      expect((await asignar(empleado.empleadoId, { cursoIds: [yaLoTiene.id] }).expect(409)).body.code).toBe('CURSO_YA_ASIGNADO');
      expect((await asignar(empleado.empleadoId, { cursoIds: [borrador.id] }).expect(422)).body.code).toBe('CURSO_NO_PUBLICADO');
    });

    it('si un curso no se puede asignar, no se asigna ninguno', async () => {
      const { sucursalA } = await crearDosSucursales(e2e.dataSource);
      const empleado = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id });
      const publicado = await crearCurso(e2e.dataSource, { estado: 'PUBLICADO' });
      const borrador = await crearCurso(e2e.dataSource);

      await asignar(empleado.empleadoId, { cursoIds: [publicado.id, borrador.id] }).expect(422);
      expect(await asignaciones(publicado.id)).toEqual({});
    });

    it('rechaza una lista vacía, cursos repetidos, ids inválidos y días fuera de rango (400)', async () => {
      const { sucursalA } = await crearDosSucursales(e2e.dataSource);
      const empleado = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id });
      const curso = await crearCurso(e2e.dataSource, { estado: 'PUBLICADO' });
      for (const datos of [
        { cursoIds: [] },
        { cursoIds: [curso.id, curso.id] },
        { cursoIds: ['no-es-uuid'] },
        { cursoIds: [curso.id], diasParaCompletar: 0 },
      ]) {
        await asignar(empleado.empleadoId, datos).expect(400);
      }
    });

    it('un empleado dado de baja no recibe cursos (422)', async () => {
      const { sucursalA } = await crearDosSucursales(e2e.dataSource);
      const empleado = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id });
      const curso = await crearCurso(e2e.dataSource, { estado: 'PUBLICADO' });
      await e2e.dataSource.query(`UPDATE usuarios SET activo = false WHERE id = $1`, [empleado.id]);
      expect((await asignar(empleado.empleadoId, { cursoIds: [curso.id] }).expect(422)).body.code).toBe('EMPLEADO_INACTIVO');
    });

    it('el administrador asigna a sus empleados los cursos que ve; un empleado ajeno o un curso que no ve responden 404, y sin permiso 403', async () => {
      const { sucursalA, sucursalB } = await crearDosSucursales(e2e.dataSource);
      const admin = await crearAdministrador(e2e.dataSource, { permisos: [PERMISOS.CURSOS_ASIGNAR], sucursalIds: [sucursalA.id] });
      const cookie = await iniciarSesion(e2e.app, admin);
      const propio = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id });
      const ajeno = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalB.id });
      const visible = await crearCurso(e2e.dataSource, { estado: 'PUBLICADO' });
      await agregar(visible.id, { tipo: 'SUCURSAL', sucursalId: sucursalA.id }).expect(201);
      const otroVisible = await crearCurso(e2e.dataSource, { estado: 'PUBLICADO', creadoPor: admin.id });
      const noVisible = await crearCurso(e2e.dataSource, { estado: 'PUBLICADO' });

      const lista = await asignables(propio.empleadoId, cookie).expect(200);
      expect(lista.body.data.map((c: { id: string }) => c.id).sort()).toEqual([visible.id, otroVisible.id].sort());

      expect((await asignables(ajeno.empleadoId, cookie).expect(404)).body.code).toBe('EMPLEADO_NO_ENCONTRADO');
      expect((await asignar(ajeno.empleadoId, { cursoIds: [otroVisible.id] }, cookie).expect(404)).body.code).toBe('EMPLEADO_NO_ENCONTRADO');
      await asignar(propio.empleadoId, { cursoIds: [noVisible.id] }, cookie).expect(404);
      await asignar(propio.empleadoId, { cursoIds: [otroVisible.id] }, cookie).expect(204);
      expect(Object.keys(await asignaciones(otroVisible.id))).toEqual([propio.empleadoId]);

      const sinPermiso = await crearAdministrador(e2e.dataSource, { permisos: [PERMISOS.EMPLEADOS_GESTIONAR], sucursalIds: [sucursalA.id] });
      const cookieSinPermiso = await iniciarSesion(e2e.app, sinPermiso);
      await asignables(propio.empleadoId, cookieSinPermiso).expect(403);
      await asignar(propio.empleadoId, { cursoIds: [visible.id] }, cookieSinPermiso).expect(403);
    });
  });
});
