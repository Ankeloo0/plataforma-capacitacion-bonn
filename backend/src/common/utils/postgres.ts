import { QueryFailedError } from 'typeorm';

//codigos de error de postgres que la api traduce o espera
export const PG_UNICO_DUPLICADO = '23505';
export const PG_LLAVE_FORANEA = '23503';
export const PG_CHECK = '23514';

//true si la base rechazo la consulta con ese codigo
export function esErrorDePostgres(error: unknown, codigo: string): error is QueryFailedError {
  return error instanceof QueryFailedError && (error.driverError as { code?: string }).code === codigo;
}
