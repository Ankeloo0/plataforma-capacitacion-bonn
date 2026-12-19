import type { EntityManager } from 'typeorm';
import type { SabRepository } from '../../modules/sab/sab.repository.js';

export interface DatosSuperusuario {
  empresa: string;
  numeroEmpleado: number;
}

// Marca como superusuario a una persona que ya existe en SAB: entra con su contrasena de alla.
// Si ya hay uno no lo toca. La base tampoco permite un segundo.
export async function sembrarSuperusuario(
  manager: EntityManager,
  sab: Pick<SabRepository, 'listarEmpresas' | 'buscarPersona'>,
  datos: DatosSuperusuario,
): Promise<'creado' | 'ya-existia'> {
  const existentes: unknown[] = await manager.query(`SELECT 1 FROM usuarios WHERE es_superusuario`);
  if (existentes.length > 0) return 'ya-existia';

  const nombre = datos.empresa.toLowerCase();
  const empresa = (await sab.listarEmpresas()).find((e) => e.activo && e.nombre.toLowerCase() === nombre);
  if (!empresa) throw new Error(`SAB no tiene una empresa activa llamada "${datos.empresa}". Revisa SUPERUSER_EMPRESA.`);

  const persona = await sab.buscarPersona(empresa.id, datos.numeroEmpleado);
  if (!persona?.activo) {
    throw new Error(`En "${empresa.nombre}" no hay una sola persona activa con el número ${datos.numeroEmpleado}. Revisa SUPERUSER_NUMERO_EMPLEADO.`);
  }

  //puede tener ya su fila si entro antes a la plataforma
  await manager.query(
    `INSERT INTO usuarios (sab_usuario_id, es_superusuario) VALUES ($1, true)
     ON CONFLICT (sab_usuario_id) DO UPDATE SET es_superusuario = true`,
    [persona.idUsuario],
  );
  return 'creado';
}
