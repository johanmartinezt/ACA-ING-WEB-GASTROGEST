# Backend

API Express conectada a MySQL local. El esquema está en `src/database/schema.sql` y la conexión usa las variables de `.env.example`.

`GET /api/health` verifica que Express esté activo. `GET /api/reservations` y `GET /api/tasks` consultan MySQL.

## Inicio local

1. Ejecuta `src/database/schema.sql` en MySQL Workbench.
2. Ejecuta `npm install` dentro de `backend`.
3. Copia `.env.example` a `.env` y configura `DB_PASSWORD` para tu instancia local.
4. Ejecuta `npm run dev`.

## Rutas

| Método | Ruta | Acción |
| --- | --- | --- |
| GET | `/api/reservations` | Listar reservas |
| POST | `/api/reservations` | Crear reserva |
| PUT | `/api/reservations/:id` | Editar reserva |
| DELETE | `/api/reservations/:id` | Cancelar sin borrar historial |
| GET | `/api/tasks` | Listar tareas |
| POST | `/api/tasks` | Crear tarea asociada a reserva |
| PUT | `/api/tasks/:id` | Editar tarea o estado |
| DELETE | `/api/tasks/:id` | Eliminar tarea |

El índice único de MySQL rechaza reservas activas duplicadas para el mismo espacio, fecha y hora con HTTP 409. Se validan el espacio, las decoraciones del salón, los campos obligatorios y la fecha futura. El script `npm run smoke` comprueba las rutas contra MySQL y borra los registros temporales que crea.
