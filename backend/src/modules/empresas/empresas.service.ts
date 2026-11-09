import { ConflictException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { PaginatedResponseDto } from '../../common/dto/paginated-response.dto.js';
import type { ReferenciaDto } from '../../common/dto/referencia.dto.js';
import { ArchivosService } from '../archivos/archivos.service.js';
import { AsignacionesService } from '../asignaciones/asignaciones.service.js';
import type { ActualizarEmpresaDto, CrearEmpresaDto, QueryEmpresasDto } from './dto/empresa.dto.js';
import { EmpresaResponseDto } from './dto/empresa-response.dto.js';
import type { Empresa } from './entities/empresa.entity.js';
import { EmpresasRepository } from './empresas.repository.js';

export const EMPRESA_NO_ENCONTRADA = { message: 'La empresa no existe.', code: 'EMPRESA_NO_ENCONTRADA' };

export type ImagenEmpresa = 'logoArchivoId' | 'firmaArchivoId';

@Injectable()
export class EmpresasService {
  constructor(
    private readonly empresasRepository: EmpresasRepository,
    private readonly asignacionesService: AsignacionesService,
    private readonly archivosService: ArchivosService,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  async listar(filtros: QueryEmpresasDto): Promise<PaginatedResponseDto<EmpresaResponseDto>> {
    const { empresas, total } = await this.empresasRepository.listar(filtros);
    return PaginatedResponseDto.crear(empresas.map((e) => EmpresaResponseDto.desde(e)), total, filtros);
  }

  // Lista publica del inicio de sesion: solo id y nombre
  async listarParaLogin(): Promise<ReferenciaDto[]> {
    const empresas = await this.empresasRepository.listarActivas();
    return empresas.map((e) => ({ id: e.id, nombre: e.nombre }));
  }

  async obtener(id: string): Promise<EmpresaResponseDto> {
    const empresa = await this.empresasRepository.buscarConResumen(id);
    if (!empresa) throw new NotFoundException(EMPRESA_NO_ENCONTRADA);
    return EmpresaResponseDto.desde(empresa);
  }

  async crear(datos: CrearEmpresaDto, actorId: string): Promise<EmpresaResponseDto> {
    const empresa = await this.empresasRepository.crear({
      nombre: datos.nombre,
      razonSocial: datos.razonSocial ?? null,
      prefijoFolio: datos.prefijoFolio,
      creadoPor: actorId,
    });
    return this.obtener(empresa.id);
  }

  async actualizar(id: string, datos: ActualizarEmpresaDto, actorId: string): Promise<EmpresaResponseDto> {
    const empresa = await this.buscar(id);
    if (datos.nombre !== undefined) empresa.nombre = datos.nombre;
    if (datos.razonSocial !== undefined) empresa.razonSocial = datos.razonSocial;
    // Los certificados ya emitidos conservan su folio
    if (datos.prefijoFolio !== undefined) empresa.prefijoFolio = datos.prefijoFolio;
    if (datos.firmanteNombre !== undefined) empresa.firmanteNombre = datos.firmanteNombre;
    if (datos.firmanteCargo !== undefined) empresa.firmanteCargo = datos.firmanteCargo;
    empresa.actualizadoPor = actorId;
    await this.empresasRepository.guardar(empresa);
    return this.obtener(id);
  }

  //la nueva se guarda antes de cambiar la empresa; si eso falla, se borra para no dejar basura
  async cambiarImagen(id: string, campo: ImagenEmpresa, archivo: Express.Multer.File | undefined, actorId: string): Promise<EmpresaResponseDto> {
    const empresa = await this.buscar(id);
    const nueva = await this.archivosService.guardarImagenEmpresa(archivo, actorId);
    const anterior = empresa[campo];
    empresa[campo] = nueva.id;
    empresa.actualizadoPor = actorId;
    try {
      await this.empresasRepository.guardar(empresa);
    } catch (error) {
      await this.archivosService.eliminar(nueva.id);
      throw error;
    }
    if (anterior) await this.archivosService.eliminarSiNoSeUsa(anterior);
    return this.obtener(id);
  }

  async quitarImagen(id: string, campo: ImagenEmpresa, actorId: string): Promise<EmpresaResponseDto> {
    const empresa = await this.buscar(id);
    const anterior = empresa[campo];
    if (anterior) {
      empresa[campo] = null;
      empresa.actualizadoPor = actorId;
      await this.empresasRepository.guardar(empresa);
      await this.archivosService.eliminarSiNoSeUsa(anterior);
    }
    return this.obtener(id);
  }

  // con la empresa inactiva nadie registrado en ella entra; las sesiones abiertas se rechazan
  // en la siguiente peticion porque la estrategia JWT la revisa cada vez. Sus sucursales dejan
  // de contar en el alcance de los administradores.
  async cambiarEstado(id: string, activo: boolean, actorId: string): Promise<EmpresaResponseDto> {
    const empresa = await this.buscar(id);
    //sin esta regla nadie podria volver a entrar a la plataforma
    if (!activo && empresa.activo && (await this.empresasRepository.esDelSuperusuario(id))) {
      throw new ConflictException({
        message: 'No se puede desactivar la empresa del superusuario.',
        code: 'EMPRESA_DEL_SUPERUSUARIO',
      });
    }
    if (empresa.activo !== activo) {
      empresa.activo = activo;
      empresa.actualizadoPor = actorId;
      await this.dataSource.transaction(async (manager) => {
        await this.empresasRepository.guardar(empresa, manager);
        if (activo) await this.asignacionesService.sincronizar({ empresaId: id }, manager);
      });
    }
    return this.obtener(id);
  }

  //la empresa del numero de empleado de un administrador
  async exigirActiva(id: string): Promise<Empresa> {
    const empresa = await this.empresasRepository.buscarPorId(id);
    if (!empresa || !empresa.activo) {
      throw new UnprocessableEntityException({
        message: empresa ? 'Esa empresa está desactivada. Elige otra o actívala primero.' : 'La empresa elegida no existe.',
        code: empresa ? 'EMPRESA_INACTIVA' : 'EMPRESA_NO_ENCONTRADA',
      });
    }
    return empresa;
  }

  async buscar(id: string): Promise<Empresa> {
    const empresa = await this.empresasRepository.buscarPorId(id);
    if (!empresa) throw new NotFoundException(EMPRESA_NO_ENCONTRADA);
    return empresa;
  }
}
