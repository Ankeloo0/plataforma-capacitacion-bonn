#!/bin/bash
set -e

MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -uroot <<SQL
CREATE USER '${SAB_DB_USER}'@'%' IDENTIFIED BY '${SAB_DB_PASSWORD}';
GRANT SELECT, EXECUTE ON sab_capacitacion.* TO '${SAB_DB_USER}'@'%';
SQL
