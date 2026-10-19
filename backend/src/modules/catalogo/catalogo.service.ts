import { ConflictException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { AsignacionesService } from '../asignaciones/asignaciones.service.js';
import { CatalogoRepository } from './catalogo.repository.js';
import type {
  ActualizarAreaDto,
  ActualizarPuestoDto,
  CrearAreaDto,
  CrearPuestoDto,
  QueryAreasDto,
  QueryPuestosDto,
} from './dto/catalogo.dto.js';
import { AreaResponseDto, PuestoResponseDto } from './dto/catalogo-response.dto.js';
import type { Area } from './entities/area.entity.js';
import type { Puesto } from './entities/puesto.entity.js';

const AREA_NO_ENCONTRADA = { message: 'El área no existe.', code: 'AREA_NO_ENCONTRADA' };
const PUESTO_NO_ENCONTRADO = { message: 'El puesto no existe.', code: 'PUESTO_NO_ENCONTRADO' };

// Un solo catalogo para toda la plataforma. Nada se borra: se desactiva.
// Invariante: un puesto activo siempre esta en un area activa (y la regla al activar un puesto).
@Injectable()
export class CatalogoService {
  constructor(
    private readonly catalogoRepository: CatalogoRepository,
    private readonly asignacionesService: AsignacionesService,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  async listarAreas(filtros: QueryAreasDto): Promise<AreaResponseDto[]> {
    return (await this.catalogoRepository.listarAreas(filtros)).map((a) => AreaResponseDto.desde(a));
  }

  async obtenerArea(id: string): Promise<AreaResponseDto> {
    const area = await this.catalogoRepository.buscarAreaConUso(id);
    if (!area) throw new NotFoundException(AREA_NO_ENCONTRADA);
    return AreaResponseDto.desde(area);
  }

  async crearArea(datos: CrearAreaDto, actorId: string): Promise<AreaResponseDto> {
    const area = await this.catalogoRepository.crearArea({
      nombre: datos.nombre,
      descripcion: datos.descripcion ?? null,
      creadoPor: actorId,
    });
    return this.obtenerArea(area.id);
  }

  async actualizarArea(id: string, datos: ActualizarAreaDto, actorId: string): Promise<AreaResponseDto> {
    const area = await this.buscarArea(id);
    if (datos.nombre !== undefined) area.nombre = datos.nombre;
    if (datos.descripcion !== undefined) area.descripcion = datos.descripcion;
    area.actualizadoPor = actorId;
    await this.catalogoRepository.guardarArea(area);
    return this.obtenerArea(id);
  }

  // no se desactiva un area con puestos activos
  async cambiarEstadoArea(id: string, activo: boolean, actorId: string): Promise<AreaResponseDto> {
    const area = await this.buscarArea(id);
    if (area.activo === activo) return this.obtenerArea(id);

    if (!activo && (await this.catalogoRepository.contarPuestosActivos(id)) > 0) {
      throw new ConflictException({
        message: 'El área tiene puestos activos. Desactívalos primero.',
        code: 'AREA_CON_PUESTOS_ACTIVOS',
      });
    }
    area.activo = activo;
    area.actualizadoPor = actorId;
    await this.catalogoRepository.guardarArea(area);
    return this.obtenerArea(id);
  }

  async listarPuestos(filtros: QueryPuestosDto): Promise<PuestoResponseDto[]> {
    return (await this.catalogoRepository.listarPuestos(filtros)).map((p) => PuestoResponseDto.desde(p));
  }

  async obtenerPuesto(id: string): Promise<PuestoResponseDto> {
    const puesto = await this.catalogoRepository.buscarPuestoConUso(id);
    if (!puesto) throw new NotFoundException(PUESTO_NO_ENCONTRADO);
    return PuestoResponseDto.desde(puesto);
  }

  async crearPuesto(datos: CrearPuestoDto, actorId: string): Promise<PuestoResponseDto> {
    await this.exigirAreaActiva(datos.areaId);
    const puesto = await this.catalogoRepository.crearPuesto({
      areaId: datos.areaId,
      nombre: datos.nombre,
      descripcion: datos.descripcion ?? null,
      creadoPor: actorId,
    });
    return this.obtenerPuesto(puesto.id);
  }

  async actualizarPuesto(id: string, datos: ActualizarPuestoDto, actorId: string): Promise<PuestoResponseDto> {
    const puesto = await this.buscarPuesto(id);
    //sus empleados pueden dejar de coincidir con destinos por area, o empezar a coincidir
    const cambiaArea = datos.areaId !== undefined && datos.areaId !== puesto.areaId;
    if (cambiaArea) {
      await this.exigirAreaActiva(datos.areaId!);
      puesto.areaId = datos.areaId!;
    }
    if (datos.nombre !== undefined) puesto.nombre = datos.nombre;
    if (datos.descripcion !== undefined) puesto.descripcion = datos.descripcion;
    puesto.actualizadoPor = actorId;
    await this.dataSource.transaction(async (manager) => {
      await this.catalogoRepository.guardarPuesto(puesto, manager);
      if (cambiaArea) await this.asignacionesService.sincronizar({ puestoId: id }, manager);
    });
    return this.obtenerPuesto(id);
  }

  // no se desactiva un puesto con empleados activos ni con destinos de cursos
  async cambiarEstadoPuesto(id: string, activo: boolean, actorId: string): Promise<PuestoResponseDto> {
    const puesto = await this.buscarPuesto(id);
    if (puesto.activo === activo) return this.obtenerPuesto(id);

    if (activo) {
      await this.exigirAreaActiva(puesto.areaId);
    } else if ((await this.catalogoRepository.contarEmpleadosActivosDePuesto(id)) > 0) {
      throw new ConflictException({
        message: 'El puesto tiene empleados activos. Cámbialos de puesto antes de desactivarlo.',
        code: 'PUESTO_CON_EMPLEADOS',
      });
    } else if (await this.catalogoRepository.tieneDestinos(id)) {
      throw new ConflictException({
        message: 'Hay cursos dirigidos a este puesto. Retira esos destinos antes de desactivarlo.',
        code: 'PUESTO_CON_DESTINOS',
      });
    }
    puesto.activo = activo;
    puesto.actualizadoPor = actorId;
    await this.catalogoRepository.guardarPuesto(puesto);
    return this.obtenerPuesto(id);
  }

  // Un empleado nuevo, o que cambia de puesto, solo puede recibir un puesto activo
  async exigirPuestoActivo(id: string): Promise<Puesto> {
    const puesto = await this.catalogoRepository.buscarPuesto(id);
    if (!puesto || !puesto.activo) {
      throw new UnprocessableEntityException({
        message: puesto ? 'Ese puesto está desactivado. Elige otro.' : 'El puesto elegido no existe.',
        code: puesto ? 'PUESTO_INACTIVO' : 'PUESTO_NO_ENCONTRADO',
      });
    }
    return puesto;
  }

  async exigirAreaActiva(id: string): Promise<Area> {
    const area = await this.catalogoRepository.buscarArea(id);
    if (!area || !area.activo) {
      throw new UnprocessableEntityException({
        message: area ? 'Esa área está desactivada. Actívala primero.' : 'El área elegida no existe.',
        code: area ? 'AREA_INACTIVA' : 'AREA_NO_ENCONTRADA',
      });
    }
    return area;
  }

  private async buscarArea(id: string): Promise<Area> {
    const area = await this.catalogoRepository.buscarArea(id);
    if (!area) throw new NotFoundException(AREA_NO_ENCONTRADA);
    return area;
  }

  private async buscarPuesto(id: string): Promise<Puesto> {
    const puesto = await this.catalogoRepository.buscarPuesto(id);
    if (!puesto) throw new NotFoundException(PUESTO_NO_ENCONTRADO);
    return puesto;
  }
}
