#!/bin/bash
set -e

# la opcion de la funcion en una base aparte (docs/INSTALACION.md, seccion 2.3), para probarla en desarrollo.
# responde 1 solo si hay una persona vigente con ese numero en esa empresa y la contraseña coincide
MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -uroot <<SQL
CREATE DATABASE IF NOT EXISTS capacitacion_acceso;
DROP FUNCTION IF EXISTS capacitacion_acceso.validar_password;
DELIMITER //
CREATE FUNCTION capacitacion_acceso.validar_password(p_empresa INT, p_empleado INT, p_password VARCHAR(255))
RETURNS TINYINT
READS SQL DATA
SQL SECURITY DEFINER
BEGIN
  DECLARE v_personas INT;
  DECLARE v_coinciden INT;
  SELECT COUNT(*), COALESCE(SUM(u.passUsuario = MD5(p_password)), 0) INTO v_personas, v_coinciden
  FROM sab.tb_user u
  JOIN sab.tbl_usuario_puesto up ON up.idUsuarioPuesto = u.idUsuarioPuesto
  JOIN sab.cat_sucursal s ON s.ID_sucSIIB = up.idSucursal
  JOIN sab.tbl_empresas e ON e.idEmpresa = s.idEmpresa
  WHERE s.idEmpresa = p_empresa AND u.noEmpleado = p_empleado AND u.noEmpleado > 0
    AND u.estatus = 'A' AND up.estatus = 'A' AND up.fechaFin IS NULL AND s.estatus IN ('A', 'P') AND e.estatus = 'A';
  RETURN v_personas = 1 AND v_coinciden = 1;
END//
DELIMITER ;
GRANT EXECUTE ON FUNCTION capacitacion_acceso.validar_password TO '${SAB_DB_USER}'@'%';
SQL
