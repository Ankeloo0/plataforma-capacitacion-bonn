import type { MigrationInterface, QueryRunner } from 'typeorm';

//tablas cuyo empleado_id pasa de empleados a usuarios, con su regla al borrar
const CON_EMPLEADO = [
  'accesos_como_empleado',
  'certificados',
  'cursos_asignaciones',
  'cursos_destinos',
  'intentos',
  'intentos_adicionales',
  'progreso_materiales',
];

const PERMISOS = [
  'MARCAS_GESTIONAR',
  'EMPLEADOS_VER',
  'EMPLEADOS_DESBLOQUEAR',
  'EMPLEADOS_ENTRAR_COMO',
  'CURSOS_GESTIONAR',
  'CURSOS_PUBLICAR',
  'CURSOS_ASIGNAR',
  'INTENTOS_OTORGAR',
  'CERTIFICADOS_VER',
  'REPORTES_VER',
  'ASISTENTE_USAR',
];
const PERMISOS_ANTERIORES = [
  ...PERMISOS.filter((p) => p !== 'EMPLEADOS_DESBLOQUEAR'),
  'CATALOGO_GESTIONAR',
  'EMPLEADOS_GESTIONAR',
  'EMPLEADOS_RESTABLECER_PASSWORD',
];
const AVISOS = ['CURSO_ASIGNADO', 'CURSO_POR_VENCER', 'CERTIFICADO_EMITIDO'];

const lista = (valores: string[]) => valores.map((v) => `'${v}'`).join(', ');

//Migracion 18: las empresas, sucursales, puestos y personas viven en SAB y aqui solo queda su id (columnas sab_).
//Esas columnas no llevan llave foranea porque SAB es otra base (MySQL)
export class IntegracionSab1792800000000 implements MigrationInterface {
  name = 'IntegracionSab1792800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await this.exigirSinUsuarios(queryRunner);
    await queryRunner.query(`DROP VIEW v_cursos_asignados`);

    for (const tabla of CON_EMPLEADO) {
      await queryRunner.query(`ALTER TABLE ${tabla} DROP CONSTRAINT fk_${tabla}_empleado`);
    }
    await queryRunner.query(`
      ALTER TABLE cursos_destinos
        DROP CONSTRAINT uq_cursos_destinos,
        DROP CONSTRAINT ck_cursos_destinos_tipo,
        DROP CONSTRAINT ck_cursos_destinos_area_o_puesto,
        DROP CONSTRAINT ck_cursos_destinos_empleado_sin_filtro,
        DROP COLUMN empresa_id,
        DROP COLUMN marca_id,
        DROP COLUMN sucursal_id,
        DROP COLUMN area_id,
        DROP COLUMN puesto_id,
        ADD COLUMN sab_empresa_id integer,
        ADD COLUMN sab_marca_id integer,
        ADD COLUMN sab_sucursal_id integer,
        ADD COLUMN sab_departamento_id integer,
        ADD COLUMN sab_puesto_id integer
    `);
    await queryRunner.query(`
      ALTER TABLE cursos_destinos
        ADD CONSTRAINT ck_cursos_destinos_tipo CHECK (
          num_nonnulls(sab_empresa_id, sab_marca_id, sab_sucursal_id, empleado_id) = CASE WHEN tipo = 'TODOS' THEN 0 ELSE 1 END
          AND CASE tipo
                WHEN 'TODOS' THEN true
                WHEN 'EMPRESA' THEN sab_empresa_id IS NOT NULL
                WHEN 'MARCA' THEN sab_marca_id IS NOT NULL
                WHEN 'SUCURSAL' THEN sab_sucursal_id IS NOT NULL
                WHEN 'EMPLEADO' THEN empleado_id IS NOT NULL
                ELSE false
              END
        ),
        ADD CONSTRAINT ck_cursos_destinos_departamento_o_puesto CHECK (sab_departamento_id IS NULL OR sab_puesto_id IS NULL),
        ADD CONSTRAINT ck_cursos_destinos_empleado_sin_filtro CHECK (tipo <> 'EMPLEADO' OR (sab_departamento_id IS NULL AND sab_puesto_id IS NULL)),
        ADD CONSTRAINT uq_cursos_destinos UNIQUE NULLS NOT DISTINCT
          (curso_id, tipo, sab_empresa_id, sab_marca_id, sab_sucursal_id, empleado_id, sab_departamento_id, sab_puesto_id)
    `);

