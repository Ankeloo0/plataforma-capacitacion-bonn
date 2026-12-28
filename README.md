# Plataforma de capacitación de Grupo Bonn

Plataforma web para capacitar al personal de las agencias del grupo. Los instructores y administradores arman cursos con temas, videos, PDF, imágenes y artículos, los asignan por empresa, marca, sucursal, área, puesto o persona, y cada empleado los toma a su ritmo hasta la fecha límite. Cada tema puede tener su evaluación y el curso una final; al aprobarla se emite un certificado con folio.

Las personas, las empresas, las marcas, las sucursales, las áreas y los puestos no se capturan aquí: se leen en vivo de SAB, el sistema de la empresa. Cada quien entra con su empresa, su número de empleado y la misma contraseña que usa en SAB. La plataforma no guarda contraseñas; cómo se comprueban y qué permisos necesita en SAB está en [docs/INSTALACION.md](docs/INSTALACION.md#23-seguridad-de-las-contraseñas).

## Qué incluye

- Cursos por temas, con materiales de distintos tipos y vista previa antes de publicar.
- Destinos y fechas límite. Cada noche se revisa a quien entró o cambió de puesto o de sucursal en SAB y se ajustan sus cursos.
- Evaluaciones por tema y final, con tiempo límite, intentos y preguntas de respuesta única o múltiple.
- Certificados en PDF y avisos de cursos por vencer.
- Dashboard con indicadores y reportes en PDF y Excel.
- Asistente conversacional que responde sobre los cursos de cada empleado (opcional; lo activa el superusuario). Con Groq u OpenAI, las preguntas y el contenido de los cursos se envían a ese proveedor; con Ollama todo se queda en un servidor propio.
- "Entrar como empleado", para que el superusuario o un administrador vea la plataforma tal como la ve una persona y pueda ayudarle. El instructor no lo tiene, un administrador solo puede usarlo con empleados de sus sucursales, no permite hacer cambios mientras se está dentro y cada entrada queda registrada.
- Roles: superusuario, administrador, instructor y empleado. El rol de administrador o instructor y sus sucursales se asignan en SAB, y lo que puede hacer cada rol ya viene definido en la plataforma.

## Tecnologías

| Parte | Tecnología |
|---|---|
| Backend | NestJS 12, TypeScript, TypeORM |
| Base de datos | PostgreSQL 17 |
| Conexión con SAB | `mysql2`, solo lectura |
| Frontend | React 19, Vite, TypeScript, React Router, Zustand |
| Pruebas | Vitest (unitarias y e2e) y Testing Library |
| Contenedores | Docker Compose, opcional; en producción, nginx sirve el frontend y los archivos |

## Carpetas

```
backend/     API (NestJS): módulos, migraciones y pruebas
frontend/    aplicación web (React)
infra/dev/   Docker de desarrollo y la SAB simulada (MySQL con datos inventados, en infra/dev/sab)
infra/prod/  Docker de producción y configuración de nginx
docs/        guía de instalación en el servidor de la empresa
```

## Correr en desarrollo

Hay dos formas: con Docker, que levanta todo junto, o instalando cada pieza en el equipo. Las dos usan la misma SAB simulada y quedan en las mismas direcciones.

### Con Docker

Los comandos van desde la raíz del proyecto.

```bash
cp infra/dev/.env.example infra/dev/.env
# cambiar DB_PASSWORD y las contraseñas de SAB, y generar los secretos:
openssl rand -base64 48     # JWT_SECRET
openssl rand -base64 32     # ENCRYPTION_KEY

docker compose -f infra/dev/docker-compose.yml up -d --build
docker compose -f infra/dev/docker-compose.yml logs -f api     # esperar "Nest application successfully started"

docker compose -f infra/dev/docker-compose.yml exec api npm run migration:run
docker compose -f infra/dev/docker-compose.yml restart api
```

| Qué | Dirección |
|---|---|
| Aplicación | http://localhost:5200 |
| API | http://localhost:3200/api/v1 |
| Documentación de la API (Swagger) | http://localhost:3200/api/docs |

### Sin Docker

Se necesita:

| Programa | Versión | Para qué |
|---|---|---|
| Node.js | 24 | La API y el frontend. |
| PostgreSQL | 17 | La base de la plataforma. |
| MySQL | 8.4 | La SAB simulada. También sirve una copia de SAB. |
| FFmpeg | cualquiera reciente, con `ffprobe` en el `PATH` | Solo para subir videos. |

1. **Base de la plataforma.** Con `psql` como administrador de PostgreSQL. `CREATEDB` es para que las pruebas e2e puedan crear su propia base:

   ```sql
   CREATE USER bonn_app WITH PASSWORD 'una-contraseña' CREATEDB;
   CREATE DATABASE capacitacion_bonn OWNER bonn_app;
   ```

2. **SAB simulada.** Desde la raíz del proyecto, con el usuario `root` de MySQL. La base se tiene que llamar `sab`, porque así la nombran los scripts y la función de contraseña. En Windows, los `.sh` se corren desde Git Bash:

   ```bash
   mysql -uroot -p -e "CREATE DATABASE sab CHARACTER SET utf8mb4"
   mysql -uroot -p sab < infra/dev/sab/01-estructura.sql
   mysql -uroot -p sab < infra/dev/sab/02-datos.sql

   # crea el usuario de solo lectura y la funcion que compara contraseñas
   export MYSQL_ROOT_PASSWORD='la-de-root' SAB_DB_USER=capacitacion_lectura SAB_DB_PASSWORD='otra-contraseña'
   bash infra/dev/sab/03-usuario.sh
   bash infra/dev/sab/04-funcion-password.sh
   ```

   Con una copia de SAB no se corre nada de esto: se crea el usuario de lectura como dice la sección 2.1 de [docs/INSTALACION.md](docs/INSTALACION.md#21-usuario-de-solo-lectura).

3. **API**, en una terminal:

   ```bash
   cd backend
   npm ci
   cp .env.example .env
   ```

   En `backend/.env` se cambian `DB_PORT=5432`, `DB_PASSWORD`, `SAB_DB_PORT=3306` y `SAB_DB_PASSWORD` por los de los pasos 1 y 2, y se generan `JWT_SECRET` (`openssl rand -base64 48`) y `ENCRYPTION_KEY` (`openssl rand -base64 32`). Si el MySQL local no tiene SSL y la API responde "SAB no está disponible", se pone `SAB_DB_SSL=false`. Después:

   ```bash
   npm run build
   npm run migration:run
   npm run start:dev       # esperar "Nest application successfully started"
   ```

4. **Frontend**, en otra terminal. Vite pasa `/api` a la API en el puerto 3200, igual que nginx en producción:

   ```bash
   cd frontend
   npm ci
   npm run dev
   ```

Las migraciones se vuelven a correr con `npm run build && npm run migration:run` cada vez que llegue una nueva.

### Datos de prueba

En desarrollo la API lee la SAB simulada. Los superusuarios son las personas 9002, 9030 y 9031 de Automotriz Bonn, que tienen `superusuario = 1`; se entra con ese número y la contraseña `Prueba2026`, que es la misma para todas las personas de prueba. Esos datos son inventados y solo existen en la simulación.

En desarrollo las migraciones se corren a mano. En producción corren solas al arrancar la API.

## Pruebas

```bash
cd backend && npm test && npm run lint
cd backend && npm run test:e2e       # necesita PostgreSQL y la SAB simulada encendidos
cd frontend && npm test && npm run lint
```

Las pruebas e2e usan su propia base, `capacitacion_bonn_test`, que se borra y se vuelve a crear en cada corrida. No tocan los datos de desarrollo.

En GitHub Actions corren las tres en cada PR y en cada cambio a `main` (`.github/workflows/ci.yml`), con bases temporales que solo existen durante la corrida.

## Agregar módulos

Los pasos para agregar un módulo nuevo (API, permisos, menú y paginación) están en la sección "Agregar un módulo" de `CLAUDE.md`.

## Instalar en el servidor

Los pasos para producción, la conexión con SAB, los respaldos y las actualizaciones están en [docs/INSTALACION.md](docs/INSTALACION.md).
