const { Router } = require('express');
const { listMine, cancel } = require('../controllers/bookings');
const { requireRole } = require('../middleware/auth');

module.exports = (authenticate) => {
  const router = Router();
  router.get('/mine', authenticate, requireRole('member'), listMine);
  router.delete('/:id', authenticate, cancel);
  return router;
};
