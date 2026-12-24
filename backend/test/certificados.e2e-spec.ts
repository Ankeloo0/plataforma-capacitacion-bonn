import sharp from 'sharp';
import request from 'supertest';
import { IntentosService } from '../src/modules/evaluaciones/intentos.service.js';
import { crearAppE2e, type AppE2e } from './e2e/app.js';
import { limpiarBase } from './e2e/base-de-datos.js';
import { crearAdministrador, crearContenidoMinimo, crearCurso, crearDosSucursales, crearEmpleado, obtenerSuperusuario, type UsuarioCreado } from './e2e/fabricas.js';
import { type PersonaSab, SabRepository } from '../src/modules/sab/sab.repository.js';
import { PERSONAS } from './e2e/personas-sab.js';
import { iniciarSesion } from './e2e/sesion.js';

interface PreguntaIntento {
  id: string;
  opciones: { id: string; texto: string }[];
}

describe('Certificados', () => {
  let e2e: AppE2e;
  let superCookie: string;
  let superId: string;
  const http = () => request(e2e.app.getHttpServer());
  const ds = () => e2e.dataSource;
  const anio = new Date().getFullYear();

  beforeAll(async () => {
    e2e = await crearAppE2e();
  });

  beforeEach(async () => {
    await limpiarBase(ds());
    await ds().query(`ALTER SEQUENCE seq_folio_certificado RESTART WITH 1`);
    const superusuario = await obtenerSuperusuario(ds());
    superId = superusuario.id;
    superCookie = await iniciarSesion(e2e.app, superusuario);
  });

  afterAll(async () => {
    await limpiarBase(ds());
    await e2e.app.close();
  });

  //SAB es de solo lectura: el cambio se aplica a lo que devuelve. Se quita al terminar cada prueba
  function cambiarEnSab({ sabUsuarioId }: UsuarioCreado, cambios: Partial<PersonaSab>): void {
    const sab = e2e.app.get(SabRepository);
    const conCambios = (personas: PersonaSab[]) => personas.map((p) => (p.idUsuario === sabUsuarioId ? { ...p, ...cambios } : p));
    const buscarPersonas = sab.buscarPersonas.bind(sab);
    const personasDe = sab.personasDe.bind(sab);
    vi.spyOn(sab, 'buscarPersonas').mockImplementation(async (ids) => conCambios(await buscarPersonas(ids)));
    vi.spyOn(sab, 'personasDe').mockImplementation(async (filtros, alcance) => {
      const todas = conCambios(await personasDe({}, { sinLimite: true, sucursalIds: [] }));
      return todas.filter((p) => (alcance.sinLimite || alcance.sucursalIds.includes(p.idSucursal)) && (!filtros.ids || filtros.ids.includes(p.idUsuario)));
    });
  }

  afterEach(() => {
    vi.restoreAllMocks();
  });

  //un tema con un material y la evaluacion final, publicado para todos
  async function escenario(config: { tiempo?: number } = {}) {
    const curso = await crearCurso(ds(), { titulo: 'Recepción' });
    const [{ id: temaId }] = await ds().query(`INSERT INTO temas (curso_id, titulo, orden, creado_por) VALUES ($1, 'Bienvenida', 1, $2) RETURNING id`, [curso.id, superId]);
    const [{ id: materialId }] = await ds().query(
      `INSERT INTO materiales (tema_id, titulo, tipo, orden, url_externa, creado_por) VALUES ($1, 'Guía', 'ENLACE', 1, 'https://example.com', $2) RETURNING id`,
      [temaId, superId],
    );
    const [{ id: finalId }] = await ds().query(
      `INSERT INTO evaluaciones (curso_id, titulo, tiempo_limite_minutos, creado_por) VALUES ($1, 'Final', $2, $3) RETURNING id`,
      [curso.id, config.tiempo ?? null, superId],
    );
    const [{ id: preguntaId }] = await ds().query(`INSERT INTO preguntas (evaluacion_id, tipo, enunciado, creado_por) VALUES ($1, 'UNICA', '¿Pregunta?', $2) RETURNING id`, [finalId, superId]);
    for (const [i, texto] of ['ok', 'no'].entries()) {
      await ds().query(`INSERT INTO opciones (pregunta_id, texto, es_correcta, orden) VALUES ($1, $2, $3, $4)`, [preguntaId, texto, texto === 'ok', i + 1]);
    }
    await http().post(`/api/v1/cursos/${curso.id}/destinos`).set('Cookie', superCookie).send({ tipo: 'TODOS' }).expect(201);
    await http().post(`/api/v1/cursos/${curso.id}/publicar`).set('Cookie', superCookie).expect(200);
    const sucursales = await crearDosSucursales(ds());
    const empleado = await crearEmpleado(ds(), { sucursalId: sucursales.sucursalA.id });
    const cookie = await iniciarSesion(e2e.app, empleado);
    await http().post(`/api/v1/mis-cursos/materiales/${materialId}/completar`).set('Cookie', cookie).expect(204);
    return { ...sucursales, cursoId: curso.id, temaId, finalId, empleado, cookie };
  }

  const iniciar = async (cookie: string, evaluacionId: string) => (await http().post(`/api/v1/evaluaciones/${evaluacionId}/intentos`).set('Cookie', cookie).expect(201)).body;
  async function contestar(cookie: string, intento: { id: string; preguntas: PreguntaIntento[] }, bien = true) {
    for (const p of intento.preguntas) {
      const opcion = p.opciones.find((o) => (o.texto === 'ok') === bien)!;
      await http().put(`/api/v1/intentos/${intento.id}/respuestas/${p.id}`).set('Cookie', cookie).send({ opcionIds: [opcion.id] }).expect(204);
    }
  }
  const enviar = async (cookie: string, intentoId: string) => (await http().post(`/api/v1/intentos/${intentoId}/enviar`).set('Cookie', cookie).expect(200)).body;
  async function aprobar(cookie: string, evaluacionId: string) {
    const intento = await iniciar(cookie, evaluacionId);
    await contestar(cookie, intento);
    return enviar(cookie, intento.id);
  }
  const mis = async (cookie: string, consulta = '') => (await http().get(`/api/v1/mis-cursos${consulta}`).set('Cookie', cookie).expect(200)).body.data;
  const buscar = (cookie: string, search = '') => http().get('/api/v1/certificados').query(search ? { search } : {}).set('Cookie', cookie);
  const png = () => sharp({ create: { width: 40, height: 20, channels: 4, background: '#225380' } }).png().toBuffer();
  const empresaDe = (id: number) => `/api/v1/empresas/${id}`;

  it('al aprobar la final recibe el certificado, descarga el PDF y un administrador encuentra el folio', async () => {
    const { finalId, cookie, adminA, empleado } = await escenario();
    const resultado = await aprobar(cookie, finalId);
    const folio = `E1-${anio}-000001`;
    expect(resultado).toMatchObject({ aprobado: true, esFinal: true, certificado: { folio } });

    const pdf = await http().get(`/api/v1/certificados/${resultado.certificado.id}/pdf`).set('Cookie', cookie).expect(200);
    expect(pdf.headers['content-type']).toContain('application/pdf');
    expect(pdf.headers['content-disposition']).toBe(`attachment; filename="certificado-${folio}.pdf"`);
    expect(pdf.body.subarray(0, 5).toString()).toBe('%PDF-');

    const [mio] = (await http().get('/api/v1/mis-certificados').set('Cookie', cookie).expect(200)).body;
    expect(mio).toMatchObject({ folio, curso: 'Recepción', empresa: 'Automotriz Bonn', marca: 'Volkswagen', sucursal: 'Volkswagen Bonn Oaxaca', calificacion: 100 });

    const adminCookie = await iniciarSesion(e2e.app, adminA);
    const { data, meta } = (await buscar(adminCookie, folio).expect(200)).body;
    expect(meta.total).toBe(1);
    expect(data[0]).toMatchObject({ folio, empleado: empleado.nombre });
    expect((await buscar(adminCookie, 'no-existe').expect(200)).body.meta.total).toBe(0);
  });

  it('el curso queda Completado, sale de En proceso y por vencer, y va al final de la lista', async () => {
    const { cursoId, finalId, cookie } = await escenario();
    await ds().query(`UPDATE cursos SET fecha_limite = CURRENT_DATE - 1, es_obligatorio = true WHERE id = $1`, [cursoId]);
    const otro = await crearCurso(ds(), { titulo: 'Otro curso' });
    await crearContenidoMinimo(ds(), otro.id);
    await http().post(`/api/v1/cursos/${otro.id}/destinos`).set('Cookie', superCookie).send({ tipo: 'TODOS' }).expect(201);
    await http().post(`/api/v1/cursos/${otro.id}/publicar`).set('Cookie', superCookie).expect(200);
    const antes = await mis(cookie);
    expect(antes.map((c: { id: string }) => c.id)).toEqual([cursoId, otro.id]);
    expect(antes[0].estado).toBe('VENCIDO');

    await aprobar(cookie, finalId);
    const despues = await mis(cookie);
    expect(despues.map((c: { id: string }) => c.id)).toEqual([otro.id, cursoId]);
    expect(despues[1].estado).toBe('COMPLETADO');
    expect((await mis(cookie, '?completados=true')).map((c: { id: string }) => c.id)).toEqual([cursoId]);
    expect(await mis(cookie, '?enProceso=true')).toEqual([]);
    expect((await mis(cookie, '?pendientes=true')).map((c: { id: string }) => c.id)).toEqual([otro.id]);
    await ds().query(`UPDATE cursos SET fecha_limite = CURRENT_DATE + 5 WHERE id = $1`, [cursoId]);
    expect(await mis(cookie, '?porVencer=true')).toEqual([]);
  });

  it('solo la evaluación final aprobada emite: reprobar o aprobar la de un tema, no', async () => {
    const { temaId, finalId, cookie } = await escenario();
    const [{ id: evaluacionTema }] = await ds().query(`INSERT INTO evaluaciones (tema_id, titulo, creado_por) VALUES ($1, 'Del tema', $2) RETURNING id`, [temaId, superId]);
    const [{ id: pregunta }] = await ds().query(`INSERT INTO preguntas (evaluacion_id, tipo, enunciado, creado_por) VALUES ($1, 'UNICA', '¿Tema?', $2) RETURNING id`, [evaluacionTema, superId]);
    await ds().query(`INSERT INTO opciones (pregunta_id, texto, es_correcta, orden) VALUES ($1, 'ok', true, 1), ($1, 'no', false, 2)`, [pregunta]);

    expect((await aprobar(cookie, evaluacionTema)).certificado).toBeNull();
    const intento = await iniciar(cookie, finalId);
    await contestar(cookie, intento, false);
    expect(await enviar(cookie, intento.id)).toMatchObject({ aprobado: false, certificado: null });
    expect((await http().get('/api/v1/mis-certificados').set('Cookie', cookie).expect(200)).body).toEqual([]);
  });

  it('también lo emite si la final se califica al vencer el tiempo, y es el mismo al pedirlo otra vez', async () => {
    const { finalId, cookie } = await escenario({ tiempo: 30 });
    const intento = await iniciar(cookie, finalId);
    await contestar(cookie, intento);
    await ds().query(`UPDATE intentos SET expira_en = now() - interval '1 minute' WHERE id = $1`, [intento.id]);
    await e2e.app.get(IntentosService).cerrarVencidos();

    const { certificado } = (await http().get(`/api/v1/evaluaciones/${finalId}/mi-evaluacion`).set('Cookie', cookie).expect(200)).body;
    expect(certificado.folio).toMatch(/-000001$/);
    expect((await enviar(cookie, intento.id)).certificado).toEqual(certificado);
  });

  it('aunque le agreguen material durante el intento, aprobar la final emite el certificado', async () => {
    const { temaId, finalId, cookie } = await escenario();
    const intento = await iniciar(cookie, finalId);
    await ds().query(`INSERT INTO materiales (tema_id, titulo, tipo, orden, url_externa, creado_por) VALUES ($1, 'Nuevo', 'ENLACE', 2, 'https://example.com', $2)`, [temaId, superId]);
    await contestar(cookie, intento);
    expect((await enviar(cookie, intento.id)).certificado).not.toBeNull();
  });

  it('dos envíos a la vez emiten un solo certificado', async () => {
    const { finalId, cookie } = await escenario();
    const intento = await iniciar(cookie, finalId);
    await contestar(cookie, intento);
    const [a, b] = await Promise.all([enviar(cookie, intento.id), enviar(cookie, intento.id)]);
    expect(a.certificado).toEqual(b.certificado);
    expect((await ds().query(`SELECT count(*)::int AS total FROM certificados`))[0].total).toBe(1);
  });

  it('pasando de 999999 el consecutivo crece sin repetir folios', async () => {
    const { finalId, cookie } = await escenario();
    await ds().query(`ALTER SEQUENCE seq_folio_certificado RESTART WITH 1000000`);
    expect((await aprobar(cookie, finalId)).certificado.folio).toMatch(/-1000000$/);
  });

  it('conserva los datos del día en que se emitió', async () => {
    const { finalId, cursoId, cookie, empresaA, empleado } = await escenario();
    await ds().query(`UPDATE cursos SET duracion_horas = 2.5 WHERE id = $1`, [cursoId]);
    const { certificado } = await aprobar(cookie, finalId);
    cambiarEnSab(empleado, { nombres: 'Otro', empresa: 'Otra', sucursal: 'Otra', marca: 'Otra' });
    await http().patch(empresaDe(empresaA.id)).set('Cookie', superCookie).send({ prefijoFolio: 'ZZ' }).expect(200);
    await ds().query(`UPDATE cursos SET titulo = 'Otro', duracion_horas = 99 WHERE id = $1`, [cursoId]);

    const [mio] = (await http().get('/api/v1/mis-certificados').set('Cookie', cookie).expect(200)).body;
    expect(mio).toMatchObject({
      folio: certificado.folio,
      empresa: 'Automotriz Bonn',
      marca: 'Volkswagen',
      sucursal: 'Volkswagen Bonn Oaxaca',
      curso: 'Recepción',
      duracionHoras: 2.5,
      empleado: empleado.nombre,
    });
  });

  it('si SAB no responde al emitir, no queda aprobado sin certificado: se califica después', async () => {
    const { finalId, cookie } = await escenario({ tiempo: 30 });
    const intento = await iniciar(cookie, finalId);
    await contestar(cookie, intento);
    await ds().query(`UPDATE intentos SET expira_en = now() - interval '1 minute' WHERE id = $1`, [intento.id]);
    const caida = vi.spyOn(e2e.app.get(SabRepository), 'buscarPersonaPorId').mockRejectedValue(new Error('SAB no responde'));
    await e2e.app.get(IntentosService).cerrarVencidos();
    expect(await ds().query(`SELECT finalizado_en FROM intentos`)).toEqual([{ finalizado_en: null }]);
    caida.mockRestore();
    await e2e.app.get(IntentosService).cerrarVencidos();
    expect((await ds().query(`SELECT count(*)::int AS total FROM certificados`))[0].total).toBe(1);
  });

  it('si SAB responde pero la persona perdió su puesto, el intento espera con un error claro', async () => {
    const { finalId, cookie } = await escenario({ tiempo: 30 });
    const intento = await iniciar(cookie, finalId);
    await contestar(cookie, intento);
    await ds().query(`UPDATE intentos SET expira_en = now() - interval '1 minute' WHERE id = $1`, [intento.id]);
    const incompleta = vi.spyOn(e2e.app.get(SabRepository), 'buscarPersonaPorId').mockResolvedValue(null);
    const servicio = e2e.app.get(IntentosService);
    const log = vi.spyOn((servicio as unknown as { logger: { error: (m: string) => void } }).logger, 'error');
    await servicio.cerrarVencidos();
    expect(log).toHaveBeenCalledWith(expect.stringContaining('datos en SAB están incompletos'));
    expect(await ds().query(`SELECT finalizado_en FROM intentos`)).toEqual([{ finalizado_en: null }]);
    incompleta.mockRestore();
    log.mockRestore();
    await servicio.cerrarVencidos();
    expect((await ds().query(`SELECT count(*)::int AS total FROM certificados`))[0].total).toBe(1);
  });

  it('un administrador que toma cursos ve y descarga el suyo, aunque no tenga "Ver certificados"', async () => {
    const { finalId, cursoId } = await escenario();
    const admin = await crearAdministrador(ds());
    const cookie = await iniciarSesion(e2e.app, admin);
    const [{ id: materialId }] = await ds().query(`SELECT m.id FROM materiales m JOIN temas t ON t.id = m.tema_id WHERE t.curso_id = $1`, [cursoId]);
    await http().post(`/api/v1/mis-cursos/materiales/${materialId}/completar`).set('Cookie', cookie).expect(204);
    const { certificado } = await aprobar(cookie, finalId);
    expect((await http().get('/api/v1/mis-certificados').set('Cookie', cookie).expect(200)).body).toHaveLength(1);
    await http().get(`/api/v1/certificados/${certificado.id}/pdf`).set('Cookie', cookie).expect(200);
    expect((await http().get('/api/v1/mis-certificados').set('Cookie', superCookie).expect(200)).body).toEqual([]);
  });

  it('un superusuario recibe el curso, lo contesta y obtiene su certificado', async () => {
    const { finalId, cursoId } = await escenario();
    const cookie = await iniciarSesion(e2e.app, PERSONAS.otroSuperusuario);
    expect((await mis(cookie)).map((c: { id: string }) => c.id)).toContain(cursoId);
    const [{ id: materialId }] = await ds().query(`SELECT m.id FROM materiales m JOIN temas t ON t.id = m.tema_id WHERE t.curso_id = $1`, [cursoId]);
    await http().post(`/api/v1/mis-cursos/materiales/${materialId}/completar`).set('Cookie', cookie).expect(204);
    const { certificado } = await aprobar(cookie, finalId);
    expect(certificado).toBeTruthy();
    expect((await http().get('/api/v1/mis-certificados').set('Cookie', cookie).expect(200)).body).toHaveLength(1);
    await http().get(`/api/v1/certificados/${certificado.id}/pdf`).set('Cookie', cookie).expect(200);
  });

  it('lo conserva aunque deje de recibir el curso', async () => {
    const { finalId, cursoId, cookie } = await escenario();
    const { certificado } = await aprobar(cookie, finalId);
    await ds().query(`DELETE FROM cursos_destinos WHERE curso_id = $1`, [cursoId]);
    await ds().query(`DELETE FROM cursos_asignaciones WHERE curso_id = $1`, [cursoId]);
    expect(await mis(cookie)).toEqual([]);
    await http().get(`/api/v1/certificados/${certificado.id}/pdf`).set('Cookie', cookie).expect(200);
    expect((await http().get('/api/v1/mis-certificados').set('Cookie', cookie).expect(200)).body).toHaveLength(1);
  });

  it('alcance: fuera de sus sucursales no lo ve ni lo descarga; responde 404 y no revela que existe', async () => {
    const { finalId, cookie, adminA, adminB, sucursalB, sucursalA } = await escenario();
    const { certificado } = await aprobar(cookie, finalId);
    const pdf = (c: string) => http().get(`/api/v1/certificados/${certificado.id}/pdf`).set('Cookie', c);

    const cookieB = await iniciarSesion(e2e.app, adminB);
    expect((await buscar(cookieB).expect(200)).body.meta.total).toBe(0);
    await pdf(cookieB).expect(404);
    await pdf(await iniciarSesion(e2e.app, adminA)).expect(200);
    await pdf(superCookie).expect(200);

    const otroEmpleado = await iniciarSesion(e2e.app, await crearEmpleado(ds(), { sucursalId: sucursalA.id }));
    await pdf(otroEmpleado).expect(404);
    await buscar(otroEmpleado).expect(403);

    const sinPermiso = await iniciarSesion(e2e.app, await crearAdministrador(ds(), { permisos: [], sucursalIds: [sucursalA.id, sucursalB.id] }));
    await buscar(sinPermiso).expect(403);
    await pdf(sinPermiso).expect(404);
    await http().get(`/api/v1/certificados/${certificado.id}/pdf`).expect(401);
  });

  it('en la ficha trae solo los de ese empleado, y fuera del alcance ninguno', async () => {
    const { finalId, cookie, empleado, adminA, adminB, sucursalA } = await escenario();
    await aprobar(cookie, finalId);
    const otro = await crearEmpleado(ds(), { sucursalId: sucursalA.id });
    const total = async (c: string, { sabUsuarioId }: UsuarioCreado) =>
      (await http().get('/api/v1/certificados').query({ sabUsuarioId }).set('Cookie', c).expect(200)).body.meta.total;

    const cookieA = await iniciarSesion(e2e.app, adminA);
    expect(await total(cookieA, empleado)).toBe(1);
    expect(await total(cookieA, otro)).toBe(0);
    expect(await total(await iniciarSesion(e2e.app, adminB), empleado)).toBe(0);
    await http().get('/api/v1/certificados').query({ sabUsuarioId: 'x' }).set('Cookie', cookieA).expect(400);
  });

  it('tras un traslado lo ve quien administra la sucursal nueva', async () => {
    const { finalId, cookie, adminA, empleado } = await escenario();
    const { certificado } = await aprobar(cookie, finalId);
    const adminNueva = await iniciarSesion(e2e.app, await crearAdministrador(ds(), { permisos: ['CERTIFICADOS_VER'], sucursalIds: [2] }));
    const cookieA = await iniciarSesion(e2e.app, adminA);
    cambiarEnSab(empleado, { idSucursal: 2, sucursal: 'Volkswagen Plaza Bonn' });
    expect((await buscar(cookieA).expect(200)).body.meta.total).toBe(0);
    await http().get(`/api/v1/certificados/${certificado.id}/pdf`).set('Cookie', cookieA).expect(404);
    //sigue diciendo la sucursal en la que se emitio
    expect((await buscar(adminNueva).expect(200)).body.data[0].sucursal).toBe('Volkswagen Bonn Oaxaca');
    await http().get(`/api/v1/certificados/${certificado.id}/pdf`).set('Cookie', adminNueva).expect(200);
  });

  describe('logotipo y firmante de la empresa', () => {
    const subir = async (empresaId: number, campo: 'logo' | 'firma', cookie = superCookie) =>
      http().put(`${empresaDe(empresaId)}/${campo}`).set('Cookie', cookie).attach('imagen', await png(), 'imagen.png');

    it('se configuran y se copian al certificado; cambiarlos no cambia el emitido ni borra su archivo', async () => {
      const { finalId, cookie, empresaA } = await escenario();
      const conLogo = (await subir(empresaA.id, 'logo')).body;
      expect(conLogo.logoUrl).toMatch(/contenido$/);
      await subir(empresaA.id, 'firma');
      const editada = (await http().patch(empresaDe(empresaA.id)).set('Cookie', superCookie).send({ firmanteNombre: 'Laura Peña', firmanteCargo: 'RH' }).expect(200)).body;
      expect(editada).toMatchObject({ firmanteNombre: 'Laura Peña', firmanteCargo: 'RH', firmaUrl: expect.any(String) });

      const { certificado } = await aprobar(cookie, finalId);
      const [antes] = await ds().query(`SELECT logo_archivo_id, firma_archivo_id, firmante_nombre FROM certificados WHERE id = $1`, [certificado.id]);
      expect(antes).toMatchObject({ logo_archivo_id: expect.any(String), firma_archivo_id: expect.any(String), firmante_nombre: 'Laura Peña' });
      await http().get(`/api/v1/certificados/${certificado.id}/pdf`).set('Cookie', cookie).expect(200);

      await subir(empresaA.id, 'logo');
      await http().delete(`${empresaDe(empresaA.id)}/firma`).set('Cookie', superCookie).expect(200);
      const [despues] = await ds().query(`SELECT logo_archivo_id, firma_archivo_id FROM certificados WHERE id = $1`, [certificado.id]);
      expect(despues).toEqual({ logo_archivo_id: antes.logo_archivo_id, firma_archivo_id: antes.firma_archivo_id });
      const [{ total }] = await ds().query(`SELECT count(*)::int AS total FROM archivos WHERE id = ANY($1::uuid[])`, [[antes.logo_archivo_id, antes.firma_archivo_id]]);
      expect(total).toBe(2);
      await http().get(`/api/v1/certificados/${certificado.id}/pdf`).set('Cookie', cookie).expect(200);
    });

    it('un logotipo que ningún certificado usa sí se borra al reemplazarlo', async () => {
      const { empresaA } = await escenario();
      await subir(empresaA.id, 'logo');
      const [{ logo_archivo_id: primero }] = await ds().query(`SELECT logo_archivo_id FROM empresas WHERE sab_empresa_id = $1`, [empresaA.id]);
      await subir(empresaA.id, 'logo');
      expect(await ds().query(`SELECT 1 FROM archivos WHERE id = $1`, [primero])).toEqual([]);
    });

    it('sin logotipo ni firmante el PDF se genera igual, y un archivo perdido no lo impide', async () => {
      const { finalId, cookie, empresaA } = await escenario();
      await subir(empresaA.id, 'logo');
      const { certificado } = await aprobar(cookie, finalId);
      await ds().query(`UPDATE archivos SET storage_key = 'no/existe.png' WHERE id = (SELECT logo_archivo_id FROM certificados WHERE id = $1)`, [certificado.id]);
      await http().get(`/api/v1/certificados/${certificado.id}/pdf`).set('Cookie', cookie).expect(200);
    });

    it('valida el tipo real, guarda PNG y solo el superusuario los cambia o los ve', async () => {
      const { empresaA, adminA, cookie } = await escenario();
      const texto = await http().put(`${empresaDe(empresaA.id)}/logo`).set('Cookie', superCookie).attach('imagen', Buffer.from('<svg></svg>'), 'logo.png').expect(422);
      expect(texto.body.code).toBe('ARCHIVO_TIPO_NO_PERMITIDO');
      const webp = await sharp({ create: { width: 10, height: 10, channels: 4, background: '#000' } }).webp().toBuffer();
      const { body } = await http().put(`${empresaDe(empresaA.id)}/logo`).set('Cookie', superCookie).attach('imagen', webp, 'logo.webp').expect(200);
      const contenido = await http().get(body.logoUrl).set('Cookie', superCookie).expect(200);
      expect(contenido.headers['content-type']).toContain('image/png');

      const adminCookie = await iniciarSesion(e2e.app, adminA);
      await http().put(`${empresaDe(empresaA.id)}/logo`).set('Cookie', adminCookie).attach('imagen', webp, 'logo.webp').expect(403);
      await http().get(body.logoUrl).set('Cookie', cookie).expect(404);
    });
  });
});