    //primero lo que apunta a las demas
    await queryRunner.query(`DROP TABLE administradores_sucursales`);
    await queryRunner.query(`DROP TABLE empleados`);
    await queryRunner.query(`
      ALTER TABLE usuarios
        DROP CONSTRAINT ck_usuarios_creado_por,
        DROP CONSTRAINT ck_usuarios_numero_con_empresa,
        DROP CONSTRAINT ck_usuarios_numero_empleado,
        DROP CONSTRAINT ck_usuarios_sucursal_por_rol,
        DROP COLUMN rol,
        DROP COLUMN password_hash,
        DROP COLUMN debe_cambiar_password,
        DROP COLUMN nombres,
        DROP COLUMN apellido_paterno,
        DROP COLUMN apellido_materno,
        DROP COLUMN numero_empleado,
        DROP COLUMN empresa_id,
        DROP COLUMN sucursal_id,
        DROP COLUMN activo,
        DROP COLUMN creado_por,
        ADD COLUMN sab_usuario_id integer NOT NULL,
        ADD COLUMN es_superusuario boolean NOT NULL DEFAULT false,
        ADD CONSTRAINT uq_usuarios_sab_usuario UNIQUE (sab_usuario_id)
    `);
    await queryRunner.query(`CREATE UNIQUE INDEX uq_usuarios_un_superusuario ON usuarios (es_superusuario) WHERE es_superusuario`);
    //solo servia de llave foranea de usuarios.rol
    await queryRunner.query(`DROP TABLE roles`);
    await queryRunner.query(`DROP TABLE sucursales`);
    await queryRunner.query(`DROP TABLE puestos`);
    await queryRunner.query(`DROP TABLE areas`);

    for (const tabla of CON_EMPLEADO) {
      await queryRunner.query(
        `ALTER TABLE ${tabla} ADD CONSTRAINT fk_${tabla}_empleado FOREIGN KEY (empleado_id) REFERENCES usuarios (id) ON DELETE RESTRICT`,
      );
    }

