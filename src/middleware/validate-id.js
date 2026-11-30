const { isObjectIdOrHexString } = require('mongoose');
const { HttpError } = require('./errors');

module.exports = function validateId(id) {
  if (!isObjectIdOrHexString(id)) throw new HttpError(400, 'Invalid identifier.');
};
