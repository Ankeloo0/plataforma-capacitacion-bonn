import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ZONA_HORARIA_PREDETERMINADA } from '../../config/zona-horaria.js';
import type { EntityManager } from 'typeorm';
import { PERMISOS } from '../../common/constants/permisos.js';
import { ROLES } from '../../common/constants/roles.js';
import { PaginatedResponseDto } from '../../common/dto/paginated-response.dto.js';
import type { UsuarioSesion } from '../../common/interfaces/usuario-sesion.interface.js';
import { ArchivosService } from '../archivos/archivos.service.js';
import { NotificacionesService } from '../notificaciones/notificaciones.service.js';
import { alcanceIncluye } from '../usuarios/alcance.service.js';
import { CertificadoPdfService } from './certificado-pdf.service.js';
import { type Certificado, CertificadosRepository, type ReferenciaCertificado } from './certificados.repository.js';
import { CertificadoResponseDto, type QueryCertificadosDto } from './dto/certificado.dto.js';

const CERTIFICADO_NO_ENCONTRADO = { message: 'El certificado no existe.', code: 'CERTIFICADO_NO_ENCONTRADO' };

@Injectable()
export class CertificadosService {
  private readonly zonaHoraria: string;

  constructor(
    private readonly certificadosRepository: CertificadosRepository,
    private readonly certificadoPdf: CertificadoPdfService,
    private readonly archivosService: ArchivosService,
    private readonly notificacionesService: NotificacionesService,
    config: ConfigService,
  ) {
    this.zonaHoraria = config.get<string>('zonaHoraria', ZONA_HORARIA_PREDETERMINADA);
  }

  //dentro de la transaccion que aprueba la evaluacion final; el aviso va en la misma
  async emitir(empleadoId: string, cursoId: string, calificacion: number, manager: EntityManager): Promise<void> {
    const folio = await this.certificadosRepository.emitir(empleadoId, cursoId, calificacion, this.zonaHoraria, manager);
    if (folio) await this.notificacionesService.certificadoEmitido(empleadoId, cursoId, folio, manager);
  }

  deCurso(empleadoId: string, cursoId: string): Promise<ReferenciaCertificado | null> {
    return this.certificadosRepository.deCurso(empleadoId, cursoId);
  }

  async misCertificados(actor: UsuarioSesion): Promise<CertificadoResponseDto[]> {
    const certificados = await this.certificadosRepository.deUsuario(actor.id);
    return certificados.map((c) => CertificadoResponseDto.desde(c));
  }

  async listar(filtros: QueryCertificadosDto, actor: UsuarioSesion): Promise<PaginatedResponseDto<CertificadoResponseDto>> {
    const { certificados, total } = await this.certificadosRepository.listar(filtros, actor.alcance);
    return PaginatedResponseDto.crear(certificados.map((c) => CertificadoResponseDto.desde(c)), total, filtros);
  }

  //404 y no 403, para no revelar que el certificado existe
  async pdf(id: string, actor: UsuarioSesion): Promise<{ folio: string; contenido: Buffer }> {
    const certificado = await this.certificadosRepository.buscarConDueno(id);
    if (!certificado || !this.puedeVer(certificado, actor)) throw new NotFoundException(CERTIFICADO_NO_ENCONTRADO);
    return { folio: certificado.folio, contenido: await this.generarPdf(certificado) };
  }

  private puedeVer(certificado: { usuarioId: string; sucursalId: string | null }, actor: UsuarioSesion): boolean {
    if (actor.rol === ROLES.EMPLEADO) return certificado.usuarioId === actor.id;
    if (!actor.permisos.includes(PERMISOS.CERTIFICADOS_VER)) return false;
    return alcanceIncluye(actor.alcance, certificado.sucursalId);
  }

  private async generarPdf(c: Certificado): Promise<Buffer> {
    const [logo, firma] = await Promise.all([this.archivosService.leerImagen(c.logoArchivoId), this.archivosService.leerImagen(c.firmaArchivoId)]);
    return this.certificadoPdf.generar({ ...c, emitidoEn: new Date(c.emitidoEn), logo, firma });
  }
}
