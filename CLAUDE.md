# Plataforma de capacitación de Grupo Bonn

Plataforma web de cursos para el personal de las agencias del grupo. Las personas, empresas, marcas, sucursales, áreas y puestos se leen en vivo de SAB, el sistema de la empresa (MySQL). Los cursos, el avance, las evaluaciones, los certificados y los permisos viven en PostgreSQL.

- Qué incluye y cómo correrla en desarrollo, con Docker o sin él: `README.md`.
- Cómo instalarla en el servidor de la empresa, paso a paso: `docs/INSTALACION.md`. Empieza por su lista de pasos de integración.

## Estructura

```
backend/                 API en NestJS 12 + TypeORM
  src/modules/<modulo>/  controller -> service -> repository, con sus dto/ y entities/
  src/modules/sab/       la única puerta a SAB: sab.service.ts (conexión) y sab.repository.ts (todas las consultas)
  src/common/            guards, decoradores, constantes de roles y permisos, errores
  src/config/            configuration.ts y env.validation.ts (si falta una variable, la API no arranca)
  src/database/          migraciones
  test/                  pruebas e2e (*.e2e-spec.ts); las unitarias van junto al código (*.spec.ts)
frontend/                React 19 + Vite + Zustand + React Router
  src/features/<area>/   pages/, components/, services/, types/, utils/ de cada pantalla
  src/components/ui/     componentes compartidos
  src/services/api/      cliente HTTP
infra/dev/               Docker de desarrollo, con una SAB simulada en MySQL y datos inventados
infra/prod/              Docker de producción y nginx
docs/                    guía de instalación
```

## Comandos

```bash
cd backend && npm test && npm run lint     # unitarias y lint
cd backend && npm run test:e2e             # e2e: necesita PostgreSQL y la SAB simulada (con Docker, los servicios db y sab de infra/dev)
cd frontend && npm test && npm run lint && npm run build
docker compose -f infra/dev/docker-compose.yml exec api npm run migration:run
```

Las e2e usan su propia base, `<DB_NAME>_test`, que se borra en cada corrida; no tocan los datos de desarrollo. GitHub Actions (`.github/workflows/ci.yml`) corre backend, frontend y e2e en cada PR y en cada cambio a `main`.

## Cómo se conecta con SAB

- Solo lectura. La plataforma nunca escribe en SAB. Todas las consultas están en `backend/src/modules/sab/sab.repository.ts` y usan parámetros (`?`).
- En la base de la plataforma solo se guardan los IDs de SAB (`sab_usuario_id`, `sab_empresa_id`, etc.), no copias de los datos.
- Cada petición vuelve a leer de SAB a la persona, su rol y sus sucursales: una baja o un cambio en SAB tiene efecto en la siguiente acción.
- Si SAB no responde en 5 segundos, la API responde 503 `SAB_NO_DISPONIBLE`.
- La tarea de las 3:30 ajusta las asignaciones de cursos según los cambios de puesto o sucursal en SAB.

## Roles, permisos y alcance

- Roles: `SUPERUSUARIO`, `ADMIN`, `INSTRUCTOR` y `EMPLEADO`. Todos toman los cursos que les llegan.
- Superusuario es quien tiene `tb_user.superusuario = 1` en SAB; puede haber varios. Se lee junto con la persona en cada petición y manda aunque también tenga rol de administrador o instructor.
- El rol de administrador o instructor y sus sucursales salen de SAB (`tbl_permisos_especiales` y `tbl_permisos_sucursal`, aplicación `SAB_APLICACION`). Sin rol, la persona es empleado. Sin sucursales marcadas, no ve a nadie.
- Lo que puede hacer cada administrador o instructor lo marca el superusuario en la plataforma (tabla de permisos por persona). El catálogo está en `backend/src/common/constants/permisos.ts`.
- Los guards son globales (`app.module.ts`): `JwtAuthGuard`, `SoloLecturaEntrandoComoGuard`, `RolesGuard` y `PermisosGuard`. Una ruta sin `@Roles`, o de administrador sin `@RequierePermiso` (o `@PermisoNoRequerido`), se rechaza. Las rutas públicas llevan `@Public()`.
- Toda ruta que recibe el ID de una persona revisa que esté dentro de las sucursales de quien la pide, y responde 404 si no.

## Contraseñas e inicio de sesión

