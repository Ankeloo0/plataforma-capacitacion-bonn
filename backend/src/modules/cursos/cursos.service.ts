import { ConflictException, ForbiddenException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, type EntityManager } from 'typeorm';
import { PERMISOS, type Permiso } from '../../common/constants/permisos.js';
import { ROLES } from '../../common/constants/roles.js';
import { PaginatedResponseDto } from '../../common/dto/paginated-response.dto.js';
import type { UsuarioSesion } from '../../common/interfaces/usuario-sesion.interface.js';
import { ArchivosService } from '../archivos/archivos.service.js';
import { AsignacionesService } from '../asignaciones/asignaciones.service.js';
import type { Cobertura } from '../asignaciones/personas.sql.js';
import { SabRepository } from '../sab/sab.repository.js';
import { type CursoConDestinos, CursosAccesoService, type DestinosDelCurso, SIN_DESTINOS } from './cursos-acceso.service.js';
import { type CursoDetalle, CursosRepository } from './cursos.repository.js';
import { DestinosRepository } from './destinos.repository.js';
import type { ActualizarCursoDto, CrearCursoDto, QueryCursosDto } from './dto/curso.dto.js';
import { type AccionesCurso, CursoResponseDto } from './dto/curso-response.dto.js';
import { type Curso, ESTADOS_CURSO, type EstadoCurso } from './entities/curso.entity.js';

const CURSO_NO_ENCONTRADO = { message: 'El curso no existe.', code: 'CURSO_NO_ENCONTRADO' };
const CURSO_NO_EDITABLE = { message: 'No puedes editar este curso.', code: 'CURSO_NO_EDITABLE' };
const FUERA_DE_ALCANCE = {
  message: 'Este curso llega a sucursales que no son tuyas: solo el superusuario puede archivarlo o eliminarlo.',
  code: 'CURSO_FUERA_DE_ALCANCE',
};

const SOLO_BORRADOR = { message: 'Solo se elimina un curso en borrador; uno publicado se archiva.', code: 'CURSO_NO_ES_BORRADOR' };

const SOLO_DESDE: Record<EstadoCurso, string> = {
  BORRADOR: 'Solo se publica un curso en borrador.',
  PUBLICADO: 'Solo se archiva un curso publicado.',
  ARCHIVADO: 'Solo se reactiva un curso archivado.',
};

