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
- "Entrar como empleado", para que el superusuario o un administrador vea la plataforma tal como la ve una persona y pueda ayudarle. Necesita su propio permiso, un administrador solo puede usarlo con empleados de sus sucursales, no permite hacer cambios mientras se está dentro y cada entrada queda registrada.
- Roles: superusuario, administrador, instructor y empleado. El rol de administrador o instructor y sus sucursales se asignan en SAB; los permisos de cada persona se marcan en la plataforma.

## Tecnologías

| Parte | Tecnología |
|---|---|
| Backend | NestJS 12, TypeScript, TypeORM |
| Base de datos | PostgreSQL 17 |
| Conexión con SAB | `mysql2`, solo lectura |
| Frontend | React 19, Vite, TypeScript, React Router, Zustand |
| Pruebas | Vitest (unitarias y e2e) y Testing Library |
| Contenedores | Docker Compose; en producción, nginx sirve el frontend y los archivos |

## Carpetas

```
backend/     API (NestJS): módulos, migraciones, seed y pruebas
frontend/    aplicación web (React)
infra/dev/   Docker de desarrollo, con una SAB simulada en MySQL y datos inventados
infra/prod/  Docker de producción y configuración de nginx
docs/        guía de instalación en el servidor de la empresa
```

## Correr en desarrollo

Se necesita Docker. Los comandos van desde la raíz del proyecto.

```bash
cp infra/dev/.env.example infra/dev/.env
# cambiar DB_PASSWORD y las contraseñas de SAB, y generar los secretos:
openssl rand -base64 48     # JWT_SECRET
openssl rand -base64 32     # ENCRYPTION_KEY

docker compose -f infra/dev/docker-compose.yml up -d --build
docker compose -f infra/dev/docker-compose.yml logs -f api     # esperar "Nest application successfully started"

docker compose -f infra/dev/docker-compose.yml exec api npm run migration:run
docker compose -f infra/dev/docker-compose.yml exec api npm run seed
docker compose -f infra/dev/docker-compose.yml restart api
```

| Qué | Dirección |
|---|---|
| Aplicación | http://localhost:5200 |
| API | http://localhost:3200/api/v1 |
| Documentación de la API (Swagger) | http://localhost:3200/api/docs |

En desarrollo la API lee la SAB simulada (servicio `sab`). El seed hace superusuario a la persona 9002 de Automotriz Bonn; se entra con ese número y la contraseña `Prueba2026`, que es la misma para todas las personas de prueba. Esos datos son inventados y solo existen en la simulación.

En desarrollo las migraciones se corren a mano. En producción corren solas al arrancar la API.

## Pruebas

```bash
cd backend && npm test && npm run lint
cd backend && npm run test:e2e       # necesita los servicios db y sab encendidos
cd frontend && npm test && npm run lint
```

Las pruebas e2e usan su propia base, `capacitacion_bonn_test`, que se borra y se vuelve a crear en cada corrida. No tocan los datos de desarrollo.

En GitHub Actions corren las tres en cada PR y en cada cambio a `main` (`.github/workflows/ci.yml`), con bases temporales que solo existen durante la corrida.

## Agregar módulos

Los pasos para agregar un módulo nuevo (API, permisos, menú y paginación) están en la sección "Agregar un módulo" de `CLAUDE.md`.

## Instalar en el servidor

Los pasos para producción, la conexión con SAB, los respaldos y las actualizaciones están en [docs/INSTALACION.md](docs/INSTALACION.md).
