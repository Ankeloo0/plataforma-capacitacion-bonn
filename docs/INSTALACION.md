# Instalación en el servidor de la empresa

Esta guía explica cómo instalar la plataforma en producción, conectarla con SAB, respaldarla y actualizarla. Los comandos van desde la raíz del proyecto.

## Pasos de integración

En orden. Los que dicen **DBA** los hace quien administra el MySQL de SAB; los demás, quien instala la plataforma.

**Antes de empezar**

- [ ] Elegir con el responsable de sistemas cómo se comprobarán las contraseñas (sección 2.3):
  - **Opción 1, directa:** el usuario de lectura puede leer la columna del hash. No requiere nada más.
  - **Opción 2, función dentro de la base de SAB (recomendada):** el usuario ya no puede leer ningún hash.
- [ ] Tener un servidor que llegue por red al MySQL de SAB: Linux con Docker y Docker Compose (sección 1), o Linux o Windows sin Docker (sección 13).
- [ ] Saber la IP de ese servidor y la dirección con HTTPS donde se publicará.

**En SAB**

- [ ] **DBA:** crear el usuario de solo lectura, limitado a la IP del servidor (sección 2.1). Con la opción 2, sin `passUsuario`.
- [ ] **DBA:** solo con la opción 2, crear la función y darle permiso de ejecutarla al usuario (sección 2.3).
- [ ] Registrar la aplicación `PlataformaCapacitacion` con sus roles `ADMINISTRADOR` e `INSTRUCTOR` (sección 2.2).
- [ ] Dar el rol y las sucursales a cada administrador e instructor (sección 2.2). Sin sucursales no ven a nadie.
- [ ] Revisar quién tiene `tb_user.superusuario = 1`: esas personas serán superusuarios de la plataforma (sección 2.2).

**En el servidor**

- [ ] Clonar el repositorio y crear `infra/prod/.env` con permisos `600` (sección 3).
- [ ] Llenar las variables. Con la opción 2, poner `SAB_FUNCION_PASSWORD`.
- [ ] Levantar los contenedores (sección 4).
- [ ] Entrar como superusuario y revisar `GET /api/v1/health/sab` (sección 5).
- [ ] Poner HTTPS delante y activar `COOKIE_SECURE=true` (sección 6).

**En la plataforma**

- [ ] Configurar cada empresa: logotipo, firma, firmante y prefijo del folio (sección 4).
- [ ] Opcional: configurar el asistente. Con Groq u OpenAI se envían datos a ese proveedor; con Ollama no.
- [ ] Probar el inicio de sesión de un empleado, un instructor y un administrador.

**Después**

- [ ] Programar los respaldos de la base, de los archivos y del `.env` (sección 8).

## 1. Qué se necesita

- Un servidor Linux con Docker y Docker Compose. Sin Docker también se puede, en Linux o Windows: ver la sección 13.
- Que ese servidor llegue por red al MySQL de SAB, normalmente al puerto 3306.
- Un usuario de SAB de solo lectura para la plataforma (sección 2).
- Un dominio o dirección con HTTPS, recomendado (sección 6).

Se levantan tres contenedores:

| Contenedor | Qué hace |
|---|---|
| `bonn-prod-db` | PostgreSQL 17 con los datos de la plataforma: cursos, avance, evaluaciones y certificados. |
| `bonn-prod-api` | La API. Aplica las migraciones pendientes cada vez que arranca. |
| `bonn-prod-nginx` | Sirve la aplicación, pasa `/api` a la API y entrega los archivos de los cursos. Es el único que publica un puerto (8200 por omisión). |

Los datos viven en dos volúmenes: `bonn-prod_pgdata` (la base) y `bonn-prod_storage` (videos, PDF e imágenes que se suben).

## 2. Preparar SAB

La plataforma no escribe nada en SAB: solo consulta. Lo único que se agrega en SAB es un usuario de lectura, el registro de la aplicación con sus dos roles y, si se elige la opción 2 de la sección 2.3, una función que compara contraseñas.

### 2.1 Usuario de solo lectura

