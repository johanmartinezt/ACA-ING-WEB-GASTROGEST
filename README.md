# GastroGest

Aplicación React y Express para gestionar reservas de mesas y del salón de eventos, además de las tareas operativas asociadas. Los datos se guardan en MySQL local.

## Estructura

```text
ACA-GastroGest/
├── backend/
│   ├── package.json
│   ├── .env.example
│   └── src/
│       ├── app.js
│       ├── server.js
│       ├── config/
│       ├── database/
│       ├── middleware/
│       ├── routes/
│       ├── services/
├── public/
│   └── index.html
├── src/
│   ├── components/
│   │   ├── layout/       # navegación y encabezado
│   │   └── ui/           # iconos y componentes compartidos
│   ├── features/
│   │   ├── dashboard/
│   │   ├── menu/
│   │   ├── reservations/
│   │   ├── tasks/
│   │   └── users/
│   ├── api.js            # cliente de la API local
│   ├── styles/
│   ├── App.js
│   └── index.js
└── package.json
```

## Inicio local

1. Inicia MySQL y ejecuta [`backend/src/database/schema.sql`](backend/src/database/schema.sql) en MySQL Workbench. Esto crea las tablas y los catálogos necesarios de mesas, salón y decoraciones.
2. En `backend`, ejecuta `npm install`. Copia `.env.example` a `.env` y escribe la contraseña local de MySQL en `DB_PASSWORD`.
3. En `backend`, ejecuta `npm run dev`.
4. En otra terminal, desde la raíz del proyecto, ejecuta `npm install` y `npm start`.

La interfaz usa `/api` mediante el proxy de React hacia `http://localhost:4000`. Las reservas, tareas, productos del catálogo y cupos diarios permanecen en MySQL al recargar la página. La contraseña local se guarda en `backend/.env`, excluido de Git. Para una base existente, aplica las migraciones pendientes en orden antes de iniciar el backend.

El esquema carga productos iniciales del catálogo. Administración configura sus cupos antes de admitir solicitudes anticipadas. No carga reservas ni tareas de demostración. Los empleados solo ven las tareas que tienen asignadas y las reservas relacionadas, incluidos sus productos solicitados. La finalización de una tarea requiere solicitud del empleado y revisión administrativa antes de completar la reserva.

Mi cuenta muestra los datos registrados y presenta la edición del perfil, la seguridad con verificación por correo y los métodos de pago como funciones futuras. Estas acciones no están habilitadas; no se almacenan métodos de pago ni se cambia la contraseña desde la API en esta versión académica.

## Modelo de datos

El esquema vigente está en [`backend/src/database/schema.sql`](backend/src/database/schema.sql). El documento [`docs/modelo_datos.md`](docs/modelo_datos.md) conserva el diseño inicial; consulta las migraciones para los cambios posteriores. Las rutas y la prueba de integración local están documentadas en [`backend/README.md`](backend/README.md).
