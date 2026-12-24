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
import { ROLES } from '../../common/constants/roles.js';
import { PaginatedResponseDto } from '../../common/dto/paginated-response.dto.js';
import type { UsuarioSesion } from '../../common/interfaces/usuario-sesion.interface.js';
import { AsignacionesService } from '../asignaciones/asignaciones.service.js';
import { type ElementoSab, type PersonaSab, SabRepository } from '../sab/sab.repository.js';
import { alcanceIncluye } from '../usuarios/alcance.service.js';
import { UsuariosService } from '../usuarios/usuarios.service.js';
import { CursosService } from './cursos.service.js';
import { type DestinoDetalle, DestinosRepository } from './destinos.repository.js';
import { QueryCursosDto } from './dto/curso.dto.js';
import {
  type AsignarCursosDto,
  type CrearDestinoDto,
  type EditarDestinoDto,
  PLAZOS_EXISTENTES,
  type PlazoExistente,
  type QueryAsignadosDto,
  type QueryCursosAsignablesDto,
} from './dto/destino.dto.js';
import { AsignadoResponseDto, type CursoAsignableDto, DestinoResponseDto, type RepetidosDto } from './dto/destino-response.dto.js';
import { type CursoDestino, TIPOS_DESTINO, type TipoDestino } from './entities/curso-destino.entity.js';
import { ESTADOS_CURSO } from './entities/curso.entity.js';

type ColumnaDestino = 'empresaId' | 'marcaId' | 'sucursalId' | 'sabUsuarioId';

const COLUMNA_DEL_TIPO: Record<TipoDestino, { columna: ColumnaDestino; falta: string } | null> = {
  TODOS: null,
  EMPRESA: { columna: 'empresaId', falta: 'Elige la empresa.' },
  MARCA: { columna: 'marcaId', falta: 'Elige la marca.' },
  SUCURSAL: { columna: 'sucursalId', falta: 'Elige la sucursal.' },
  EMPLEADO: { columna: 'sabUsuarioId', falta: 'Elige al empleado.' },
};

