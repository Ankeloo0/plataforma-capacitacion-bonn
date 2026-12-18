import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { Cron } from '@nestjs/schedule';
import { DataSource } from 'typeorm';
import { PaginatedResponseDto } from '../../common/dto/paginated-response.dto.js';
import type { PaginationQueryDto } from '../../common/dto/pagination-query.dto.js';
import type { UsuarioSesion } from '../../common/interfaces/usuario-sesion.interface.js';
import { esErrorDePostgres, PG_UNICO_DUPLICADO } from '../../common/utils/postgres.js';
import { AprendizajeService } from '../aprendizaje/aprendizaje.service.js';
import { ESTADOS_EVALUACION, type EvaluacionConEstado, intentosRestantes } from '../aprendizaje/avance.js';
import { CertificadosService } from '../certificados/certificados.service.js';
import { alcanceIncluye } from '../usuarios/alcance.service.js';
import { barajar, calificar, ordenarOpciones } from './calificacion.js';
import type { OtorgarIntentosDto } from './dto/intento.dto.js';
import { EvaluacionAgotadaDto, IntentoDelHistorialDto, IntentoResponseDto, MiEvaluacionResponseDto, ResultadoIntentoDto } from './dto/intento-response.dto.js';
import { TIPOS_PREGUNTA } from './entities/pregunta.entity.js';
import { EvaluacionesRepository } from './evaluaciones.repository.js';
import { type Intento, IntentosRepository } from './intentos.repository.js';

const EVALUACION_NO_ENCONTRADA = { message: 'Esta evaluación no existe o ya no está disponible.', code: 'EVALUACION_NO_ENCONTRADA' };
const INTENTO_NO_ENCONTRADO = { message: 'Este intento no existe.', code: 'INTENTO_NO_ENCONTRADO' };
const INTENTO_FINALIZADO = { message: 'Este intento ya se envió y no se puede cambiar.', code: 'INTENTO_FINALIZADO' };
const INTENTO_EXPIRADO = { message: 'Se acabó el tiempo: tu intento se calificó con lo que respondiste.', code: 'INTENTO_EXPIRADO' };

//presentar una evaluacion: iniciar o reanudar, responder, enviar, y los intentos adicionales
@Injectable()
export class IntentosService {
  private readonly logger = new Logger(IntentosService.name);

