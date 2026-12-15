import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, type EntityManager } from 'typeorm';
import { ROLES, usaPermisos } from '../../common/constants/roles.js';
import { PaginatedResponseDto } from '../../common/dto/paginated-response.dto.js';
import type { UsuarioSesion } from '../../common/interfaces/usuario-sesion.interface.js';
import { AsignacionesService } from '../asignaciones/asignaciones.service.js';
import { CatalogoService } from '../catalogo/catalogo.service.js';
import { alcanceIncluye } from '../usuarios/alcance.service.js';
import { CursosService } from './cursos.service.js';
import { type DestinoDetalle, DestinosRepository } from './destinos.repository.js';
import { QueryCursosDto } from './dto/curso.dto.js';
import {
  type AsignarCursosDto,
  type CrearDestinoDto,
  PLAZOS_EXISTENTES,
  type PlazoExistente,
  type QueryAsignadosDto,
  type QueryCursosAsignablesDto,
} from './dto/destino.dto.js';
import { AsignadoResponseDto, type CursoAsignableDto, DestinoResponseDto, type RepetidosDto } from './dto/destino-response.dto.js';
import { TIPOS_DESTINO, type TipoDestino } from './entities/curso-destino.entity.js';
import { ESTADOS_CURSO } from './entities/curso.entity.js';

type ColumnaDestino = 'empresaId' | 'marcaId' | 'sucursalId' | 'empleadoId';

const COLUMNA_DEL_TIPO: Record<TipoDestino, { columna: ColumnaDestino; falta: string } | null> = {
  TODOS: null,
  EMPRESA: { columna: 'empresaId', falta: 'Elige la empresa.' },
  MARCA: { columna: 'marcaId', falta: 'Elige la marca.' },
  SUCURSAL: { columna: 'sucursalId', falta: 'Elige la sucursal.' },
  EMPLEADO: { columna: 'empleadoId', falta: 'Elige al empleado.' },
};

const COLUMNAS: ColumnaDestino[] = ['empresaId', 'marcaId', 'sucursalId', 'empleadoId'];

//cuantos empleados repetidos se devuelven; el total siempre es el real
const LIMITE_REPETIDOS = 50;

const DESTINO_NO_ENCONTRADO = { message: 'El destino no existe.', code: 'DESTINO_NO_ENCONTRADO' };

