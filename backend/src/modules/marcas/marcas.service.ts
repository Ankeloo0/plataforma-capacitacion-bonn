import { Injectable, NotFoundException } from '@nestjs/common';
import { type ElementoSab, SabRepository } from '../sab/sab.repository.js';
import type { ConfigurarMarcaDto } from './dto/marca.dto.js';
import { MarcaResponseDto } from './dto/marca-response.dto.js';
import { MarcasRepository } from './marcas.repository.js';

//las marcas son de SAB; aqui solo se configura lo que usa la plataforma. `id` es siempre el de SAB
@Injectable()
export class MarcasService {
  constructor(
    private readonly marcasRepository: MarcasRepository,
    private readonly sab: SabRepository,
  ) {}

  //son pocas: van todas, tambien las inactivas
  async listar(): Promise<MarcaResponseDto[]> {
    return this.completar(await this.sab.listarMarcas());
  }

  async obtener(id: number): Promise<MarcaResponseDto> {
    const [marca] = await this.completar([await this.exigir(id)]);
    return marca;
  }

  async configurar(id: number, datos: ConfigurarMarcaDto, actorId: string): Promise<MarcaResponseDto> {
    await this.exigir(id);
    const marca = (await this.marcasRepository.buscar(id)) ?? this.marcasRepository.nueva({ sabMarcaId: id, creadoPor: actorId });
    if (datos.instruccionesAsistente !== undefined) marca.instruccionesAsistente = datos.instruccionesAsistente;
    marca.actualizadoPor = actorId;
    await this.marcasRepository.guardar(marca);
    return this.obtener(id);
  }

  private async exigir(id: number): Promise<ElementoSab> {
    const marca = (await this.sab.listarMarcas()).find((m) => m.id === id);
    if (!marca) throw new NotFoundException({ message: 'La marca no existe.', code: 'MARCA_NO_ENCONTRADA' });
    return marca;
  }

  private async completar(marcas: ElementoSab[]): Promise<MarcaResponseDto[]> {
    const [sucursales, empresas, configuradas, editores] = await Promise.all([
      this.sab.listarSucursales(),
      this.sab.listarEmpresas(),
      this.marcasRepository.listar(),
      this.marcasRepository.editores(),
    ]);
    const nombres = await this.sab.nombresDe(editores.map((e) => e.editorSabId));
    const configuracionDe = new Map(configuradas.map((c) => [c.sabMarcaId, c]));
    const editorDe = new Map(editores.map((e) => [e.sabMarcaId, nombres.get(e.editorSabId)]));
    const empresasActivas = new Set(empresas.filter((e) => e.activo).map((e) => e.id));
    return marcas.map((m) => {
      const suyas = sucursales.filter((s) => s.activo && s.idMarca === m.id && empresasActivas.has(s.idEmpresa));
      const uso = { sucursales: suyas.length, empresas: new Set(suyas.map((s) => s.idEmpresa)).size };
      return MarcaResponseDto.desde(m, uso, configuracionDe.get(m.id), editorDe.get(m.id));
    });
  }
}
