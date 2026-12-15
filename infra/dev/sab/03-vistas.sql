-- lo que se le pide a la empresa: vistas y funcion en una base aparte, sus tablas no se tocan
CREATE DATABASE sab_capacitacion CHARACTER SET utf8mb4;

CREATE VIEW sab_capacitacion.tbl_empresas AS
  SELECT idEmpresa, nombre, alias, rfc, estatus FROM sab.tbl_empresas;

CREATE VIEW sab_capacitacion.tbl_marca AS
  SELECT idMarca, nombreMarca, estatus FROM sab.tbl_marca;

CREATE VIEW sab_capacitacion.cat_sucursal AS
  SELECT ID_sucSIIB, Sucursal, idEmpresa, idMarca, Direccion, estatus FROM sab.cat_sucursal;

CREATE VIEW sab_capacitacion.cat_departamentos AS
  SELECT idDepartamentos, departamento, descripcion, estatus FROM sab.cat_departamentos;

CREATE VIEW sab_capacitacion.cat_subdepartamentos AS
  SELECT idSubdepartamentos, subdepartamento, clave, estatus FROM sab.cat_subdepartamentos;

CREATE VIEW sab_capacitacion.tbl_departamento_subdepartamento AS
  SELECT id, idDepartamento, idSubDepartamento, estatus FROM sab.tbl_departamento_subdepartamento;

CREATE VIEW sab_capacitacion.cat_puesto AS
  SELECT idPuesto, puesto, idSubdepartamento, estatus FROM sab.cat_puesto;

CREATE VIEW sab_capacitacion.tb_rol AS
  SELECT idRol, rol, descripcion, estatus FROM sab.tb_rol;

CREATE VIEW sab_capacitacion.tbl_usuario_puesto AS
  SELECT idUsuarioPuesto, idPuesto, idSucursal, fechaInicio, fechaFin, estatus FROM sab.tbl_usuario_puesto;

CREATE VIEW sab_capacitacion.tb_user AS
  SELECT idUsuario, noEmpleado, nombres, apellidoPaterno, apellidoMaterno, fechaIngresoLaboral,
         idUsuarioPuesto, idRol, fechaBaja, estatus
  FROM sab.tb_user;

DELIMITER $$
-- un numero repetido en la misma empresa no entra: no se sabe de quien es
CREATE FUNCTION sab_capacitacion.fn_validar_acceso(
  p_empresa INT, p_noEmpleado INT, p_password VARCHAR(255)
) RETURNS TINYINT
READS SQL DATA
SQL SECURITY DEFINER
BEGIN
  DECLARE v_personas INT;
  DECLARE v_hash CHAR(32);

  SELECT COUNT(*), MAX(u.passUsuario) INTO v_personas, v_hash
  FROM sab.tb_user u
  JOIN sab.tbl_usuario_puesto up ON up.idUsuarioPuesto = u.idUsuarioPuesto
  JOIN sab.cat_sucursal s ON s.ID_sucSIIB = up.idSucursal
  WHERE s.idEmpresa = p_empresa
    AND u.noEmpleado = p_noEmpleado
    AND u.estatus = 'A'
    AND up.estatus = 'A'
    AND up.fechaFin IS NULL
    AND s.estatus = 'A';

  RETURN COALESCE(v_personas = 1 AND v_hash = MD5(p_password), 0);
END$$
DELIMITER ;
