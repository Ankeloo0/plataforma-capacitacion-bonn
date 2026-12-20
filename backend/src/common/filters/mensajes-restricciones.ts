//mensaje propio para cada restriccion de la base que un formulario puede violar.
//la llave es el nombre de la restriccion o del indice en la migracion; las que no esten aqui usan el mensaje generico del filtro
export const MENSAJES_RESTRICCIONES: Record<string, { code: string; message: string }> = {
  //migracion 1: usuarios
  uq_usuarios_un_superusuario: {
    code: 'SUPERUSUARIO_UNICO',
    message: 'Solo puede existir un superusuario.',
  },

  //migracion 2: empresas
  uq_empresas_prefijo_folio: {
    code: 'EMPRESA_PREFIJO_DUPLICADO',
    message: 'Otra empresa ya usa ese prefijo de folio. Elige otro.',
  },

  //migracion 7: imagenes de las paginas
  uq_materiales_imagenes_archivo: {
    code: 'ARCHIVO_EN_USO',
    message: 'Una de las imágenes ya se usa en otra página. Súbela de nuevo.',
  },

  //migracion 8: destinos de los cursos
  uq_cursos_destinos: {
    code: 'DESTINO_DUPLICADO',
    message: 'El curso ya tiene ese destino.',
  },

  //migracion 9: evaluaciones
  uq_evaluaciones_final: {
    code: 'EVALUACION_FINAL_DUPLICADA',
    message: 'El curso ya tiene su evaluación final.',
  },
  uq_evaluaciones_tema: {
    code: 'EVALUACION_TEMA_DUPLICADA',
    message: 'El tema ya tiene su evaluación.',
  },

  //migracion 15: un archivo en un solo material
  uq_materiales_archivo: {
    code: 'ARCHIVO_EN_USO',
    message: 'El archivo ya se usa en un material. Súbelo de nuevo.',
  },
};
