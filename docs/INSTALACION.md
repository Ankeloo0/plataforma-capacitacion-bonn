# Instalación en el servidor de la empresa

Esta guía explica cómo instalar la plataforma en producción, conectarla con SAB, respaldarla y actualizarla. Los comandos van desde la raíz del proyecto.

## 1. Qué se necesita

- Un servidor Linux con Docker y Docker Compose.
- Que ese servidor llegue por red al MySQL de SAB, normalmente al puerto 3306.
- Un usuario de SAB de solo lectura para la plataforma (sección 2).
- Un dominio o dirección con HTTPS, recomendado (sección 6).

Se levantan tres contenedores:

| Contenedor | Qué hace |
|---|---|
| `bonn-prod-db` | PostgreSQL 17 con los datos de la plataforma: cursos, avance, evaluaciones, certificados, permisos. |
| `bonn-prod-api` | La API. Aplica las migraciones pendientes cada vez que arranca. |
| `bonn-prod-nginx` | Sirve la aplicación, pasa `/api` a la API y entrega los archivos de los cursos. Es el único que publica un puerto (8200 por omisión). |

Los datos viven en dos volúmenes: `bonn-prod_pgdata` (la base) y `bonn-prod_storage` (videos, PDF e imágenes que se suben).

## 2. Preparar SAB

La plataforma no escribe nada en SAB: solo consulta. Lo único que se agrega en SAB es un usuario de lectura y el registro de la aplicación con sus dos roles.

### 2.1 Usuario de solo lectura

Cambiar el nombre, la contraseña y el host (`'%'`) según las reglas de la empresa. De `tb_user` solo se dan las columnas que se usan; `passUsuario` sirve para comprobar la contraseña al iniciar sesión.

```sql
CREATE USER 'capacitacion_lectura'@'%' IDENTIFIED BY 'una-contraseña-segura';
GRANT SELECT ON sab.tbl_empresas TO 'capacitacion_lectura'@'%';
GRANT SELECT ON sab.tbl_marca TO 'capacitacion_lectura'@'%';
GRANT SELECT ON sab.cat_sucursal TO 'capacitacion_lectura'@'%';
GRANT SELECT ON sab.cat_departamentos TO 'capacitacion_lectura'@'%';
GRANT SELECT ON sab.cat_puesto TO 'capacitacion_lectura'@'%';
GRANT SELECT ON sab.tbl_usuario_puesto TO 'capacitacion_lectura'@'%';
GRANT SELECT ON sab.cat_aplicaciones TO 'capacitacion_lectura'@'%';
GRANT SELECT ON sab.cat_roles_aplicaciones TO 'capacitacion_lectura'@'%';
GRANT SELECT ON sab.tbl_permisos_especiales TO 'capacitacion_lectura'@'%';
GRANT SELECT ON sab.tbl_permisos_sucursal TO 'capacitacion_lectura'@'%';
GRANT SELECT (idUsuario, noEmpleado, nombres, apellidoPaterno, apellidoMaterno, fechaIngresoLaboral,
              idUsuarioPuesto, estatus, passUsuario) ON sab.tb_user TO 'capacitacion_lectura'@'%';
```

Si la base no se llama `sab` o la columna de la contraseña tiene otro nombre, se cambia aquí y en el `.env` (sección 3).

### 2.2 Aplicación y roles

1. En `cat_aplicaciones`, registrar la aplicación con `aplicacion = 'Capacitacion'` y `estatus = 'A'`. Si se usa otro nombre, ponerlo en `SAB_APLICACION`.
2. En `cat_roles_aplicaciones`, crear para esa aplicación los roles `ADMINISTRADOR` e `INSTRUCTOR`, activos. Estos dos nombres sí deben ser exactos; un rol con otro nombre no da acceso.
3. A cada administrador o instructor se le da su rol en `tbl_permisos_especiales` y sus sucursales en `tbl_permisos_sucursal`, desde la pantalla de aplicaciones de SAB.

Cómo lo lee la plataforma:

- Quien no tiene rol entra como empleado, a tomar sus cursos.
- Un administrador o instructor **sin sucursales marcadas no ve ninguna**. Hay que marcarle al menos una.
- Si tiene los dos roles, cuenta como administrador.
- El rol solo dice qué tipo de usuario es. Lo que puede hacer cada administrador o instructor lo marca el superusuario en la plataforma, en Empleados → la persona → Permisos.
- Una baja en SAB o un rol desactivado tiene efecto en la siguiente acción de esa persona, porque los roles y las sucursales se leen en cada petición.

### 2.3 Contraseñas

La plataforma no guarda contraseñas. Al iniciar sesión compara la que escribe la persona con el hash MD5 de SAB, dentro de la misma consulta, así que el hash nunca sale de SAB. Si alguien cambia su contraseña en SAB, la nueva funciona de inmediato. Restablecer contraseñas se hace en SAB.

## 3. Variables de producción

```bash
cp infra/prod/.env.example infra/prod/.env
chmod 600 infra/prod/.env
```

