import { SetMetadata } from '@nestjs/common';

export const PERMITIDO_ENTRANDO_COMO_KEY = 'permitidoEntrandoComo';

//rutas que no son de lectura pero se permiten dentro de un empleado, como volver a la propia cuenta
export const PermitidoEntrandoComo = () => SetMetadata(PERMITIDO_ENTRANDO_COMO_KEY, true);
