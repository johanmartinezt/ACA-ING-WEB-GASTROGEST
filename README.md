# GastroGest

Base React para gestionar reservas de mesas y del salón de eventos, además de las tareas operativas asociadas.

## Estructura

```text
APP WEB/
├── backend/
│   ├── package.json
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
│   ├── data/             # opciones locales, sin registros de ejemplo
│   ├── services/         # futura conexión a la API local
│   ├── styles/
│   ├── App.js
│   └── index.js
└── package.json
```

## Inicio del frontend

1. Instala las dependencias en la raíz con `npm install`.
2. Ejecuta `npm start`.

El frontend no tiene llamadas a APIs, base de datos ni servicios externos. Las reservas y tareas viven temporalmente en memoria y se reinician al recargar la página. El backend está organizado como espacio de trabajo, pero sus rutas y conexión local se construirán después.

Para iniciar el backend local, abre otra terminal, entra a `backend`, ejecuta `npm install` y luego `npm run dev`. Por ahora solo expone `GET /api/health`; las rutas de reservas y tareas y la conexión a la base de datos se construirán después.

No se incluyen productos, reservas, tareas ni otros datos de demostración.
