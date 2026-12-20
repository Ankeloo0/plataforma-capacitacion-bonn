import type { PersonaSab } from '../sab/sab.repository.js';

//las personas viven en SAB y los cursos en PostgreSQL: cada consulta recibe a las personas como json ($1)

export function personasComoJson(personas: PersonaSab[]): string {
  return JSON.stringify(
    personas.map((p, orden) => ({
      sab_usuario_id: p.idUsuario,
      puesto_id: p.idPuesto,
      departamento_id: p.idDepartamento,
      sucursal_id: p.idSucursal,
      marca_id: p.idMarca,
      empresa_id: p.idEmpresa,
      orden,
    })),
  );
}

//usuario_id es null si todavia no tiene fila. El superusuario no toma cursos
export const PERSONAS = `personas AS MATERIALIZED (
  SELECT x.*, u.id AS usuario_id
  FROM json_to_recordset($1::json) AS x(sab_usuario_id int, puesto_id int, departamento_id int, sucursal_id int, marca_id int, empresa_id int, orden int)
  LEFT JOIN usuarios u ON u.sab_usuario_id = x.sab_usuario_id
  WHERE u.es_superusuario IS NOT TRUE
)`;

//una persona coincide con un destino. El CHECK de la tabla asegura que solo trae la columna de su tipo.
//alias: d = cursos_destinos, p = personas
export const DESTINO_COINCIDE = `(
  (   d.tipo = 'TODOS'
   OR d.sab_empresa_id  = p.empresa_id
   OR d.sab_marca_id    = p.marca_id
   OR d.sab_sucursal_id = p.sucursal_id
   OR d.empleado_id     = p.usuario_id)
  AND (d.sab_departamento_id IS NULL OR d.sab_departamento_id = p.departamento_id)
  AND (d.sab_puesto_id       IS NULL OR d.sab_puesto_id       = p.puesto_id)
)`;

//los cursos publicados que recibe cada persona, una vez aunque le lleguen por varios destinos
export const ASIGNADOS = `${PERSONAS},
asignados AS (
  SELECT x.sab_usuario_id, x.usuario_id, x.orden, x.curso_id, a.asignado_en, coalesce(x.fecha_fija, a.fecha_limite) AS fecha_limite
  FROM (
    SELECT DISTINCT p.sab_usuario_id, p.usuario_id, p.orden, c.id AS curso_id, c.fecha_limite AS fecha_fija
    FROM personas p
    JOIN cursos_destinos d ON ${DESTINO_COINCIDE}
    JOIN cursos c ON c.id = d.curso_id AND c.estado = 'PUBLICADO'
  ) x
  LEFT JOIN cursos_asignaciones a ON a.empleado_id = x.usuario_id AND a.curso_id = x.curso_id
)`;

//todo lo que un destino puede nombrar para llegar a unas sucursales
export interface Cobertura {
  sucursalIds: number[];
  empresaIds: number[];
  marcaIds: number[];
  //personas de esas sucursales, por su id de SAB
  sabUsuarioIds: number[];
}

//un destino llega a unas sucursales si alguna de sus personas podria recibirlo, sin mirar area ni puesto.
//alias: d = cursos_destinos; cada campo es el parametro que lo trae
export function destinoLlegaA(p: Record<keyof Cobertura, string>): string {
  return `(cardinality(CAST(${p.sucursalIds} AS int[])) > 0 AND (
     d.tipo = 'TODOS'
  OR d.sab_empresa_id  = ANY(${p.empresaIds})
  OR d.sab_marca_id    = ANY(${p.marcaIds})
  OR d.sab_sucursal_id = ANY(${p.sucursalIds})
  OR d.empleado_id IN (SELECT du.id FROM usuarios du WHERE du.sab_usuario_id = ANY(${p.sabUsuarioIds}))
))`;
}

//para consultas con parametros por posicion: los cuatro campos desde ese numero, en el orden de valoresDeCobertura
export function destinoLlegaDesde(n: number): string {
  return destinoLlegaA({ sucursalIds: `$${n}`, empresaIds: `$${n + 1}`, marcaIds: `$${n + 2}`, sabUsuarioIds: `$${n + 3}` });
}

export function valoresDeCobertura(c: Cobertura): number[][] {
  return [c.sucursalIds, c.empresaIds, c.marcaIds, c.sabUsuarioIds];
}