Cambiar el nombre y la contraseña según las reglas de la empresa. En lugar de `IP-del-servidor` va la dirección del servidor donde se instala la plataforma, para que el usuario no pueda conectarse desde otro lado. De `tb_user` solo se dan las columnas que se usan.

`passUsuario` aparece al final porque así funciona la forma más directa de comprobar contraseñas. Antes de crear el usuario conviene leer la sección 2.3, que explica qué permite ese permiso y dos formas de no darlo.

```sql
CREATE USER 'capacitacion_lectura'@'IP-del-servidor' IDENTIFIED BY 'una-contraseña-segura';
GRANT SELECT ON sab.tbl_empresas TO 'capacitacion_lectura'@'IP-del-servidor';
GRANT SELECT ON sab.tbl_marca TO 'capacitacion_lectura'@'IP-del-servidor';
GRANT SELECT ON sab.cat_sucursal TO 'capacitacion_lectura'@'IP-del-servidor';
GRANT SELECT ON sab.cat_departamentos TO 'capacitacion_lectura'@'IP-del-servidor';
GRANT SELECT ON sab.cat_puesto TO 'capacitacion_lectura'@'IP-del-servidor';
GRANT SELECT ON sab.tbl_usuario_puesto TO 'capacitacion_lectura'@'IP-del-servidor';
GRANT SELECT ON sab.cat_aplicaciones TO 'capacitacion_lectura'@'IP-del-servidor';
GRANT SELECT ON sab.cat_roles_aplicaciones TO 'capacitacion_lectura'@'IP-del-servidor';
GRANT SELECT ON sab.tbl_permisos_especiales TO 'capacitacion_lectura'@'IP-del-servidor';
GRANT SELECT ON sab.tbl_permisos_sucursal TO 'capacitacion_lectura'@'IP-del-servidor';
GRANT SELECT (idUsuario, noEmpleado, nombres, apellidoPaterno, apellidoMaterno, fechaIngresoLaboral,
              idUsuarioPuesto, estatus, fechaBloqueo, superusuario, passUsuario) ON sab.tb_user TO 'capacitacion_lectura'@'IP-del-servidor';
```

Si la base no se llama `sab` o la columna de la contraseña tiene otro nombre, se cambia aquí y en el `.env` (sección 3).

### 2.2 Aplicación y roles

1. En `cat_aplicaciones`, registrar la aplicación con `aplicacion = 'PlataformaCapacitacion'` y `estatus = 'A'`. No usar `Capacitacion`: ya existe en SAB con otro uso, y MySQL no distingue mayúsculas. Si se usa otro nombre, ponerlo en `SAB_APLICACION`.
2. En `cat_roles_aplicaciones`, crear para esa aplicación los roles `ADMINISTRADOR` e `INSTRUCTOR`, activos. Estos dos nombres sí deben ser exactos; un rol con otro nombre no da acceso.
3. A cada administrador o instructor se le da su rol en `tbl_permisos_especiales` y sus sucursales en `tbl_permisos_sucursal`, desde la pantalla de aplicaciones de SAB.

Cómo lo lee la plataforma:

- Quien tiene `tb_user.superusuario = 1` es superusuario de la plataforma: ve y administra todo, sin rol ni sucursales. Puede haber varios. Si además tiene rol de administrador o instructor, cuenta como superusuario.
- Quien no tiene rol entra como empleado, a tomar sus cursos.
- Todos toman los cursos que les llegan, también los superusuarios.
- Un administrador o instructor **sin sucursales marcadas no ve ninguna**. Hay que marcarle al menos una.
- Si tiene los dos roles, cuenta como administrador.
- Lo que puede hacer cada uno sale de su rol y no se marca en ningún lado. El cambio de rol en SAB basta:
  - **Administrador:** todo, dentro de sus sucursales: ver empleados, desbloquear cuentas, entrar como empleado, crear, publicar y asignar cursos, otorgar intentos, ver certificados y reportes, usar el asistente y configurar las marcas.
  - **Instructor:** cursos y seguimiento, dentro de sus sucursales: ver empleados, crear, publicar y asignar cursos, otorgar intentos, ver certificados y reportes, y usar el asistente. No desbloquea cuentas, no entra como empleado ni configura marcas.