- Cada persona entra con su empresa, su número de empleado y su contraseña de SAB. La plataforma no guarda contraseñas ni las escribe en los logs.
- La comprobación está en `SabRepository.validarPassword`. MySQL compara la contraseña con el hash MD5 de `tb_user` y solo responde si coincide; el hash no llega a la API.
- Hay dos formas, según el permiso que la empresa le dé al usuario de lectura (sección 2.3 de `docs/INSTALACION.md`):
  - `SAB_FUNCION_PASSWORD` vacía: compara contra la columna `SAB_COLUMNA_PASSWORD`; el usuario necesita permiso de leer esa columna.
  - `SAB_FUNCION_PASSWORD` con el nombre de una función (por ejemplo `sab.validar_password`): la función compara por dentro y el usuario ya no necesita ver la columna.
- No entra, aunque la contraseña coincida, quien ya llegó a su `tb_user.fechaBloqueo` en SAB (y si ya tenía sesión se le corta) ni quien usa la contraseña genérica `1234`. Igual que en SAB, cuenta desde ese día, no vence sola y una fecha vacía o `0000-00-00` no bloquea. La condición es `BLOQUEADO` en `sab.repository.ts`.
- Tras 5 intentos fallidos la cuenta se bloquea 15 minutos. La sesión es un JWT en una cookie `httpOnly` y `SameSite=strict`, de 8 horas. El superusuario puede cerrar las sesiones de una persona desde Empleados.

## "Entrar como empleado"

Permite al superusuario, o a un administrador con el permiso `EMPLEADOS_ENTRAR_COMO`, ver la plataforma como la ve un empleado de sus sucursales, para ayudarle. Mientras está dentro no puede hacer cambios (`SoloLecturaEntrandoComoGuard`), cada entrada queda registrada en `accesos_como_empleado` y en cada petición se vuelve a comprobar que sigue teniendo el permiso.

## Asistente

Opcional; lo configura el superusuario (proveedor, modelo y clave). La clave se guarda cifrada con `ENCRYPTION_KEY`. Con Groq u OpenAI, las preguntas y el contenido de los cursos se envían a ese proveedor; con Ollama se quedan en un servidor propio.

## Agregar un módulo

Un módulo nuevo sigue los mismos pasos que los que ya existen. `marcas` es el más corto para copiar.

Backend:

1. Carpeta `backend/src/modules/<modulo>/` con `controller -> service -> repository`, `dto/` y `entities/`. Se registra en `app.module.ts`.
2. Sus tablas, con una migración nueva. Si guarda algo de SAB, solo el ID; los datos se leen en vivo con `sab.repository.ts`.
3. Cada ruta lleva `@Roles(...)`. Si la usa un administrador o instructor, también `@RequierePermiso(...)`; sin esto se rechaza.
4. Un permiso nuevo va en `PERMISOS` y en `CATALOGO_PERMISOS` (`common/constants/permisos.ts`), con su descripción y alcance. También en una migración que amplíe el `CHECK` de `usuarios_permisos` y en el tipo `Permiso` de `frontend/src/features/auth/types/auth.types.ts`. Si el instructor lo puede tener, también en `PERMISOS_INSTRUCTOR`.
5. Lo que toque datos de personas o sucursales se filtra por el alcance de quien pide, con `AlcanceService` (`modules/usuarios/alcance.service.ts`).
6. Un listado que puede crecer se pagina: la consulta extiende `PaginationQueryDto` y responde `PaginatedResponseDto.crear(filas, total, consulta)`.
7. Pruebas e2e en `backend/test/`. Si una ruta admite al instructor, se agrega a `RUTAS_DEL_INSTRUCTOR` en `instructor.e2e-spec.ts`; esa prueba falla a propósito para que no pase sin revisar.

Frontend:

1. Carpeta `frontend/src/features/<modulo>/` con `pages/`, `components/`, `services/` y `types/`.
2. La ruta en `src/router/index.tsx`, dentro de un `RoleRoute` con los mismos roles y permisos que la API, y la opción en `src/config/menu.config.ts`.
3. Listas largas con `components/ui/Paginacion.tsx`. Si la API ya pagina, se le pasan su `meta` y los cambios de página. Si la lista llega completa, `hooks/usePaginacionLocal.ts` la corta: `<Paginacion {...paginacion} nombre="..." />`.
4. Componentes compartidos de `components/ui/` (Tabla, Button, EstadoVacio, PanelLateral, Dialogo…) en lugar de hacer otros.

## Reglas para cambiar el código

- Nunca escribir en SAB ni pedirle al usuario de lectura más permisos de los de `docs/INSTALACION.md`.
- Nunca registrar contraseñas ni parámetros de las consultas a SAB.
- Cambios a la base de la plataforma: una migración nueva en `backend/src/database/migrations/`; no se editan las que ya existen. `synchronize` está apagado.
- Si SAB cambia una tabla o columna, se ajusta en `sab.repository.ts` y en la tabla de la sección 11 de `docs/INSTALACION.md`.
- Correr las pruebas unitarias y e2e antes de entregar un cambio.
