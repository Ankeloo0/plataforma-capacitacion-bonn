import type { DataSource } from 'typeorm';
import type { UsuarioSesion } from '../../common/interfaces/usuario-sesion.interface.js';
import type { CursosService } from '../cursos/cursos.service.js';
import type { TemasService } from '../cursos/temas.service.js';
import { EvaluacionesService } from './evaluaciones.service.js';
import type { EvaluacionesRepository } from './evaluaciones.repository.js';
import type { PreguntasRepository } from './preguntas.repository.js';

const actor = { id: 'u1', rol: 'SUPERUSUARIO', permisos: [], alcance: { sinLimite: true, sucursalIds: [] } } as unknown as UsuarioSesion;

function evaluacionDe(datos: { cursoId?: string | null; temaId?: string | null } = {}) {
  return {
    id: 'e1',
    cursoId: datos.cursoId === undefined ? 'c1' : datos.cursoId,
    temaId: datos.temaId ?? null,
    titulo: 'Evaluación final',
    instrucciones: null,
    tiempoLimiteMinutos: null,
    maxIntentos: null,
    preguntasPorIntento: null,
    creadoEn: new Date(),
    actualizadoEn: new Date(),
    creadoPor: 'u1',
    actualizadoPor: null,
  };
}

//sePuedePresentar devuelve, en orden, lo que vale antes y despues del cambio
function crear(estado = 'BORRADOR', evaluacion = evaluacionDe(), antesYDespues: boolean[] = [true, true]) {
  const repo = {
    buscarConCurso: vi.fn().mockResolvedValue({ evaluacion, cursoId: 'c1' }),
    listarPorCurso: vi.fn().mockResolvedValue([evaluacion]),
    contarPreguntasActivas: vi.fn().mockResolvedValue(new Map([['e1', 4]])),
    crear: vi.fn().mockResolvedValue(evaluacion),
    actualizarSiNoCambio: vi.fn().mockResolvedValue(true),
    eliminar: vi.fn(),
    bloquear: vi.fn(),
    tieneIntentos: vi.fn().mockResolvedValue(false),
    sePuedePresentar: vi.fn(),
  };
  for (const valor of antesYDespues) repo.sePuedePresentar.mockResolvedValueOnce(valor);
  const preguntas = { listarPorEvaluacion: vi.fn().mockResolvedValue([]), usadas: vi.fn().mockResolvedValue(new Set()) };
  const cursos = {
    buscarVisible: vi.fn().mockResolvedValue({ id: 'c1', estado }),
    buscarEditable: vi.fn().mockResolvedValue({ id: 'c1', estado }),
    marcarModificado: vi.fn(),
  };
  const temas = { buscarEditable: vi.fn().mockResolvedValue({ id: 't1', cursoId: 'c1' }) };
  const manager = {};
  const dataSource = { transaction: vi.fn((trabajo: (m: object) => Promise<unknown>) => trabajo(manager)) };
  const servicio = new EvaluacionesService(
    repo as unknown as EvaluacionesRepository,
    preguntas as unknown as PreguntasRepository,
    cursos as unknown as CursosService,
    temas as unknown as TemasService,
    dataSource as unknown as DataSource,
  );
  return { servicio, repo, cursos, manager };
}