const COLUMNAS: ColumnaDestino[] = ['empresaId', 'marcaId', 'sucursalId', 'sabUsuarioId'];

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
    private readonly usuariosService: UsuariosService,
    private readonly sab: SabRepository,
    private readonly asignacionesService: AsignacionesService,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  async listar(cursoId: string, actor: UsuarioSesion): Promise<DestinoResponseDto[]> {
    await this.cursosService.buscarVisible(cursoId, actor);
    const destinos = await this.destinosRepository.listarPorCurso(cursoId, await this.sab.personasVigentes(actor.alcance));
    return destinos.map((d) => DestinoResponseDto.desde(d, puedeRetirar(d, actor)));
  }

  async agregar(cursoId: string, datos: CrearDestinoDto, actor: UsuarioSesion): Promise<DestinoResponseDto> {
    const curso = await this.cursosService.buscarVisible(cursoId, actor);
    const { campos, dias } = await this.validar(datos, curso.fechaLimite, actor);

    const personas = await this.asignacionesService.personasVigentes();
    const enAlcance = personas.filter((p) => alcanceIncluye(actor.alcance, p.idSucursal));
    const anteriores = dias === null ? [] : await this.destinosRepository.listarPorCurso(cursoId, enAlcance);

    //un destino repetido lo rechaza el UNIQUE de la base con 409
    const { destino, nuevos } = await this.dataSource.transaction(async (manager) => {
      const nuevo = await this.destinosRepository.crear({ cursoId, ...campos, creadoPor: actor.id }, manager);
      if (dias !== null) await this.resolverPlazos(nuevo, dias, datos.plazoExistente, anteriores, personas, actor, manager);
      const recibieron = await this.asignacionesService.sincronizar(personas, cursoId, manager);
      return { destino: nuevo, nuevos: recibieron.length };
    });
    return this.respuesta(destino.id, nuevos, enAlcance, actor);
  }

  //cambia todo el destino de una vez: pasa por las mismas revisiones que uno nuevo y solo lo edita quien puede retirarlo.
  //quien deja de coincidir pierde la fecha, como al retirarlo, pero conserva avance y certificados; eso se confirma antes
  async editar(id: string, datos: EditarDestinoDto, actor: UsuarioSesion): Promise<DestinoResponseDto> {
    const actual = await this.destinosRepository.buscarDetalle(id, []);
    if (!actual) throw new NotFoundException(DESTINO_NO_ENCONTRADO);
    const curso = await this.cursosService.buscarVisible(actual.cursoId, actor);
    if (!puedeRetirar(actual, actor)) {
      throw new ForbiddenException({
        message: 'No puedes editar este destino: solo editas los de tus sucursales que puso un administrador.',
        code: 'DESTINO_NO_EDITABLE',
      });
    }
    const { campos, dias } = await this.validar(datos, curso.fechaLimite, actor);

    const personas = await this.asignacionesService.personasVigentes();
    const enAlcance = personas.filter((p) => alcanceIncluye(actor.alcance, p.idSucursal));
    const anteriores = dias === null ? [] : (await this.destinosRepository.listarPorCurso(curso.id, enAlcance)).filter((d) => d.id !== id);

    //igual que al agregar, el UNIQUE rechaza dejarlo igual a otro destino del curso
    const nuevos = await this.dataSource.transaction(async (manager) => {
      const antes = await this.asignacionesService.contar(curso.id, manager);
      await this.destinosRepository.actualizar(id, campos, manager);
      if (dias !== null) await this.resolverPlazos({ id, cursoId: curso.id }, dias, datos.plazoExistente, anteriores, personas, actor, manager);
      const recibieron = await this.asignacionesService.sincronizar(personas, curso.id, manager);
      const salen = antes + recibieron.length - (await this.asignacionesService.contar(curso.id, manager));
      if (salen > 0 && !datos.confirmarSalida) {
        throw new ConflictException({
          message:
            salen === 1
              ? 'Con este cambio 1 empleado deja de recibir el curso. Confírmalo para guardar.'
              : `Con este cambio ${salen} empleados dejan de recibir el curso. Confírmalo para guardar.`,
          code: 'DESTINO_QUITA_EMPLEADOS',
          detalle: { salen, entran: recibieron.length },
        });
      }
      return recibieron.length;
    });
    return this.respuesta(id, nuevos, enAlcance, actor);
  }

  //la forma, que lo elegido exista y este en el alcance de quien asigna, y que los dias no choquen con la fecha fija
  private async validar(datos: CrearDestinoDto, fechaLimite: string | null, actor: UsuarioSesion) {
    exigirForma(datos);
    await this.exigirReferencias(datos, actor);
    const empleadoId = datos.sabUsuarioId === undefined ? null : (await this.exigirEmpleado(datos.sabUsuarioId, actor)).usuarioId;

    const dias = datos.diasParaCompletar ?? null;
    if (dias !== null && fechaLimite) {
      throw new UnprocessableEntityException({
        message: 'El curso tiene fecha límite fija. Quítala en los datos del curso para dar días por destino.',
        code: 'DESTINO_DIAS_CON_FECHA_FIJA',
      });
    }
    const campos = {
      tipo: datos.tipo,
      sabEmpresaId: datos.empresaId ?? null,
      sabMarcaId: datos.marcaId ?? null,
      sabSucursalId: datos.sucursalId ?? null,
      empleadoId,
      sabDepartamentoId: datos.areaId ?? null,
      sabPuestoId: datos.puestoId ?? null,
      diasParaCompletar: dias,
    };
    return { campos, dias };
  }

  private async respuesta(id: string, empleadosNuevos: number, enAlcance: PersonaSab[], actor: UsuarioSesion): Promise<DestinoResponseDto> {
    const detalle = await this.destinosRepository.buscarDetalle(id, enAlcance);
    const respuesta = DestinoResponseDto.desde(detalle!, puedeRetirar(detalle!, actor));
    respuesta.empleadosNuevos = empleadosNuevos;
    return respuesta;
  }

  //quien ya tiene el curso conserva su fecha salvo que se pida otra cosa. Si el destino nuevo le daria otro plazo,
  //quien asigna decide; sin decision responde 409 con a quienes afecta, por que destino y que pasaria al igualar
  private async resolverPlazos(
    nuevo: Pick<CursoDestino, 'id' | 'cursoId'>,
    dias: number,
    decision: PlazoExistente | undefined,
    anteriores: DestinoDetalle[],
    personas: PersonaSab[],
    actor: UsuarioSesion,
    manager: EntityManager,
  ): Promise<void> {
    const { cursoId } = nuevo;
    const afectados = await this.asignacionesService.conOtroPlazo(personas, nuevo.id, manager);
    if (afectados.length === 0 || decision === PLAZOS_EXISTENTES.CONSERVAR) return;
    const idsAfectados = afectados.map((a) => a.empleadoId);
    if (decision === PLAZOS_EXISTENTES.CAMBIAR) {
      await this.asignacionesService.cambiarPlazo(cursoId, idsAfectados, dias, manager);
      return;
    }

    //igualar toca los destinos con otros dias, incluidos los sin plazo, y a todos sus empleados
    const chocan = new Set(afectados.flatMap((a) => a.destinoIds));
    const destinos = anteriores.filter((d) => chocan.has(d.id) && d.diasParaCompletar !== dias);
    const idsDestinos = destinos.map((d) => d.id);
    const empleados = new Set([...idsAfectados, ...(await this.asignacionesService.conCursoPorDestinos(personas, idsDestinos, manager))]);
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
          //al editar: quienes solo lo reciben por este destino y tenian su plazo anterior
          soloPorEste: afectados.filter((a) => a.destinoIds.length === 0).length,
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
    return this.destinosRepository.repetidos(cursoId, await this.sab.personasVigentes(actor.alcance), LIMITE_REPETIDOS);
  }

  //el avance y los certificados se conservan, solo se quita la fecha de quien ya no lo recibe
  async retirar(id: string, actor: UsuarioSesion): Promise<void> {
    const destino = await this.destinosRepository.buscarDetalle(id, []);
    if (!destino) throw new NotFoundException(DESTINO_NO_ENCONTRADO);
    await this.cursosService.buscarVisible(destino.cursoId, actor);
    if (!puedeRetirar(destino, actor)) {
      throw new ForbiddenException({
        message: 'No puedes retirar este destino: solo retiras los de tus sucursales que puso un administrador.',
        code: 'DESTINO_NO_RETIRABLE',
      });
    }
    const personas = await this.asignacionesService.personasVigentes();
    await this.dataSource.transaction(async (manager) => {
      await this.destinosRepository.eliminar(id, manager);
      await this.asignacionesService.sincronizar(personas, destino.cursoId, manager);
    });
  }

  //desde el empleado: los publicados que quien asigna puede ver, marcando los que ya recibe
  async cursosAsignables(
    sabUsuarioId: number,
    filtros: QueryCursosAsignablesDto,
    actor: UsuarioSesion,
  ): Promise<PaginatedResponseDto<CursoAsignableDto>> {
    const { persona } = await this.exigirEmpleado(sabUsuarioId, actor);
    const consulta = Object.assign(new QueryCursosDto(), {
      page: filtros.page,
      limit: filtros.limit,
      search: filtros.search,
      estado: ESTADOS_CURSO.PUBLICADO,
    });
    const { data, meta } = await this.cursosService.listar(consulta, actor);
    const asignados = new Set(await this.asignacionesService.cursosQueRecibe(persona, data.map((c) => c.id)));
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
  async asignarCursos(sabUsuarioId: number, datos: AsignarCursosDto, actor: UsuarioSesion): Promise<void> {
    const { persona, usuarioId } = await this.exigirEmpleado(sabUsuarioId, actor);
    const cursos = await Promise.all(datos.cursoIds.map((id) => this.cursosService.buscarVisible(id, actor)));

    const noPublicado = cursos.find((c) => c.estado !== ESTADOS_CURSO.PUBLICADO);
    if (noPublicado) {
      throw new UnprocessableEntityException({
        message: `El curso "${noPublicado.titulo}" no está publicado.`,
        code: 'CURSO_NO_PUBLICADO',
      });
    }
    const yaRecibe = new Set(await this.asignacionesService.cursosQueRecibe(persona, datos.cursoIds));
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
            empleadoId: usuarioId,
            diasParaCompletar: curso.fechaLimite ? null : dias,
            creadoPor: actor.id,
          },
          manager,
        );
      }
      await this.asignacionesService.sincronizar([persona], null, manager);
    });
  }

  //solo hay filas si el curso esta publicado
  async listarAsignados(
    cursoId: string,
    filtros: QueryAsignadosDto,
    actor: UsuarioSesion,
  ): Promise<PaginatedResponseDto<AsignadoResponseDto>> {
    await this.cursosService.buscarVisible(cursoId, actor);
    const personas = await this.sab.personasVigentes(actor.alcance, filtros.search);
    const { asignados, total } = await this.asignacionesService.listarAsignados(personas, cursoId, filtros);
    const porId = new Map(personas.map((p) => [p.idUsuario, p]));
    return PaginatedResponseDto.crear(
      asignados.map((a) => AsignadoResponseDto.desde(a, porId.get(a.sabUsuarioId)!)),
      total,
      filtros,
    );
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

    if (datos.empresaId !== undefined) exigirActivo(await this.sab.listarEmpresas(), datos.empresaId, 'EMPRESA', 'La empresa');
    if (datos.marcaId !== undefined) exigirActivo(await this.sab.listarMarcas(), datos.marcaId, 'MARCA', 'La marca');
    if (datos.sucursalId !== undefined) {
      const sucursales = await this.sab.listarSucursales();
      if (!alcanceIncluye(actor.alcance, datos.sucursalId) || !sucursales.some((s) => s.id === datos.sucursalId)) {
        throw new NotFoundException({ message: 'La sucursal no existe.', code: 'SUCURSAL_NO_ENCONTRADA' });
      }
      exigirActivo(sucursales, datos.sucursalId, 'SUCURSAL', 'La sucursal');
    }
    if (datos.areaId !== undefined) exigirActivo(await this.sab.listarDepartamentos(), datos.areaId, 'AREA', 'El área');
    if (datos.puestoId !== undefined) exigirActivo(await this.sab.listarPuestos(), datos.puestoId, 'PUESTO', 'El puesto');
  }

  private async exigirEmpleado(sabUsuarioId: number, actor: UsuarioSesion): Promise<{ persona: PersonaSab; usuarioId: string }> {
    const persona = await this.usuariosService.personaEnAlcance(sabUsuarioId, actor);
    if (!persona.activo) {
      throw new UnprocessableEntityException({ message: 'Ese empleado está dado de baja.', code: 'EMPLEADO_INACTIVO' });
    }
    const usuario = await this.usuariosService.asegurar(sabUsuarioId);
    if (usuario.esSuperusuario) {
      throw new UnprocessableEntityException({ message: 'El superusuario no toma cursos.', code: 'SUPERUSUARIO_SIN_CURSOS' });
    }
    return { persona, usuarioId: usuario.id };
  }
}

