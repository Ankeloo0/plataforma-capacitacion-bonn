import { ServiceUnavailableException } from '@nestjs/common';
import request from 'supertest';
import { PERMISOS } from '../src/common/constants/permisos.js';
import { type PersonaSab, SabRepository } from '../src/modules/sab/sab.repository.js';
import { AsignacionesService } from '../src/modules/asignaciones/asignaciones.service.js';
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
  vigentes,
} from './e2e/fabricas.js';
import { crearUsuario, PERSONAS } from './e2e/personas-sab.js';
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

  afterEach(() => {
    vi.restoreAllMocks();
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

  const editar = (id: string, datos: Record<string, unknown>, cookie = superCookie) =>
    http().put(`/api/v1/destinos/${id}`).set('Cookie', cookie).send(datos);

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
      const { empresaA, marca, sucursalA } = await crearDosSucursales(e2e.dataSource);
      const { asesor, vendedor } = PUESTOS;
      const asesorA = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id });
      const curso = await crearCurso(e2e.dataSource);
      const cuantas = async (cumple?: Parameters<typeof vigentes>[1]) => (await vigentes(e2e.app, cumple)).length;
      const asesoresDeMarca = await cuantas((p) => p.idMarca === marca.id && p.idPuesto === asesor.id);

      const marcaAsesor = await agregar(curso.id, { tipo: 'MARCA', marcaId: marca.id, puestoId: asesor.id, diasParaCompletar: 30 }).expect(201);
      expect(marcaAsesor.body).toMatchObject({
        tipo: 'MARCA',
        marca: { id: marca.id, nombre: 'Volkswagen' },
        puesto: { id: asesor.id, nombre: 'Asesor de servicio' },
        empresa: null,
        sucursal: null,
        diasParaCompletar: 30,
        empleados: asesoresDeMarca,
        puedeRetirar: true,
        creadoPor: 'Gerente Con rol Administrador',
      });
      await agregar(curso.id, { tipo: 'TODOS' }).expect(201);
      await agregar(curso.id, { tipo: 'EMPRESA', empresaId: empresaA.id }).expect(201);
      await agregar(curso.id, { tipo: 'SUCURSAL', sucursalId: sucursalA.id, areaId: vendedor.areaId }).expect(201);
      await agregar(curso.id, { tipo: 'EMPLEADO', sabUsuarioId: asesorA.sabUsuarioId }).expect(201);

      const lista = await http().get(`/api/v1/cursos/${curso.id}/destinos`).set('Cookie', superCookie).expect(200);
      expect(lista.body.map((d: { tipo: string; empleados: number }) => [d.tipo, d.empleados])).toEqual([
        ['MARCA', asesoresDeMarca],
        ['TODOS', await cuantas()],
        ['EMPRESA', await cuantas((p) => p.idEmpresa === empresaA.id)],
        ['SUCURSAL', await cuantas((p) => p.idSucursal === sucursalA.id && p.idDepartamento === vendedor.areaId)],
        ['EMPLEADO', 1],
      ]);
      expect(lista.body[2].empresa).toEqual({ id: empresaA.id, nombre: 'Automotriz Bonn' });
      expect(lista.body[3].sucursal).toMatchObject({ id: sucursalA.id, empresa: 'Automotriz Bonn' });
      expect(lista.body[4].empleado).toMatchObject({ sabUsuarioId: asesorA.sabUsuarioId, numeroEmpleado: asesorA.numeroEmpleado });

      //en borrador todavia no llega a nadie
      const asignados = await http().get(`/api/v1/cursos/${curso.id}/asignados`).set('Cookie', superCookie).expect(200);
      expect(asignados.body.meta.total).toBe(0);
    });

    it('rechaza el tipo sin su dato, datos de otro tipo, área y puesto juntos y filtro en un empleado (400)', async () => {
      const { marca, sucursalA } = await crearDosSucursales(e2e.dataSource);
      const puesto = PUESTOS.asesor;
      const empleado = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id });
      const curso = await crearCurso(e2e.dataSource);

      for (const datos of [
        { tipo: 'MARCA' },
        { tipo: 'TODOS', marcaId: marca.id },
        { tipo: 'SUCURSAL', sucursalId: sucursalA.id, marcaId: marca.id },
        { tipo: 'MARCA', marcaId: marca.id, areaId: puesto.areaId, puestoId: puesto.id },
        { tipo: 'EMPLEADO', sabUsuarioId: empleado.sabUsuarioId, puestoId: puesto.id },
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
      const sab = e2e.app.get(SabRepository);
      const inactivo = [{ id: 77, nombre: 'Inactivo', activo: false }];
      vi.spyOn(sab, 'listarMarcas').mockResolvedValue(inactivo);
      vi.spyOn(sab, 'listarDepartamentos').mockResolvedValue(inactivo);
      vi.spyOn(sab, 'listarPuestos').mockResolvedValue(inactivo);

      const codigo = async (datos: Record<string, unknown>) => (await agregar(curso.id, datos).expect(422)).body.code;
      expect(await codigo({ tipo: 'EMPRESA', empresaId: 5 })).toBe('EMPRESA_INACTIVA');
      expect(await codigo({ tipo: 'SUCURSAL', sucursalId: 9 })).toBe('SUCURSAL_INACTIVA');
      expect(await codigo({ tipo: 'MARCA', marcaId: 77 })).toBe('MARCA_INACTIVA');
      expect(await codigo({ tipo: 'MARCA', marcaId: 999 })).toBe('MARCA_NO_ENCONTRADA');
      expect(await codigo({ tipo: 'TODOS', areaId: 77 })).toBe('AREA_INACTIVA');
      expect(await codigo({ tipo: 'TODOS', puestoId: 77 })).toBe('PUESTO_INACTIVO');
    });

    it('un destino cuyo catálogo ya no está en SAB se sigue viendo y se puede retirar', async () => {
      const curso = await crearCurso(e2e.dataSource);
      const destino = await agregar(curso.id, { tipo: 'MARCA', marcaId: 1 }).expect(201);
      vi.spyOn(e2e.app.get(SabRepository), 'listarMarcas').mockResolvedValue([]);
      const lista = await http().get(`/api/v1/cursos/${curso.id}/destinos`).set('Cookie', superCookie).expect(200);
      expect(lista.body[0].marca).toEqual({ id: 1, nombre: 'No disponible en SAB' });
      await http().delete(`/api/v1/destinos/${destino.body.id}`).set('Cookie', superCookie).expect(204);
    });

    it('si SAB no responde, no se publica ni se guarda nada (503)', async () => {
      const curso = await cursoConContenido();
      vi.spyOn(e2e.app.get(SabRepository), 'personasVigentes').mockRejectedValue(new ServiceUnavailableException({ code: 'SAB_NO_DISPONIBLE' }));
      await agregar(curso.id, { tipo: 'TODOS' }).expect(503);
      await http().post(`/api/v1/cursos/${curso.id}/publicar`).set('Cookie', superCookie).expect(503);
      const [{ estado, destinos }] = await e2e.dataSource.query(
        `SELECT estado, (SELECT count(*)::int FROM cursos_destinos) AS destinos FROM cursos WHERE id = $1`,
        [curso.id],
      );
      expect({ estado, destinos }).toEqual({ estado: 'BORRADOR', destinos: 0 });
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
    it('"marca Volkswagen, puesto Asesor de servicio" con 30 días llega a los asesores de las dos empresas y no a los vendedores; un asesor nuevo en SAB tiene sus 30 días completos', async () => {
      const { marca, sucursalA, sucursalB } = await crearDosSucursales(e2e.dataSource);
      const { asesor, vendedor } = PUESTOS;
      const asesorA = { ...PERSONAS.sucursal2, id: await crearUsuario(e2e.dataSource, PERSONAS.sucursal2) };
      const asesorB = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalB.id, puestoId: asesor.id });
      const nuevo = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalB.id, puestoId: asesor.id });
      const otro = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id, puestoId: vendedor.id });
      const curso = await cursoConContenido();
      const destino = await agregar(curso.id, { tipo: 'MARCA', marcaId: marca.id, puestoId: asesor.id, diasParaCompletar: 30 }).expect(201);

      //el nuevo todavia no esta en SAB
      const todas = await e2e.app.get(SabRepository).personasVigentes({ sinLimite: true, sucursalIds: [] });
      const sab = vi.spyOn(e2e.app.get(SabRepository), 'personasVigentes');
      sab.mockResolvedValue(todas.filter((p) => p.idUsuario !== nuevo.sabUsuarioId));
      await publicar(curso.id);
      const recibieron = await asignaciones(curso.id);
      expect(recibieron).toHaveProperty(asesorA.id);
      expect(recibieron).toHaveProperty(asesorB.id);
      expect(recibieron).not.toHaveProperty(otro.id);
      expect(recibieron).not.toHaveProperty(nuevo.id);

      //el primero lo recibio hace 20 dias: le quedan 10
      await e2e.dataSource.query(
        `UPDATE cursos_asignaciones SET asignado_en = now() - interval '20 days', fecha_limite = $1 WHERE empleado_id = $2`,
        [await hoyMas(10), asesorA.id],
      );
      sab.mockRestore();
      await e2e.app.get(AsignacionesService).sincronizarTodo();
      const fechas = await asignaciones(curso.id);
      expect(fechas[nuevo.id].fechaLimite).toBe(await hoyMas(30));
      expect(fechas[asesorA.id].fechaLimite).toBe(await hoyMas(10));

      const ver = (consulta: string) => http().get(`/api/v1/cursos/${curso.id}/asignados${consulta}`).set('Cookie', superCookie).expect(200);
      const asesores = await vigentes(e2e.app, (p) => p.idMarca === marca.id && p.idPuesto === asesor.id);
      const pagina = (await ver('?page=2&limit=5')).body;
      expect(pagina.meta.total).toBe(asesores.length);
      //por apellido, como los ordena SAB
      expect(pagina.data.map((a: { sabUsuarioId: number }) => a.sabUsuarioId)).toEqual(asesores.slice(5, 10).map((p) => p.idUsuario));
      expect(pagina.data[0]).toMatchObject({ destinoIds: [destino.body.id], puesto: 'Asesor de servicio', asignadoEn: expect.any(String) });
      const buscado = (await ver(`?search=${asesorA.numeroEmpleado}`)).body;
      expect(buscado.data.map((a: { sabUsuarioId: number }) => a.sabUsuarioId)).toEqual([asesorA.sabUsuarioId]);
    });

    it('con varios destinos con días vale el más corto para quien recibe el curso por primera vez', async () => {
      const { marca, sucursalA } = await crearDosSucursales(e2e.dataSource);
      const empleado = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id });
      const curso = await cursoConContenido();
      await agregar(curso.id, { tipo: 'MARCA', marcaId: marca.id, diasParaCompletar: 30 }).expect(201);
      await agregar(curso.id, { tipo: 'SUCURSAL', sucursalId: sucursalA.id, diasParaCompletar: 20 }).expect(201);
      await publicar(curso.id);
      expect((await asignaciones(curso.id))[empleado.id].fechaLimite).toBe(await hoyMas(20));
    });

    it('un destino que cambia el plazo de quien ya tiene el curso pide decidir: 409 con a quiénes afecta y por qué destino', async () => {
      const { marca, sucursalA, sucursalB } = await crearDosSucursales(e2e.dataSource);
      const empleadoA = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id });
      await crearEmpleado(e2e.dataSource, { sucursalId: sucursalB.id });
      const curso = await cursoConContenido();
      const porMarca = await agregar(curso.id, { tipo: 'MARCA', marcaId: marca.id, diasParaCompletar: 20 }).expect(201);
      await publicar(curso.id);

      const enA = (await vigentes(e2e.app, (p) => p.idSucursal === sucursalA.id)).length;
      const conflicto = await agregar(curso.id, { tipo: 'SUCURSAL', sucursalId: sucursalA.id, diasParaCompletar: 10 }).expect(409);
      expect(conflicto.body).toMatchObject({
        code: 'DESTINO_CAMBIA_PLAZOS',
        detalle: { total: enA, porDestino: [{ destinoId: porMarca.body.id, empleados: enA }], nuevaFecha: await hoyMas(10) },
      });
      //no se guardo nada
      const destinos = await http().get(`/api/v1/cursos/${curso.id}/destinos`).set('Cookie', superCookie).expect(200);
      expect(destinos.body).toHaveLength(1);
      expect((await asignaciones(curso.id))[empleadoA.id].fechaLimite).toBe(await hoyMas(20));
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
      expect((await asignaciones(curso.id))[empleadoA.id].fechaLimite).toBe(await hoyMas(5));

      await agregar(curso.id, { tipo: 'EMPLEADO', sabUsuarioId: empleadoA.sabUsuarioId, diasParaCompletar: 10, plazoExistente: 'CAMBIAR' }).expect(201);
      const fechas = await asignaciones(curso.id);
      expect(fechas[empleadoA.id].fechaLimite).toBe(await hoyMas(10));
      expect(fechas[empleadoB.id].fechaLimite).toBe(await hoyMas(5));
    });

    it('no pide decidir si el curso está en borrador, si el destino no tiene días o si da el mismo plazo', async () => {
      const { marca, sucursalA } = await crearDosSucursales(e2e.dataSource);
      const empleado = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id });
      const curso = await cursoConContenido();
      await agregar(curso.id, { tipo: 'MARCA', marcaId: marca.id, diasParaCompletar: 20 }).expect(201);
      await agregar(curso.id, { tipo: 'SUCURSAL', sucursalId: sucursalA.id, diasParaCompletar: 10 }).expect(201);
      await publicar(curso.id);

      await agregar(curso.id, { tipo: 'EMPLEADO', sabUsuarioId: empleado.sabUsuarioId }).expect(201);
      await agregar(curso.id, { tipo: 'EMPRESA', empresaId: 3, diasParaCompletar: 5 }).expect(201);
      expect((await asignaciones(curso.id))[empleado.id].fechaLimite).toBe(await hoyMas(10));
    });

    describe('Igualar los destinos que chocan', () => {
      //centro: el que choca y otro que solo esta en su sucursal; pedro: lo recibe por el destino nuevo
      async function choque(diasCentro: number | null) {
        const { sucursalA, marca } = await crearDosSucursales(e2e.dataSource);
        const puesto = PUESTOS.vendedor;
        const juan = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id, puestoId: puesto.id });
        const ana = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id, puestoId: PUESTOS.jefe.id });
        const pedro = await crearEmpleado(e2e.dataSource, { sucursalId: 2, puestoId: puesto.id });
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
        const enA = await vigentes(e2e.app, (p) => p.idSucursal === 1);
        const asesores = enA.filter((p) => p.idPuesto === PUESTOS.vendedor.id).length;
        expect(conflicto.body.detalle).toMatchObject({
          total: asesores,
          igualar: { destinos: 1, otrosEmpleados: enA.length - asesores, permitido: true },
        });
      });

      it('deja a los destinos con los mismos días y a todos sus empleados con esos días desde hoy', async () => {
        const { curso, vendedor, juan, ana } = await choque(30);
        await agregar(curso.id, { ...vendedor, plazoExistente: 'IGUALAR' }).expect(201);

        expect(await diasDe(curso.id)).toEqual([15, 15]);
        const fechas = await asignaciones(curso.id);
        expect(fechas[juan.id].fechaLimite).toBe(await hoyMas(15));
        expect(fechas[ana.id].fechaLimite).toBe(await hoyMas(15));
      });

      it('también iguala a un destino con más tiempo que el nuevo: mandan los días del nuevo', async () => {
        const { curso, vendedor, ana } = await choque(5);
        await agregar(curso.id, { ...vendedor, plazoExistente: 'IGUALAR' }).expect(201);

        expect(await diasDe(curso.id)).toEqual([15, 15]);
        expect((await asignaciones(curso.id))[ana.id].fechaLimite).toBe(await hoyMas(15));
      });

      it('a un destino sin plazo le pone los días y sus empleados reciben fecha límite', async () => {
        const { curso, vendedor, ana } = await choque(null);
        expect((await asignaciones(curso.id))[ana.id].fechaLimite).toBeNull();

        await agregar(curso.id, { ...vendedor, plazoExistente: 'IGUALAR' }).expect(201);

        expect(await diasDe(curso.id)).toEqual([15, 15]);
        expect((await asignaciones(curso.id))[ana.id].fechaLimite).toBe(await hoyMas(15));
      });

      it('no toca los destinos que no chocan ni a sus empleados', async () => {
        const { curso, vendedor, juan } = await choque(30);
        const otro = await crearEmpleado(e2e.dataSource, { sucursalId: 4 });
        const aparte = await agregar(curso.id, { tipo: 'EMPLEADO', sabUsuarioId: otro.sabUsuarioId, diasParaCompletar: 40 }).expect(201);
        const fechaOtro = (await asignaciones(curso.id))[otro.id].fechaLimite;

        await agregar(curso.id, { ...vendedor, plazoExistente: 'IGUALAR' }).expect(201);

        const { body } = await http().get(`/api/v1/cursos/${curso.id}/destinos`).set('Cookie', superCookie).expect(200);
        expect((body as { id: string; diasParaCompletar: number }[]).find((d) => d.id === aparte.body.id)?.diasParaCompletar).toBe(40);
        const fechas = await asignaciones(curso.id);
        expect(fechas[otro.id].fechaLimite).toBe(fechaOtro);
        expect(fechas[juan.id].fechaLimite).toBe(await hoyMas(15));
      });

      it('un administrador no iguala si choca con un destino del superusuario: permitido false y 403 sin guardar nada', async () => {
        const { sucursalA, puesto, curso, juan } = await choque(30);
        const admin = await crearAdministrador(e2e.dataSource, {
          permisos: [PERMISOS.CURSOS_GESTIONAR, PERMISOS.CURSOS_ASIGNAR],
          sucursalIds: [sucursalA.id],
        });
        const cookie = await iniciarSesion(e2e.app, admin);
        const datos = { tipo: 'SUCURSAL', sucursalId: sucursalA.id, puestoId: puesto.id, diasParaCompletar: 15 };
        const antes = (await asignaciones(curso.id))[juan.id].fechaLimite;

        const conflicto = await agregar(curso.id, datos, cookie).expect(409);
        expect(conflicto.body.detalle.igualar.permitido).toBe(false);

        const prohibido = await agregar(curso.id, { ...datos, plazoExistente: 'IGUALAR' }, cookie).expect(403);
        expect(prohibido.body.code).toBe('DESTINO_NO_IGUALABLE');
        expect(await diasDe(curso.id)).toEqual([30]);
        expect((await asignaciones(curso.id))[juan.id].fechaLimite).toBe(antes);

        await agregar(curso.id, { ...datos, plazoExistente: 'CAMBIAR' }, cookie).expect(201);
      });

      it('un administrador iguala si todos los destinos que chocan son suyos', async () => {
        const { sucursalA } = await crearDosSucursales(e2e.dataSource);
        const puesto = PUESTOS.jefe;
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
        expect((await asignaciones(curso.id))[juan.id].fechaLimite).toBe(await hoyMas(15));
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

      expect((await asignaciones(fijo.id))[empleado.id].fechaLimite).toBeNull();
      const asignados = await http().get(`/api/v1/cursos/${fijo.id}/asignados`).set('Cookie', superCookie).expect(200);
      expect(asignados.body.data[0].fechaLimite).toBe('2026-12-31');
      expect((await asignaciones(libre.id))[empleado.id].fechaLimite).toBeNull();
    });

    it('retirar el destino quita la asignación de quien ya no coincide; si vuelve a recibirlo, su plazo empieza de nuevo', async () => {
      const { sucursalA, sucursalB } = await crearDosSucursales(e2e.dataSource);
      const empleadoA = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id });
      await crearEmpleado(e2e.dataSource, { sucursalId: sucursalB.id });
      const curso = await cursoConContenido();
      const destinoA = await agregar(curso.id, { tipo: 'SUCURSAL', sucursalId: sucursalA.id, diasParaCompletar: 30 }).expect(201);
      await agregar(curso.id, { tipo: 'SUCURSAL', sucursalId: sucursalB.id }).expect(201);
      await publicar(curso.id);
      await e2e.dataSource.query(`UPDATE cursos_asignaciones SET asignado_en = now() - interval '20 days' WHERE empleado_id = $1`, [
        empleadoA.id,
      ]);

      await http().delete(`/api/v1/destinos/${destinoA.body.id}`).set('Cookie', superCookie).expect(204);
      const quedan = await asignaciones(curso.id);
      expect(Object.keys(quedan)).toHaveLength((await vigentes(e2e.app, (p) => p.idSucursal === sucursalB.id)).length);
      expect(quedan).not.toHaveProperty(empleadoA.id);

      await agregar(curso.id, { tipo: 'SUCURSAL', sucursalId: sucursalA.id, diasParaCompletar: 30 }).expect(201);
      const nueva = (await asignaciones(curso.id))[empleadoA.id];
      expect(nueva.fechaLimite).toBe(await hoyMas(30));
      expect(Date.now() - nueva.asignadoEn.getTime()).toBeLessThan(60_000);
    });

    it('archivar y reactivar el curso conserva la fecha de asignación', async () => {
      const { sucursalA } = await crearDosSucursales(e2e.dataSource);
      const empleado = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id });
      const curso = await cursoConContenido();
      await agregar(curso.id, { tipo: 'TODOS', diasParaCompletar: 30 }).expect(201);
      await publicar(curso.id);
      await e2e.dataSource.query(`UPDATE cursos_asignaciones SET fecha_limite = '2026-11-01' WHERE empleado_id = $1`, [empleado.id]);

      await http().post(`/api/v1/cursos/${curso.id}/archivar`).set('Cookie', superCookie).expect(200);
      await http().post(`/api/v1/cursos/${curso.id}/reactivar`).set('Cookie', superCookie).expect(200);
      expect((await asignaciones(curso.id))[empleado.id].fechaLimite).toBe('2026-11-01');
    });

    it('la tarea diaria ajusta los cursos de quien cambió de puesto o de sucursal en SAB; una baja conserva su fecha', async () => {
      const { marca, sucursalA } = await crearDosSucursales(e2e.dataSource);
      const { asesor, vendedor } = PUESTOS;
      const empleado = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id, puestoId: vendedor.id });
      const curso = await cursoConContenido();
      await agregar(curso.id, { tipo: 'MARCA', marcaId: marca.id, puestoId: asesor.id, diasParaCompletar: 15 }).expect(201);
      await publicar(curso.id);
      const deEl = async () => (await asignaciones(curso.id))[empleado.id];
      expect(await deEl()).toBeUndefined();

      const todas = await e2e.app.get(SabRepository).personasVigentes({ sinLimite: true, sucursalIds: [] });
      const sab = vi.spyOn(e2e.app.get(SabRepository), 'personasVigentes');
      const correrCon = async (cambio: Partial<PersonaSab> | null) => {
        sab.mockResolvedValue(todas.flatMap((p) => (p.idUsuario !== empleado.sabUsuarioId ? [p] : cambio ? [{ ...p, ...cambio }] : [])));
        await e2e.app.get(AsignacionesService).sincronizarTodo();
      };

      await correrCon({ idPuesto: asesor.id });
      const recibido = await deEl();
      expect(recibido.fechaLimite).toBe(await hoyMas(15));

      await correrCon(null);
      expect(await deEl()).toEqual(recibido);

      await correrCon({ idPuesto: asesor.id, idMarca: 3 });
      expect(await deEl()).toBeUndefined();
    });

    it('si SAB devuelve cero personas, la tarea diaria no toca nada', async () => {
      const curso = await cursoConContenido();
      await agregar(curso.id, { tipo: 'TODOS' }).expect(201);
      await publicar(curso.id);
      const antes = await asignaciones(curso.id);
      vi.spyOn(e2e.app.get(SabRepository), 'personasVigentes').mockResolvedValue([]);
      await e2e.app.get(AsignacionesService).sincronizarTodo();
      expect(await asignaciones(curso.id)).toEqual(antes);
    });

    it('la tarea diaria agrega la fecha que falte', async () => {
      const { sucursalA } = await crearDosSucursales(e2e.dataSource);
      const empleado = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id });
      const curso = await cursoConContenido();
      await agregar(curso.id, { tipo: 'TODOS', diasParaCompletar: 7 }).expect(201);
      await publicar(curso.id);
      await e2e.dataSource.query(`DELETE FROM cursos_asignaciones`);

      await e2e.app.get(AsignacionesService).sincronizarTodo();
      expect((await asignaciones(curso.id))[empleado.id].fechaLimite).toBe(await hoyMas(7));
    });

    it('los superusuarios también reciben cursos, por cualquier destino y uno por uno', async () => {
      const curso = await cursoConContenido();
      await agregar(curso.id, { tipo: 'TODOS' }).expect(201);
      await publicar(curso.id);
      expect(await asignaciones(curso.id)).toHaveProperty((await obtenerSuperusuario(e2e.dataSource)).id);

      const otro = await cursoConContenido();
      await agregar(otro.id, { tipo: 'EMPLEADO', sabUsuarioId: PERSONAS.otroSuperusuario.sabUsuarioId }).expect(201);
      await publicar(otro.id);
      const otroId = await crearUsuario(e2e.dataSource, PERSONAS.otroSuperusuario);
      expect(Object.keys(await asignaciones(otro.id))).toEqual([otroId]);
    });
  });

  describe('Editar destinos', () => {
    it('cambia todo el destino de una vez: tipo, a quién, puesto y días, sin perder quién lo puso', async () => {
      const { marca, sucursalA } = await crearDosSucursales(e2e.dataSource);
      const curso = await crearCurso(e2e.dataSource);
      const destino = await agregar(curso.id, { tipo: 'SUCURSAL', sucursalId: sucursalA.id }).expect(201);

      const editado = await editar(destino.body.id, { tipo: 'MARCA', marcaId: marca.id, puestoId: PUESTOS.asesor.id, diasParaCompletar: 15 }).expect(200);
      expect(editado.body).toMatchObject({
        id: destino.body.id,
        tipo: 'MARCA',
        marca: { id: marca.id },
        sucursal: null,
        puesto: { id: PUESTOS.asesor.id },
        diasParaCompletar: 15,
        creadoPor: 'Gerente Con rol Administrador',
      });
      const lista = await http().get(`/api/v1/cursos/${curso.id}/destinos`).set('Cookie', superCookie).expect(200);
      expect(lista.body).toHaveLength(1);
    });

    it('pasa por las mismas revisiones que uno nuevo: forma, referencias y no repetir otro destino', async () => {
      const { sucursalA, sucursalB } = await crearDosSucursales(e2e.dataSource);
      const curso = await crearCurso(e2e.dataSource);
      const destino = await agregar(curso.id, { tipo: 'SUCURSAL', sucursalId: sucursalA.id }).expect(201);
      await agregar(curso.id, { tipo: 'SUCURSAL', sucursalId: sucursalB.id }).expect(201);

      await editar(destino.body.id, { tipo: 'SUCURSAL' }).expect(400);
      expect((await editar(destino.body.id, { tipo: 'SUCURSAL', sucursalId: 999_999 }).expect(404)).body.code).toBe('SUCURSAL_NO_ENCONTRADA');
      expect((await editar(destino.body.id, { tipo: 'SUCURSAL', sucursalId: sucursalB.id }).expect(409)).body.code).toBe('DESTINO_DUPLICADO');
      await http().put('/api/v1/destinos/00000000-0000-4000-8000-000000000000').set('Cookie', superCookie).send({ tipo: 'TODOS' }).expect(404);
    });

    it('a quien entra le llega el curso; si alguien deja de recibirlo pide confirmarlo y sin confirmar no guarda nada', async () => {
      const { sucursalA, sucursalB } = await crearDosSucursales(e2e.dataSource);
      const empleadoA = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id });
      const empleadoB = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalB.id });
      const curso = await cursoConContenido();
      const destino = await agregar(curso.id, { tipo: 'SUCURSAL', sucursalId: sucursalA.id }).expect(201);
      await publicar(curso.id);
      const enA = (await vigentes(e2e.app, (p) => p.idSucursal === sucursalA.id)).length;
      const enB = (await vigentes(e2e.app, (p) => p.idSucursal === sucursalB.id)).length;

      const aviso = await editar(destino.body.id, { tipo: 'SUCURSAL', sucursalId: sucursalB.id }).expect(409);
      expect(aviso.body).toMatchObject({ code: 'DESTINO_QUITA_EMPLEADOS', detalle: { salen: enA, entran: enB } });
      expect(Object.keys(await asignaciones(curso.id))).toContain(empleadoA.id);
      const sinCambio = await http().get(`/api/v1/cursos/${curso.id}/destinos`).set('Cookie', superCookie).expect(200);
      expect(sinCambio.body[0].sucursal.id).toBe(sucursalA.id);

      const editado = await editar(destino.body.id, { tipo: 'SUCURSAL', sucursalId: sucursalB.id, confirmarSalida: true }).expect(200);
      expect(editado.body.empleadosNuevos).toBe(enB);
      const fechas = await asignaciones(curso.id);
      expect(fechas[empleadoA.id]).toBeUndefined();
      expect(fechas[empleadoB.id]).toBeDefined();
    });

    it('ampliarlo no pide confirmar: nadie sale', async () => {
      const { empresaA, sucursalA } = await crearDosSucursales(e2e.dataSource);
      await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id });
      const curso = await cursoConContenido();
      const destino = await agregar(curso.id, { tipo: 'SUCURSAL', sucursalId: sucursalA.id }).expect(201);
      await publicar(curso.id);
      const enA = (await vigentes(e2e.app, (p) => p.idSucursal === sucursalA.id)).length;
      const enEmpresa = (await vigentes(e2e.app, (p) => p.idEmpresa === empresaA.id)).length;

      const editado = await editar(destino.body.id, { tipo: 'EMPRESA', empresaId: empresaA.id }).expect(200);
      expect(editado.body.empleadosNuevos).toBe(enEmpresa - enA);
    });

    it('cambiar sus días pide decidir el plazo de quien ya lo tiene, también de quien solo lo recibe por este destino', async () => {
      const { sucursalA } = await crearDosSucursales(e2e.dataSource);
      const empleado = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id });
      const curso = await cursoConContenido();
      const destino = await agregar(curso.id, { tipo: 'SUCURSAL', sucursalId: sucursalA.id, diasParaCompletar: 30 }).expect(201);
      await publicar(curso.id);
      const enA = (await vigentes(e2e.app, (p) => p.idSucursal === sucursalA.id)).length;

      const conflicto = await editar(destino.body.id, { tipo: 'SUCURSAL', sucursalId: sucursalA.id, diasParaCompletar: 10 }).expect(409);
      expect(conflicto.body).toMatchObject({ code: 'DESTINO_CAMBIA_PLAZOS', detalle: { total: enA, porDestino: [], soloPorEste: enA } });
      expect((await asignaciones(curso.id))[empleado.id].fechaLimite).toBe(await hoyMas(30));

      await editar(destino.body.id, { tipo: 'SUCURSAL', sucursalId: sucursalA.id, diasParaCompletar: 10, plazoExistente: 'CAMBIAR' }).expect(200);
      expect((await asignaciones(curso.id))[empleado.id].fechaLimite).toBe(await hoyMas(10));
    });

    it('un administrador edita los suyos dentro de sus sucursales, pero no los del superusuario', async () => {
      const { sucursalA, sucursalB } = await crearDosSucursales(e2e.dataSource);
      const admin = await crearAdministrador(e2e.dataSource, { permisos: [PERMISOS.CURSOS_GESTIONAR, PERMISOS.CURSOS_ASIGNAR], sucursalIds: [sucursalA.id] });
      const cookie = await iniciarSesion(e2e.app, admin);
      const curso = await crearCurso(e2e.dataSource, { creadoPor: admin.id });
      const empleado = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id });
      const propio = await agregar(curso.id, { tipo: 'SUCURSAL', sucursalId: sucursalA.id }, cookie).expect(201);
      const delSuper = await agregar(curso.id, { tipo: 'EMPLEADO', sabUsuarioId: empleado.sabUsuarioId }).expect(201);

      expect((await editar(delSuper.body.id, { tipo: 'SUCURSAL', sucursalId: sucursalA.id, diasParaCompletar: 5 }, cookie).expect(403)).body.code).toBe(
        'DESTINO_NO_EDITABLE',
      );
      expect((await editar(propio.body.id, { tipo: 'SUCURSAL', sucursalId: sucursalB.id }, cookie).expect(404)).body.code).toBe('SUCURSAL_NO_ENCONTRADA');
      expect((await editar(propio.body.id, { tipo: 'TODOS' }, cookie).expect(403)).body.code).toBe('DESTINO_FUERA_DE_ALCANCE');
      await editar(propio.body.id, { tipo: 'SUCURSAL', sucursalId: sucursalA.id, puestoId: PUESTOS.asesor.id }, cookie).expect(200);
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
      expect((await agregar(curso.id, { tipo: 'EMPLEADO', sabUsuarioId: ajeno.sabUsuarioId }, cookie).expect(404)).body.code).toBe(
        'EMPLEADO_NO_ENCONTRADO',
      );
      await agregar(curso.id, { tipo: 'SUCURSAL', sucursalId: sucursalA.id }, cookie).expect(201);
      await agregar(curso.id, { tipo: 'EMPLEADO', sabUsuarioId: propio.sabUsuarioId }, cookie).expect(201);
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
      const delSuper = await agregar(curso.id, { tipo: 'EMPLEADO', sabUsuarioId: empleado.sabUsuarioId }).expect(201);

      const lista = await http().get(`/api/v1/cursos/${curso.id}/destinos`).set('Cookie', cookie).expect(200);
      expect(lista.body.map((d: { puedeRetirar: boolean }) => d.puedeRetirar)).toEqual([true, false]);

      const rechazo = await http().delete(`/api/v1/destinos/${delSuper.body.id}`).set('Cookie', cookie).expect(403);
      expect(rechazo.body.code).toBe('DESTINO_NO_RETIRABLE');
      await http().delete(`/api/v1/destinos/${propio.body.id}`).set('Cookie', cookie).expect(204);
    });

    it('a quién llega y el conteo de cada destino solo incluyen sus sucursales', async () => {
      const { admin, cookie, marca, sucursalA } = await asignador();
      const enA = (await vigentes(e2e.app, (p) => p.idSucursal === sucursalA.id)).length;
      const deMarca = (await vigentes(e2e.app, (p) => p.idMarca === marca.id)).length;
      const curso = await cursoConContenido();
      await e2e.dataSource.query(`UPDATE cursos SET creado_por = $1 WHERE id = $2`, [admin.id, curso.id]);
      await agregar(curso.id, { tipo: 'MARCA', marcaId: marca.id }).expect(201);
      await publicar(curso.id);

      const destinos = await http().get(`/api/v1/cursos/${curso.id}/destinos`).set('Cookie', cookie).expect(200);
      expect(destinos.body[0].empleados).toBe(enA);
      const delSuper = await http().get(`/api/v1/cursos/${curso.id}/destinos`).set('Cookie', superCookie).expect(200);
      expect(delSuper.body[0].empleados).toBe(deMarca);

      const asignados = await http().get(`/api/v1/cursos/${curso.id}/asignados`).set('Cookie', cookie).expect(200);
      expect(asignados.body.meta.total).toBe(enA);
      expect(asignados.body.data[0].sucursal).toBe('Volkswagen Bonn Oaxaca');
    });
  });
  describe('Asignar cursos desde el empleado', () => {
    const asignables = (sabUsuarioId: number, cookie = superCookie, query = '') =>
      http().get(`/api/v1/empleados/${sabUsuarioId}/cursos-asignables${query}`).set('Cookie', cookie);
    const asignar = (sabUsuarioId: number, datos: Record<string, unknown>, cookie = superCookie) =>
      http().post(`/api/v1/empleados/${sabUsuarioId}/cursos`).set('Cookie', cookie).send(datos);

    it('lista solo los publicados, marca los que ya recibe y asigna varios a la vez con su plazo; la fecha fija se conserva', async () => {
      const { sucursalA } = await crearDosSucursales(e2e.dataSource);
      const empleado = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id });
      const conDias = await crearCurso(e2e.dataSource, { titulo: 'Atención al cliente', estado: 'PUBLICADO' });
      const conFecha = await crearCurso(e2e.dataSource, { titulo: 'Seguridad en el taller', estado: 'PUBLICADO' });
      await e2e.dataSource.query(`UPDATE cursos SET fecha_limite = '2030-12-31' WHERE id = $1`, [conFecha.id]);
      const yaLoTiene = await crearCurso(e2e.dataSource, { titulo: 'Inducción', estado: 'PUBLICADO' });
      await agregar(yaLoTiene.id, { tipo: 'SUCURSAL', sucursalId: sucursalA.id }).expect(201);
      const borrador = await crearCurso(e2e.dataSource, { titulo: 'Borrador' });

      const antes = await asignables(empleado.sabUsuarioId).expect(200);
      expect(antes.body.meta.total).toBe(3);
      const asignado = Object.fromEntries(antes.body.data.map((c: { id: string; asignado: boolean }) => [c.id, c.asignado]));
      expect(asignado).toEqual({ [conDias.id]: false, [conFecha.id]: false, [yaLoTiene.id]: true });
      const buscado = await asignables(empleado.sabUsuarioId, superCookie, '?search=taller').expect(200);
      expect(buscado.body.data.map((c: { id: string }) => c.id)).toEqual([conFecha.id]);

      await asignar(empleado.sabUsuarioId, { cursoIds: [conDias.id, conFecha.id], diasParaCompletar: 15 }).expect(204);
      expect((await asignaciones(conDias.id))[empleado.id].fechaLimite).toBe(await hoyMas(15));
      expect((await asignaciones(conFecha.id))[empleado.id].fechaLimite).toBeNull();
      const destinos = await http().get(`/api/v1/cursos/${conFecha.id}/destinos`).set('Cookie', superCookie).expect(200);
      expect(destinos.body).toEqual([expect.objectContaining({ tipo: 'EMPLEADO', diasParaCompletar: null, empleados: 1 })]);

      const despues = await asignables(empleado.sabUsuarioId).expect(200);
      expect(despues.body.data.every((c: { asignado: boolean }) => c.asignado)).toBe(true);

      expect((await asignar(empleado.sabUsuarioId, { cursoIds: [yaLoTiene.id] }).expect(409)).body.code).toBe('CURSO_YA_ASIGNADO');
      expect((await asignar(empleado.sabUsuarioId, { cursoIds: [borrador.id] }).expect(422)).body.code).toBe('CURSO_NO_PUBLICADO');
    });

    it('si un curso no se puede asignar, no se asigna ninguno', async () => {
      const { sucursalA } = await crearDosSucursales(e2e.dataSource);
      const empleado = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id });
      const publicado = await crearCurso(e2e.dataSource, { estado: 'PUBLICADO' });
      const borrador = await crearCurso(e2e.dataSource);

      await asignar(empleado.sabUsuarioId, { cursoIds: [publicado.id, borrador.id] }).expect(422);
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
        await asignar(empleado.sabUsuarioId, datos).expect(400);
      }
    });

    it('un empleado dado de baja no recibe cursos (422)', async () => {
      const curso = await crearCurso(e2e.dataSource, { estado: 'PUBLICADO' });
      expect((await asignar(PERSONAS.deBaja.sabUsuarioId, { cursoIds: [curso.id] }).expect(422)).body.code).toBe('EMPLEADO_INACTIVO');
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

      const lista = await asignables(propio.sabUsuarioId, cookie).expect(200);
      expect(lista.body.data.map((c: { id: string }) => c.id).sort()).toEqual([visible.id, otroVisible.id].sort());

      expect((await asignables(ajeno.sabUsuarioId, cookie).expect(404)).body.code).toBe('EMPLEADO_NO_ENCONTRADO');
      expect((await asignar(ajeno.sabUsuarioId, { cursoIds: [otroVisible.id] }, cookie).expect(404)).body.code).toBe('EMPLEADO_NO_ENCONTRADO');
      await asignar(propio.sabUsuarioId, { cursoIds: [noVisible.id] }, cookie).expect(404);
      await asignar(propio.sabUsuarioId, { cursoIds: [otroVisible.id] }, cookie).expect(204);
      expect(Object.keys(await asignaciones(otroVisible.id))).toEqual([propio.id]);

      const sinPermiso = await crearAdministrador(e2e.dataSource, { permisos: [PERMISOS.EMPLEADOS_VER], sucursalIds: [sucursalA.id] });
      const cookieSinPermiso = await iniciarSesion(e2e.app, sinPermiso);
      await asignables(propio.sabUsuarioId, cookieSinPermiso).expect(403);
      await asignar(propio.sabUsuarioId, { cursoIds: [visible.id] }, cookieSinPermiso).expect(403);
    });
  });
});
