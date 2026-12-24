#!/bin/bash
set -e

# tb_user va por columnas: solo las que usa la plataforma. passUsuario es para comprobar la contraseña
MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -uroot <<SQL
CREATE USER '${SAB_DB_USER}'@'%' IDENTIFIED BY '${SAB_DB_PASSWORD}';
GRANT SELECT ON sab.tbl_empresas TO '${SAB_DB_USER}'@'%';
GRANT SELECT ON sab.tbl_marca TO '${SAB_DB_USER}'@'%';
GRANT SELECT ON sab.cat_sucursal TO '${SAB_DB_USER}'@'%';
GRANT SELECT ON sab.cat_departamentos TO '${SAB_DB_USER}'@'%';
GRANT SELECT ON sab.cat_subdepartamentos TO '${SAB_DB_USER}'@'%';
GRANT SELECT ON sab.tbl_departamento_subdepartamento TO '${SAB_DB_USER}'@'%';
GRANT SELECT ON sab.cat_puesto TO '${SAB_DB_USER}'@'%';
GRANT SELECT ON sab.tb_rol TO '${SAB_DB_USER}'@'%';
GRANT SELECT ON sab.tbl_usuario_puesto TO '${SAB_DB_USER}'@'%';
GRANT SELECT ON sab.cat_aplicaciones TO '${SAB_DB_USER}'@'%';
GRANT SELECT ON sab.cat_roles_aplicaciones TO '${SAB_DB_USER}'@'%';
GRANT SELECT ON sab.tbl_permisos_especiales TO '${SAB_DB_USER}'@'%';
GRANT SELECT ON sab.tbl_permisos_sucursal TO '${SAB_DB_USER}'@'%';
GRANT SELECT (idUsuario, noEmpleado, nombres, apellidoPaterno, apellidoMaterno, fechaIngresoLaboral,
              idUsuarioPuesto, idRol, fechaBaja, fechaBloqueo, estatus, superusuario, passUsuario) ON sab.tb_user TO '${SAB_DB_USER}'@'%';
SQL
