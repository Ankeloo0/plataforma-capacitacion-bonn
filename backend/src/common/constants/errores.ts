// Errores que se lanzan desde varias capas con el mismo mensaje y codigo
export const ERROR_SIN_PERMISO = { message: 'No tienes permiso para esta acción.', code: 'SIN_PERMISO' } as const;

export const ERROR_SESION_REQUERIDA = { message: 'Inicia sesión para continuar.', code: 'SESION_REQUERIDA' } as const;
