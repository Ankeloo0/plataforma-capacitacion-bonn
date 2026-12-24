SET FOREIGN_KEY_CHECKS = 0;
SET NAMES utf8mb4;

DROP TABLE IF EXISTS tbl_empresas;
CREATE TABLE tbl_empresas (
  idEmpresa  INT          NOT NULL AUTO_INCREMENT COMMENT 'ID de SAB. Guardalo como id_externo',
  nombre     VARCHAR(255) NOT NULL COMMENT 'Razon social. Llave natural (unica)',
  alias      VARCHAR(50)  NULL     COMMENT 'Nombre corto, opcional',
  rfc        VARCHAR(14)  NULL     COMMENT 'Opcional. Puedes omitirlo si no lo necesitas',
  estatus    CHAR(1)      NOT NULL DEFAULT 'A' COMMENT 'A=activa, I=inactiva',
  PRIMARY KEY (idEmpresa),
  UNIQUE KEY uq_empresa_nombre (nombre)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COMMENT='Empresas del grupo. Equivale a empresas de capacitacion';

DROP TABLE IF EXISTS tbl_marca;
CREATE TABLE tbl_marca (
  idMarca     INT          NOT NULL AUTO_INCREMENT COMMENT 'ID de SAB',
  nombreMarca VARCHAR(255) NOT NULL COMMENT 'Llave natural (unica)',
  estatus     CHAR(1)      NOT NULL DEFAULT 'A' COMMENT 'A/I',
  PRIMARY KEY (idMarca),
  UNIQUE KEY uq_marca_nombre (nombreMarca)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COMMENT='Marcas. Equivale a marcas de capacitacion';

DROP TABLE IF EXISTS cat_sucursal;
CREATE TABLE cat_sucursal (
  ID_sucSIIB INT          NOT NULL AUTO_INCREMENT COMMENT 'ID de SAB',
  Sucursal   VARCHAR(30)  NOT NULL COMMENT 'Nombre; unico dentro de su empresa',
  idEmpresa  INT          NOT NULL COMMENT 'Empresa duena -> tbl_empresas',
  idMarca    INT          NOT NULL COMMENT 'Marca que vende -> tbl_marca',
  Direccion  VARCHAR(255) NULL,
  estatus    CHAR(1)      NOT NULL DEFAULT 'A' COMMENT 'A/I. Si es I, sus empleados no deberian entrar',
  PRIMARY KEY (ID_sucSIIB),
  UNIQUE KEY uq_sucursal_empresa (idEmpresa, Sucursal),
  KEY ix_sucursal_marca (idMarca),
  CONSTRAINT fk_sucursal_empresa FOREIGN KEY (idEmpresa) REFERENCES tbl_empresas (idEmpresa),
  CONSTRAINT fk_sucursal_marca   FOREIGN KEY (idMarca)   REFERENCES tbl_marca (idMarca)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COMMENT='Sucursales. Equivale a sucursales de capacitacion';

DROP TABLE IF EXISTS cat_departamentos;
CREATE TABLE cat_departamentos (
  idDepartamentos INT          NOT NULL AUTO_INCREMENT COMMENT 'ID de SAB',
  departamento    VARCHAR(200) NOT NULL COMMENT 'Llave natural (unica)',
  descripcion     VARCHAR(150) NULL,
  estatus         CHAR(1)      NOT NULL DEFAULT 'A' COMMENT 'A/I',
  PRIMARY KEY (idDepartamentos),
  UNIQUE KEY uq_departamento_nombre (departamento)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COMMENT='Departamentos. Equivale a areas de capacitacion';

DROP TABLE IF EXISTS cat_subdepartamentos;
CREATE TABLE cat_subdepartamentos (
  idSubdepartamentos INT          NOT NULL AUTO_INCREMENT COMMENT 'ID de SAB',
  subdepartamento    VARCHAR(150) NOT NULL,
  clave              VARCHAR(5)   NULL,
  estatus            CHAR(1)      NOT NULL DEFAULT 'A' COMMENT 'A/I',
  PRIMARY KEY (idSubdepartamentos)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COMMENT='Subdepartamentos (nivel intermedio de SAB)';

DROP TABLE IF EXISTS tbl_departamento_subdepartamento;
CREATE TABLE tbl_departamento_subdepartamento (
  id                INT     NOT NULL AUTO_INCREMENT,
  idDepartamento    INT     NULL COMMENT '-> cat_departamentos',
  idSubDepartamento INT     NULL COMMENT '-> cat_subdepartamentos',
  estatus           CHAR(1) NOT NULL DEFAULT 'A' COMMENT 'A/I',
  PRIMARY KEY (id),
  KEY ix_ds_depto (idDepartamento),
  KEY ix_ds_subdepto (idSubDepartamento),
  CONSTRAINT fk_ds_depto    FOREIGN KEY (idDepartamento)    REFERENCES cat_departamentos (idDepartamentos),
  CONSTRAINT fk_ds_subdepto FOREIGN KEY (idSubDepartamento) REFERENCES cat_subdepartamentos (idSubdepartamentos)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COMMENT='Relacion departamento-subdepartamento';

DROP TABLE IF EXISTS cat_puesto;
CREATE TABLE cat_puesto (
  idPuesto          INT          NOT NULL AUTO_INCREMENT COMMENT 'ID de SAB',
  puesto            VARCHAR(150) NOT NULL,
  idSubdepartamento INT          NULL COMMENT '-> cat_subdepartamentos (de aqui se obtiene el area)',
  estatus           CHAR(1)      NOT NULL DEFAULT 'A' COMMENT 'A/I',
  PRIMARY KEY (idPuesto),
  KEY ix_puesto_subdepto (idSubdepartamento),
  CONSTRAINT fk_puesto_subdepto FOREIGN KEY (idSubdepartamento) REFERENCES cat_subdepartamentos (idSubdepartamentos)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COMMENT='Puestos. Equivale a puestos de capacitacion';

DROP TABLE IF EXISTS tb_rol;
CREATE TABLE tb_rol (
  idRol       INT          NOT NULL AUTO_INCREMENT,
  rol         VARCHAR(150) NOT NULL,
  descripcion VARCHAR(240) NULL,
  estatus     CHAR(1)      NOT NULL DEFAULT 'A' COMMENT 'A/I',
  PRIMARY KEY (idRol)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COMMENT='Roles de SAB (informativa)';

DROP TABLE IF EXISTS tbl_usuario_puesto;
CREATE TABLE tbl_usuario_puesto (
  idUsuarioPuesto INT      NOT NULL AUTO_INCREMENT,
  idPuesto        INT      NULL     COMMENT '-> cat_puesto',
  idSucursal      INT      NOT NULL COMMENT '-> cat_sucursal',
  idDepartamentoNomina INT NULL COMMENT 'Area del empleado',
  fechaInicio     DATETIME NULL,
  fechaFin        DATETIME NULL     COMMENT 'Vacia = asignacion vigente',
  estatus         CHAR(1)  NOT NULL DEFAULT 'A' COMMENT 'A/I',
  PRIMARY KEY (idUsuarioPuesto),
  KEY ix_up_puesto (idPuesto),
  KEY ix_up_sucursal (idSucursal),
  CONSTRAINT fk_up_puesto   FOREIGN KEY (idPuesto)   REFERENCES cat_puesto (idPuesto),
  CONSTRAINT fk_up_sucursal FOREIGN KEY (idSucursal) REFERENCES cat_sucursal (ID_sucSIIB),
  CONSTRAINT fk_up_departamento FOREIGN KEY (idDepartamentoNomina) REFERENCES cat_departamentos (idDepartamentos)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COMMENT='Puesto, sucursal y area vigentes del empleado';

DROP TABLE IF EXISTS tb_user;
CREATE TABLE tb_user (
  idUsuario           INT          NOT NULL AUTO_INCREMENT COMMENT 'ID de SAB. Guardalo como id_externo',
  noEmpleado          INT          NOT NULL COMMENT 'Numero de empleado (unico por empresa; confirmar)',
  nombres             VARCHAR(255) NOT NULL,
  apellidoPaterno     VARCHAR(45)  NOT NULL,
  apellidoMaterno     VARCHAR(45)  NULL,
  fechaIngresoLaboral DATE         NULL COMMENT 'Equivale a fecha_ingreso; en SAB puede venir vacia',
  idUsuarioPuesto     INT          NULL COMMENT '-> tbl_usuario_puesto (puesto y sucursal)',
  idRol               INT          NULL COMMENT '-> tb_rol (informativo)',
  fechaBaja           DATE         NULL,
  fechaBloqueo        DATE         NULL COMMENT 'Desde ese dia ya no entra; vacia = no bloqueado',
  estatus             CHAR(1)      NOT NULL DEFAULT 'A' COMMENT 'A=activo, I=baja',
  superusuario        TINYINT      NOT NULL DEFAULT 0 COMMENT '1 = superusuario en SAB y en la plataforma',
  PRIMARY KEY (idUsuario),
  KEY ix_user_noempleado (noEmpleado),
  KEY ix_user_puesto (idUsuarioPuesto),
  CONSTRAINT fk_user_puesto FOREIGN KEY (idUsuarioPuesto) REFERENCES tbl_usuario_puesto (idUsuarioPuesto),
  CONSTRAINT fk_user_rol    FOREIGN KEY (idRol)           REFERENCES tb_rol (idRol)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COMMENT='Empleados (version reducida, sin datos sensibles)';

DROP TABLE IF EXISTS cat_aplicaciones;
CREATE TABLE cat_aplicaciones (
  idAplicacion            INT         NOT NULL AUTO_INCREMENT,
  aplicacion              VARCHAR(45) NOT NULL,
  nombreMostrarAplicacion VARCHAR(45) NOT NULL,
  estatus                 CHAR(1)     NOT NULL DEFAULT 'A' COMMENT 'A/I',
  appServer               INT         NOT NULL DEFAULT 0,
  PRIMARY KEY (idAplicacion)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COMMENT='Aplicaciones de SAB';

DROP TABLE IF EXISTS cat_roles_aplicaciones;
CREATE TABLE cat_roles_aplicaciones (
  idRol        INT          NOT NULL AUTO_INCREMENT COMMENT 'No es el idRol de tb_rol',
  idAplicacion INT          NOT NULL,
  rol          VARCHAR(45)  NOT NULL,
  descripcion  VARCHAR(200) NULL,
  estatus      CHAR(1)      NOT NULL DEFAULT 'A' COMMENT 'A/I',
  PRIMARY KEY (idRol),
  FOREIGN KEY (idAplicacion) REFERENCES cat_aplicaciones (idAplicacion)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COMMENT='Roles de cada aplicacion';

DROP TABLE IF EXISTS tbl_permisos_especiales;
CREATE TABLE tbl_permisos_especiales (
  idPermiso    INT     NOT NULL AUTO_INCREMENT,
  idUsuario    INT     NOT NULL COMMENT '-> tb_user',
  idAplicacion INT     NOT NULL,
  idRol        INT     NULL COMMENT '-> cat_roles_aplicaciones',
  estatus      CHAR(1) NOT NULL DEFAULT 'A' COMMENT 'A/I',
  PRIMARY KEY (idPermiso),
  UNIQUE KEY (idUsuario, idAplicacion, idRol),
  FOREIGN KEY (idAplicacion) REFERENCES cat_aplicaciones (idAplicacion),
  FOREIGN KEY (idRol) REFERENCES cat_roles_aplicaciones (idRol)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COMMENT='Rol de cada persona en cada aplicacion';

DROP TABLE IF EXISTS tbl_permisos_sucursal;
CREATE TABLE tbl_permisos_sucursal (
  idPermisosSucursal INT     NOT NULL AUTO_INCREMENT,
  idUsuario          INT     NOT NULL COMMENT '-> tb_user',
  ID_sucSIIB         INT     NOT NULL COMMENT '-> cat_sucursal',
  idAplicacion       INT     NOT NULL,
  estatus            CHAR(1) NOT NULL DEFAULT 'A' COMMENT 'A/I',
  PRIMARY KEY (idPermisosSucursal),
  UNIQUE KEY (idUsuario, ID_sucSIIB, idAplicacion),
  FOREIGN KEY (idAplicacion) REFERENCES cat_aplicaciones (idAplicacion)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COMMENT='Sucursales autorizadas por persona y aplicacion';

SET FOREIGN_KEY_CHECKS = 1;

-- existe en el tb_user real, con hash md5; su nombre se configura con SAB_COLUMNA_PASSWORD
ALTER TABLE tb_user ADD COLUMN passUsuario CHAR(32) NULL;
