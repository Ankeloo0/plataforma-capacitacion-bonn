import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';

//marca una ruta que no pide sesion, como login y health
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