//cada tipo lleva solo su dato; el CHECK de la base lo repite
function exigirForma(datos: CrearDestinoDto): void {
  const delTipo = COLUMNA_DEL_TIPO[datos.tipo];
  const invalido = (message: string) => new BadRequestException({ message, code: 'DESTINO_INVALIDO' });

  if (delTipo && datos[delTipo.columna] === undefined) throw invalido(delTipo.falta);
  if (COLUMNAS.some((c) => c !== delTipo?.columna && datos[c] !== undefined)) throw invalido('Un destino solo lleva el dato de su tipo.');
  if (datos.areaId !== undefined && datos.puestoId !== undefined) throw invalido('Elige un área o un puesto, no los dos: el puesto ya indica su área.');
  if (datos.tipo === TIPOS_DESTINO.EMPLEADO && (datos.areaId !== undefined || datos.puestoId !== undefined)) {
    throw invalido('Un destino de empleado no lleva área ni puesto.');
  }
}

type EntidadSab = 'EMPRESA' | 'MARCA' | 'SUCURSAL' | 'AREA' | 'PUESTO';

function exigirActivo(catalogo: ElementoSab[], id: number, entidad: EntidadSab, nombre: string): void {
  const o = entidad === 'PUESTO' ? 'o' : 'a';
  const elegido = catalogo.find((e) => e.id === id);
  if (!elegido) {
    throw new UnprocessableEntityException({ message: `${nombre} elegid${o} no existe.`, code: `${entidad}_NO_ENCONTRAD${o.toUpperCase()}` });
  }
  if (!elegido.activo) {
    throw new UnprocessableEntityException({
      message: `${nombre} elegid${o} está desactivad${o}.`,
      code: `${entidad}_INACTIV${o.toUpperCase()}`,
    });
  }
}

//el superusuario retira cualquiera; un administrador, solo destinos de sus sucursales o de sus
//empleados que haya puesto un administrador o instructor. Los del superusuario los ve pero no los toca
function puedeRetirar(d: DestinoDetalle, actor: UsuarioSesion): boolean {
  if (actor.rol === ROLES.SUPERUSUARIO) return true;
  if (d.deSuperusuario) return false;
  if (d.tipo === TIPOS_DESTINO.SUCURSAL) return alcanceIncluye(actor.alcance, d.sucursal!.id);
  const sucursalId = d.empleado?.sucursalId ?? null;
  return sucursalId !== null && alcanceIncluye(actor.alcance, sucursalId);
}
