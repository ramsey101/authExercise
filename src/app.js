const express = require('express');
const authRoutes = require('./routes/auth');
const workshopRoutes = require('./routes/workshops');
const bookingRoutes = require('./routes/bookings');
const { authenticate } = require('./middleware/auth');
const { HttpError, handleError } = require('./middleware/errors');

function createApp(secret) {
  const app = express();
  const verifyToken = authenticate(secret);
  app.disable('x-powered-by');
  app.use(express.json());
  app.use('/api/auth', authRoutes(secret));
  app.use('/api/workshops', workshopRoutes(verifyToken));
  app.use('/api/bookings', bookingRoutes(verifyToken));
  app.use((_request, _response, next) => next(new HttpError(404, 'Route not found.')));
  app.use(handleError);
  return app;
}

module.exports = createApp;
