# GastroGest

Aplicación React y Express para gestionar reservas de mesas y del salón de eventos, además de las tareas operativas asociadas. Los datos se guardan en MySQL local.

## Estructura

```text
APP WEB/
├── backend/
│   ├── package.json
│   ├── .env.example
│   └── src/
│       ├── app.js
│       ├── server.js
│       ├── config/
│       ├── controllers/
│       ├── database/
│       ├── middleware/
│       ├── models/
│       ├── routes/
│       ├── services/
│       └── validators/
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
│   │   └── tasks/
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

La interfaz usa `/api` mediante el proxy de React hacia `http://localhost:4000`. Las reservas y tareas permanecen en MySQL al recargar la página. La contraseña local se guarda en `backend/.env`, excluido de Git. El catálogo del menú permanece estático.

No se incluyen productos, reservas, tareas ni otros datos de demostración.

## Modelo de datos

El diseño de las cinco tablas, el diagrama entidad relación y la correspondencia con los requisitos están en [`docs/modelo_datos.md`](docs/modelo_datos.md). Las rutas y una prueba de integración local están documentadas en [`backend/README.md`](backend/README.md).
