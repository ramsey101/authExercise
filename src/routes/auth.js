const { Router } = require('express');
const { register, login } = require('../controllers/auth');

module.exports = (secret) => {
  const router = Router();
  router.post('/register', register);
  router.post('/login', login(secret));
  return router;
};