describe('EvaluacionesService', () => {
  it('crea la final del curso y la de un tema sin limites si no se envian, y marca el curso como modificado', async () => {
    const { servicio, repo, cursos, manager } = crear();
    await servicio.crearFinal('c1', { titulo: 'Final' }, actor);
    expect(repo.crear).toHaveBeenCalledWith(
      { titulo: 'Final', instrucciones: null, tiempoLimiteMinutos: null, maxIntentos: null, preguntasPorIntento: null, cursoId: 'c1', creadoPor: 'u1' },
      manager,
    );

    await servicio.crearDeTema('t1', { titulo: 'Repaso', maxIntentos: 3 }, actor);
    expect(repo.crear).toHaveBeenLastCalledWith(expect.objectContaining({ temaId: 't1', maxIntentos: 3 }), manager);
    expect(repo.crear.mock.calls[1][0]).not.toHaveProperty('cursoId');
    expect(cursos.marcarModificado).toHaveBeenCalledTimes(2);
    expect(cursos.marcarModificado).toHaveBeenCalledWith('c1', 'u1', manager);
  });

  it('solo cambia lo que se envia; null quita un limite', async () => {
    const { servicio, repo } = crear();
    await servicio.actualizar('e1', { maxIntentos: null, actualizadoEn: '2026-10-19T10:00:00.000Z' }, actor);
    expect(repo.actualizarSiNoCambio).toHaveBeenCalledWith('e1', new Date('2026-10-19T10:00:00.000Z'), { maxIntentos: null, actualizadoPor: 'u1' }, {});
  });

  it('si alguien guardo la evaluacion despues de leerla responde 409 y no marca el curso', async () => {
    const { servicio, repo, cursos } = crear();
    repo.actualizarSiNoCambio.mockResolvedValue(false);
    await expect(servicio.actualizar('e1', { titulo: 'Otra', actualizadoEn: new Date().toISOString() }, actor)).rejects.toMatchObject({
      response: { code: 'CURSO_MODIFICADO' },
    });
    expect(cursos.marcarModificado).not.toHaveBeenCalled();
  });

  describe('en un curso publicado o archivado', () => {
    it('no deja inservible una evaluacion que ya se puede presentar', async () => {
      const { servicio, cursos } = crear('PUBLICADO', evaluacionDe(), [true, false]);
      await expect(servicio.guardarCambio({ id: 'c1', estado: 'PUBLICADO' } as never, 'e1', actor, async () => 'cambio')).rejects.toMatchObject({
        response: { code: 'EVALUACION_EN_USO' },
      });
      expect(cursos.marcarModificado).not.toHaveBeenCalled();
    });

    it('una evaluacion que todavia no se podia presentar se sigue armando', async () => {
      const { servicio, repo } = crear('ARCHIVADO', evaluacionDe({ cursoId: null, temaId: 't1' }), [false, false]);
      await expect(servicio.guardarCambio({ id: 'c1', estado: 'ARCHIVADO' } as never, 'e1', actor, async () => 'cambio')).resolves.toBe('cambio');
      expect(repo.bloquear).toHaveBeenCalledWith('e1', {});
    });

    it('en borrador no se revisa', async () => {
      const { servicio, repo } = crear('BORRADOR');
      await servicio.guardarCambio({ id: 'c1', estado: 'BORRADOR' } as never, 'e1', actor, async () => undefined);
      expect(repo.sePuedePresentar).not.toHaveBeenCalled();
    });

    it('la final no se elimina; la de un tema si', async () => {
      const final = crear('PUBLICADO');
      await expect(final.servicio.eliminar('e1', actor)).rejects.toMatchObject({ response: { code: 'EVALUACION_FINAL_OBLIGATORIA' } });
      expect(final.repo.eliminar).not.toHaveBeenCalled();

      const deTema = crear('PUBLICADO', evaluacionDe({ cursoId: null, temaId: 't1' }));
      await deTema.servicio.eliminar('e1', actor);
      expect(deTema.repo.eliminar).toHaveBeenCalledWith('e1', {});
    });
  });

  it('la final de un borrador se puede eliminar', async () => {
    const { servicio, repo } = crear('BORRADOR');
    await servicio.eliminar('e1', actor);
    expect(repo.eliminar).toHaveBeenCalled();
  });

  it('una evaluacion que no existe responde 404', async () => {
    const { servicio, repo } = crear();
    repo.buscarConCurso.mockResolvedValue(null);
    await expect(servicio.obtener('e9', actor)).rejects.toMatchObject({ response: { code: 'EVALUACION_NO_ENCONTRADA' } });
  });
});
