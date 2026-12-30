const express = require('express');
const cookieParser = require('cookie-parser');
const apiRoutes = require('./routes');

const app = express();

app.use(express.json());
app.use(cookieParser());
app.use('/api', apiRoutes);

app.use((error, _req, res, _next) => {
  if (error.code === 'ER_DUP_ENTRY') {
    const message = error.sqlMessage?.includes('uq_users_email')
      ? 'Ya existe una cuenta con ese correo.'
      : error.sqlMessage?.includes('uq_users_document')
        ? 'Ya existe una cuenta con ese documento.'
      : error.sqlMessage?.includes('uq_menu_items_name')
        ? 'Ya existe un producto con ese nombre.'
        : 'Ya existe una reserva activa para este espacio en esa fecha y hora.';
    return res.status(409).json({ error: message });
  }
  if (error.status) return res.status(error.status).json({ error: error.message });
  console.error(error);
  return res.status(500).json({ error: 'No se pudo completar la operación.' });
});

module.exports = app;
