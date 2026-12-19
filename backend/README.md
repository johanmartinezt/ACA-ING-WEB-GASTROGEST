# Backend

Base del backend local para el proyecto ACA. No se copia ni se activa el backend anterior.

## Estructura prevista

- `src/config`: configuración del servidor y variables de entorno.
- `src/routes`: rutas HTTP de reservas y tareas.
- `src/controllers`: recepción y respuesta de solicitudes.
- `src/services`: reglas de negocio, como validar disponibilidad.
- `src/models`: modelos de Reserva y Tarea.
- `src/middleware`: manejo centralizado de errores y validaciones comunes.
- `src/validators`: validación de datos recibidos.
- `src/database`: conexión a la base de datos local que defina el equipo.

Por ahora solo existe `GET /api/health` para confirmar que el servidor local está activo. Las rutas de reservas y tareas y la conexión a la base de datos se implementarán en la siguiente fase. No se incluyen integraciones externas ni datos iniciales.

## Inicio local

1. Ejecuta `npm install` dentro de `backend`.
2. Copia `.env.example` a `.env` si necesitas cambiar el puerto.
3. Ejecuta `npm run dev`.