@Injectable()
export class CursosService {
  constructor(
    private readonly cursosRepository: CursosRepository,
    private readonly acceso: CursosAccesoService,
    private readonly archivosService: ArchivosService,
    private readonly destinosRepository: DestinosRepository,
    private readonly asignacionesService: AsignacionesService,
    private readonly sab: SabRepository,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  //el administrador ve los que creo y los que llegan a sus sucursales
  async listar(filtros: QueryCursosDto, actor: UsuarioSesion): Promise<PaginatedResponseDto<CursoResponseDto>> {
    const cobertura = await this.coberturaDe(actor);
    const visible = cobertura && { actorId: actor.id, cobertura };
    const { cursos, total } = await this.cursosRepository.listar(filtros, visible, await this.filtroDeSucursales(filtros));
    const destinos = await this.destinosDe(
      cursos.map((d) => d.curso.id),
      cobertura,
    );
    const nombres = await this.nombresDe(cursos);
    const data = cursos.map((detalle) =>
      CursoResponseDto.desde(
        detalle,
        this.acciones({ creadoPor: detalle.curso.creadoPor, destinos: destinos(detalle.curso.id) }, actor),
        nombres,
      ),
    );
    return PaginatedResponseDto.crear(data, total, filtros);
  }

  //un curso que no puede ver responde 404, como si no existiera
  async obtener(id: string, actor: UsuarioSesion, empleadosNuevos?: number): Promise<CursoResponseDto> {
    const detalle = await this.cursosRepository.buscarDetalle(id);
    if (!detalle) throw new NotFoundException(CURSO_NO_ENCONTRADO);
    const curso = { creadoPor: detalle.curso.creadoPor, destinos: (await this.destinosDe([id], await this.coberturaDe(actor)))(id) };
    if (!this.acceso.puedeVer(curso, actor)) throw new NotFoundException(CURSO_NO_ENCONTRADO);
    const respuesta = CursoResponseDto.desde(detalle, this.acciones(curso, actor), await this.nombresDe([detalle]));
    if (empleadosNuevos !== undefined) respuesta.empleadosNuevos = empleadosNuevos;
    return respuesta;
  }

  //nace en borrador y con duracion 0; la duracion se recalcula al agregar videos
  async crear(datos: CrearCursoDto, actor: UsuarioSesion): Promise<CursoResponseDto> {
    const curso = await this.cursosRepository.crear({
      titulo: datos.titulo,
      descripcion: datos.descripcion ?? null,
      esObligatorio: datos.esObligatorio,
      fechaLimite: datos.fechaLimite ?? null,
      calificacionMinima: String(datos.calificacionMinima),
      creadoPor: actor.id,
    });
    return this.obtener(curso.id, actor);
  }

  //si alguien guardo despues de que se leyo el curso, no se sobrescribe nada
  async actualizar(id: string, datos: ActualizarCursoDto, actor: UsuarioSesion): Promise<CursoResponseDto> {
    await this.buscarEditable(id, actor);
    //fecha fija o dias por destino, nunca las dos
    if (datos.fechaLimite && (await this.destinosRepository.hayConDias(id))) {
      throw new UnprocessableEntityException({
        message: 'Los destinos de este curso dan días para completarlo. Quita esos días antes de poner una fecha límite fija.',
        code: 'CURSO_FECHA_LIMITE_CON_DIAS',
      });
    }

    const actualizado = await this.cursosRepository.actualizarSiNoCambio(id, new Date(datos.actualizadoEn), {
      ...(datos.titulo !== undefined && { titulo: datos.titulo }),
      ...(datos.descripcion !== undefined && { descripcion: datos.descripcion }),
      ...(datos.esObligatorio !== undefined && { esObligatorio: datos.esObligatorio }),
      ...(datos.fechaLimite !== undefined && { fechaLimite: datos.fechaLimite }),
      ...(datos.calificacionMinima !== undefined && { calificacionMinima: String(datos.calificacionMinima) }),
      actualizadoPor: actor.id,
    });
    if (!actualizado) {
      throw new ConflictException({
        message: 'Este curso cambió mientras lo editabas. Recarga para ver los cambios.',
        code: 'CURSO_MODIFICADO',
      });
    }
    return this.obtener(id, actor);
  }

  //La portada nueva se guarda antes de cambiar el curso; si eso falla, se borra para no dejar basura
  async cambiarPortada(id: string, archivo: Express.Multer.File | undefined, actor: UsuarioSesion): Promise<CursoResponseDto> {
    const curso = await this.buscarEditable(id, actor);
    const nueva = await this.archivosService.guardarPortada(archivo, actor.id);
    const anterior = curso.imagenArchivoId;

    curso.imagenArchivoId = nueva.id;
    curso.actualizadoPor = actor.id;
    try {
      await this.cursosRepository.guardar(curso);
    } catch (error) {
      await this.archivosService.eliminar(nueva.id);
      throw error;
    }
    if (anterior) await this.archivosService.eliminar(anterior);
    return this.obtener(id, actor);
  }

  //sin portada, la interfaz muestra la generica
  async quitarPortada(id: string, actor: UsuarioSesion): Promise<CursoResponseDto> {
    const curso = await this.buscarEditable(id, actor);
    const anterior = curso.imagenArchivoId;
    if (anterior) {
      curso.imagenArchivoId = null;
      curso.actualizadoPor = actor.id;
      await this.cursosRepository.guardar(curso);
      await this.archivosService.eliminar(anterior);
    }
    return this.obtener(id, actor);
  }

  //la respuesta dice a cuantos empleados les llego por primera vez
  async publicar(id: string, actor: UsuarioSesion): Promise<CursoResponseDto> {
    const curso = await this.buscarConDestinos(id, actor);
    this.exigirPublicar(curso, actor);
    exigirEstado(curso, ESTADOS_CURSO.BORRADOR);
    await this.exigirContenido(id);
    const nuevos = await this.cambiarEstado(curso, ESTADOS_CURSO.BORRADOR, ESTADOS_CURSO.PUBLICADO, actor);
    return this.obtener(id, actor, nuevos);
  }

  //deja de estar pendiente para todos; quien lo completo conserva su certificado
  async archivar(id: string, actor: UsuarioSesion): Promise<CursoResponseDto> {
    const curso = await this.buscarConDestinos(id, actor);
    if (!this.acceso.puedeArchivar(curso, actor)) throw this.sinPermiso(curso, actor, PERMISOS.CURSOS_PUBLICAR);
    exigirEstado(curso, ESTADOS_CURSO.PUBLICADO);
    await this.cambiarEstado(curso, ESTADOS_CURSO.PUBLICADO, ESTADOS_CURSO.ARCHIVADO, actor);
    return this.obtener(id, actor);
  }

  //se valida el contenido otra vez: pudieron ocultar temas mientras estaba archivado
  async reactivar(id: string, actor: UsuarioSesion): Promise<CursoResponseDto> {
    const curso = await this.buscarConDestinos(id, actor);
    this.exigirPublicar(curso, actor);
    exigirEstado(curso, ESTADOS_CURSO.ARCHIVADO);
    await this.exigirContenido(id);
    const nuevos = await this.cambiarEstado(curso, ESTADOS_CURSO.ARCHIVADO, ESTADOS_CURSO.PUBLICADO, actor);
    return this.obtener(id, actor, nuevos);
  }

  //los archivos se borran despues: si borrar el curso falla, siguen ahi
  async eliminar(id: string, actor: UsuarioSesion): Promise<void> {
    const curso = await this.buscarConDestinos(id, actor);
    if (!this.acceso.puedeEliminar(curso, actor)) throw this.sinPermiso(curso, actor, PERMISOS.CURSOS_GESTIONAR);
    if (curso.estado !== ESTADOS_CURSO.BORRADOR) throw new ConflictException(SOLO_BORRADOR);
    const archivoIds = await this.cursosRepository.archivosDeMateriales(id);
    if (!(await this.cursosRepository.eliminarBorrador(id))) throw new ConflictException(SOLO_BORRADOR);
    if (curso.imagenArchivoId) archivoIds.push(curso.imagenArchivoId);
    for (const archivoId of archivoIds) await this.archivosService.eliminar(archivoId);
  }

  //tambien la usan temas, materiales y destinos: el contenido se ve con el curso
  async buscarVisible(id: string, actor: UsuarioSesion): Promise<Curso> {
    return this.buscarConDestinos(id, actor);
  }

  //404 si no lo puede ver; 403 si lo ve pero no lo puede editar
  async buscarEditable(id: string, actor: UsuarioSesion): Promise<Curso> {
    const curso = await this.buscarConDestinos(id, actor);
    if (!this.acceso.puedeEditar(curso, actor)) throw new ForbiddenException(CURSO_NO_EDITABLE);
    return curso;
  }

  //Las evaluaciones no cambian la duracion, pero si quien modifico el curso por ultima vez
  marcarModificado(cursoId: string, actorId: string, manager: EntityManager): Promise<void> {
    return this.cursosRepository.marcarModificado(cursoId, actorId, manager);
  }

  private async buscarConDestinos(id: string, actor: UsuarioSesion): Promise<Curso & CursoConDestinos> {
    const curso = await this.cursosRepository.buscarPorId(id);
    if (!curso) throw new NotFoundException(CURSO_NO_ENCONTRADO);
    const conDestinos = Object.assign(curso, { destinos: (await this.destinosDe([id], await this.coberturaDe(actor)))(id) });
    if (!this.acceso.puedeVer(conDestinos, actor)) throw new NotFoundException(CURSO_NO_ENCONTRADO);
    return conDestinos;
  }

  //null = sin limite: el superusuario no necesita los destinos para decidir
  private async coberturaDe(actor: UsuarioSesion): Promise<Cobertura | null> {
    if (actor.rol === ROLES.SUPERUSUARIO) return null;
    const { sucursalIds } = actor.alcance;
    return this.asignacionesService.cobertura((s) => sucursalIds.includes(s.id));
  }

  private async filtroDeSucursales({ marcaId, sucursalId }: QueryCursosDto): Promise<Cobertura | null> {
    if (marcaId === undefined && sucursalId === undefined) return null;
    return this.asignacionesService.cobertura(
      (s) => (marcaId === undefined || s.idMarca === marcaId) && (sucursalId === undefined || s.id === sucursalId),
    );
  }

  private async destinosDe(cursoIds: string[], cobertura: Cobertura | null): Promise<(id: string) => DestinosDelCurso> {
    if (!cobertura) return () => SIN_DESTINOS;
    const porCurso = await this.cursosRepository.destinosDe(cursoIds, cobertura);
    return (id) => porCurso.get(id) ?? SIN_DESTINOS;
  }

  private nombresDe(cursos: CursoDetalle[]): Promise<Map<number, string>> {
    return this.sab.nombresDe(cursos.flatMap((c) => [c.creadoPorSabId, c.actualizadoPorSabId]).filter((id) => id !== null));
  }

  private acciones(curso: CursoConDestinos, actor: UsuarioSesion): AccionesCurso {
    return {
      puedeEditar: this.acceso.puedeEditar(curso, actor),
      puedePublicar: this.acceso.puedePublicar(curso, actor),
      puedeArchivar: this.acceso.puedeArchivar(curso, actor),
      puedeEliminar: this.acceso.puedeEliminar(curso, actor),
    };
  }

  //le toca y tiene el permiso, pero algun destino no es de sus sucursales
  private sinPermiso(curso: CursoConDestinos, actor: UsuarioSesion, permiso: Permiso): ForbiddenException {
    return new ForbiddenException(this.acceso.leToca(curso, actor, permiso) ? FUERA_DE_ALCANCE : CURSO_NO_EDITABLE);
  }

  private exigirPublicar(curso: CursoConDestinos, actor: UsuarioSesion): void {
    if (this.acceso.puedePublicar(curso, actor)) return;
    //el curso le toca, pero no llega a ninguna de sus sucursales
    if (this.acceso.leToca(curso, actor, PERMISOS.CURSOS_PUBLICAR)) {
      throw new UnprocessableEntityException({
        message: 'Para publicar el curso, primero debe llegar a alguna de tus sucursales.',
        code: 'CURSO_SIN_DESTINO',
      });
    }
    throw new ForbiddenException(CURSO_NO_EDITABLE);
  }

  //contenido y evaluaciones; la de un tema es opcional, pero si existe debe estar completa
  private async exigirContenido(id: string): Promise<void> {
    if ((await this.cursosRepository.contarTemasVisibles(id)) === 0) {
      throw new UnprocessableEntityException({
        message: 'Agrega al menos un tema con un material antes de publicar el curso.',
        code: 'CURSO_INCOMPLETO',
      });
    }
    const vacios = await this.cursosRepository.temasVisiblesSinMateriales(id);
    if (vacios.length > 0) {
      throw new UnprocessableEntityException({
        message: `Cada tema visible necesita al menos un material visible. Revisa: ${vacios.map((t) => `"${t}"`).join(', ')}.`,
        code: 'CURSO_INCOMPLETO',
      });
    }
    if (!(await this.cursosRepository.tieneEvaluacionFinal(id))) {
      throw new UnprocessableEntityException({
        message: 'Agrega la evaluación final del curso antes de publicarlo.',
        code: 'CURSO_INCOMPLETO',
      });
    }
    const incompletas = await this.cursosRepository.evaluacionesIncompletas(id);
    if (incompletas.length > 0) {
      const detalle = incompletas.map((e) =>
        e.activas === 0 ? `"${e.titulo}" no tiene preguntas activas` : `"${e.titulo}" pide ${e.porIntento} preguntas por intento y tiene ${e.activas}`,
      );
      throw new UnprocessableEntityException({
        message: `Revisa las evaluaciones: ${detalle.join('; ')}.`,
        code: 'CURSO_INCOMPLETO',
      });
    }
  }

  //el estado se revisa otra vez al guardar, por si alguien lo cambio mientras tanto.
  //al publicar o reactivar, quienes lo reciben obtienen su fecha de asignacion en la misma transaccion
  //devuelve a cuantos empleados les llego por primera vez
  private async cambiarEstado(curso: Curso, desde: EstadoCurso, hacia: EstadoCurso, actor: UsuarioSesion): Promise<number> {
    const personas = hacia === ESTADOS_CURSO.PUBLICADO ? await this.asignacionesService.personasVigentes() : [];
    return this.dataSource.transaction(async (manager) => {
      if (!(await this.cursosRepository.cambiarEstado(curso.id, desde, hacia, actor.id, manager))) throw estadoInvalido(desde);
      if (hacia !== ESTADOS_CURSO.PUBLICADO) return 0;
      return (await this.asignacionesService.sincronizar(personas, curso.id, manager)).length;
    });
  }
}

function exigirEstado(curso: Curso, desde: EstadoCurso): void {
  if (curso.estado !== desde) throw estadoInvalido(desde);
}

function estadoInvalido(desde: EstadoCurso): ConflictException {
  return new ConflictException({ message: SOLO_DESDE[desde], code: 'CURSO_ESTADO_INVALIDO' });
}
