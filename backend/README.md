# Backend

API Express conectada a MySQL local. El esquema está en `src/database/schema.sql` y la conexión usa las variables de `.env.example`.

`GET /api/health` verifica que Express esté activo. `GET /api/reservations` y `GET /api/tasks` consultan MySQL.

## Inicio local

1. Inicia MySQL y ejecuta `src/database/schema.sql` en MySQL Workbench. El script crea las cinco tablas y carga seis mesas, el salón y cuatro decoraciones. Se puede ejecutar nuevamente sin duplicar los catálogos.
2. Ejecuta `npm install` dentro de `backend`.
3. Copia `.env.example` a `.env` y configura `DB_PASSWORD` para tu instancia local. No compartas ese archivo ni lo subas a Git.
4. Ejecuta `npm run smoke` para verificar lectura, escritura, reglas de reserva y limpieza de registros temporales.
5. Ejecuta `npm run dev`.

La configuración de `mysql2` permite obtener la clave pública de MySQL únicamente cuando `DB_HOST` es `127.0.0.1`, `localhost` o `::1`. Esto resuelve la autenticación local de MySQL 8 sin habilitar esa opción para servidores remotos. Una conexión remota necesitará TLS verificado o una clave pública confiable configurada de forma explícita.

Si la API responde en `/api/health` pero las reservas no cargan, comprueba que MySQL esté iniciado, que los valores de `.env` correspondan a tu instancia y ejecuta `npm run smoke`. La ruta de salud solo comprueba Express, no la base de datos.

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

El índice único de MySQL rechaza reservas activas duplicadas para el mismo espacio, fecha y hora con HTTP 409. Se validan el espacio, las decoraciones del salón, los campos obligatorios y la fecha futura. `npm run smoke` usa una fecha futura calculada, borra los registros que creó y comprueba que no quedaron reservas temporales.
