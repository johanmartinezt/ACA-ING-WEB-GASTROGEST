# Backend

API Express conectada a MySQL local. El esquema está en `src/database/schema.sql` y la conexión usa las variables de `.env.example`.

`GET /api/health` verifica que Express esté activo. `GET /api/reservations` y `GET /api/tasks` consultan MySQL.

## Inicio local

1. Inicia MySQL y ejecuta `src/database/schema.sql` en MySQL Workbench para una instalación nueva. El script crea las trece tablas actuales y carga seis mesas, el salón, cuatro decoraciones y seis productos básicos. Ejecuta después `src/database/migrations/011_catalogo_ampliado.sql` para cargar el menú completo.
2. Ejecuta `npm install` dentro de `backend`.
3. Copia `.env.example` a `.env` y configura `DB_PASSWORD` para tu instancia local. No compartas ese archivo ni lo subas a Git.
4. Ejecuta `npm run smoke` y `npm run smoke:changes` para verificar las reglas de reserva, solicitudes, notificaciones y limpieza de registros temporales.
5. Ejecuta `npm run dev`.

La configuración de `mysql2` permite obtener la clave pública de MySQL únicamente cuando `DB_HOST` es `127.0.0.1`, `localhost` o `::1`. Esto resuelve la autenticación local de MySQL 8 sin habilitar esa opción para servidores remotos. Una conexión remota necesitará TLS verificado o una clave pública confiable configurada de forma explícita.

Si la API responde en `/api/health` pero las reservas no cargan, comprueba que MySQL esté iniciado, que los valores de `.env` correspondan a tu instancia y ejecuta `npm run smoke`. La ruta de salud solo comprueba Express, no la base de datos.

## Rutas

| Método | Ruta | Acción |
| --- | --- | --- |
| POST | `/api/auth/register` | Registrar cliente con documento obligatorio; dirección y fecha de nacimiento opcionales |
| GET | `/api/catalog?date=AAAA-MM-DD` | Consultar productos y cupos restantes para una fecha |
| POST, PUT | `/api/catalog` y `/api/catalog/:id` | Administración gestiona productos y destacados |
| PUT | `/api/catalog/:id/daily-limit` | Administración fija el cupo excepcional de un día |
| GET | `/api/reservations` | Listar reservas propias; el empleado solo ve las que tienen tareas asignadas a él |
| POST | `/api/reservations` | Crear reserva; solo cliente o superadministrador |
| PATCH | `/api/auth/password` | Responde 410: el cambio de contraseña está deshabilitado en esta versión |
| PATCH | `/api/auth/profile` | Actualizar perfil propio; cambiar correo exige confirmación y contraseña actual |
| PUT | `/api/reservations/:id` | Edición excepcional del superadministrador; administración y cliente no editan directamente |
| PATCH | `/api/reservations/:id/status` | Administración confirma, completa o registra inasistencia sin alterar datos de la reserva |
| GET | `/api/reservation-change-requests` | Cliente consulta sus solicitudes; administración consulta todas |
| POST | `/api/reservations/:id/change-requests` | Cliente solicita un cambio dentro del plazo de cinco días; la reserva actual permanece intacta |
| POST | `/api/reservation-change-requests/:id/review` | Administración aprueba o rechaza; al aprobar se revalidan disponibilidad y cupos |
| GET | `/api/notifications` | Cada usuario consulta su propio buzón |
| PATCH | `/api/notifications/:id/read` | Marcar una notificación propia como leída |
| DELETE | `/api/reservations/:id` | Devuelve 409; las cancelaciones se gestionan mediante solicitud y aprobación |
| GET | `/api/cancellation-requests` | Consultar solicitudes propias; el empleado solo ve las de reservas asignadas y administración ve todas |
| POST | `/api/reservations/:id/cancellation-request` | Cliente solicita cancelar una reserva propia futura; superadministración puede solicitar la cancelación de cualquier reserva futura |
| POST | `/api/cancellation-requests/:id/approve` | Personal aprueba y registra penalización |
| GET | `/api/tasks` | Listar tareas; el empleado solo ve las asignadas a él |
| POST | `/api/tasks` | Administración crea una tarea manual asignada a un empleado activo |
| PUT | `/api/tasks/:id` | Administración edita una tarea manual y puede cambiar su empleado asignado |
| PATCH | `/api/tasks/:id/request-completion` | Empleado asignado solicita revisión de finalización |
| PATCH | `/api/tasks/:id/review-completion` | Administración confirma o devuelve la solicitud |
| PATCH | `/api/tasks/:id/assignee` | Administración reasigna una tarea automática abierta |
| DELETE | `/api/tasks/:id` | Administración elimina una tarea manual |

El índice único de MySQL rechaza reservas activas duplicadas para el mismo espacio, fecha y hora con HTTP 409. Se validan el espacio, las decoraciones del salón, los campos obligatorios y la fecha futura. `npm run smoke` usa una fecha futura calculada, borra los registros que creó y comprueba que no quedaron reservas temporales.

Las reservas pueden comenzar todos los días desde las 10:00. Las mesas deben iniciar a más tardar a las 18:00 para que sus tres horas de ocupación terminen antes del cierre a las 21:00; el salón puede comenzar antes de las 21:00. La API devuelve HTTP 400 para nuevos horarios o reprogramaciones fuera de jornada, incluida la consulta de disponibilidad de mesas. Un cambio de estado de una reserva antigua conserva su horario sin reprogramarlo. El selector de la interfaz ofrece intervalos de quince minutos.

Para bases ya existentes, aplica `src/database/migrations/005_cancellation_requests.sql` después de las migraciones 001 a 004. La solicitud pendiente mantiene la reserva activa. Al aprobarla, el personal indica un importe en COP (puede ser 0) y su justificación; la reserva pasa a Cancelada en la misma transacción. Ni la edición de estado ni DELETE permiten cancelar directamente. El importe es un registro administrativo: no se procesa ningún pago ni se calcula una tarifa automática mientras el equipo no acuerde esa política.

