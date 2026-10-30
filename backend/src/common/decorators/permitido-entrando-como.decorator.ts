import { SetMetadata } from '@nestjs/common';

export const PERMITIDO_ENTRANDO_COMO_KEY = 'permitidoEntrandoComo';

// Rutas que no son de lectura y se permiten dentro de un empleado (volver a la propia cuenta)
export const PermitidoEntrandoComo = () => SetMetadata(PERMITIDO_ENTRANDO_COMO_KEY, true);
