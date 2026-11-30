const { jwtVerify } = require('jose');
const { isObjectIdOrHexString } = require('mongoose');
const User = require('../models/User');
const { HttpError } = require('./errors');

function authenticate(secret) {
  return async (request, _response, next) => {
    const match = /^Bearer ([^\s]+)$/i.exec(request.get('Authorization') ?? '');
    const unauthorized = new HttpError(401, 'Valid authentication is required.');
    if (!match) throw unauthorized;

    let payload;
    try {
      ({ payload } = await jwtVerify(match[1], secret, {
        algorithms: ['HS256'],
        requiredClaims: ['sub', 'exp'],
      }));
    } catch {
      throw unauthorized;
    }
    if (typeof payload.sub !== 'string' || !isObjectIdOrHexString(payload.sub)) {
      throw unauthorized;
    }
    request.userId = payload.sub;
    next();
  };
}

function requireRole(role) {
  return async (request, _response, next) => {
    const user = await User.findById(request.userId).select('role');
    if (!user) throw new HttpError(401, 'Valid authentication is required.');
    if (user.role !== role) throw new HttpError(403, 'Insufficient permissions.');
    next();
  };
}

module.exports = { authenticate, requireRole };