//agregar un destino es asignar: el curso le llega a quien coincide, y cada cambio pone o quita
//la fecha de asignacion de los empleados en la misma transaccion
@Injectable()
export class DestinosService {
  constructor(
    private readonly destinosRepository: DestinosRepository,
    private readonly cursosService: CursosService,
    private readonly catalogoService: CatalogoService,
    private readonly asignacionesService: AsignacionesService,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  async listar(cursoId: string, actor: UsuarioSesion): Promise<DestinoResponseDto[]> {
    await this.cursosService.buscarVisible(cursoId, actor);
    const destinos = await this.destinosRepository.listarPorCurso(cursoId, actor.alcance);
    return destinos.map((d) => DestinoResponseDto.desde(d, puedeRetirar(d, actor)));
  }

  async agregar(cursoId: string, datos: CrearDestinoDto, actor: UsuarioSesion): Promise<DestinoResponseDto> {
    const curso = await this.cursosService.buscarVisible(cursoId, actor);
    exigirForma(datos);
    await this.exigirReferencias(datos, actor);
    if (datos.areaId) await this.catalogoService.exigirAreaActiva(datos.areaId);
    if (datos.puestoId) await this.catalogoService.exigirPuestoActivo(datos.puestoId);

    const dias = datos.diasParaCompletar ?? null;
    if (dias !== null && curso.fechaLimite) {
      throw new UnprocessableEntityException({
        message: 'El curso tiene fecha límite fija. Quítala en los datos del curso para dar días por destino.',
        code: 'DESTINO_DIAS_CON_FECHA_FIJA',
      });
    }

    //un destino repetido lo rechaza el UNIQUE de la base con 409
    const { destino, nuevos } = await this.dataSource.transaction(async (manager) => {
      const nuevo = await this.destinosRepository.crear(
        {
          cursoId,
          tipo: datos.tipo,
          empresaId: datos.empresaId ?? null,
          marcaId: datos.marcaId ?? null,
          sucursalId: datos.sucursalId ?? null,
          empleadoId: datos.empleadoId ?? null,
          areaId: datos.areaId ?? null,
          puestoId: datos.puestoId ?? null,
          diasParaCompletar: dias,
          creadoPor: actor.id,
        },
        manager,
      );
      if (dias !== null) await this.resolverPlazos(nuevo.id, cursoId, dias, datos.plazoExistente, actor, manager);
      const recibieron = await this.asignacionesService.sincronizar({ cursoId }, manager);
      return { destino: nuevo, nuevos: recibieron.length };
    });
    const detalle = await this.destinosRepository.buscarDetalle(destino.id, actor.alcance);
    const respuesta = DestinoResponseDto.desde(detalle!, puedeRetirar(detalle!, actor));
    respuesta.empleadosNuevos = nuevos;
    return respuesta;
  }

  //quien ya tiene el curso conserva su fecha salvo que se pida otra cosa. Si el destino nuevo le daria otro plazo,
  //quien asigna decide; sin decision responde 409 con a quienes afecta, por que destino y que pasaria al igualar
  private async resolverPlazos(
    destinoId: string,
    cursoId: string,
    dias: number,
    decision: PlazoExistente | undefined,
    actor: UsuarioSesion,
    manager: EntityManager,
  ): Promise<void> {
    const afectados = await this.asignacionesService.conOtroPlazo(destinoId, manager);
    if (afectados.length === 0 || decision === PLAZOS_EXISTENTES.CONSERVAR) return;
    const idsAfectados = afectados.map((a) => a.empleadoId);
    if (decision === PLAZOS_EXISTENTES.CAMBIAR) {
      await this.asignacionesService.cambiarPlazo(cursoId, idsAfectados, dias, manager);
      return;
    }

    //igualar toca los destinos con otros dias, incluidos los sin plazo, y a todos sus empleados
    const chocan = new Set(afectados.flatMap((a) => a.destinoIds));
    const destinos = (await this.destinosRepository.listarPorCurso(cursoId, actor.alcance)).filter(
      (d) => chocan.has(d.id) && d.diasParaCompletar !== dias,
    );
    const idsDestinos = destinos.map((d) => d.id);
    const empleados = new Set([...idsAfectados, ...(await this.asignacionesService.conCursoPorDestinos(idsDestinos, manager))]);
    const permitido = destinos.every((d) => puedeRetirar(d, actor));

    if (!decision) {
      const conteo = new Map<string, number>();
      for (const id of afectados.flatMap((a) => a.destinoIds)) conteo.set(id, (conteo.get(id) ?? 0) + 1);
      throw new ConflictException({
        message:
          afectados.length === 1
            ? '1 empleado ya tiene el curso con otro plazo. Elige qué fecha límite debe tener.'
            : `${afectados.length} empleados ya tienen el curso con otro plazo. Elige qué fecha límite deben tener.`,
        code: 'DESTINO_CAMBIA_PLAZOS',
        detalle: {
          total: afectados.length,
          porDestino: [...conteo].map(([id, empleados]) => ({ destinoId: id, empleados })),
          nuevaFecha: await this.asignacionesService.hoyMas(dias),
          igualar: { destinos: destinos.length, otrosEmpleados: empleados.size - afectados.length, permitido },
        },
      });
    }

    if (!permitido) {
      throw new ForbiddenException({
        message: 'No puedes igualar los plazos: alguno de los destinos no lo puedes cambiar.',
        code: 'DESTINO_NO_IGUALABLE',
      });
    }
    await this.destinosRepository.cambiarDias(idsDestinos, dias, manager);
    await this.asignacionesService.cambiarPlazo(cursoId, [...empleados], dias, manager);
  }

  //no se impide: el curso cuenta una vez, pero quien asigna debe saber a quien le llega por varios destinos
  async repetidos(cursoId: string, actor: UsuarioSesion): Promise<RepetidosDto> {
    await this.cursosService.buscarVisible(cursoId, actor);
    return this.destinosRepository.repetidos(cursoId, actor.alcance, LIMITE_REPETIDOS);
  }

  //el avance y los certificados se conservan, solo se quita la fecha de quien ya no lo recibe
  async retirar(id: string, actor: UsuarioSesion): Promise<void> {
    const destino = await this.destinosRepository.buscarDetalle(id, actor.alcance);
    if (!destino) throw new NotFoundException(DESTINO_NO_ENCONTRADO);
    await this.cursosService.buscarVisible(destino.cursoId, actor);
    if (!puedeRetirar(destino, actor)) {
      throw new ForbiddenException({
        message: 'No puedes retirar este destino: solo retiras los de tus sucursales que puso un administrador.',
        code: 'DESTINO_NO_RETIRABLE',
      });
    }
    await this.dataSource.transaction(async (manager) => {
      await this.destinosRepository.eliminar(id, manager);
      await this.asignacionesService.sincronizar({ cursoId: destino.cursoId }, manager);
    });
  }

  //desde el empleado: los publicados que quien asigna puede ver, marcando los que ya recibe
  async cursosAsignables(
    empleadoId: string,
    filtros: QueryCursosAsignablesDto,
    actor: UsuarioSesion,
  ): Promise<PaginatedResponseDto<CursoAsignableDto>> {
    await this.exigirReferencias({ tipo: TIPOS_DESTINO.EMPLEADO, empleadoId }, actor);
    const consulta = Object.assign(new QueryCursosDto(), {
      page: filtros.page,
      limit: filtros.limit,
      search: filtros.search,
      estado: ESTADOS_CURSO.PUBLICADO,
    });
    const { data, meta } = await this.cursosService.listar(consulta, actor);
    const asignados = new Set(await this.asignacionesService.cursosQueRecibe(empleadoId, data.map((c) => c.id)));
    const cursos = data.map((c) => ({
      id: c.id,
      titulo: c.titulo,
      portadaUrl: c.portadaUrl,
      duracionHoras: c.duracionHoras,
      esObligatorio: c.esObligatorio,
      fechaLimite: c.fechaLimite,
      asignado: asignados.has(c.id),
    }));
    return PaginatedResponseDto.crear(cursos, meta.total, filtros);
  }

  //un destino EMPLEADO por curso, todos o ninguno. Solo cursos publicados que el empleado todavia no recibe;
  //los dias no aplican a los cursos con fecha limite fija
  async asignarCursos(empleadoId: string, datos: AsignarCursosDto, actor: UsuarioSesion): Promise<void> {
    await this.exigirReferencias({ tipo: TIPOS_DESTINO.EMPLEADO, empleadoId }, actor);
    const cursos = await Promise.all(datos.cursoIds.map((id) => this.cursosService.buscarVisible(id, actor)));

    const noPublicado = cursos.find((c) => c.estado !== ESTADOS_CURSO.PUBLICADO);
    if (noPublicado) {
      throw new UnprocessableEntityException({
        message: `El curso "${noPublicado.titulo}" no está publicado.`,
        code: 'CURSO_NO_PUBLICADO',
      });
    }
    const yaRecibe = new Set(await this.asignacionesService.cursosQueRecibe(empleadoId, datos.cursoIds));
    const repetido = cursos.find((c) => yaRecibe.has(c.id));
    if (repetido) {
      throw new ConflictException({
        message: `El empleado ya recibe el curso "${repetido.titulo}".`,
        code: 'CURSO_YA_ASIGNADO',
      });
    }

    const dias = datos.diasParaCompletar ?? null;
    await this.dataSource.transaction(async (manager) => {
      for (const curso of cursos) {
        await this.destinosRepository.crear(
          {
            cursoId: curso.id,
            tipo: TIPOS_DESTINO.EMPLEADO,
            empleadoId,
            diasParaCompletar: curso.fechaLimite ? null : dias,
            creadoPor: actor.id,
          },
          manager,
        );
      }
      await this.asignacionesService.sincronizar({ empleadoId }, manager);
    });
  }

  //solo hay filas si el curso esta publicado, la vista excluye borradores y archivados
  async listarAsignados(
    cursoId: string,
    filtros: QueryAsignadosDto,
    actor: UsuarioSesion,
  ): Promise<PaginatedResponseDto<AsignadoResponseDto>> {
    await this.cursosService.buscarVisible(cursoId, actor);
    const { asignados, total } = await this.asignacionesService.listarAsignados(cursoId, filtros, actor.alcance);
    return PaginatedResponseDto.crear(asignados.map((a) => AsignadoResponseDto.desde(a)), total, filtros);
  }

  //lo elegido existe y esta activo. un administrador solo dirige a sus sucursales y a sus empleados;
  //fuera de su alcance responde 404, como si no existiera
  private async exigirReferencias(datos: CrearDestinoDto, actor: UsuarioSesion): Promise<void> {
    const esSuperusuario = actor.rol === ROLES.SUPERUSUARIO;
    if (!esSuperusuario && datos.tipo !== TIPOS_DESTINO.SUCURSAL && datos.tipo !== TIPOS_DESTINO.EMPLEADO) {
      throw new ForbiddenException({
        message: 'Solo el superusuario dirige cursos a todos, a una empresa o a una marca.',
        code: 'DESTINO_FUERA_DE_ALCANCE',
      });
    }

    if (datos.empresaId) {
      exigirActivo(await this.destinosRepository.activoDe('empresas', datos.empresaId), 'EMPRESA', 'La empresa');
    }
    if (datos.marcaId) {
      exigirActivo(await this.destinosRepository.activoDe('marcas', datos.marcaId), 'MARCA', 'La marca');
    }
    if (datos.sucursalId) await this.exigirSucursal(datos.sucursalId, actor);
    if (datos.empleadoId) await this.exigirEmpleado(datos.empleadoId, actor);
  }

  private async exigirSucursal(sucursalId: string, actor: UsuarioSesion): Promise<void> {
    const activo = alcanceIncluye(actor.alcance, sucursalId) ? await this.destinosRepository.activoDe('sucursales', sucursalId) : null;
    if (activo === null) throw new NotFoundException({ message: 'La sucursal no existe.', code: 'SUCURSAL_NO_ENCONTRADA' });
    exigirActivo(activo, 'SUCURSAL', 'La sucursal');
  }

  private async exigirEmpleado(empleadoId: string, actor: UsuarioSesion): Promise<void> {
    const empleado = await this.destinosRepository.empleado(empleadoId);
    if (!empleado || !alcanceIncluye(actor.alcance, empleado.sucursalId)) {
      throw new NotFoundException({ message: 'El empleado no existe.', code: 'EMPLEADO_NO_ENCONTRADO' });
    }
    if (!empleado.activo) {
      throw new UnprocessableEntityException({ message: 'Ese empleado está dado de baja.', code: 'EMPLEADO_INACTIVO' });
    }
  }
}

//cada tipo lleva solo su dato; el CHECK de la base lo repite
function exigirForma(datos: CrearDestinoDto): void {
  const delTipo = COLUMNA_DEL_TIPO[datos.tipo];
  const invalido = (message: string) => new BadRequestException({ message, code: 'DESTINO_INVALIDO' });

  if (delTipo && !datos[delTipo.columna]) throw invalido(delTipo.falta);
  if (COLUMNAS.some((c) => c !== delTipo?.columna && datos[c])) throw invalido('Un destino solo lleva el dato de su tipo.');
  if (datos.areaId && datos.puestoId) throw invalido('Elige un área o un puesto, no los dos: el puesto ya indica su área.');
  if (datos.tipo === TIPOS_DESTINO.EMPLEADO && (datos.areaId || datos.puestoId)) {
    throw invalido('Un destino de empleado no lleva área ni puesto.');
  }
}

function exigirActivo(activo: boolean | null, entidad: 'EMPRESA' | 'MARCA' | 'SUCURSAL', nombre: string): void {
  if (activo === null) {
    throw new UnprocessableEntityException({ message: `${nombre} elegida no existe.`, code: `${entidad}_NO_ENCONTRADA` });
  }
  if (!activo) {
    throw new UnprocessableEntityException({ message: `${nombre} elegida está desactivada.`, code: `${entidad}_INACTIVA` });
  }
}

//el superusuario retira cualquiera; un administrador, solo destinos de sus sucursales o de sus
//empleados que haya puesto un administrador o instructor. Los del superusuario los ve pero no los toca
function puedeRetirar(d: DestinoDetalle, actor: UsuarioSesion): boolean {
  if (actor.rol === ROLES.SUPERUSUARIO) return true;
  if (!usaPermisos(d.creadoPorRol)) return false;
  if (d.tipo === TIPOS_DESTINO.SUCURSAL) return alcanceIncluye(actor.alcance, d.sucursal!.id);
  if (d.tipo === TIPOS_DESTINO.EMPLEADO) return alcanceIncluye(actor.alcance, d.empleado!.sucursalId);
  return false;
}
