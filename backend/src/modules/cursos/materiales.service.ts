import { ConflictException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import type { UsuarioSesion } from '../../common/interfaces/usuario-sesion.interface.js';
import { ArchivosService } from '../archivos/archivos.service.js';
import { CompresionVideoService } from '../archivos/compresion-video.service.js';
import { MediosService } from '../archivos/medios.service.js';
import {
  duracionDelArticuloSegundos,
  imagenesDelArticulo,
  limpiarArticulo,
  PAGINA_MAXIMO_IMAGENES,
  palabrasDelArticulo,
} from './articulo.js';
import { CursosRepository } from './cursos.repository.js';
import type { ActualizarMaterialDto, CrearMaterialDto } from './dto/contenido.dto.js';
import { MaterialResponseDto } from './dto/contenido-response.dto.js';
import { type Material, TIPOS_MATERIAL, type TipoMaterial } from './entities/material.entity.js';
import { MaterialesRepository } from './materiales.repository.js';
import { CONTENIDO_CON_AVANCE, CONTENIDO_MODIFICADO, mismosElementos, TemasService } from './temas.service.js';
import type { Tema } from './entities/tema.entity.js';

//lo que se guarda de un archivo segun el tipo del material: duracion del video y texto del PDF
interface DatosDeArchivo {
  archivoId: string;
  duracionSegundos: number;
  textoExtraido: string | null;
}

//una sola fuente por material (ck_materiales_fuente); las otras dos quedan en null
type DatosDeFuente = Pick<Material, 'archivoId' | 'urlExterna' | 'contenido' | 'duracionSegundos' | 'textoExtraido'>;

//pagina (material ARTICULO): su HTML limpio, su duracion y los archivos de sus imagenes
interface DatosDePagina {
  contenido: string;
  duracionSegundos: number;
  imagenes: string[];
}

//Materiales de un tema. El archivo ya se subio con POST /archivos
//Un video se comprime despues de guardarlo, para no gastar CPU en subidas que se cancelan
type Fuente = 'archivo' | 'enlace' | 'pagina';

const SOLO_SU_FUENTE: Record<Fuente, string> = {
  archivo: 'Este material lleva un archivo.',
  enlace: 'Un enlace solo lleva su dirección.',
  pagina: 'Una página solo lleva su contenido.',
};

function fuenteDelTipo(tipo: TipoMaterial): Fuente {
  if (tipo === TIPOS_MATERIAL.ENLACE) return 'enlace';
  return tipo === TIPOS_MATERIAL.ARTICULO ? 'pagina' : 'archivo';
}

@Injectable()
export class MaterialesService {
  constructor(
    private readonly materialesRepository: MaterialesRepository,
    private readonly temasService: TemasService,
    private readonly cursosRepository: CursosRepository,
    private readonly archivosService: ArchivosService,
    private readonly mediosService: MediosService,
    private readonly compresionVideo: CompresionVideoService,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  async crear(temaId: string, datos: CrearMaterialDto, actor: UsuarioSesion): Promise<MaterialResponseDto> {
    const tema = await this.temasService.buscarEditable(temaId, actor);
    const sinFuente = { archivoId: null, urlExterna: null, contenido: null, duracionSegundos: 0, textoExtraido: null };
    let fuente: DatosDeFuente;
    let imagenes: string[] = [];
    if (datos.tipo === TIPOS_MATERIAL.ENLACE) {
      fuente = { ...sinFuente, urlExterna: datos.urlExterna! };
    } else if (datos.tipo === TIPOS_MATERIAL.ARTICULO) {
      const pagina = await this.leerPagina(datos.contenido!, [], actor);
      fuente = { ...sinFuente, contenido: pagina.contenido, duracionSegundos: pagina.duracionSegundos };
      imagenes = pagina.imagenes;
    } else {
      fuente = { ...sinFuente, ...(await this.leerArchivo(datos.archivoId!, datos.tipo, actor)) };
    }

    const material = await this.dataSource.transaction(async (manager) => {
      const nuevo = await this.materialesRepository.crear(
        { temaId, tipo: datos.tipo, titulo: datos.titulo, descripcion: datos.descripcion ?? null, ...fuente, creadoPor: actor.id },
        manager,
      );
      await this.materialesRepository.agregarImagenes(nuevo.id, imagenes, actor.id, manager);
      await this.cursosRepository.recalcularDuracion(tema.cursoId, actor.id, manager);
      return nuevo;
    });
    if (datos.tipo === TIPOS_MATERIAL.VIDEO) await this.compresionVideo.encolar(fuente.archivoId!);
    return this.obtener(material.id);
  }

  //un archivo nuevo reemplaza al anterior, que se borra despues del commit; igual las imagenes
  //que se quitaron de una pagina.
  async actualizar(id: string, datos: ActualizarMaterialDto, actor: UsuarioSesion): Promise<MaterialResponseDto> {
    const { material, tema } = await this.buscarEditable(id, actor);
    this.exigirFuenteDelTipo(material.tipo, datos);
    const reemplazo =
      datos.archivoId && datos.archivoId !== material.archivoId
        ? await this.leerArchivo(datos.archivoId, material.tipo, actor)
        : undefined;
    const { pagina, nuevas, quitadas } = await this.cambiosDePagina(id, datos.contenido, actor);

    await this.dataSource.transaction(async (manager) => {
      const actualizado = await this.materialesRepository.actualizarSiNoCambio(
        id,
        new Date(datos.actualizadoEn),
        {
          ...(datos.titulo !== undefined && { titulo: datos.titulo }),
          ...(datos.descripcion !== undefined && { descripcion: datos.descripcion }),
          ...(datos.urlExterna !== undefined && { urlExterna: datos.urlExterna }),
          ...reemplazo,
          ...(pagina && { contenido: pagina.contenido, duracionSegundos: pagina.duracionSegundos }),
          actualizadoPor: actor.id,
        },
        manager,
      );
      if (!actualizado) throw new ConflictException(CONTENIDO_MODIFICADO);
      await this.materialesRepository.quitarImagenes(id, quitadas, manager);
      await this.materialesRepository.agregarImagenes(id, nuevas, actor.id, manager);
      await this.cursosRepository.recalcularDuracion(tema.cursoId, actor.id, manager);
    });
    if (reemplazo && material.archivoId) await this.archivosService.eliminar(material.archivoId);
    for (const archivoId of quitadas) await this.archivosService.eliminar(archivoId);
    if (reemplazo && material.tipo === TIPOS_MATERIAL.VIDEO) await this.compresionVideo.encolar(reemplazo.archivoId);
    return this.obtener(id);
  }

  //ocultar en lugar de borrar cuando ya tiene avance. Deja de sumar a la duracion
  async cambiarVisibilidad(id: string, activo: boolean, actor: UsuarioSesion): Promise<MaterialResponseDto> {
    const { tema } = await this.buscarEditable(id, actor);
    await this.dataSource.transaction(async (manager) => {
      await this.materialesRepository.cambiarActivo(id, activo, actor.id, manager);
      await this.cursosRepository.recalcularDuracion(tema.cursoId, actor.id, manager);
    });
    return this.obtener(id);
  }

  //con avance se oculta. El archivo y las imagenes de una pagina se borran
  //despues del commit; sus filas en materiales_imagenes se van con el material (CASCADE)
  async eliminar(id: string, actor: UsuarioSesion): Promise<void> {
    const { material, tema } = await this.buscarEditable(id, actor);
    if (await this.materialesRepository.tienenAvance({ materialId: id })) throw new ConflictException(CONTENIDO_CON_AVANCE);
    const imagenes = await this.materialesRepository.imagenesDe(id);
    await this.dataSource.transaction(async (manager) => {
      await this.materialesRepository.eliminar(id, manager);
      await this.cursosRepository.recalcularDuracion(tema.cursoId, actor.id, manager);
    });
    if (material.archivoId) await this.archivosService.eliminar(material.archivoId);
    for (const archivoId of imagenes) await this.archivosService.eliminar(archivoId);
  }

  //Solo dentro del mismo tema: la lista debe traer exactamente sus materiales
  async reordenar(temaId: string, ids: string[], actor: UsuarioSesion): Promise<void> {
    const tema = await this.temasService.buscarEditable(temaId, actor);
    const actuales = await this.materialesRepository.listarPorTemas([temaId]);
    if (!mismosElementos(actuales.map((m) => m.id), ids)) throw new ConflictException(CONTENIDO_MODIFICADO);
    await this.dataSource.transaction(async (manager) => {
      await this.materialesRepository.reordenar(temaId, ids, manager);
      await this.cursosRepository.recalcularDuracion(tema.cursoId, actor.id, manager);
    });
  }

  //el tipo real del archivo debe ser el del material. ffprobe y unpdf corren antes de la transaccion,
  //porque leen el archivo del disco y no deben tener abierta una conexion a la base mientras tanto.
  private async leerArchivo(archivoId: string, tipo: TipoMaterial, actor: UsuarioSesion): Promise<DatosDeArchivo> {
    const { archivo, tipo: tipoDelArchivo } = await this.archivosService.exigirParaMaterial(archivoId, actor.id);
    if (tipoDelArchivo !== tipo) {
      throw new UnprocessableEntityException({
        message: 'El archivo no corresponde al tipo de material. Elige otro archivo o cambia el tipo.',
        code: 'ARCHIVO_TIPO_NO_COINCIDE',
      });
    }
    return {
      archivoId: archivo.id,
      duracionSegundos: tipo === TIPOS_MATERIAL.VIDEO ? await this.mediosService.duracionVideoSegundos(archivo.storageKey) : 0,
      textoExtraido: tipo === TIPOS_MATERIAL.PDF ? await this.mediosService.textoPdf(archivo.storageKey) : null,
    };
  }

  //se guarda el HTML limpio y la duracion sale de sus palabras; las imagenes no suman tiempo
  //una imagen nueva debe ser una imagen que subio quien guarda y que nadie usa; las que ya estaban
  //en esta pagina (anteriores) se aceptan tal cual
  private async leerPagina(html: string, anteriores: string[], actor: UsuarioSesion): Promise<DatosDePagina> {
    const contenido = limpiarArticulo(html);
    const palabras = palabrasDelArticulo(contenido);
    const imagenes = imagenesDelArticulo(contenido);
    if (palabras === 0 && imagenes.length === 0) {
      throw new UnprocessableEntityException({ message: 'Escribe el contenido de la página.', code: 'ARTICULO_VACIO' });
    }
    if (imagenes.length > PAGINA_MAXIMO_IMAGENES) {
      throw new UnprocessableEntityException({
        message: `Una página puede tener hasta ${PAGINA_MAXIMO_IMAGENES} imágenes.`,
        code: 'PAGINA_DEMASIADAS_IMAGENES',
      });
    }
    for (const archivoId of imagenes.filter((i) => !anteriores.includes(i))) {
      const { tipo } = await this.archivosService.exigirParaMaterial(archivoId, actor.id);
      if (tipo !== TIPOS_MATERIAL.IMAGEN) {
        throw new UnprocessableEntityException({
          message: 'Solo se pueden insertar imágenes JPG, PNG o WebP.',
          code: 'ARCHIVO_TIPO_NO_COINCIDE',
        });
      }
    }
    return { contenido, duracionSegundos: palabras === 0 ? 0 : duracionDelArticuloSegundos(palabras), imagenes };
  }

  //al editar, cada tipo solo acepta su propia fuente: archivo, enlace o contenido de la pagina
  private exigirFuenteDelTipo(tipo: TipoMaterial, datos: ActualizarMaterialDto): void {
    const propia = fuenteDelTipo(tipo);
    const trae: Record<Fuente, boolean> = {
      archivo: Boolean(datos.archivoId),
      enlace: Boolean(datos.urlExterna),
      pagina: datos.contenido !== undefined,
    };
    const ajena = (Object.keys(trae) as Fuente[]).some((fuente) => fuente !== propia && trae[fuente]);
    if (ajena) throw new UnprocessableEntityException({ message: SOLO_SU_FUENTE[propia], code: 'MATERIAL_FUENTE_INVALIDA' });
  }

  //sin contenido nuevo no cambia nada; con contenido, que imagenes entran y cuales se quitan
  private async cambiosDePagina(
    id: string,
    contenido: string | undefined,
    actor: UsuarioSesion,
  ): Promise<{ pagina?: DatosDePagina; nuevas: string[]; quitadas: string[] }> {
    if (contenido === undefined) return { nuevas: [], quitadas: [] };
    const anteriores = await this.materialesRepository.imagenesDe(id);
    const pagina = await this.leerPagina(contenido, anteriores, actor);
    return {
      pagina,
      nuevas: pagina.imagenes.filter((i) => !anteriores.includes(i)),
      quitadas: anteriores.filter((i) => !pagina.imagenes.includes(i)),
    };
  }

  private async buscarEditable(id: string, actor: UsuarioSesion): Promise<{ material: Material; tema: Tema }> {
    const material = await this.materialesRepository.buscarPorId(id);
    if (!material) throw new NotFoundException({ message: 'El material no existe.', code: 'MATERIAL_NO_ENCONTRADO' });
    const tema = await this.temasService.buscarEditable(material.temaId, actor);
    return { material, tema };
  }

  private async obtener(id: string): Promise<MaterialResponseDto> {
    return MaterialResponseDto.desde((await this.materialesRepository.buscarPorId(id))!);
  }
}