Valores que hay que generar o llenar:

| Variable | Qué poner |
|---|---|
| `DB_PASSWORD` | `openssl rand -base64 32`. PostgreSQL solo la toma la primera vez que crea su volumen; cambiarla después requiere `ALTER USER` dentro de la base. |
| `JWT_SECRET` | `openssl rand -base64 48`. Firma las sesiones. |
| `ENCRYPTION_KEY` | `openssl rand -base64 32`. Cifra la clave del asistente. **Guardarla aparte de los respaldos**: sin ella la clave guardada ya no se puede leer y hay que capturarla de nuevo. |
| `SAB_DB_HOST`, `SAB_DB_PORT`, `SAB_DB_NAME` | Servidor, puerto y base de SAB. |
| `SAB_DB_USER`, `SAB_DB_PASSWORD` | El usuario de la sección 2.1. |
| `SAB_DB_SSL` | `true` por omisión: la conexión va cifrada. Ver la sección 7. |
| `SAB_APLICACION` | Nombre de la aplicación en `cat_aplicaciones`. Por omisión, `Capacitacion`. |
| `SAB_COLUMNA_PASSWORD` | Columna de `tb_user` con el hash. Por omisión, `passUsuario`. |
| `SUPERUSER_EMPRESA` | Nombre de la empresa del superusuario, como está en `tbl_empresas.nombre`. |
| `SUPERUSER_NUMERO_EMPLEADO` | Su número de empleado en SAB. |
| `HTTP_PORT` | Puerto que publica nginx. Por omisión, 8200. |
| `COOKIE_SECURE` | `true` en cuanto la plataforma se sirva con HTTPS (sección 6). |

Las demás se pueden dejar como vienen: bloqueo tras 5 intentos fallidos por 15 minutos, 10 intentos de inicio de sesión por minuto por IP, sesión de 8 horas, avisos 7 días antes de vencer un curso y Swagger apagado.

Si falta una variable obligatoria o tiene un formato inválido, la API no arranca y el log dice cuál es.

## 4. Primer arranque

```bash
docker compose -f infra/prod/docker-compose.yml up -d --build
docker compose -f infra/prod/docker-compose.yml ps          # la API tarda unos segundos en quedar "healthy"
curl http://localhost:8200/api/v1/health

# crear al superusuario (las migraciones ya corrieron al arrancar la API)
docker compose -f infra/prod/docker-compose.yml exec api npm run seed
```

El seed busca en SAB a la persona de `SUPERUSER_EMPRESA` y `SUPERUSER_NUMERO_EMPLEADO` y la hace superusuario. Solo puede haber uno. Si se vuelve a correr y ya existe, no cambia nada.

Después se entra en `http://<servidor>:8200` con esa empresa, ese número y la contraseña de SAB. Lo primero que conviene configurar:

1. **Empresas:** logotipo, firma, nombre del firmante y prefijo del folio de los certificados.
2. **Permisos** de cada administrador e instructor.
3. **Asistente** (opcional): proveedor (Groq, OpenAI u Ollama), modelo y clave. La plataforma funciona sin él.

## 5. Comprobar la conexión con SAB

Con la sesión del superusuario abierta, `GET /api/v1/health/sab` dice si SAB responde. Si SAB no contesta en 5 segundos, la plataforma responde "SAB no está disponible. Intenta más tarde." y nadie puede entrar, tampoco el superusuario, porque sin SAB no hay manera de comprobar contraseñas ni saber quién está activo.

## 6. HTTPS

El nginx del proyecto escucha en HTTP. Lo normal es poner delante el proxy o balanceador de la empresa con el certificado, apuntando al puerto `HTTP_PORT`. Con HTTPS listo:

1. `COOKIE_SECURE=true` en `infra/prod/.env`, para que la cookie de sesión solo viaje cifrada.
2. `docker compose -f infra/prod/docker-compose.yml up -d` para que la API tome el cambio.

Cada archivo de un curso puede pesar hasta 500 MB, y el nginx del proyecto acepta peticiones de hasta 600 MB. Si el proxy de delante tiene un límite menor, hay que subirlo también ahí.

## 7. Red y cifrado hacia SAB

Con `SAB_DB_SSL=true` la conexión va cifrada, pero no comprueba el certificado del servidor, porque el que genera MySQL es autofirmado. Si SAB y la plataforma están en la misma red interna, normalmente basta. Si van por redes distintas o por internet, conviene un túnel SSH o una VPN entre los dos servidores.

`SAB_DB_SSL=false` solo si el MySQL de SAB no tiene TLS. En ese caso, con un usuario `caching_sha2_password` (el de omisión en MySQL 8), la conexión falla con `PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED`; el usuario tendría que crearse con otro método de autenticación.

## 8. Respaldos

Hay que respaldar tres cosas: la base, los archivos subidos y el `.env` (sobre todo `ENCRYPTION_KEY`).

