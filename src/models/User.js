const { Schema, model } = require('mongoose');

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const userSchema = new Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, trim: true, lowercase: true, match: emailPattern, unique: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ['member', 'staff'], default: 'member', required: true },
}, {
  toJSON: {
    transform(_document, result) {
      delete result.passwordHash;
      delete result.__v;
      return result;
    },
  },
});

module.exports = model('User', userSchema);
module.exports.emailPattern = emailPattern;
