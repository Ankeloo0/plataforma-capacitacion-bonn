import type { MigrationInterface, QueryRunner } from 'typeorm';

// Migracion 8: a quien va dirigido un curso (cursos_destinos), desde cuando lo tiene cada empleado
// y su plazo (cursos_asignaciones), y la vista con los cursos que le llegan a cada empleado.
export class CursosDestinosAsignaciones1791800000000 implements MigrationInterface {
  name = 'CursosDestinosAsignaciones1791800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE cursos_destinos (
        id                  uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
        curso_id            uuid        NOT NULL,
        tipo                varchar(10) NOT NULL,
        empresa_id          uuid,
        marca_id            uuid,
        sucursal_id         uuid,
        empleado_id         uuid,
        area_id             uuid,
        puesto_id           uuid,
        dias_para_completar smallint,
        creado_en           timestamptz NOT NULL DEFAULT now(),
        creado_por          uuid        NOT NULL,

        CONSTRAINT fk_cursos_destinos_curso FOREIGN KEY (curso_id) REFERENCES cursos (id) ON DELETE CASCADE,
        CONSTRAINT fk_cursos_destinos_empresa FOREIGN KEY (empresa_id) REFERENCES empresas (id) ON DELETE RESTRICT,
        CONSTRAINT fk_cursos_destinos_marca FOREIGN KEY (marca_id) REFERENCES marcas (id) ON DELETE RESTRICT,
        CONSTRAINT fk_cursos_destinos_sucursal FOREIGN KEY (sucursal_id) REFERENCES sucursales (id) ON DELETE RESTRICT,
        CONSTRAINT fk_cursos_destinos_empleado FOREIGN KEY (empleado_id) REFERENCES empleados (id) ON DELETE RESTRICT,
        CONSTRAINT fk_cursos_destinos_area FOREIGN KEY (area_id) REFERENCES areas (id) ON DELETE RESTRICT,
        CONSTRAINT fk_cursos_destinos_puesto FOREIGN KEY (puesto_id) REFERENCES puestos (id) ON DELETE RESTRICT,
        CONSTRAINT fk_cursos_destinos_creado_por FOREIGN KEY (creado_por) REFERENCES usuarios (id) ON DELETE RESTRICT,
        -- Cada tipo usa solo su columna; las demas quedan vacias
        CONSTRAINT ck_cursos_destinos_tipo CHECK (
             (tipo = 'TODOS'    AND empresa_id IS NULL     AND marca_id IS NULL     AND sucursal_id IS NULL     AND empleado_id IS NULL)
          OR (tipo = 'EMPRESA'  AND empresa_id IS NOT NULL AND marca_id IS NULL     AND sucursal_id IS NULL     AND empleado_id IS NULL)
          OR (tipo = 'MARCA'    AND empresa_id IS NULL     AND marca_id IS NOT NULL AND sucursal_id IS NULL     AND empleado_id IS NULL)
          OR (tipo = 'SUCURSAL' AND empresa_id IS NULL     AND marca_id IS NULL     AND sucursal_id IS NOT NULL AND empleado_id IS NULL)
          OR (tipo = 'EMPLEADO' AND empresa_id IS NULL     AND marca_id IS NULL     AND sucursal_id IS NULL     AND empleado_id IS NOT NULL)
        ),
        -- El puesto ya implica su area: uno u otro
        CONSTRAINT ck_cursos_destinos_area_o_puesto CHECK (area_id IS NULL OR puesto_id IS NULL),
        CONSTRAINT ck_cursos_destinos_empleado_sin_filtro CHECK (tipo <> 'EMPLEADO' OR (area_id IS NULL AND puesto_id IS NULL)),
        CONSTRAINT ck_cursos_destinos_dias CHECK (dias_para_completar > 0),
        -- Los NULL cuentan como iguales; sin NULLS NOT DISTINCT pasarian los duplicados
        CONSTRAINT uq_cursos_destinos UNIQUE NULLS NOT DISTINCT
          (curso_id, tipo, empresa_id, marca_id, sucursal_id, empleado_id, area_id, puesto_id)
      )
    `);
    await queryRunner.query(`CREATE INDEX ix_cursos_destinos_curso ON cursos_destinos (curso_id)`);
    await queryRunner.query(`CREATE INDEX ix_cursos_destinos_marca ON cursos_destinos (marca_id)`);
    await queryRunner.query(`CREATE INDEX ix_cursos_destinos_sucursal ON cursos_destinos (sucursal_id)`);
    await queryRunner.query(`CREATE INDEX ix_cursos_destinos_empleado ON cursos_destinos (empleado_id)`);
    await queryRunner.query(`CREATE INDEX ix_cursos_destinos_area ON cursos_destinos (area_id)`);
    await queryRunner.query(`CREATE INDEX ix_cursos_destinos_puesto ON cursos_destinos (puesto_id)`);

    // Quien recibe el curso lo deciden los destinos; esta tabla solo guarda desde cuando y su plazo
    await queryRunner.query(`
      CREATE TABLE cursos_asignaciones (
        id           uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
        empleado_id  uuid        NOT NULL,
        curso_id     uuid        NOT NULL,
        asignado_en  timestamptz NOT NULL,
        fecha_limite date,

        CONSTRAINT fk_cursos_asignaciones_empleado FOREIGN KEY (empleado_id) REFERENCES empleados (id) ON DELETE RESTRICT,
        CONSTRAINT fk_cursos_asignaciones_curso FOREIGN KEY (curso_id) REFERENCES cursos (id) ON DELETE CASCADE,
        CONSTRAINT uq_cursos_asignaciones_empleado_curso UNIQUE (empleado_id, curso_id)
      )
    `);
    await queryRunner.query(`CREATE INDEX ix_cursos_asignaciones_curso ON cursos_asignaciones (curso_id)`);

    // LEFT JOIN: si faltara la asignacion, el curso se sigue viendo, solo sin fecha
    await queryRunner.query(`
      CREATE VIEW v_cursos_asignados AS
      SELECT x.empresa_id,
             x.marca_id,
             x.sucursal_id,
             x.empleado_id,
             x.curso_id,
             a.asignado_en,
             COALESCE(x.fecha_limite_curso, a.fecha_limite) AS fecha_limite
      FROM (
        SELECT s.empresa_id,
               s.marca_id,
               s.id           AS sucursal_id,
               e.id           AS empleado_id,
               c.id           AS curso_id,
               c.fecha_limite AS fecha_limite_curso
        FROM empleados  e
        JOIN usuarios   u ON u.id = e.usuario_id  AND u.activo
        JOIN sucursales s ON s.id = u.sucursal_id AND s.activo
        JOIN empresas   m ON m.id = s.empresa_id  AND m.activo
        JOIN puestos    p ON p.id = e.puesto_id
        JOIN cursos_destinos d
          ON (   d.tipo = 'TODOS'
              OR (d.tipo = 'EMPRESA'  AND d.empresa_id  = s.empresa_id)
              OR (d.tipo = 'MARCA'    AND d.marca_id    = s.marca_id)
              OR (d.tipo = 'SUCURSAL' AND d.sucursal_id = s.id)
              OR (d.tipo = 'EMPLEADO' AND d.empleado_id = e.id))
         AND (d.area_id   IS NULL OR d.area_id   = p.area_id)
         AND (d.puesto_id IS NULL OR d.puesto_id = p.id)
        JOIN cursos     c ON c.id = d.curso_id AND c.estado = 'PUBLICADO'
        GROUP BY s.empresa_id, s.marca_id, s.id, e.id, c.id
      ) x
      LEFT JOIN cursos_asignaciones a ON a.empleado_id = x.empleado_id AND a.curso_id = x.curso_id
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP VIEW v_cursos_asignados`);
    await queryRunner.query(`DROP TABLE cursos_asignaciones`);
    await queryRunner.query(`DROP TABLE cursos_destinos`);
  }
}