```bash
mkdir -p infra/backups

# base de datos
docker compose -f infra/prod/docker-compose.yml exec -T db \
  sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB"' | gzip > infra/backups/bonn_$(date +%Y%m%d_%H%M).sql.gz

# archivos subidos
docker run --rm -v bonn-prod_storage:/storage:ro -v "$PWD/infra/backups":/respaldo alpine \
  tar czf /respaldo/storage_$(date +%Y%m%d_%H%M).tar.gz -C /storage .
```

Restaurar, sobre una instalación vacía:

```bash
gunzip -c infra/backups/bonn_AAAAMMDD_HHMM.sql.gz | \
  docker compose -f infra/prod/docker-compose.yml exec -T db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"'

docker run --rm -v bonn-prod_storage:/storage -v "$PWD/infra/backups":/respaldo alpine \
  tar xzf /respaldo/storage_AAAAMMDD_HHMM.tar.gz -C /storage
```

`infra/backups/` no se sube al repositorio. Conviene copiar los respaldos fuera del servidor.

**Cuidado:** `docker compose ... down -v` borra los volúmenes, es decir, la base y los archivos. Nunca correrlo sin un respaldo.

## 9. Actualizar a una versión nueva

```bash
git pull
docker compose -f infra/prod/docker-compose.yml up -d --build
```

Se reconstruye solo lo que cambió y la API aplica las migraciones pendientes al arrancar. Los datos se conservan. Conviene sacar un respaldo antes.

## 10. Tareas automáticas

La API las corre sola, en hora de México:

| Hora | Tarea |
|---|---|
| Cada 5 minutos | Cierra las evaluaciones cuyo tiempo ya terminó. |
| 3:00 | Borra los archivos subidos que ningún curso usa. |
| 3:30 | Revisa a las personas de SAB: asigna sus cursos a quien entró y ajusta los de quien cambió de puesto o sucursal. |
| 7:00 | Avisa a los empleados de los cursos por vencer. |

Si a las 3:30 SAB no devuelve a nadie, las asignaciones se quedan como están, para no quitarle los cursos a todos por una falla.

## 11. Si cambia SAB

La plataforma depende de estas tablas y columnas. Si la empresa cambia alguna, el inicio de sesión o las pantallas fallan hasta ajustar las consultas, que están todas en `backend/src/modules/sab/sab.repository.ts`.

| Tabla | Columnas |
|---|---|
| `tb_user` | `idUsuario`, `noEmpleado`, `nombres`, `apellidoPaterno`, `apellidoMaterno`, `fechaIngresoLaboral`, `idUsuarioPuesto`, `estatus` y la del hash |
| `tbl_usuario_puesto` | `idUsuarioPuesto`, `idSucursal`, `idPuesto`, `idDepartamentoNomina`, `fechaFin`, `estatus` |
| `cat_sucursal` | `ID_sucSIIB`, `Sucursal`, `idEmpresa`, `idMarca`, `estatus` |
| `tbl_empresas` | `idEmpresa`, `nombre`, `estatus` |
| `tbl_marca` | `idMarca`, `nombreMarca` |
| `cat_departamentos` | `idDepartamentos`, `departamento` |
| `cat_puesto` | `idPuesto`, `puesto` |
| `cat_aplicaciones` | `idAplicacion`, `aplicacion`, `estatus` |
| `cat_roles_aplicaciones` | `idRol`, `idAplicacion`, `rol`, `estatus` |
| `tbl_permisos_especiales` | `idUsuario`, `idAplicacion`, `idRol`, `estatus` |
| `tbl_permisos_sucursal` | `idUsuario`, `ID_sucSIIB`, `idAplicacion`, `estatus` |

Una persona cuenta como vigente si ella, su puesto actual (`fechaFin` vacía), su sucursal y su empresa tienen `estatus = 'A'`. Los números de empleado 0 o repetidos dentro de la misma empresa no pueden entrar, porque no se sabe de quién son.

## 12. Problemas comunes

| Qué pasa | Qué revisar |
|---|---|
| La API se reinicia con `Config validation error` | Falta una variable o tiene un formato inválido; el mensaje dice cuál. |
| `password authentication failed` en la API | Se cambió `DB_PASSWORD` después de crear el volumen de la base (sección 3). |
| Nadie puede entrar y aparece "SAB no está disponible" | Red, firewall, usuario o contraseña de SAB. `docker compose -f infra/prod/docker-compose.yml logs api` muestra el motivo. |
| El seed no encuentra al superusuario | `SUPERUSER_EMPRESA` debe ser igual a `tbl_empresas.nombre`, y la persona debe estar vigente (sección 11). |
| Un administrador entra pero no ve nada | No tiene sucursales en `tbl_permisos_sucursal` o el superusuario no le ha marcado permisos. |
| La sesión se cierra o no se guarda | Con `COOKIE_SECURE=true` la plataforma tiene que abrirse por HTTPS. |
| La API aparece `unhealthy` | `docker compose -f infra/prod/docker-compose.yml logs api` |
