import type { DataSource } from 'typeorm';
import type { Permiso } from '../../src/common/constants/permisos.js';

//personas de la SAB simulada (infra/dev/sab/02-datos.sql). Su numero de empleado es su mismo id
export const PASSWORD_SAB = 'Prueba2026';

const persona = (sabUsuarioId: number, empresaId: number) => ({ sabUsuarioId, empresaId, numeroEmpleado: String(sabUsuarioId) });

export type PersonaPrueba = ReturnType<typeof persona>;

export const PERSONAS = {
  //sucursal 2; superusuario en SAB, igual que 9030 y 9031
  superusuario: persona(9002, 1),
  //sucursal 1
  otroSuperusuario: persona(9030, 1),
  //sucursal 3; tambien tiene el rol de administrador
  superusuarioConRol: persona(9031, 1),
  //sucursales 1 y 2
  admin: persona(9016, 1),
  //sucursal 1
  instructor: persona(9017, 1),
  dosRoles: persona(9018, 2),
  //sucursal 1
  empleado: persona(9001, 1),
  //asesor de servicio en la sucursal 2
  sucursal2: persona(9004, 1),
  //sucursal 6, fuera del alcance de admin
  empleadoDeOtraEmpresa: persona(9011, 3),
  deBaja: persona(9003, 1),
  sucursalInactiva: persona(9013, 3),
  empresaInactiva: persona(9015, 5),
  //casos de la copia real de SAB
  sucursalEnP: persona(9024, 4),
  bloqueadaEnSab: persona(9025, 1),
  passwordGenerica: persona(9026, 1),
  sinFechaIngreso: persona(9027, 1),
  bloqueoProgramado: persona(9028, 1),
  bloqueoEnCeros: persona(9029, 1),
};

//su fila en usuarios, con los permisos que se le marcan
export async function crearUsuario(ds: DataSource, { sabUsuarioId }: PersonaPrueba, permisos: Permiso[] = []): Promise<string> {
  const [{ id }]: { id: string }[] = await ds.query(
    `INSERT INTO usuarios (sab_usuario_id) VALUES ($1)
     ON CONFLICT (sab_usuario_id) DO UPDATE SET sab_usuario_id = excluded.sab_usuario_id RETURNING id`,
    [sabUsuarioId],
  );
  for (const permiso of permisos) {
    await ds.query(`INSERT INTO usuarios_permisos (usuario_id, permiso, creado_por) VALUES ($1, $2, $1)`, [id, permiso]);
  }
  return id;
}

//las que ya tomo la prueba en curso; limpiarBase las libera
export const personasUsadas = new Set<number>();
