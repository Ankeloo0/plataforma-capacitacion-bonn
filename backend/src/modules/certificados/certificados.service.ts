import { Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { EntityManager } from 'typeorm';
import { PERMISOS } from '../../common/constants/permisos.js';
import { PaginatedResponseDto } from '../../common/dto/paginated-response.dto.js';
import type { UsuarioSesion } from '../../common/interfaces/usuario-sesion.interface.js';
import { ZONA_HORARIA_PREDETERMINADA } from '../../config/zona-horaria.js';
import { ArchivosService } from '../archivos/archivos.service.js';
import { NotificacionesService } from '../notificaciones/notificaciones.service.js';
import { SabRepository } from '../sab/sab.repository.js';
import { alcanceIncluye } from '../usuarios/alcance.service.js';
import { CertificadoPdfService } from './certificado-pdf.service.js';
import { type Certificado, type CertificadoConDueno, CertificadosRepository, type ReferenciaCertificado } from './certificados.repository.js';
import { CertificadoResponseDto, type QueryCertificadosDto } from './dto/certificado.dto.js';

const CERTIFICADO_NO_ENCONTRADO = { message: 'El certificado no existe.', code: 'CERTIFICADO_NO_ENCONTRADO' };
const DATOS_SAB_INCOMPLETOS = {
  message: 'Tus datos en SAB están incompletos y no se puede emitir tu certificado. Avisa a Recursos Humanos.',
  code: 'DATOS_SAB_INCOMPLETOS',
};

@Injectable()
export class CertificadosService {
  private readonly zonaHoraria: string;

  constructor(
    private readonly certificadosRepository: CertificadosRepository,
    private readonly sab: SabRepository,
    private readonly certificadoPdf: CertificadoPdfService,
    private readonly archivosService: ArchivosService,
    private readonly notificacionesService: NotificacionesService,
    config: ConfigService,
  ) {
    this.zonaHoraria = config.get<string>('zonaHoraria', ZONA_HORARIA_PREDETERMINADA);
  }

  //dentro de la transaccion que aprueba la evaluacion final; el aviso va en la misma.
  //si SAB no responde se deshace todo y el intento se califica despues: nadie aprueba sin su certificado
  async emitir(empleadoId: string, cursoId: string, calificacion: number, manager: EntityManager): Promise<void> {
    const persona = await this.sab.buscarPersonaPorId(await this.certificadosRepository.sabUsuarioIdDe(empleadoId, manager));
    //sin su puesto o sucursal en SAB tampoco puede iniciar sesion; el intento queda abierto y se califica cuando SAB lo corrija
    if (!persona) throw new ServiceUnavailableException(DATOS_SAB_INCOMPLETOS);
    const folio = await this.certificadosRepository.emitir({ empleadoId, persona, cursoId, calificacion, zonaHoraria: this.zonaHoraria }, manager);
    if (folio) await this.notificacionesService.certificadoEmitido(empleadoId, cursoId, folio, manager);
  }

  deCurso(empleadoId: string, cursoId: string): Promise<ReferenciaCertificado | null> {
    return this.certificadosRepository.deCurso(empleadoId, cursoId);
  }

  async misCertificados(actor: UsuarioSesion): Promise<CertificadoResponseDto[]> {
    const certificados = await this.certificadosRepository.deUsuario(actor.id);
    return certificados.map((c) => CertificadoResponseDto.desde(c));
  }

  //el alcance es por la sucursal actual del empleado, tambien si esta de baja: quien lo recibe en un traslado ve su historial
  async listar(filtros: QueryCertificadosDto, actor: UsuarioSesion): Promise<PaginatedResponseDto<CertificadoResponseDto>> {
    const { empresaId, marcaId, sucursalId, sabUsuarioId } = filtros;
    const ids = sabUsuarioId === undefined ? undefined : [sabUsuarioId];
    const personas = await this.sab.personasDe({ empresaId, marcaId, sucursalId, ids }, actor.alcance);
    const { certificados, total } = await this.certificadosRepository.listar(personas.map((p) => p.idUsuario), filtros);
    return PaginatedResponseDto.crear(certificados.map((c) => CertificadoResponseDto.desde(c)), total, filtros);
  }

  //404 y no 403, para no revelar que el certificado existe
  async pdf(id: string, actor: UsuarioSesion): Promise<{ folio: string; contenido: Buffer }> {
    const certificado = await this.certificadosRepository.buscarConDueno(id);
    if (!certificado || !(await this.puedeVer(certificado, actor))) throw new NotFoundException(CERTIFICADO_NO_ENCONTRADO);
    return { folio: certificado.folio, contenido: await this.generarPdf(certificado) };
  }

  private async puedeVer({ empleadoId, sabUsuarioId }: CertificadoConDueno, actor: UsuarioSesion): Promise<boolean> {
    if (empleadoId === actor.id) return true;
    if (!actor.permisos.includes(PERMISOS.CERTIFICADOS_VER)) return false;
    const persona = await this.sab.buscarPersonaPorId(sabUsuarioId);
    return persona !== null && alcanceIncluye(actor.alcance, persona.idSucursal);
  }

  private async generarPdf(c: Certificado): Promise<Buffer> {
    const [logo, firma] = await Promise.all([this.archivosService.leerImagen(c.logoArchivoId), this.archivosService.leerImagen(c.firmaArchivoId)]);
    return this.certificadoPdf.generar({ ...c, emitidoEn: new Date(c.emitidoEn), logo, firma });
  }
}
