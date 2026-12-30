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

1. Inicia MySQL y ejecuta [`backend/src/database/schema.sql`](backend/src/database/schema.sql) en MySQL Workbench. Después ejecuta [`backend/src/database/migrations/011_catalogo_ampliado.sql`](backend/src/database/migrations/011_catalogo_ampliado.sql) para cargar el menú completo. En una base existente, aplica antes las migraciones anteriores que falten.
2. En `backend`, ejecuta `npm install`. Copia `.env.example` a `.env` y escribe la contraseña local de MySQL en `DB_PASSWORD`.
3. En `backend`, ejecuta `npm run dev`.
4. En otra terminal, desde la raíz del proyecto, ejecuta `npm install` y `npm start`.

La interfaz usa `/api` mediante el proxy de React hacia `http://localhost:4000`. Las reservas, tareas, productos del catálogo y cupos diarios permanecen en MySQL al recargar la página. La contraseña local se guarda en `backend/.env`, excluido de Git. Para una base existente, aplica las migraciones pendientes en orden antes de iniciar el backend.

El gastrobar recibe reservas todos los días de 10:00 a 21:00, hora de Colombia. La última hora de inicio para una mesa es 18:00 porque su ocupación dura tres horas; el salón admite inicios hasta las 20:45. El formulario muestra intervalos de quince minutos y la API valida el horario incluso si la petición se envía directamente.

El esquema carga seis productos básicos y la migración 011 añade entradas, platos, bebidas y cócteles con ingredientes, precios y cupos iniciales. Las inserciones se pueden repetir sin modificar productos existentes. No se cargan reservas ni tareas de demostración. Los empleados solo ven las tareas que tienen asignadas y las reservas relacionadas, incluidos sus productos solicitados. La finalización de una tarea requiere solicitud del empleado y revisión administrativa antes de completar la reserva.

En una reserva, las cantidades del menú se ajustan con botones y cada producto admite hasta cinco unidades. Si el total de platos principales o el total conjunto de bebidas y cócteles supera el número de personas más dos, la reserva requiere una nota. Las entradas no cuentan en esos límites. El menú permite filtrar por categoría; la API verifica las reglas al guardar.

El cliente se registra con nombre, correo, teléfono y documento; dirección y fecha de nacimiento son opcionales. Mi cuenta permite editar datos personales. Cambiar el correo requiere confirmarlo e ingresar la contraseña actual. La recuperación y el cambio de contraseña con verificación por correo y los métodos de pago quedan para una versión posterior; no se almacenan datos de pago.

El cliente consulta sus reservas en Mis reservas y solicita cualquier cambio desde allí. La reserva conserva sus datos hasta que administración apruebe la solicitud en Reservas y tareas. Administración confirma estados y revisa tareas sin editar fecha, mesa, decoración ni productos del cliente. El empleado ve sus tareas y las reservas asignadas. Una campanita muestra notificaciones personales sobre estados, cancelaciones y cambios aprobados o rechazados. En una base anterior, aplica las migraciones 012 y 013 antes de usar esta versión.

## Modelo de datos

El esquema vigente está en [`backend/src/database/schema.sql`](backend/src/database/schema.sql). El documento [`docs/modelo_datos.md`](docs/modelo_datos.md) conserva el diseño inicial; consulta las migraciones para los cambios posteriores. Las rutas y la prueba de integración local están documentadas en [`backend/README.md`](backend/README.md).
