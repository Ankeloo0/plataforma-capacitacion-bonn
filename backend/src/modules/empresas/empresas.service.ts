import { Injectable, NotFoundException } from '@nestjs/common';
import { PaginatedResponseDto } from '../../common/dto/paginated-response.dto.js';
import { ArchivosService } from '../archivos/archivos.service.js';
import type { ActualizarEmpresaDto, CrearEmpresaDto, QueryEmpresasDto } from './dto/empresa.dto.js';
import { EmpresaResponseDto } from './dto/empresa-response.dto.js';
import type { Empresa } from './entities/empresa.entity.js';
import { EmpresasRepository } from './empresas.repository.js';

const EMPRESA_NO_ENCONTRADA = { message: 'La empresa no existe.', code: 'EMPRESA_NO_ENCONTRADA' };

export type ImagenEmpresa = 'logoArchivoId' | 'firmaArchivoId';

@Injectable()
export class EmpresasService {
  constructor(
    private readonly empresasRepository: EmpresasRepository,
    private readonly archivosService: ArchivosService,
  ) {}

  async listar(filtros: QueryEmpresasDto): Promise<PaginatedResponseDto<EmpresaResponseDto>> {
    const { empresas, total } = await this.empresasRepository.listar(filtros);
    return PaginatedResponseDto.crear(empresas.map((e) => EmpresaResponseDto.desde(e)), total, filtros);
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
    //los certificados que ya se emitieron se quedan con su folio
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

  async buscar(id: string): Promise<Empresa> {
    const empresa = await this.empresasRepository.buscarPorId(id);
    if (!empresa) throw new NotFoundException(EMPRESA_NO_ENCONTRADA);
    return empresa;
  }
}
