import type { UsuarioSesion } from '../../common/interfaces/usuario-sesion.interface.js';
import type { CrearPreguntaDto } from './dto/evaluacion.dto.js';
import type { EvaluacionesService } from './evaluaciones.service.js';
import type { PreguntasRepository } from './preguntas.repository.js';
import { exigirValida, PreguntasService } from './preguntas.service.js';

const actor = { id: 'u1' } as unknown as UsuarioSesion;

//objeto simple, como llega del cliente
const pregunta = (tipo: 'UNICA' | 'MULTIPLE', correctas: boolean[], textos?: string[]): Pick<CrearPreguntaDto, 'tipo' | 'enunciado' | 'opciones'> => ({
  tipo,
  enunciado: '¿Qué revisas primero?',
  opciones: correctas.map((esCorrecta, i) => ({ texto: textos?.[i] ?? `Opción ${i + 1}`, esCorrecta })),
});

describe('exigirValida', () => {
  it('respuesta única: exactamente una correcta', () => {
    expect(() => exigirValida(pregunta('UNICA', [true, false, false]))).not.toThrow();
    expect(() => exigirValida(pregunta('UNICA', [false, false]))).toThrow('exactamente una opción correcta');
    expect(() => exigirValida(pregunta('UNICA', [true, true]))).toThrow('exactamente una opción correcta');
  });

  it('respuesta múltiple: al menos una correcta, y pueden ser todas', () => {
    expect(() => exigirValida(pregunta('MULTIPLE', [true, true, false]))).not.toThrow();
    expect(() => exigirValida(pregunta('MULTIPLE', [true, true]))).not.toThrow();
    expect(() => exigirValida(pregunta('MULTIPLE', [false, false]))).toThrow('al menos una opción correcta');
  });

  it('dos opciones con el mismo texto, sin importar mayúsculas, se rechazan', () => {
    expect(() => exigirValida(pregunta('UNICA', [true, false], ['Frenos', 'FRENOS']))).toThrow('mismo texto');
  });

  it('responde 400 PREGUNTA_INVALIDA', () => {
    try {
      exigirValida(pregunta('UNICA', [false, false]));
    } catch (error) {
      expect(error).toMatchObject({ status: 400, response: { code: 'PREGUNTA_INVALIDA' } });
    }
  });
});

describe('PreguntasService', () => {
  function crear() {
    const guardada = { id: 'p1', evaluacionId: 'e1', tipo: 'UNICA', enunciado: 'x', activo: true, actualizadoEn: new Date(), opciones: [] };
    const repo = {
      crear: vi.fn().mockResolvedValue(guardada),
      buscarPorId: vi.fn().mockResolvedValue(guardada),
      actualizarSiNoCambio: vi.fn().mockResolvedValue(true),
      reemplazarOpciones: vi.fn(),
      estaEnUso: vi.fn().mockResolvedValue(false),
      usadas: vi.fn().mockResolvedValue(new Set()),
      cambiarActivo: vi.fn(),
      eliminar: vi.fn(),
    };
    const curso = { id: 'c1', estado: 'PUBLICADO' };
    const manager = {};
    const evaluaciones = {
      buscarEditable: vi.fn().mockResolvedValue({ evaluacion: { id: 'e1' }, curso }),
      guardarCambio: vi.fn((_c: unknown, _e: string, _a: unknown, cambio: (m: object) => Promise<unknown>) => cambio(manager)),
    };
    const servicio = new PreguntasService(repo as unknown as PreguntasRepository, evaluaciones as unknown as EvaluacionesService);
    return { servicio, repo, evaluaciones, curso, manager };
  }

  it('una pregunta inválida no llega a la base', async () => {
    const { servicio, repo, evaluaciones } = crear();
    await expect(servicio.crear('e1', pregunta('UNICA', [true, true]), actor)).rejects.toMatchObject({ response: { code: 'PREGUNTA_INVALIDA' } });
    expect(evaluaciones.buscarEditable).not.toHaveBeenCalled();
    expect(repo.crear).not.toHaveBeenCalled();
  });

  it('crea, edita y desactiva a traves de guardarCambio, que cuida la evaluacion de un curso publicado', async () => {
    const { servicio, repo, evaluaciones, curso, manager } = crear();
    const datos = pregunta('MULTIPLE', [true, false]);
    await servicio.crear('e1', datos, actor);
    expect(repo.crear).toHaveBeenCalledWith(
      { evaluacionId: 'e1', tipo: 'MULTIPLE', enunciado: datos.enunciado, creadoPor: 'u1' },
      datos.opciones,
      manager,
    );

    await servicio.actualizar('p1', { ...datos, actualizadoEn: '2026-10-19T10:00:00.000Z' }, actor);
    expect(repo.reemplazarOpciones).toHaveBeenCalledWith('p1', datos.opciones, manager);

    await servicio.cambiarActivo('p1', false, actor);
    expect(repo.cambiarActivo).toHaveBeenCalledWith('p1', false, 'u1', manager);
    expect(evaluaciones.guardarCambio).toHaveBeenCalledTimes(3);
    expect(evaluaciones.guardarCambio).toHaveBeenCalledWith(curso, 'e1', actor, expect.any(Function));
  });

  it('si alguien guardo la pregunta despues de leerla responde 409 y no toca sus opciones', async () => {
    const { servicio, repo } = crear();
    repo.actualizarSiNoCambio.mockResolvedValue(false);
    await expect(
      servicio.actualizar('p1', { ...pregunta('UNICA', [true, false]), actualizadoEn: new Date().toISOString() }, actor),
    ).rejects.toMatchObject({ response: { code: 'CURSO_MODIFICADO' } });
    expect(repo.reemplazarOpciones).not.toHaveBeenCalled();
  });

  it('una pregunta que no existe responde 404', async () => {
    const { servicio, repo } = crear();
    repo.buscarPorId.mockResolvedValue(null);
    await expect(servicio.eliminar('p9', actor)).rejects.toMatchObject({ response: { code: 'PREGUNTA_NO_ENCONTRADA' } });
  });
});
