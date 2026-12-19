const express = require('express');
const apiRoutes = require('./routes');

const app = express();

app.use(express.json());
app.use('/api', apiRoutes);

app.use((error, _req, res, _next) => {
  if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'Ya existe una reserva activa para este espacio en esa fecha y hora.' });
  if (error.status) return res.status(error.status).json({ error: error.message });
  console.error(error);
  return res.status(500).json({ error: 'No se pudo completar la operación.' });
});

module.exports = app;
