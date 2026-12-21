import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { ArchivosService } from '../archivos/archivos.service.js';
import { type ElementoSab, SabRepository } from '../sab/sab.repository.js';
import type { ConfigurarEmpresaDto } from './dto/empresa.dto.js';
import { EmpresaResponseDto } from './dto/empresa-response.dto.js';
import type { Empresa } from './entities/empresa.entity.js';
import { EmpresasRepository } from './empresas.repository.js';
import { esProvisionalDeOtra, prefijoProvisional } from './prefijo.js';

const EMPRESA_NO_ENCONTRADA = { message: 'La empresa no existe.', code: 'EMPRESA_NO_ENCONTRADA' };

export type ImagenEmpresa = 'logoArchivoId' | 'firmaArchivoId';

//las empresas son de SAB; aqui solo se configura lo que llevan sus certificados. `id` es siempre el de SAB
@Injectable()
export class EmpresasService {
  constructor(
    private readonly empresasRepository: EmpresasRepository,
    private readonly sab: SabRepository,
    private readonly archivosService: ArchivosService,
  ) {}

  //son pocas: van todas, tambien las inactivas
  async listar(): Promise<EmpresaResponseDto[]> {
    return this.completar(await this.sab.listarEmpresas());
  }

  async obtener(id: number): Promise<EmpresaResponseDto> {
    const [empresa] = await this.completar([await this.exigir(id)]);
    return empresa;
  }

  //los certificados que ya se emitieron se quedan con su folio y su firmante
  async configurar(id: number, datos: ConfigurarEmpresaDto, actorId: string): Promise<EmpresaResponseDto> {
    const empresa = await this.configuracion(id, actorId);
    if (datos.prefijoFolio !== undefined) {
      if (esProvisionalDeOtra(datos.prefijoFolio, id)) {
        throw new ConflictException({
          message: 'Los prefijos con E y un número se reservan para las empresas sin configurar. Elige otro.',
          code: 'EMPRESA_PREFIJO_DUPLICADO',
        });
      }
      empresa.prefijoFolio = datos.prefijoFolio;
    }
    if (datos.firmanteNombre !== undefined) empresa.firmanteNombre = datos.firmanteNombre;
    if (datos.firmanteCargo !== undefined) empresa.firmanteCargo = datos.firmanteCargo;
    await this.empresasRepository.guardar(empresa);
    return this.obtener(id);
  }

  //la nueva se guarda antes de cambiar la empresa; si eso falla, se borra para no dejar basura
  async cambiarImagen(id: number, campo: ImagenEmpresa, archivo: Express.Multer.File | undefined, actorId: string): Promise<EmpresaResponseDto> {
    const empresa = await this.configuracion(id, actorId);
    const nueva = await this.archivosService.guardarImagenEmpresa(archivo, actorId);
    const anterior = empresa[campo];
    empresa[campo] = nueva.id;
    try {
      await this.empresasRepository.guardar(empresa);
    } catch (error) {
      await this.archivosService.eliminar(nueva.id);
      throw error;
    }
    if (anterior) await this.archivosService.eliminarSiNoSeUsa(anterior);
    return this.obtener(id);
  }

  async quitarImagen(id: number, campo: ImagenEmpresa, actorId: string): Promise<EmpresaResponseDto> {
    const empresa = await this.configuracion(id, actorId);
    const anterior = empresa[campo];
    if (anterior) {
      empresa[campo] = null;
      await this.empresasRepository.guardar(empresa);
      await this.archivosService.eliminarSiNoSeUsa(anterior);
    }
    return this.obtener(id);
  }

  //sin guardarla: la fila se crea con el primer cambio
  private async configuracion(id: number, actorId: string): Promise<Empresa> {
    await this.exigir(id);
    const empresa =
      (await this.empresasRepository.buscar(id)) ??
      this.empresasRepository.nueva({ sabEmpresaId: id, prefijoFolio: prefijoProvisional(id), creadoPor: actorId });
    empresa.actualizadoPor = actorId;
    return empresa;
  }

  private async exigir(id: number): Promise<ElementoSab> {
    const empresa = (await this.sab.listarEmpresas()).find((e) => e.id === id);
    if (!empresa) throw new NotFoundException(EMPRESA_NO_ENCONTRADA);
    return empresa;
  }

  private async completar(empresas: ElementoSab[]): Promise<EmpresaResponseDto[]> {
    const [sucursales, empleados, configuradas, editores] = await Promise.all([
      this.sab.listarSucursales(),
      this.sab.contarActivosPorEmpresa(),
      this.empresasRepository.listar(),
      this.empresasRepository.editores(),
    ]);
    const nombres = await this.sab.nombresDe(editores.map((e) => e.editorSabId));
    const configuracionDe = new Map(configuradas.map((c) => [c.sabEmpresaId, c]));
    const editorDe = new Map(editores.map((e) => [e.sabEmpresaId, nombres.get(e.editorSabId)]));
    return empresas.map((e) =>
      EmpresaResponseDto.desde(
        e,
        {
          sucursalesActivas: sucursales.filter((s) => s.activo && s.idEmpresa === e.id).length,
          empleadosActivos: empleados.get(e.id) ?? 0,
        },
        configuracionDe.get(e.id),
        editorDe.get(e.id),
      ),
    );
  }
}
