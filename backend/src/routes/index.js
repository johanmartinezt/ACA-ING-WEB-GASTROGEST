const { Router } = require('express');

const router = Router();

// Ruta local mínima para comprobar que el servidor está activo.
router.get('/health', (_request, response) => {
  response.json({ status: 'ok', service: 'gastrogest-api' });
});

module.exports = router;
