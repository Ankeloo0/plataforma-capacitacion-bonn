import { RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants.js';
import { ModulesContainer } from '@nestjs/core';
import request from 'supertest';
import { PERMISOS_INSTRUCTOR, TODOS_LOS_PERMISOS } from '../src/common/constants/permisos.js';
import { ROLES } from '../src/common/constants/roles.js';
import { ROLES_KEY } from '../src/common/decorators/roles.decorator.js';
import { crearAppE2e, type AppE2e } from './e2e/app.js';
import { limpiarBase } from './e2e/base-de-datos.js';
import { crearAdministrador, crearContenidoMinimo, crearCurso, crearDosSucursales, crearEmpleado } from './e2e/fabricas.js';
import { iniciarSesion } from './e2e/sesion.js';

//tambien recibe cursos
const RUTAS_PARA_TOMAR_CURSOS = [
  'GET evaluaciones/:id/mi-evaluacion',
  'GET intentos/:id',
  'GET mis-certificados',
  'GET mis-cursos',
  'GET mis-cursos/:cursoId',
  'GET mis-cursos/resumen',
  'POST evaluaciones/:id/intentos',
  'POST intentos/:id/enviar',
  'POST mis-cursos/materiales/:materialId/completar',
  'POST mis-cursos/materiales/:materialId/consulta',
  'PUT intentos/:id/respuestas/:preguntaId',
  'PUT mis-cursos/materiales/:materialId/posicion',
];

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
  'GET empleados/:sabUsuarioId',
  'GET empleados/:sabUsuarioId/evaluaciones-agotadas',
  'GET empleados/:sabUsuarioId/intentos',
  'GET empleados/:sabUsuarioId/cursos-asignables',
  'GET empleados/:sabUsuarioId/resumen',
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
  'POST cursos',
  'POST cursos/:cursoId/evaluacion-final',
  'POST cursos/:cursoId/temas',
  'POST cursos/:id/archivar',
  'POST cursos/:id/destinos',
  'POST cursos/:id/publicar',
  'POST cursos/:id/reactivar',
  'POST empleados/:sabUsuarioId/cursos',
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
  'PUT destinos/:id',
  'PUT perfil/foto',
  'PUT temas/:temaId/materiales/orden',
];

describe('Rol instructor', () => {
  let e2e: AppE2e;
  const http = () => request(e2e.app.getHttpServer());

  beforeAll(async () => {
    e2e = await crearAppE2e();
  });

  beforeEach(async () => {
    await limpiarBase(e2e.dataSource);
  });

  afterAll(async () => {
    await limpiarBase(e2e.dataSource);
    await e2e.app.close();
  });

  it('solo entra a las rutas de la lista', () => {
    expect(rutasCon(e2e.app.get(ModulesContainer), ROLES.INSTRUCTOR)).toEqual([...RUTAS_DEL_INSTRUCTOR, ...RUTAS_PARA_TOMAR_CURSOS].sort());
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
    expect(new Set(lista.body.data.map((e: { sucursal: { id: number } }) => e.sucursal.id))).toEqual(new Set([sucursalA.id]));
    await http().get(`/api/v1/empleados/${propio.sabUsuarioId}`).set('Cookie', cookie).expect(200);
    await http().get(`/api/v1/empleados/${ajeno.sabUsuarioId}`).set('Cookie', cookie).expect(404);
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
    for (const ruta of ['marcas', 'empresas', 'permisos/catalogo', 'configuracion/asistente']) {
      await http().get(`/api/v1/${ruta}`).set('Cookie', cookie).expect(403);
    }
    await http().post(`/api/v1/auth/entrar-como/${empleado.sabUsuarioId}`).set('Cookie', cookie).expect(403);
    await http().put(`/api/v1/empleados/${instructor.sabUsuarioId}/permisos`).set('Cookie', cookie).send({}).expect(403);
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
