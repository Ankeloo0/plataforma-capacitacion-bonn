import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { ROLES } from '../../common/constants/roles.js';
import { PaginatedResponseDto } from '../../common/dto/paginated-response.dto.js';
import type { UsuarioSesion } from '../../common/interfaces/usuario-sesion.interface.js';
import { AsignacionesService } from '../asignaciones/asignaciones.service.js';
import { CatalogoService } from '../catalogo/catalogo.service.js';
import { alcanceIncluye } from '../usuarios/alcance.service.js';
import { CursosService } from './cursos.service.js';
import { type DestinoDetalle, DestinosRepository } from './destinos.repository.js';
import type { CrearDestinoDto, QueryAsignadosDto } from './dto/destino.dto.js';
import { AsignadoResponseDto, DestinoResponseDto } from './dto/destino-response.dto.js';
import { TIPOS_DESTINO, type TipoDestino } from './entities/curso-destino.entity.js';

type ColumnaDestino = 'empresaId' | 'marcaId' | 'sucursalId' | 'empleadoId';

const COLUMNA_DEL_TIPO: Record<TipoDestino, { columna: ColumnaDestino; falta: string } | null> = {
  TODOS: null,
  EMPRESA: { columna: 'empresaId', falta: 'Elige la empresa.' },
  MARCA: { columna: 'marcaId', falta: 'Elige la marca.' },
  SUCURSAL: { columna: 'sucursalId', falta: 'Elige la sucursal.' },
  EMPLEADO: { columna: 'empleadoId', falta: 'Elige al empleado.' },
};

const COLUMNAS: ColumnaDestino[] = ['empresaId', 'marcaId', 'sucursalId', 'empleadoId'];

const DESTINO_NO_ENCONTRADO = { message: 'El destino no existe.', code: 'DESTINO_NO_ENCONTRADO' };

// A quien va dirigido un curso. Agregar un destino es asignar: el curso le llega a quien
// coincide, y cada cambio pone o quita la fecha de asignacion de los empleados en la misma transaccion.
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
      const recibieron = await this.asignacionesService.sincronizar({ cursoId }, manager);
      return { destino: nuevo, nuevos: recibieron.length };
    });
    const detalle = await this.destinosRepository.buscarDetalle(destino.id, actor.alcance);
    const respuesta = DestinoResponseDto.desde(detalle!, puedeRetirar(detalle!, actor));
    respuesta.empleadosNuevos = nuevos;
    return respuesta;
  }

  // El avance y los certificados se conservan; solo se quita la fecha de quien ya no lo recibe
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

  // Solo hay filas si el curso esta publicado: la vista excluye borradores y archivados
  async listarAsignados(
    cursoId: string,
    filtros: QueryAsignadosDto,
    actor: UsuarioSesion,
  ): Promise<PaginatedResponseDto<AsignadoResponseDto>> {
    await this.cursosService.buscarVisible(cursoId, actor);
    const { asignados, total } = await this.asignacionesService.listarAsignados(cursoId, filtros, actor.alcance);
    return PaginatedResponseDto.crear(asignados.map((a) => AsignadoResponseDto.desde(a)), total, filtros);
  }

  // Lo elegido existe y esta activo. Un administrador solo dirige a sus sucursales y a sus empleados;
  // fuera de su alcance responde 404, como si no existiera.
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
    if (datos.sucursalId) {
      const activo = alcanceIncluye(actor.alcance, datos.sucursalId)
        ? await this.destinosRepository.activoDe('sucursales', datos.sucursalId)
        : null;
      if (activo === null) throw new NotFoundException({ message: 'La sucursal no existe.', code: 'SUCURSAL_NO_ENCONTRADA' });
      exigirActivo(activo, 'SUCURSAL', 'La sucursal');
    }
    if (datos.empleadoId) {
      const empleado = await this.destinosRepository.empleado(datos.empleadoId);
      if (!empleado || !alcanceIncluye(actor.alcance, empleado.sucursalId)) {
        throw new NotFoundException({ message: 'El empleado no existe.', code: 'EMPLEADO_NO_ENCONTRADO' });
      }
      if (!empleado.activo) {
        throw new UnprocessableEntityException({ message: 'Ese empleado está dado de baja.', code: 'EMPLEADO_INACTIVO' });
      }
    }
  }
}

// Cada tipo lleva solo su dato; el CHECK de la base lo repite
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

// el superusuario retira cualquiera; un administrador, solo destinos de sus sucursales o de sus
// empleados que haya puesto un administrador. Los del superusuario los ve, pero no los toca.
function puedeRetirar(d: DestinoDetalle, actor: UsuarioSesion): boolean {
  if (actor.rol === ROLES.SUPERUSUARIO) return true;
  if (d.creadoPorRol !== ROLES.ADMIN) return false;
  if (d.tipo === TIPOS_DESTINO.SUCURSAL) return alcanceIncluye(actor.alcance, d.sucursal!.id);
  if (d.tipo === TIPOS_DESTINO.EMPLEADO) return alcanceIncluye(actor.alcance, d.empleado!.sucursalId);
  return false;
}