  constructor(
    private readonly intentosRepository: IntentosRepository,
    private readonly evaluacionesRepository: EvaluacionesRepository,
    private readonly aprendizajeService: AprendizajeService,
    private readonly certificadosService: CertificadosService,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  async miEvaluacion(id: string, actor: UsuarioSesion): Promise<MiEvaluacionResponseDto> {
    const { evaluacion, cursoId, empleadoId } = await this.evaluacionDelEmpleado(id, actor);
    const datos = await this.intentosRepository.datosPresentacion(id);
    const certificado = evaluacion.temaId === null ? await this.certificadosService.deCurso(empleadoId, cursoId) : null;
    return MiEvaluacionResponseDto.desde(evaluacion, cursoId, datos, certificado);
  }

  async iniciar(id: string, actor: UsuarioSesion): Promise<IntentoResponseDto> {
    const { evaluacion, empleadoId } = await this.evaluacionDelEmpleado(id, actor);
    if (evaluacion.intentoAbiertoId) return this.obtener(evaluacion.intentoAbiertoId, actor);
    if (evaluacion.estado === ESTADOS_EVALUACION.APROBADA) {
      throw new ConflictException({ message: 'Ya aprobaste esta evaluación.', code: 'EVALUACION_YA_APROBADA' });
    }
    if (evaluacion.estado === ESTADOS_EVALUACION.BLOQUEADA) {
      throw new UnprocessableEntityException({ message: 'Completa el contenido anterior para presentar esta evaluación.', code: 'EVALUACION_BLOQUEADA' });
    }
    if (evaluacion.estado === ESTADOS_EVALUACION.AGOTADA) {
      throw new UnprocessableEntityException({
        message: 'Ya usaste todos tus intentos. Pide a tu administrador que te otorgue más.',
        code: 'INTENTOS_AGOTADOS',
      });
    }
    return this.obtener(await this.crearOReanudar(id, empleadoId), actor);
  }

  //quien entra como el empleado lo ve sin calificarlo: nada se guarda en su nombre
  async obtener(id: string, actor: UsuarioSesion): Promise<IntentoResponseDto> {
    let intento = await this.exigirPropio(id, actor);
    if (!intento.finalizado && intento.vencido && !actor.entradoPor) {
      await this.cerrar(id);
      intento = await this.exigirPropio(id, actor);
    }
    if (intento.finalizado) return IntentoResponseDto.finalizado(intento, await this.resultado(intento));
    const preguntas = await this.intentosRepository.preguntasDe(id);
    return IntentoResponseDto.abierto(
      intento,
      preguntas.map((p) => ({ ...p, opciones: ordenarOpciones(p.opciones, id) })),
    );
  }

  //sustituye la respuesta de esa pregunta. Sin opciones la deja sin responder: al quitar la ultima casilla
  //no debe quedar guardada la respuesta anterior
  async responder(id: string, preguntaId: string, opcionIds: string[], actor: UsuarioSesion): Promise<void> {
    await this.exigirPropio(id, actor);
    const unicas = [...new Set(opcionIds)];
    const vencio = await this.dataSource.transaction(async (manager) => {
      const estado = await this.intentosRepository.bloquear(id, manager);
      if (estado.finalizado) throw new UnprocessableEntityException(INTENTO_FINALIZADO);
      if (estado.vencido) return true;

      const pregunta = await this.intentosRepository.preguntaDelIntento(id, preguntaId, manager);
      if (!pregunta) throw new NotFoundException({ message: 'Esta pregunta no es de tu intento.', code: 'PREGUNTA_NO_ENCONTRADA' });
      if (pregunta.tipo === TIPOS_PREGUNTA.UNICA && unicas.length !== 1) {
        throw new BadRequestException({ message: 'Elige una sola opción.', code: 'RESPUESTA_INVALIDA' });
      }
      if ((await this.intentosRepository.cuantasOpcionesSonDe(preguntaId, unicas, manager)) !== unicas.length) {
        throw new BadRequestException({ message: 'Esa opción no es de esta pregunta.', code: 'RESPUESTA_INVALIDA' });
      }
      await this.intentosRepository.guardarRespuesta(pregunta.id, unicas, manager);
      return false;
    });
    if (vencio) {
      await this.cerrar(id);
      throw new UnprocessableEntityException(INTENTO_EXPIRADO);
    }
  }

  //enviarlo otra vez devuelve el mismo resultado: el contador y el boton pueden llegar a la vez
  async enviar(id: string, actor: UsuarioSesion): Promise<ResultadoIntentoDto> {
    await this.exigirPropio(id, actor);
    await this.cerrar(id);
    return this.resultado(await this.exigirPropio(id, actor));
  }

  //los que nadie envio, por ejemplo si cerro el navegador; uno que falla no detiene a los demas
  @Cron('*/5 * * * *', { name: 'cerrar-intentos-vencidos' })
  async cerrarVencidos(): Promise<void> {
    for (const id of await this.intentosRepository.vencidos()) {
      try {
        await this.cerrar(id);
      } catch (error) {
        this.logger.error(`No se pudo calificar el intento ${id}: ${(error as Error).message}`);
      }
    }
  }

  async historial(empleadoId: string, filtros: PaginationQueryDto, actor: UsuarioSesion): Promise<PaginatedResponseDto<IntentoDelHistorialDto>> {
    await this.exigirEmpleadoEnAlcance(empleadoId, actor);
    const { intentos, total } = await this.intentosRepository.historial(empleadoId, filtros);
    return PaginatedResponseDto.crear(intentos.map((i) => IntentoDelHistorialDto.desde(i)), total, filtros);
  }

  async agotadas(empleadoId: string, actor: UsuarioSesion): Promise<EvaluacionAgotadaDto[]> {
    await this.exigirEmpleadoEnAlcance(empleadoId, actor);
    return this.intentosRepository.agotadas(empleadoId);
  }

  async otorgar(evaluacionId: string, datos: OtorgarIntentosDto, actor: UsuarioSesion): Promise<void> {
    const empleado = await this.exigirEmpleadoEnAlcance(datos.empleadoId, actor);
    if (!empleado.activo) {
      throw new UnprocessableEntityException({ message: 'Ese empleado está dado de baja.', code: 'EMPLEADO_INACTIVO' });
    }
    await this.cerrarVencidosDe(evaluacionId, datos.empleadoId);
    const agotadas = await this.intentosRepository.agotadas(datos.empleadoId);
    if (!agotadas.some((e) => e.evaluacionId === evaluacionId)) {
      throw new UnprocessableEntityException({
        message: 'Este empleado todavía puede presentar la evaluación, o ya la aprobó.',
        code: 'INTENTOS_NO_AGOTADOS',
      });
    }
    await this.intentosRepository.otorgar(evaluacionId, datos.empleadoId, datos.cantidad, actor.id);
  }

  //califica en una transaccion; si ya estaba calificado no lo toca, porque el resultado no cambia.
  //aprobar la final emite el certificado sin revisar el avance: se reviso al iniciar, y si le agregan material
  //durante el intento ya no podria repetirla para obtenerlo
  private async cerrar(id: string): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const { finalizado } = await this.intentosRepository.bloquear(id, manager);
      if (finalizado) return;
      const preguntas = await this.intentosRepository.paraCalificar(id, manager);
      const calificacion = calificar(preguntas);
      const { aprobado, empleadoId, cursoFinalId } = await this.intentosRepository.guardarResultado(id, calificacion, manager);
      if (aprobado && cursoFinalId) await this.certificadosService.emitir(empleadoId, cursoFinalId, calificacion, manager);
    });
  }

  private async cerrarVencidosDe(evaluacionId: string, empleadoId: string): Promise<void> {
    for (const id of await this.intentosRepository.vencidos({ evaluacionId, empleadoId })) await this.cerrar(id);
  }

  //el indice unico deja un solo intento abierto: con dos clics a la vez, el segundo recibe el del primero
  private async crearOReanudar(evaluacionId: string, empleadoId: string): Promise<string> {
    try {
      const id = await this.dataSource.transaction((manager) => this.intentosRepository.crear(evaluacionId, empleadoId, barajar, manager));
      if (!id) throw new NotFoundException(EVALUACION_NO_ENCONTRADA);
      return id;
    } catch (error) {
      if (!esErrorDePostgres(error, PG_UNICO_DUPLICADO)) throw error;
      const abierto = await this.intentosRepository.abiertoDe(evaluacionId, empleadoId);
      if (!abierto) throw new ConflictException({ message: 'No se pudo iniciar el intento. Inténtalo de nuevo.', code: 'INTENTO_EN_CONFLICTO' });
      return abierto;
    }
  }

  //404 si no recibe el curso o el tema esta oculto. Antes cierra su intento vencido, para decidir con su resultado
  private async evaluacionDelEmpleado(
    id: string,
    actor: UsuarioSesion,
  ): Promise<{ evaluacion: EvaluacionConEstado; cursoId: string; empleadoId: string }> {
    const encontrada = await this.evaluacionesRepository.buscarConCurso(id);
    if (!encontrada) throw new NotFoundException(EVALUACION_NO_ENCONTRADA);
    const empleadoId = await this.aprendizajeService.exigirEmpleado(actor.id);
    if (!actor.entradoPor) await this.cerrarVencidosDe(id, empleadoId);
    const evaluaciones = await this.aprendizajeService.evaluacionesDelCurso(encontrada.cursoId, actor.id);
    const evaluacion = evaluaciones?.find((e) => e.id === id);
    if (!evaluacion) throw new NotFoundException(EVALUACION_NO_ENCONTRADA);
    return { evaluacion, cursoId: encontrada.cursoId, empleadoId };
  }

  //el intento de otro empleado responde 404, como si no existiera
  private async exigirPropio(id: string, actor: UsuarioSesion): Promise<Intento> {
    const intento = await this.intentosRepository.buscar(id);
    if (!intento) throw new NotFoundException(INTENTO_NO_ENCONTRADO);
    if (intento.empleadoId !== (await this.aprendizajeService.exigirEmpleado(actor.id))) {
      throw new NotFoundException(INTENTO_NO_ENCONTRADO);
    }
    return intento;
  }

  private async resultado(intento: Intento): Promise<ResultadoIntentoDto> {
    const conteo = await this.intentosRepository.conteo(intento.evaluacionId, intento.empleadoId);
    const certificado = intento.temaId === null ? await this.certificadosService.deCurso(intento.empleadoId, intento.cursoId) : null;
    return ResultadoIntentoDto.desde(intento, intentosRestantes(conteo), certificado);
  }

  private async exigirEmpleadoEnAlcance(id: string, actor: UsuarioSesion): Promise<{ sucursalId: string; activo: boolean }> {
    const empleado = await this.intentosRepository.empleado(id);
    if (!empleado || !alcanceIncluye(actor.alcance, empleado.sucursalId)) {
      throw new NotFoundException({ message: 'El empleado no existe.', code: 'EMPLEADO_NO_ENCONTRADO' });
    }
    return empleado;
  }
}
