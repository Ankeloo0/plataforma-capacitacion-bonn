-- lo unico que se agrega a SAB: valida la contraseña sin entregar el hash
DELIMITER $$
-- un numero repetido en la misma empresa no entra: no se sabe de quien es
CREATE FUNCTION fn_validar_acceso(
  p_empresa INT, p_noEmpleado INT, p_password VARCHAR(255)
) RETURNS TINYINT
READS SQL DATA
SQL SECURITY DEFINER
BEGIN
  DECLARE v_personas INT;
  DECLARE v_hash CHAR(32);

  SELECT COUNT(*), MAX(u.passUsuario) INTO v_personas, v_hash
  FROM tb_user u
  JOIN tbl_usuario_puesto up ON up.idUsuarioPuesto = u.idUsuarioPuesto
  JOIN cat_sucursal s ON s.ID_sucSIIB = up.idSucursal
  JOIN tbl_empresas e ON e.idEmpresa = s.idEmpresa
  WHERE s.idEmpresa = p_empresa
    AND u.noEmpleado = p_noEmpleado
    AND u.estatus = 'A'
    AND up.estatus = 'A'
    AND up.fechaFin IS NULL
    AND s.estatus = 'A'
    AND e.estatus = 'A';

  RETURN COALESCE(v_personas = 1 AND v_hash = MD5(p_password), 0);
END$$
DELIMITER ;
