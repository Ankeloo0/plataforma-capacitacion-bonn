import { CircleCheck } from 'lucide-react';
import { Chip } from '../../../components/ui/Chip';
import type { Material, TipoMaterial } from '../types/contenido.types';
import { detalleMaterial, TIPOS_MATERIAL } from '../utils/material';
import styles from './VisorCurso.module.css';

//el material se completa solo; esto le dice al empleado que hace falta
const COMO_SE_COMPLETA: Record<TipoMaterial, string> = {
  VIDEO: 'Se completa al terminar el video.',
  PDF: 'Se completa al abrir el PDF.',
  IMAGEN: 'Se completa al mostrar la imagen.',
  DOCUMENTO: 'Se completa al descargar el documento.',
  ENLACE: 'Se completa al abrir el enlace.',
  ARTICULO: 'Se completa al llegar al final de la página.',
};

interface DetalleMaterialVisorProps {
  material: Material;
  numero: string;
  posicionEnTema: string;
  //sin avance (vista previa) no se dice como se completa
  conAvance: boolean;
  completado: boolean;
  soloLectura: boolean;
}

// Titulo, tipo, como se completa y descripcion del material abierto
export function DetalleMaterialVisor({ material, numero, posicionEnTema, conAvance, completado, soloLectura }: DetalleMaterialVisorProps) {
  const Icono = TIPOS_MATERIAL[material.tipo].icono;
  return (
    <>
      <div className={styles.encabezadoMaterial}>
        <h3 className={styles.tituloMaterial}>
          <span className={`${styles.numeroTitulo} cifras-tabulares`}>{numero}</span> {material.titulo}
        </h3>
        <p className={styles.detalle}>
          <Icono size={16} strokeWidth={1.75} aria-hidden="true" />
          <span className="cifras-tabulares">
            {posicionEnTema} · {detalleMaterial(material)}
          </span>
        </p>
      </div>

      {conAvance && (
        <div className={styles.completar}>
          {completado ? (
            <Chip tono="exito" icono={CircleCheck}>
              Completado
            </Chip>
          ) : (
            <p className={styles.comoCompletar}>
              {soloLectura ? 'Estás viendo la plataforma como este empleado: no se guarda nada en su nombre.' : COMO_SE_COMPLETA[material.tipo]}
            </p>
          )}
        </div>
      )}

      {material.descripcion && (
        <div className={styles.acerca}>
          <h4 className={styles.tituloAcerca}>Acerca de este material</h4>
          <p className={styles.descripcion}>{material.descripcion}</p>
        </div>
      )}
    </>
  );
}
