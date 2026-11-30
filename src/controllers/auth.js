const bcrypt = require('bcrypt');
const { SignJWT } = require('jose');
const User = require('../models/User');
const { HttpError } = require('../middleware/errors');

const saltRounds = 12;

function credentials(body = {}) {
  const { email, password } = body;
  const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  if (!User.emailPattern.test(normalizedEmail) || typeof password !== 'string' ||
      password.length < 8 || Buffer.byteLength(password) > 72) {
    throw new HttpError(400, 'Provide a valid email and a password of at least 8 characters and at most 72 bytes.');
  }
  return { email: normalizedEmail, password };
}

function account(user) {
  const { id, name, email, role } = user;
  return { id, name, email, role };
}

async function register(request, response) {
  const { email, password } = credentials(request.body);
  const { name } = request.body;
  if (typeof name !== 'string' || !name.trim()) {
    throw new HttpError(400, 'Name is required.');
  }

  const emailConflict = new HttpError(409, 'Email is already registered.');
  if (await User.exists({ email })) throw emailConflict;
  const passwordHash = await bcrypt.hash(password, saltRounds);

  try {
    const user = await User.create({ name, email, passwordHash, role: 'member' });
    response.status(201).json({ user: account(user) });
  } catch (error) {
    if (error.code === 11000) throw emailConflict;
    throw error;
  }
}

function login(secret) {
  return async (request, response) => {
    const { email, password } = credentials(request.body);
    const user = await User.findOne({ email }).select('+passwordHash');
    if (!user || !await bcrypt.compare(password, user.passwordHash)) {
      throw new HttpError(401, 'Invalid email or password.');
    }
    const token = await new SignJWT({})
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(user.id)
      .setIssuedAt()
      .setExpirationTime('1h')
      .sign(secret);
    response.json({ token, user: account(user) });
  };
}

module.exports = { register, login };