- Una baja en SAB, un rol desactivado o `superusuario` en `0` tiene efecto en la siguiente acción de esa persona, porque se leen en cada petición.

### 2.3 Seguridad de las contraseñas

Cada persona entra con la misma contraseña que usa en SAB. Al iniciar sesión, la contraseña que escribe llega a la API, que la manda a MySQL para compararla con el hash MD5 de `tb_user`. La plataforma no la guarda, no la escribe en los logs y no recibe el hash: MySQL solo responde si coincide o no. Si alguien cambia su contraseña en SAB, la nueva funciona de inmediato, y restablecerla se hace en SAB.

Lo que sí hay que decidir es qué permiso se le da al usuario de lectura. Hay dos opciones y la plataforma funciona igual con cualquiera.

**Opción 1. Comparar contra la columna (la de la sección 2.1).** No requiere nada más. A cambio, el usuario de lectura tiene permiso de leer `passUsuario`: la plataforma no lo hace, pero quien tuviera la contraseña de ese usuario podría consultar los hashes de todas las personas. Por eso la contraseña de este usuario tiene que quedar protegida, igual que la de cualquier cuenta con acceso a SAB.

**Opción 2. Una función dentro de la base de SAB (recomendada).** El DBA crea en la base de SAB una función que hace la comparación por dentro y solo devuelve 1 o 0. El usuario de lectura solo puede ejecutarla, así que ya no necesita permiso sobre `passUsuario` y no puede leer ningún hash. Si un día se quita la plataforma, basta con borrar la función.

En el código la base se llama `sab`; si la de SAB tiene otro nombre, se cambia en todo el bloque.

```sql
DELIMITER //
CREATE FUNCTION sab.validar_password(p_empresa INT, p_empleado INT, p_password VARCHAR(255))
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

GRANT EXECUTE ON FUNCTION sab.validar_password TO 'capacitacion_lectura'@'IP-del-servidor';
```

Después:

1. En el `GRANT` de `tb_user` de la sección 2.1, quitar `passUsuario`. Si el usuario ya existía: `REVOKE SELECT (passUsuario) ON sab.tb_user FROM 'capacitacion_lectura'@'IP-del-servidor';`
2. En el `.env`, poner `SAB_FUNCION_PASSWORD=sab.validar_password` (con el nombre real de la base) y reiniciar la API.

La función la debe crear un usuario que pueda leer esas tablas, porque se ejecuta con sus permisos. Responde 1 solo si hay exactamente una persona vigente con ese número en esa empresa y la contraseña coincide, que es la misma regla de la opción 1. Si la columna de la contraseña tiene otro nombre, se cambia dentro de la función.

Con cualquiera de las dos, también conviene:

- Limitar el usuario a la IP del servidor de la plataforma, como en la sección 2.1.
- Dejar el `.env` con permisos `600` (sección 3), porque guarda la contraseña de ese usuario.
- Servir la plataforma con HTTPS (sección 6), porque la contraseña viaja del navegador a la API al iniciar sesión.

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
| `SAB_APLICACION` | Nombre de la aplicación en `cat_aplicaciones`. Por omisión, `PlataformaCapacitacion`. |
| `SAB_COLUMNA_PASSWORD` | Columna de `tb_user` con el hash. Por omisión, `passUsuario`. Solo se usa en la opción 1 de la sección 2.3. |
| `SAB_FUNCION_PASSWORD` | Vacía por omisión (opción 1). Con la opción 2, el nombre de la función con su base, por ejemplo `sab.validar_password`. |
| `HTTP_PORT` | Puerto que publica nginx. Por omisión, 8200. |
| `COOKIE_SECURE` | `true` en cuanto la plataforma se sirva con HTTPS (sección 6). |

Las demás se pueden dejar como vienen: bloqueo tras 5 intentos fallidos por 15 minutos, 10 intentos de inicio de sesión por minuto por IP, sesión de 8 horas, avisos 7 días antes de vencer un curso y Swagger apagado.

Si falta una variable obligatoria o tiene un formato inválido, la API no arranca y el log dice cuál es.

## 4. Primer arranque