Después aplica `src/database/migrations/006_assignment.sql`. Antes de ejecutarla debe existir un superadministrador activo para asignar las reservas existentes. Los empleados nuevos tienen área General, Servicio de mesa, Cocina o Decoración; el superadministrador puede cambiar el área de un empleado sin tareas abiertas. Cada reserva nueva recibe un administrador activo como responsable operativo o, si no hay administradores, un superadministrador. Al confirmar una reserva se generan tareas por reglas fijas y se asignan al empleado activo del área con menor carga abierta. Toda reserva requiere Cocina. Si falta personal, la tarea queda Sin asignar y aparece destacada para administración. Las tareas automáticas no se borran manualmente; solo administrador o superadministrador puede reasignarlas. Una reserva no puede completarse con tareas obligatorias sin asignar.

Después aplica `src/database/migrations/007_task_completion_review.sql` una vez sobre bases existentes. El empleado solo consulta sus tareas y las reservas relacionadas. Marcar la casilla de una tarea envía una solicitud; la tarea permanece abierta mientras administración la revisa. El administrador o superadministrador puede confirmarla o devolverla. El detalle de una reserva confirmada muestra el avance y permite completarla cuando todas sus tareas están confirmadas. Las solicitudes y revisiones guardan usuario y fecha. Las tareas automáticas no pueden completarse mediante edición directa.

Las reservas pendientes vencidas pasan a `No asistió` automáticamente. Una reserva confirmada permanece activa para que el equipo pueda terminar sus tareas y cerrarla; administración registra `No asistió` de forma explícita después del inicio cuando el cliente no se presenta.

Para una base existente aplica `src/database/migrations/008_menu_reservations.sql` una vez después de 007. Añade ingredientes, perfil de sabor, destacado y cupo predeterminado al catálogo; crea `menu_daily_limits` y `reservation_menu_items`. Los productos antiguos quedan sin cupo hasta que administración lo configure. Las reservas pueden llevar cero o más productos con cantidad; las reservas Pendientes, Confirmadas y Completadas ocupan cupo en su fecha. Cancelada y No asistió lo liberan. El backend bloquea el producto y valida el cupo dentro de la transacción de la reserva. El menú es una solicitud anticipada: no se procesa pago ni inventario de ingredientes.

Cuando el total de platos principales o la suma de bebidas y cócteles supera el número de personas de la reserva más dos, la API exige una nota no vacía en `notes` y responde HTTP 400 si falta. Las entradas no cuentan en esos totales. Cada producto admite entre una y cinco unidades por reserva. La interfaz usa botones para ajustar cantidades sin superar ese máximo ni el cupo disponible.

La consulta de reservas indica `reviewReason` en un producto solicitado si fue desactivado o perdió su cupo configurado. La selección histórica permanece hasta que el cliente solicite una alternativa y administración la apruebe. Cocina y servicio solo reciben esos avisos en sus reservas asignadas. El panel administrativo muestra reservas vigentes afectadas. La interfaz incluye actualización manual de datos y consulta periódica del buzón de notificaciones.

En una base existente, aplica `src/database/migrations/009_menu_history.sql` después de 008. La tabla `reservation_menu_history` registra cada alta, cambio de fecha o cantidad, retiro y liberación por cancelación con producto, cantidades, fechas, actor y momento. `GET /api/reservations/:id` devuelve `menuHistory` al usuario autorizado para ver esa reserva. La selección actual puede sustituirse sin perder esos eventos. La migración no reconstruye cambios anteriores que nunca se registraron.

Aplica `src/database/migrations/010_client_profile.sql` una vez después de 009 en bases existentes. Añade documento, fecha de nacimiento y dirección a `users` sin borrar cuentas; el correo y documento se mantienen únicos. El registro de clientes nuevos exige tipo y número de documento. Los clientes existentes pueden completar el documento desde Mi cuenta. Dirección y fecha de nacimiento son opcionales. El cambio de correo solicita confirmación del nuevo valor y contraseña vigente. No hay verificación por correo en esta versión.

Después de 010, aplica `src/database/migrations/011_catalogo_ampliado.sql` para permitir la categoría Entradas y añadir treinta productos de menú con precios, ingredientes, perfiles de sabor y cupos diarios predeterminados. Los seis productos básicos y cualquier edición previa permanecen intactos. La inserción usa nombres únicos y se puede repetir; el cambio de categoría también se puede ejecutar de nuevo. Los cupos son valores iniciales editables por administración, no inventario físico.

Aplica `src/database/migrations/012_notifications.sql` y luego `013_reservation_changes.sql` en bases existentes. Ambas crean tablas nuevas y conservan los datos previos. El cliente puede solicitar cambios hasta cinco días antes de la reserva. Administración ve las solicitudes en Tareas; la aprobación aplica el cambio en una transacción y vuelve a comprobar espacio y menú. El buzón avisa al cliente de cambios de estado, cancelaciones y revisiones; las notificaciones se consultan cada treinta segundos mientras la sesión está abierta. La edición de contenido desde la interfaz administrativa está retirada.

La gestión de tareas sigue los permisos acordados: administración crea, edita y elimina tareas manuales asignadas a una cuenta de empleado activa; al confirmar una reserva el sistema genera tareas automáticas obligatorias. Un empleado solo ve las asignadas y solicita su finalización. Administración confirma o devuelve esa solicitud y no elimina tareas automáticas. Las tareas manuales antiguas que solo guardaron un nombre aparecen en Tareas como pendientes de asignación para que administración las vincule a una cuenta.
