const { Router } = require('express');
const workshops = require('../controllers/workshops');
const bookings = require('../controllers/bookings');
const { requireRole } = require('../middleware/auth');

module.exports = (authenticate) => {
  const router = Router();
  const staff = requireRole('staff');
  router.get('/', workshops.list);
  router.post('/', authenticate, staff, workshops.create);
  router.patch('/:id', authenticate, staff, workshops.update);
  router.post('/:id/bookings', authenticate, requireRole('member'), bookings.create);
  return router;
};
