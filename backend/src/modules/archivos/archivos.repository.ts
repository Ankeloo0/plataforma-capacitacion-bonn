import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import { Archivo, ESTADOS_ARCHIVO, type EstadoArchivo } from './entities/archivo.entity.js';

// Foto: el usuario cuya foto es este archivo y su sucursal (null si no es empleado).
// Portada y material (tambien una imagen dentro de una pagina): su curso y quien lo creo.
// visible: false si el material o su tema estan ocultos
export type UsoDeArchivo =
  | { tipo: 'FOTO'; duenoId: string; sucursalDelDueno: string | null }
  | { tipo: 'EMPRESA' }
  | { tipo: 'PORTADA' | 'MATERIAL'; cursoId: string; creadorDelCurso: string; visible: boolean };

// Los archivos de materiales se suben antes de crear el material
export const CARPETA_MATERIALES = 'materiales';

@Injectable()
export class ArchivosRepository {
  constructor(@InjectRepository(Archivo) private readonly repo: Repository<Archivo>) {}

  crear(datos: Pick<Archivo, 'storageKey' | 'nombreOriginal' | 'mimeType' | 'tamanoBytes' | 'creadoPor'>) {
    return this.repo.save(this.repo.create(datos));
  }

  buscarPorId(id: string): Promise<Archivo | null> {
    return this.repo.findOneBy({ id });
  }

  async eliminar(id: string): Promise<void> {
    await this.repo.delete({ id });
  }

  async cambiarEstado(id: string, estado: EstadoArchivo): Promise<void> {
    await this.repo.update({ id }, { estado });
  }

  async idsConEstado(estado: EstadoArchivo): Promise<string[]> {
    const filas = await this.repo.find({ where: { estado }, select: { id: true } });
    return filas.map((f) => f.id);
  }

  // Solo si el archivo sigue esperando su compresion: si lo borraron o reemplazaron mientras FFmpeg
  // trabajaba, no se toca y quien llama borra el video comprimido.
  async guardarComprimido(id: string, storageKey: string, tamanoBytes: number): Promise<boolean> {
    const resultado = await this.repo.update(
      { id, estado: ESTADOS_ARCHIVO.PROCESANDO },
      { storageKey, tamanoBytes: String(tamanoBytes), estado: ESTADOS_ARCHIVO.LISTO },
    );
    return resultado.affected === 1;
  }

  //como archivo de un material o como imagen dentro de una pagina
  async usadoPorMaterial(id: string): Promise<boolean> {
    const [fila] = await this.repo.query(
      `SELECT 1 FROM materiales WHERE archivo_id = $1
       UNION ALL
       SELECT 1 FROM materiales_imagenes WHERE archivo_id = $1
       LIMIT 1`,
      [id],
    );
    return Boolean(fila);
  }

  // Solo la carpeta de materiales: fotos, logotipos y portadas se guardan en la misma peticion que los usa
  buscarMaterialesSinUsar(antesDe: Date): Promise<Pick<Archivo, 'id'>[]> {
    return this.repo.query(
      `SELECT a.id FROM archivos a
       WHERE a.storage_key LIKE $1 AND a.creado_en < $2
         AND NOT EXISTS (SELECT 1 FROM materiales m WHERE m.archivo_id = a.id)
         AND NOT EXISTS (SELECT 1 FROM materiales_imagenes i WHERE i.archivo_id = a.id)`,
      [`${CARPETA_MATERIALES}/%`, antesDe],
    );
  }

  // Quien usa el archivo decide quien puede verlo
  async buscarUso(id: string): Promise<UsoDeArchivo | null> {
    const [foto] = await this.repo.query(`SELECT id, sucursal_id FROM usuarios WHERE foto_archivo_id = $1 LIMIT 1`, [id]);
    if (foto) return { tipo: 'FOTO', duenoId: foto.id, sucursalDelDueno: foto.sucursal_id };
    const [empresa] = await this.repo.query(`SELECT 1 FROM empresas WHERE logo_archivo_id = $1 OR firma_archivo_id = $1 LIMIT 1`, [id]);
    if (empresa) return { tipo: 'EMPRESA' };
    const [curso] = await this.repo.query(`SELECT id, creado_por FROM cursos WHERE imagen_archivo_id = $1 LIMIT 1`, [id]);
    if (curso) return { tipo: 'PORTADA', cursoId: curso.id, creadorDelCurso: curso.creado_por, visible: true };
    const [material] = await this.repo.query(
      `SELECT c.id, c.creado_por, m.activo AND t.activo AS visible FROM materiales m
       JOIN temas t ON t.id = m.tema_id
       JOIN cursos c ON c.id = t.curso_id
       WHERE m.archivo_id = $1
          OR m.id = (SELECT i.material_id FROM materiales_imagenes i WHERE i.archivo_id = $1)
       LIMIT 1`,
      [id],
    );
    if (material) return { tipo: 'MATERIAL', cursoId: material.id, creadorDelCurso: material.creado_por, visible: material.visible };
    return null;
  }
}
