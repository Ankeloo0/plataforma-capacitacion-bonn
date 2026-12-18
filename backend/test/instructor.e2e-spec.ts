import { RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants.js';
import { ModulesContainer } from '@nestjs/core';
import request from 'supertest';
import { PERMISOS, PERMISOS_INSTRUCTOR, TODOS_LOS_PERMISOS } from '../src/common/constants/permisos.js';
import { ROLES } from '../src/common/constants/roles.js';
import { ROLES_KEY } from '../src/common/decorators/roles.decorator.js';
import { crearAppE2e, type AppE2e } from './e2e/app.js';
import { limpiarBase } from './e2e/base-de-datos.js';
import { crearAdministrador, crearContenidoMinimo, crearCurso, crearDosSucursales, crearEmpleado, obtenerSuperusuario } from './e2e/fabricas.js';
import { iniciarSesion } from './e2e/sesion.js';

//si una ruta nueva admite al instructor, tiene que agregarse aqui a proposito
const RUTAS_DEL_INSTRUCTOR = [
  'DELETE archivos/:id',
  'DELETE cursos/:id',
  'DELETE cursos/:id/portada',
  'DELETE destinos/:id',
  'DELETE evaluaciones/:id',
  'DELETE materiales/:id',
  'DELETE perfil/foto',
  'DELETE preguntas/:id',
  'DELETE temas/:id',
  'GET archivos/:id/contenido',
  'GET areas',
  'GET asistente/conversaciones',
  'GET asistente/conversaciones/:id',
  'GET asistente/estado',
  'GET auth/me',
  'GET certificados',
  'GET certificados/:id/pdf',
  'GET cursos',
  'GET cursos/:cursoId/evaluaciones',
  'GET cursos/:cursoId/temas',
  'GET cursos/:id',
  'GET cursos/:id/asignados',
  'GET cursos/:id/destinos',
  'GET cursos/:id/destinos/repetidos',
  'GET dashboard/desglose',
  'GET dashboard/listas/:tipo',
  'GET dashboard/opciones',
  'GET dashboard/resumen',
  'GET dashboard/tendencias',
  'GET dashboard/tiempos',
  'GET empleados',
  'GET empleados/:empleadoId/evaluaciones-agotadas',
  'GET empleados/:empleadoId/intentos',
  'GET empleados/:id',
  'GET empleados/:id/cursos-asignables',
  'GET empleados/:id/resumen',
  'GET evaluaciones/:id',
  'GET notificaciones',
  'GET notificaciones/no-leidas/total',
  'GET perfil',
  'GET puestos',
  'GET reportes/:tipo',
  'GET reportes/empleados',
  'GET sucursales',
  'PATCH cursos/:id',
  'PATCH evaluaciones/:id',
  'PATCH materiales/:id',
  'PATCH preguntas/:id',
  'PATCH temas/:id',
  'POST archivos',
  'POST asistente/conversaciones',
  'POST asistente/conversaciones/:id/mensajes',
  'POST auth/cambiar-password',
  'POST cursos',
  'POST cursos/:cursoId/evaluacion-final',
  'POST cursos/:cursoId/temas',
  'POST cursos/:id/archivar',
  'POST cursos/:id/destinos',
  'POST cursos/:id/publicar',
  'POST cursos/:id/reactivar',
  'POST empleados/:id/cursos',
  'POST evaluaciones/:evaluacionId/preguntas',
  'POST evaluaciones/:id/intentos-adicionales',
  'POST materiales/:id/mostrar',
  'POST materiales/:id/ocultar',
  'POST notificaciones/:id/leer',
  'POST notificaciones/leer-todas',
  'POST preguntas/:id/activar',
  'POST preguntas/:id/desactivar',
  'POST temas/:id/mostrar',
  'POST temas/:id/ocultar',
  'POST temas/:temaId/evaluacion',
  'POST temas/:temaId/materiales',
  'PUT cursos/:cursoId/temas/orden',
  'PUT cursos/:id/portada',
  'PUT perfil/foto',
  'PUT temas/:temaId/materiales/orden',
];

describe('Rol instructor', () => {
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

  const nuevo = async (rol?: unknown) => ({
    rol,
    nombres: 'Ines',
    apellidoPaterno: 'Ruiz',
    numeroEmpleado: 'I-100',
    passwordTemporal: 'Temporal2026',
    empresaId: (await obtenerSuperusuario(e2e.dataSource)).empresaId,
  });

  it('solo entra a las rutas de la lista', () => {
    expect(rutasCon(e2e.app.get(ModulesContainer), ROLES.INSTRUCTOR)).toEqual(RUTAS_DEL_INSTRUCTOR);
  });

  it('nace con todos sus permisos y sin sucursales, y el superusuario puede quitarselos', async () => {
    const creado = await http().post('/api/v1/administradores').set('Cookie', superCookie).send(await nuevo('INSTRUCTOR')).expect(201);
    expect(creado.body.rol).toBe('INSTRUCTOR');

    const ficha = await http().get(`/api/v1/administradores/${creado.body.id}`).set('Cookie', superCookie).expect(200);
    expect(ficha.body.permisos.sort()).toEqual([...PERMISOS_INSTRUCTOR].sort());
    expect(ficha.body.sucursales).toEqual([]);

    const menos = await http()
      .put(`/api/v1/administradores/${creado.body.id}/acceso`)
      .set('Cookie', superCookie)
      .send({ permisos: [PERMISOS.REPORTES_VER], sucursalIds: [] })
      .expect(200);
    expect(menos.body.permisos).toEqual([PERMISOS.REPORTES_VER]);
  });

  it('no se puede crear con otro rol', async () => {
    for (const rol of ['SUPERUSUARIO', 'EMPLEADO', 'OTRO', null]) {
      await http().post('/api/v1/administradores').set('Cookie', superCookie).send(await nuevo(rol)).expect(400);
    }
  });

  it('se filtra por rol en la lista', async () => {
    const admin = await crearAdministrador(e2e.dataSource);
    const instructor = await crearAdministrador(e2e.dataSource, { rol: ROLES.INSTRUCTOR });
    const ids = async (query: string) => {
      const { body } = await http().get(`/api/v1/administradores${query}`).set('Cookie', superCookie).expect(200);
      return body.data.map((a: { id: string }) => a.id).sort();
    };
    expect(await ids('')).toEqual([admin.id, instructor.id].sort());
    expect(await ids('?rol=INSTRUCTOR')).toEqual([instructor.id]);
    await http().get('/api/v1/administradores?rol=EMPLEADO').set('Cookie', superCookie).expect(400);
  });

  it('rechaza darle un permiso que no es de instructor', async () => {
    const instructor = await crearAdministrador(e2e.dataSource, { rol: ROLES.INSTRUCTOR });
    for (const permiso of TODOS_LOS_PERMISOS.filter((p) => !PERMISOS_INSTRUCTOR.includes(p))) {
      const { body } = await http()
        .put(`/api/v1/administradores/${instructor.id}/acceso`)
        .set('Cookie', superCookie)
        .send({ permisos: [permiso], sucursalIds: [] })
        .expect(422);
      expect(body.code).toBe('PERMISO_NO_DISPONIBLE');
    }
  });

  it('ve solo a los empleados de sus sucursales', async () => {
    const { sucursalA, sucursalB } = await crearDosSucursales(e2e.dataSource);
    const propio = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id });
    const ajeno = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalB.id });
    const instructor = await crearAdministrador(e2e.dataSource, {
      rol: ROLES.INSTRUCTOR,
      permisos: PERMISOS_INSTRUCTOR,
      sucursalIds: [sucursalA.id],
    });
    const cookie = await iniciarSesion(e2e.app, instructor);

    const me = await http().get('/api/v1/auth/me').set('Cookie', cookie).expect(200);
    expect(me.body.sucursales.map((s: { id: string }) => s.id)).toEqual([sucursalA.id]);
    const lista = await http().get('/api/v1/empleados').set('Cookie', cookie).expect(200);
    expect(lista.body.meta.total).toBe(1);
    await http().get(`/api/v1/empleados/${propio.empleadoId}`).set('Cookie', cookie).expect(200);
    await http().get(`/api/v1/empleados/${ajeno.empleadoId}`).set('Cookie', cookie).expect(404);
    for (const ruta of ['dashboard/resumen', 'certificados', 'notificaciones', 'areas', 'puestos', 'sucursales']) {
      await http().get(`/api/v1/${ruta}`).set('Cookie', cookie).expect(200);
    }
  });

  it('crea y dirige un curso en sus sucursales, y no toca los ajenos', async () => {
    const { sucursalA, sucursalB, adminA } = await crearDosSucursales(e2e.dataSource);
    const ajeno = await crearCurso(e2e.dataSource);
    const instructor = await crearAdministrador(e2e.dataSource, {
      rol: ROLES.INSTRUCTOR,
      permisos: PERMISOS_INSTRUCTOR,
      sucursalIds: [sucursalA.id],
    });
    const cookie = await iniciarSesion(e2e.app, instructor);
    const adminCookie = await iniciarSesion(e2e.app, adminA);

    const curso = await http().post('/api/v1/cursos').set('Cookie', cookie).send({ titulo: 'Entrega de unidades', esObligatorio: false, calificacionMinima: 80 }).expect(201);
    const cursoId = curso.body.id as string;
    await http().post(`/api/v1/cursos/${cursoId}/temas`).set('Cookie', cookie).send({ titulo: 'Tema 1' }).expect(201);

    const dirigir = (datos: object) => http().post(`/api/v1/cursos/${cursoId}/destinos`).set('Cookie', cookie).send(datos);
    await dirigir({ tipo: 'TODOS' }).expect(403);
    await dirigir({ tipo: 'SUCURSAL', sucursalId: sucursalB.id }).expect(404);
    const destino = await dirigir({ tipo: 'SUCURSAL', sucursalId: sucursalA.id }).expect(201);
    //un administrador de la misma sucursal puede retirar lo que puso el instructor
    await http().delete(`/api/v1/destinos/${destino.body.id}`).set('Cookie', adminCookie).expect(204);

    await http().get(`/api/v1/cursos/${ajeno.id}`).set('Cookie', cookie).expect(404);
    await http().delete(`/api/v1/cursos/${ajeno.id}`).set('Cookie', cookie).expect(404);
  });

  it('publica el curso que creo', async () => {
    const { sucursalA } = await crearDosSucursales(e2e.dataSource);
    const instructor = await crearAdministrador(e2e.dataSource, {
      rol: ROLES.INSTRUCTOR,
      permisos: PERMISOS_INSTRUCTOR,
      sucursalIds: [sucursalA.id],
    });
    const curso = await crearCurso(e2e.dataSource, { creadoPor: instructor.id });
    await crearContenidoMinimo(e2e.dataSource, curso.id);
    const cookie = await iniciarSesion(e2e.app, instructor);
    await http()
      .post(`/api/v1/cursos/${curso.id}/destinos`)
      .set('Cookie', cookie)
      .send({ tipo: 'SUCURSAL', sucursalId: sucursalA.id })
      .expect(201);
    await http().post(`/api/v1/cursos/${curso.id}/publicar`).set('Cookie', cookie).expect(200);
  });

  it('aunque la base tenga todos los permisos, no administra nada ni entra como empleado', async () => {
    const { sucursalA } = await crearDosSucursales(e2e.dataSource);
    const empleado = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id });
    const instructor = await crearAdministrador(e2e.dataSource, {
      rol: ROLES.INSTRUCTOR,
      permisos: TODOS_LOS_PERMISOS,
      sucursalIds: [sucursalA.id],
    });
    const cookie = await iniciarSesion(e2e.app, instructor);

    const me = await http().get('/api/v1/auth/me').set('Cookie', cookie).expect(200);
    expect(me.body.permisos.sort()).toEqual([...PERMISOS_INSTRUCTOR].sort());
    for (const ruta of ['marcas', 'administradores', 'empresas', 'permisos/catalogo', 'configuracion/asistente']) {
      await http().get(`/api/v1/${ruta}`).set('Cookie', cookie).expect(403);
    }
    for (const ruta of [
      'empleados',
      'areas',
      'administradores',
      `auth/entrar-como/${empleado.empleadoId}`,
      `usuarios/${empleado.id}/restablecer-password`,
      `usuarios/${empleado.id}/desactivar`,
    ]) {
      await http().post(`/api/v1/${ruta}`).set('Cookie', cookie).send({}).expect(403);
    }
    await http().put(`/api/v1/administradores/${instructor.id}/acceso`).set('Cookie', cookie).send({}).expect(403);
  });

  it('un administrador no gestiona la cuenta de un instructor', async () => {
    const { adminA, sucursalA } = await crearDosSucursales(e2e.dataSource);
    const instructor = await crearAdministrador(e2e.dataSource, { rol: ROLES.INSTRUCTOR, sucursalIds: [sucursalA.id] });
    const cookie = await iniciarSesion(e2e.app, adminA);
    await http().post(`/api/v1/usuarios/${instructor.id}/desactivar`).set('Cookie', cookie).expect(404);
    await http().post(`/api/v1/usuarios/${instructor.id}/desactivar`).set('Cookie', superCookie).expect(200);
  });
});

function rutasCon(modulos: ModulesContainer, rol: string): string[] {
  const rutas = new Set<string>();
  for (const modulo of modulos.values()) {
    for (const { metatype } of modulo.controllers.values()) {
      if (!metatype) continue;
      const base = Reflect.getMetadata(PATH_METADATA, metatype) as string;
      const prototipo = metatype.prototype as Record<string, unknown>;
      for (const nombre of Object.getOwnPropertyNames(prototipo)) {
        const metodo = prototipo[nombre];
        if (typeof metodo !== 'function' || !Reflect.hasMetadata(METHOD_METADATA, metodo)) continue;
        const roles = (Reflect.getMetadata(ROLES_KEY, metodo) ?? Reflect.getMetadata(ROLES_KEY, metatype) ?? []) as string[];
        if (!roles.includes(rol)) continue;
        const ruta = [base, Reflect.getMetadata(PATH_METADATA, metodo) as string].filter((p) => p && p !== '/').join('/');
        rutas.add(`${RequestMethod[Reflect.getMetadata(METHOD_METADATA, metodo) as number]} ${ruta}`);
      }
    }
  }
  return [...rutas].sort();
}