    //la fila se crea cuando alguien configura esa empresa o esa marca
    await queryRunner.query(`
      ALTER TABLE empresas
        DROP COLUMN nombre, DROP COLUMN razon_social, DROP COLUMN activo,
        ADD COLUMN sab_empresa_id integer NOT NULL,
        ADD CONSTRAINT uq_empresas_sab_empresa UNIQUE (sab_empresa_id)
    `);
    await queryRunner.query(`
      ALTER TABLE marcas
        DROP COLUMN nombre, DROP COLUMN activo,
        ADD COLUMN sab_marca_id integer NOT NULL,
        ADD CONSTRAINT uq_marcas_sab_marca UNIQUE (sab_marca_id)
    `);
    //los textos de SAB son mas largos
    await queryRunner.query(`
      ALTER TABLE certificados
        ALTER COLUMN nombre_empleado TYPE varchar(350),
        ALTER COLUMN nombre_empresa TYPE varchar(255),
        ALTER COLUMN nombre_marca TYPE varchar(255)
    `);
    await this.reglaDeValores(queryRunner, 'usuarios_permisos', 'permiso', PERMISOS);
    await this.reglaDeValores(queryRunner, 'notificaciones', 'tipo', AVISOS);
  }

  //devuelve la estructura, no los datos
  public async down(queryRunner: QueryRunner): Promise<void> {
    await this.exigirSinUsuarios(queryRunner);
    await this.reglaDeValores(queryRunner, 'notificaciones', 'tipo', [...AVISOS, 'PASSWORD_RESTABLECIDA']);
    await this.reglaDeValores(queryRunner, 'usuarios_permisos', 'permiso', PERMISOS_ANTERIORES);
    await queryRunner.query(`
      ALTER TABLE certificados
        ALTER COLUMN nombre_empleado TYPE varchar(200),
        ALTER COLUMN nombre_empresa TYPE varchar(120),
        ALTER COLUMN nombre_marca TYPE varchar(80)
    `);
    await queryRunner.query(`
      ALTER TABLE marcas
        DROP COLUMN sab_marca_id,
        ADD COLUMN nombre varchar(80) NOT NULL,
        ADD COLUMN activo boolean NOT NULL DEFAULT true
    `);
    await queryRunner.query(`CREATE UNIQUE INDEX uq_marcas_nombre_ci ON marcas (lower(nombre))`);
    await queryRunner.query(`
      ALTER TABLE empresas
        DROP COLUMN sab_empresa_id,
        ADD COLUMN nombre varchar(120) NOT NULL,
        ADD COLUMN razon_social varchar(200),
        ADD COLUMN activo boolean NOT NULL DEFAULT true
    `);
    await queryRunner.query(`CREATE UNIQUE INDEX uq_empresas_nombre_ci ON empresas (lower(nombre))`);

    for (const tabla of CON_EMPLEADO) {
      await queryRunner.query(`ALTER TABLE ${tabla} DROP CONSTRAINT fk_${tabla}_empleado`);
    }
    await this.crearCatalogos(queryRunner);
    await this.devolverUsuarios(queryRunner);
    await this.crearPersonas(queryRunner);
    for (const tabla of CON_EMPLEADO) {
      await queryRunner.query(
        `ALTER TABLE ${tabla} ADD CONSTRAINT fk_${tabla}_empleado FOREIGN KEY (empleado_id) REFERENCES empleados (id) ON DELETE RESTRICT`,
      );
    }
    await this.devolverDestinos(queryRunner);
    await this.crearVista(queryRunner);
  }

  //las personas de antes no existen en SAB y no se pueden convertir; nunca borra datos por su cuenta
  private async exigirSinUsuarios(queryRunner: QueryRunner): Promise<void> {
    const [{ hay }]: { hay: boolean }[] = await queryRunner.query(`SELECT EXISTS (SELECT 1 FROM usuarios) AS hay`);
    if (hay) {
      throw new Error('La migración 18 necesita una base sin usuarios. Respáldala y vuelve a crearla.');
    }
  }

  private async reglaDeValores(queryRunner: QueryRunner, tabla: string, columna: string, valores: string[]): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE ${tabla}
        DROP CONSTRAINT ck_${tabla}_${columna},
        ADD CONSTRAINT ck_${tabla}_${columna} CHECK (${columna} IN (${lista(valores)}))
    `);
  }

  private async crearCatalogos(queryRunner: QueryRunner): Promise<void> {
    const auditoria = (tabla: string) => `
        activo         boolean     NOT NULL DEFAULT true,
        creado_en      timestamptz NOT NULL DEFAULT now(),
        actualizado_en timestamptz NOT NULL DEFAULT now(),
        creado_por     uuid        NOT NULL,
        actualizado_por uuid,
        CONSTRAINT fk_${tabla}_creado_por FOREIGN KEY (creado_por) REFERENCES usuarios (id) ON DELETE RESTRICT,
        CONSTRAINT fk_${tabla}_actualizado_por FOREIGN KEY (actualizado_por) REFERENCES usuarios (id) ON DELETE RESTRICT`;
    await queryRunner.query(`
      CREATE TABLE areas (
        id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        nombre      varchar(100) NOT NULL,
        descripcion varchar(500),
        ${auditoria('areas')}
      )
    `);
    await queryRunner.query(`CREATE UNIQUE INDEX uq_areas_nombre_ci ON areas (lower(nombre))`);
    await queryRunner.query(`
      CREATE TABLE puestos (
        id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        area_id     uuid NOT NULL,
        nombre      varchar(100) NOT NULL,
        descripcion varchar(500),
        ${auditoria('puestos')},
        CONSTRAINT fk_puestos_area FOREIGN KEY (area_id) REFERENCES areas (id) ON DELETE RESTRICT
      )
    `);
    await queryRunner.query(`CREATE UNIQUE INDEX uq_puestos_area_nombre_ci ON puestos (area_id, lower(nombre))`);
    await queryRunner.query(`
      CREATE TABLE sucursales (
        id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        empresa_id uuid NOT NULL,
        marca_id   uuid NOT NULL,
        nombre     varchar(120) NOT NULL,
        direccion  varchar(250),
        ${auditoria('sucursales')},
        CONSTRAINT fk_sucursales_empresa FOREIGN KEY (empresa_id) REFERENCES empresas (id) ON DELETE RESTRICT,
        CONSTRAINT fk_sucursales_marca FOREIGN KEY (marca_id) REFERENCES marcas (id) ON DELETE RESTRICT
      )
    `);
    await queryRunner.query(`CREATE UNIQUE INDEX uq_sucursales_empresa_nombre_ci ON sucursales (empresa_id, lower(nombre))`);
    await queryRunner.query(`CREATE INDEX ix_sucursales_marca ON sucursales (marca_id)`);
  }

  private async devolverUsuarios(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX uq_usuarios_un_superusuario`);
    await queryRunner.query(`
      CREATE TABLE roles (
        clave  varchar(20) PRIMARY KEY,
        nombre varchar(60) NOT NULL
      )
    `);
    await queryRunner.query(`
      ALTER TABLE usuarios
        DROP COLUMN sab_usuario_id,
        DROP COLUMN es_superusuario,
        ADD COLUMN rol varchar(20) NOT NULL,
        ADD COLUMN password_hash varchar(255) NOT NULL,
        ADD COLUMN debe_cambiar_password boolean NOT NULL DEFAULT true,
        ADD COLUMN nombres varchar(80) NOT NULL,
        ADD COLUMN apellido_paterno varchar(60) NOT NULL,
        ADD COLUMN apellido_materno varchar(60),
        ADD COLUMN numero_empleado varchar(20),
        ADD COLUMN empresa_id uuid,
        ADD COLUMN sucursal_id uuid,
        ADD COLUMN activo boolean NOT NULL DEFAULT true,
        ADD COLUMN creado_por uuid,
        ADD CONSTRAINT fk_usuarios_rol FOREIGN KEY (rol) REFERENCES roles (clave) ON DELETE RESTRICT,
        ADD CONSTRAINT fk_usuarios_empresa FOREIGN KEY (empresa_id) REFERENCES empresas (id) ON DELETE RESTRICT,
        ADD CONSTRAINT fk_usuarios_sucursal FOREIGN KEY (sucursal_id) REFERENCES sucursales (id) ON DELETE RESTRICT,
        ADD CONSTRAINT fk_usuarios_creado_por FOREIGN KEY (creado_por) REFERENCES usuarios (id) ON DELETE RESTRICT
    `);
    await queryRunner.query(`
      ALTER TABLE usuarios
        ADD CONSTRAINT ck_usuarios_creado_por CHECK (creado_por IS NOT NULL OR rol = 'SUPERUSUARIO'),
        ADD CONSTRAINT ck_usuarios_numero_con_empresa CHECK ((empresa_id IS NULL) = (numero_empleado IS NULL)),
        ADD CONSTRAINT ck_usuarios_numero_empleado CHECK (rol <> 'EMPLEADO' OR numero_empleado IS NOT NULL),
        ADD CONSTRAINT ck_usuarios_sucursal_por_rol CHECK ((rol = 'EMPLEADO') = (sucursal_id IS NOT NULL))
    `);
    await queryRunner.query(`CREATE UNIQUE INDEX uq_usuarios_un_superusuario ON usuarios (rol) WHERE rol = 'SUPERUSUARIO'`);
    await queryRunner.query(`CREATE UNIQUE INDEX uq_usuarios_empresa_numero_ci ON usuarios (empresa_id, lower(numero_empleado))`);
    await queryRunner.query(`CREATE INDEX ix_usuarios_sucursal ON usuarios (sucursal_id)`);
  }

  private async crearPersonas(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE empleados (
        id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
        usuario_id      uuid        NOT NULL,
        puesto_id       uuid        NOT NULL,
        fecha_ingreso   date        NOT NULL,
        creado_en       timestamptz NOT NULL DEFAULT now(),
        actualizado_en  timestamptz NOT NULL DEFAULT now(),
        creado_por      uuid        NOT NULL,
        actualizado_por uuid,
        CONSTRAINT uq_empleados_usuario UNIQUE (usuario_id),
        CONSTRAINT fk_empleados_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios (id) ON DELETE RESTRICT,
        CONSTRAINT fk_empleados_puesto FOREIGN KEY (puesto_id) REFERENCES puestos (id) ON DELETE RESTRICT,
        CONSTRAINT fk_empleados_creado_por FOREIGN KEY (creado_por) REFERENCES usuarios (id) ON DELETE RESTRICT,
        CONSTRAINT fk_empleados_actualizado_por FOREIGN KEY (actualizado_por) REFERENCES usuarios (id) ON DELETE RESTRICT
      )
    `);
    await queryRunner.query(`CREATE INDEX ix_empleados_puesto ON empleados (puesto_id)`);
    await queryRunner.query(`
      CREATE TABLE administradores_sucursales (
        id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
        usuario_id  uuid        NOT NULL,
        sucursal_id uuid        NOT NULL,
        creado_por  uuid        NOT NULL,
        creado_en   timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_administradores_sucursales UNIQUE (usuario_id, sucursal_id),
        CONSTRAINT fk_administradores_sucursales_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios (id) ON DELETE CASCADE,
        CONSTRAINT fk_administradores_sucursales_sucursal FOREIGN KEY (sucursal_id) REFERENCES sucursales (id) ON DELETE RESTRICT,
        CONSTRAINT fk_administradores_sucursales_creado_por FOREIGN KEY (creado_por) REFERENCES usuarios (id) ON DELETE RESTRICT
      )
    `);
    await queryRunner.query(`CREATE INDEX ix_administradores_sucursales_sucursal ON administradores_sucursales (sucursal_id)`);
  }

  private async devolverDestinos(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE cursos_destinos
        DROP CONSTRAINT uq_cursos_destinos,
        DROP CONSTRAINT ck_cursos_destinos_tipo,
        DROP CONSTRAINT ck_cursos_destinos_departamento_o_puesto,
        DROP CONSTRAINT ck_cursos_destinos_empleado_sin_filtro,
        DROP COLUMN sab_empresa_id,
        DROP COLUMN sab_marca_id,
        DROP COLUMN sab_sucursal_id,
        DROP COLUMN sab_departamento_id,
        DROP COLUMN sab_puesto_id,
        ADD COLUMN empresa_id uuid,
        ADD COLUMN marca_id uuid,
        ADD COLUMN sucursal_id uuid,
        ADD COLUMN area_id uuid,
        ADD COLUMN puesto_id uuid,
        ADD CONSTRAINT fk_cursos_destinos_empresa FOREIGN KEY (empresa_id) REFERENCES empresas (id) ON DELETE RESTRICT,
        ADD CONSTRAINT fk_cursos_destinos_marca FOREIGN KEY (marca_id) REFERENCES marcas (id) ON DELETE RESTRICT,
        ADD CONSTRAINT fk_cursos_destinos_sucursal FOREIGN KEY (sucursal_id) REFERENCES sucursales (id) ON DELETE RESTRICT,
        ADD CONSTRAINT fk_cursos_destinos_area FOREIGN KEY (area_id) REFERENCES areas (id) ON DELETE RESTRICT,
        ADD CONSTRAINT fk_cursos_destinos_puesto FOREIGN KEY (puesto_id) REFERENCES puestos (id) ON DELETE RESTRICT
    `);
    await queryRunner.query(`
      ALTER TABLE cursos_destinos
        ADD CONSTRAINT ck_cursos_destinos_tipo CHECK (
          (tipo = 'TODOS' AND empresa_id IS NULL AND marca_id IS NULL AND sucursal_id IS NULL AND empleado_id IS NULL)
          OR (tipo = 'EMPRESA' AND empresa_id IS NOT NULL AND marca_id IS NULL AND sucursal_id IS NULL AND empleado_id IS NULL)
          OR (tipo = 'MARCA' AND empresa_id IS NULL AND marca_id IS NOT NULL AND sucursal_id IS NULL AND empleado_id IS NULL)
          OR (tipo = 'SUCURSAL' AND empresa_id IS NULL AND marca_id IS NULL AND sucursal_id IS NOT NULL AND empleado_id IS NULL)
          OR (tipo = 'EMPLEADO' AND empresa_id IS NULL AND marca_id IS NULL AND sucursal_id IS NULL AND empleado_id IS NOT NULL)
        ),
        ADD CONSTRAINT ck_cursos_destinos_area_o_puesto CHECK (area_id IS NULL OR puesto_id IS NULL),
        ADD CONSTRAINT ck_cursos_destinos_empleado_sin_filtro CHECK (tipo <> 'EMPLEADO' OR (area_id IS NULL AND puesto_id IS NULL)),
        ADD CONSTRAINT uq_cursos_destinos UNIQUE NULLS NOT DISTINCT
          (curso_id, tipo, empresa_id, marca_id, sucursal_id, empleado_id, area_id, puesto_id)
    `);
    for (const columna of ['marca', 'sucursal', 'area', 'puesto']) {
      await queryRunner.query(`CREATE INDEX ix_cursos_destinos_${columna} ON cursos_destinos (${columna}_id)`);
    }
  }

  private async crearVista(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE VIEW v_cursos_asignados AS
      SELECT x.empresa_id, x.marca_id, x.sucursal_id, x.empleado_id, x.curso_id, a.asignado_en,
             coalesce(x.fecha_limite_curso, a.fecha_limite) AS fecha_limite
      FROM (
        SELECT s.empresa_id, s.marca_id, s.id AS sucursal_id, e.id AS empleado_id, c.id AS curso_id, c.fecha_limite AS fecha_limite_curso
        FROM empleados e
        JOIN usuarios u ON u.id = e.usuario_id AND u.activo
        JOIN sucursales s ON s.id = u.sucursal_id AND s.activo
        JOIN empresas m ON m.id = s.empresa_id AND m.activo
        JOIN puestos p ON p.id = e.puesto_id
        JOIN cursos_destinos d ON (
            d.tipo = 'TODOS'
            OR (d.tipo = 'EMPRESA' AND d.empresa_id = s.empresa_id)
            OR (d.tipo = 'MARCA' AND d.marca_id = s.marca_id)
            OR (d.tipo = 'SUCURSAL' AND d.sucursal_id = s.id)
            OR (d.tipo = 'EMPLEADO' AND d.empleado_id = e.id)
          )
          AND (d.area_id IS NULL OR d.area_id = p.area_id)
          AND (d.puesto_id IS NULL OR d.puesto_id = p.id)
        JOIN cursos c ON c.id = d.curso_id AND c.estado = 'PUBLICADO'
        GROUP BY s.empresa_id, s.marca_id, s.id, e.id, c.id
      ) x
      LEFT JOIN cursos_asignaciones a ON a.empleado_id = x.empleado_id AND a.curso_id = x.curso_id
    `);
  }
}