```bash
docker compose -f infra/prod/docker-compose.yml up -d --build
docker compose -f infra/prod/docker-compose.yml ps          # la API tarda unos segundos en quedar "healthy"
curl http://localhost:8200/api/v1/health
```

Las migraciones corren solas al arrancar la API. No hay que crear al superusuario: lo es quien tiene `tb_user.superusuario = 1` en SAB (sección 2.2).

Después un superusuario entra en `http://<servidor>:8200` con su empresa, su número de empleado y su contraseña de SAB. Lo primero que conviene configurar:

1. **Empresas:** logotipo, firma, nombre del firmante y prefijo del folio de los certificados.
2. **Asistente** (opcional): proveedor (Groq, OpenAI u Ollama), modelo y clave. La plataforma funciona sin él.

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
| `tb_user` | `idUsuario`, `noEmpleado`, `nombres`, `apellidoPaterno`, `apellidoMaterno`, `fechaIngresoLaboral`, `idUsuarioPuesto`, `estatus`, `fechaBloqueo`, `superusuario` (`1` = sí) y, solo en la opción 1, la del hash |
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

Una persona cuenta como vigente si ella, su puesto actual (`fechaFin` vacía) y su empresa tienen `estatus = 'A'`, y su sucursal `A` o `P` (las de Seminuevos y Sumafin están en `P`). `tb_user.fechaBloqueo` es la fecha desde la que la persona ya no puede entrar, igual que en SAB: si es hoy o anterior está bloqueada, si es futura entra hasta ese día, y vacía o `0000-00-00` no bloquea. No vence sola: sigue bloqueada hasta que en SAB le quiten la fecha. Bloqueada sigue contando como empleado activo, y si tenía una sesión abierta se le cierra en su siguiente acción. El día se toma con `CURDATE()`, la fecha del servidor MySQL de SAB. Quien tiene la contraseña genérica `1234` tampoco puede entrar hasta cambiarla en SAB. La fecha de ingreso puede venir vacía. Los números de empleado 0 o repetidos dentro de la misma empresa no pueden entrar, porque no se sabe de quién son.

## 12. Problemas comunes

| Qué pasa | Qué revisar |
|---|---|
| La API se reinicia con `Config validation error` | Falta una variable o tiene un formato inválido; el mensaje dice cuál. |
| `password authentication failed` en la API | Se cambió `DB_PASSWORD` después de crear el volumen de la base (sección 3). |
| Nadie puede entrar y aparece "SAB no está disponible" | Red, firewall, usuario o contraseña de SAB. `docker compose -f infra/prod/docker-compose.yml logs api` muestra el motivo. |
| Nadie entra como superusuario | Nadie tiene `tb_user.superusuario = 1`, o al usuario de lectura le falta el permiso sobre esa columna (sección 2.1). La persona además debe estar vigente (sección 11). |
| Un administrador entra pero no ve nada | No tiene sucursales en `tbl_permisos_sucursal`. |
| La sesión se cierra o no se guarda | Con `COOKIE_SECURE=true` la plataforma tiene que abrirse por HTTPS. |
| La API aparece `unhealthy` | `docker compose -f infra/prod/docker-compose.yml logs api` |

## 13. Instalación sin Docker

Es la misma plataforma con las mismas piezas, pero instaladas directo en el servidor. Sirve para Linux y para Windows.

### 13.1 Qué se instala

| Programa | Versión | Para qué |
|---|---|---|
| Node.js | 24 | La API y la compilación del frontend. |
| PostgreSQL | 17 | La base de la plataforma. |
| FFmpeg | cualquiera reciente, con `ffprobe` | Comprimir los videos y medir su duración. Tiene que estar en el `PATH`. |
| nginx | estable | Sirve el frontend, pasa `/api` a la API y entrega los archivos de los cursos. En Windows, la versión para Windows de nginx.org. |

nginx es obligatorio, también en Windows. En producción la API no envía los videos ni los PDF: revisa el permiso y le dice a nginx qué archivo mandar, con la cabecera `X-Accel-Redirect`. IIS no la entiende, así que no sirve como reemplazo.

La zona horaria del servidor no importa: la API usa la de México por omisión (variable `TZ`).

### 13.2 Base de datos

Con `psql` como administrador de PostgreSQL:

```sql
CREATE USER bonn_app WITH PASSWORD 'una-contraseña-larga';
CREATE DATABASE capacitacion_bonn OWNER bonn_app;
```

### 13.3 API

```bash
cd backend
npm ci
npm run build
cp .env.example .env
```

En `backend/.env` se llenan las mismas variables de la sección 3, con estas diferencias:

| Variable | Valor |
|---|---|
| `NODE_ENV` | Agregar `NODE_ENV=production`. Con él, los archivos se entregan por nginx. |
| `PORT` | El puerto local de la API, por ejemplo `3000`. Solo lo usa nginx. |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | Los de la sección 13.2; `DB_HOST=localhost` y `DB_PORT=5432` si PostgreSQL está en el mismo servidor. |
| `STORAGE_LOCAL_PATH` | Carpeta donde se guardan los archivos subidos, con ruta absoluta. Por ejemplo `/var/lib/capacitacion/storage` o `D:\capacitacion\storage`. |

En Linux, `chmod 600 .env`. En Windows, que solo la cuenta del servicio pueda leerlo.

Después, siempre desde la carpeta `backend`, porque ahí busca el `.env` y las fuentes de los certificados:

```bash
npm run migration:run
node dist/main.js
```

`npm run migration:run` lee el mismo `backend/.env`. Para dejar la API como servicio, que arranque con el servidor y se reinicie si falla:

- **Linux, con systemd.** Un archivo `/etc/systemd/system/capacitacion-api.service`:

  ```ini
  [Unit]
  Description=Plataforma de capacitacion (API)
  After=network.target postgresql.service

  [Service]
  WorkingDirectory=/opt/plataforma-capacitacion-bonn/backend
  ExecStartPre=/usr/bin/npm run migration:run
  ExecStart=/usr/bin/node dist/main.js
  Restart=always
  User=capacitacion

  [Install]
  WantedBy=multi-user.target
  ```

  y luego `systemctl enable --now capacitacion-api`.
- **Windows.** Con un administrador de servicios como NSSM o WinSW: programa `node`, argumentos `dist\main.js` y carpeta de inicio `backend`. Las migraciones se corren a mano con `npm run migration:run` antes de arrancarlo, la primera vez y en cada actualización.

`GET http://localhost:3000/api/v1/health` responde si la API está arriba.

### 13.4 Frontend y nginx

```bash
cd frontend
npm ci
npm run build
```

La carpeta `frontend/dist` es la aplicación ya compilada. La configuración de nginx es la de `infra/prod/nginx/default.conf` con tres cambios:

| En el archivo | Cambiar por |
|---|---|
| `root /usr/share/nginx/html;` | La ruta de `frontend/dist`. |
| `proxy_pass http://api:3000;` | `proxy_pass http://127.0.0.1:3000;` (el `PORT` de la API). |
| `alias /storage/;` | La misma carpeta de `STORAGE_LOCAL_PATH`, terminada en `/`. |

En Windows las rutas de nginx se escriben con `/`, por ejemplo `alias D:/capacitacion/storage/;`. La cuenta de nginx necesita permiso de leer esa carpeta; la de la API, de escribir en ella.

`location /_protegido/` tiene que quedar con `internal`: así el navegador no puede pedir los archivos directo, solo nginx cuando la API ya revisó el permiso.

HTTPS se configura en ese mismo nginx (sección 6).

### 13.5 Respaldos y actualizaciones

Se respalda lo mismo que en la sección 8, sin `docker`:

```bash
pg_dump -U bonn_app -d capacitacion_bonn | gzip > bonn_$(date +%Y%m%d_%H%M).sql.gz
tar czf storage_$(date +%Y%m%d_%H%M).tar.gz -C /var/lib/capacitacion/storage .
```

En Windows, `pg_dump -U bonn_app -d capacitacion_bonn -f bonn.sql` y una copia comprimida de la carpeta de `STORAGE_LOCAL_PATH`.

Para actualizar: `git pull`, `npm ci` y `npm run build` en `backend` y en `frontend`, `npm run migration:run` en `backend`, y reiniciar el servicio de la API. nginx no se reinicia, porque `frontend/dist` se reemplaza en su lugar.

