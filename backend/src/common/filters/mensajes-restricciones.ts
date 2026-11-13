//mensaje propio para cada restriccion de la base que un formulario puede violar.
//la llave es el nombre de la restriccion o del indice en la migracion; las que no esten aqui usan el mensaje generico del filtro
export const MENSAJES_RESTRICCIONES: Record<string, { code: string; message: string }> = {
  //migracion 1: roles, empresas, usuarios, archivos
  uq_empresas_nombre_ci: {
    code: 'EMPRESA_NOMBRE_DUPLICADO',
    message: 'Ya existe una empresa con ese nombre.',
  },
  uq_usuarios_un_superusuario: {
    code: 'SUPERUSUARIO_UNICO',
    message: 'Solo puede existir un superusuario.',
  },

  //migracion 2: marcas, sucursales y permisos
  uq_empresas_prefijo_folio: {
    code: 'EMPRESA_PREFIJO_DUPLICADO',
    message: 'Otra empresa ya usa ese prefijo de folio. Elige otro.',
  },
  uq_marcas_nombre_ci: {
    code: 'MARCA_NOMBRE_DUPLICADO',
    message: 'Ya existe una marca con ese nombre.',
  },
  uq_sucursales_empresa_nombre_ci: {
    code: 'SUCURSAL_NOMBRE_DUPLICADO',
    message: 'Esta empresa ya tiene una sucursal con ese nombre.',
  },

  //migracion 4: areas, puestos y empleados
  uq_areas_nombre_ci: {
    code: 'AREA_NOMBRE_DUPLICADO',
    message: 'Ya existe un área con ese nombre.',
  },
  uq_puestos_area_nombre_ci: {
    code: 'PUESTO_NOMBRE_DUPLICADO',
    message: 'Esta área ya tiene un puesto con ese nombre.',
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

  //migracion 6: numero de empleado en usuarios
  uq_usuarios_empresa_numero_ci: {
    code: 'EMPLEADO_NUMERO_DUPLICADO',
    message: 'Ese número de empleado ya existe en la empresa. Revisa el número.',
  },

  //migracion 15: un archivo en un solo material
  uq_materiales_archivo: {
    code: 'ARCHIVO_EN_USO',
    message: 'El archivo ya se usa en un material. Súbelo de nuevo.',
  },
};
