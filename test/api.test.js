const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { randomBytes, randomUUID } = require('node:crypto');
const { promisify } = require('node:util');
const { execFile } = require('node:child_process');
const path = require('node:path');
const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const { SignJWT } = require('jose');
const createApp = require('../src/app');
const connectDatabase = require('../src/config/database');
const User = require('../src/models/User');

const runNode = promisify(execFile);
const testUri = process.env.TEST_MONGODB_URI;
const serverPath = path.resolve(__dirname, '../src/server.js');

test('startup rejects a missing secret and an unreachable database', async () => {
  const env = { ...process.env, MONGODB_URI: 'mongodb://127.0.0.1:1/test', PORT: '3000' };
  delete env.JWT_SECRET;
  await assert.rejects(runNode(process.execPath, [serverPath], { env }), {
    code: 1,
    stderr: /JWT_SECRET must be/,
  });
  env.JWT_SECRET = randomBytes(32).toString('hex');
  await assert.rejects(runNode(process.execPath, [serverPath], { env }), {
    code: 1,
    stderr: /MongoDB startup failed/,
  });
});

test('workshop API against MongoDB', { skip: !testUri && 'Set TEST_MONGODB_URI to run integration tests.' }, async (t) => {
  const dbName = `workshop_test_${randomUUID().replaceAll('-', '')}`;
  const secret = randomBytes(32);
  const server = createApp(secret).listen(0, '127.0.0.1');
  t.after(async () => {
    try {
      await promisify(server.close.bind(server))();
      if (mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase();
    } finally {
      await mongoose.disconnect();
    }
  });
  await once(server, 'listening');
  await connectDatabase(testUri, { dbName, autoCreate: true, autoIndex: true });
  const base = `http://127.0.0.1:${server.address().port}/api`;

  async function call(method, route, status, { token, body, authorization } = {}) {
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = `Bearer ${token}`;
    if (authorization) headers.Authorization = authorization;
    const result = await fetch(base + route, { method, headers, body: JSON.stringify(body) });
    const data = result.status === 204 ? undefined : await result.json();
    if (status !== null) assert.equal(result.status, status, `${method} ${route} ${JSON.stringify(data)}`);
    return status === null ? { status: result.status, data } : data;
  }

  const password = 'correct horse battery staple';
  const account = (email) => ({ name: ' Workshop Member ', email, password, role: 'staff' });
  const login = (email) => call('POST', '/auth/login', 200, { body: { email, password } });

  const a = await call('POST', '/auth/register', 201, { body: account(' A@Example.test ') });
  assert.deepEqual(a.user, { id: a.user.id, name: 'Workshop Member', email: 'a@example.test', role: 'member' });
  const stored = await User.findById(a.user.id).select('+passwordHash');
  assert.ok(await bcrypt.compare(password, stored.passwordHash));
  assert.equal(JSON.parse(JSON.stringify(stored)).passwordHash, undefined);
  await call('POST', '/auth/register', 409, { body: account('a@example.test') });
  const registrations = await Promise.all([1, 2].map(() =>
    call('POST', '/auth/register', null, { body: account('race@example.test') })));
  assert.deepEqual(registrations.map(({ status }) => status).sort(), [201, 409]);
  const b = await call('POST', '/auth/register', 201, { body: account('b@example.test') });
  await call('POST', '/auth/register', 201, { body: account('staff@example.test') });
  const isolatedUri = testUri.replace(/^(mongodb(?:\+srv)?:\/\/[^/?]+)(?:\/[^?]*)?/, `$1/${dbName}`);
  await runNode(process.execPath, [path.resolve(__dirname, '../scripts/promote-staff.js'), 'STAFF@example.test'], {
    env: { ...process.env, MONGODB_URI: isolatedUri },
  });
  const { token: memberA } = await login(' A@EXAMPLE.TEST ');
  const { token: memberB } = await login('b@example.test');
  const staffLogin = await login('staff@example.test');
  const staff = staffLogin.token;
  assert.equal(staffLogin.user.role, 'staff');
  const wrong = await call('POST', '/auth/login', 401, { body: { email: a.user.email, password: 'wrong password' } });
  const unknown = await call('POST', '/auth/login', 401, { body: { email: 'unknown@example.test', password } });
  assert.deepEqual(wrong, unknown);
  await call('POST', '/auth/register', 400, { body: { ...account('bad@example.test'), password: 'short' } });
  assert.deepEqual(await call('GET', '/workshops', 200), { workshops: [] });

  const listing = {
    title: 'Woodworking',
    description: 'Make a small box',
    startDate: new Date(Date.now() + 86400000).toISOString(),
    capacity: 1,
  };
  const expired = await new SignJWT({}).setProtectedHeader({ alg: 'HS256' })
    .setSubject(a.user.id).setExpirationTime(Math.floor(Date.now() / 1000) - 1).sign(secret);
  await call('GET', '/bookings/mine', 401, { token: expired });
  await call('GET', '/bookings/mine', 401, { authorization: 'Basic invalid' });
  await call('GET', '/bookings/mine', 401, { token: 'invalid' });
  await call('POST', '/workshops', 401, { body: listing });
  await call('POST', '/workshops', 403, { token: memberA, body: { ...listing, role: 'staff' } });
  await call('POST', '/workshops', 400, { token: staff, body: { ...listing, capacity: '1' } });
  await call('POST', '/workshops', 400, { token: staff, body: { ...listing, capacity: 0 } });
  await call('POST', '/workshops', 400, { token: staff, body: { ...listing, startDate: '2031-02-30' } });

  const { workshop } = await call('POST', '/workshops', 201, {
    token: staff, body: { ...listing, createdBy: a.user.id },
  });
  assert.equal(workshop.createdBy, staffLogin.user.id);
  const workshopRoute = `/workshops/${workshop._id}`;
  const bookingRoute = `${workshopRoute}/bookings`;
  const front = await call('GET', '/workshops', 200);
  assert.equal(front.workshops[0]._id, workshop._id);
  await call('PATCH', workshopRoute, 401, { body: { title: 'Updated' } });
  await call('PATCH', workshopRoute, 403, { token: memberA, body: { title: 'Updated', role: 'staff' } });
  const updated = await call('PATCH', workshopRoute, 200, { token: staff, body: { title: 'Updated' } });
  assert.equal(updated.workshop.title, 'Updated');

  const past = await call('POST', '/workshops', 201, {
    token: staff, body: { ...listing, startDate: '2000-01-01' },
  });
  assert.equal((await call('GET', '/workshops', 200)).workshops.length, 1);
  await call('POST', `/workshops/${past.workshop._id}/bookings`, 409, { token: memberA });
  await call('POST', '/workshops/invalid/bookings', 400, { token: memberA });
  await call('POST', `/workshops/${new mongoose.Types.ObjectId()}/bookings`, 404, { token: memberA });
  await call('POST', bookingRoute, 401);
  await call('POST', bookingRoute, 403, { token: staff });

  const bookedA = await call('POST', bookingRoute, 201, {
    token: memberA, body: { member: b.user.id },
  });
  assert.equal(bookedA.booking.member, a.user.id);
  assert.ok(bookedA.booking.createdAt);
  await call('POST', bookingRoute, 409, { token: memberA });
  await call('POST', bookingRoute, 409, { token: memberB });
  assert.deepEqual(await call('GET', '/bookings/mine', 200, { token: memberB }), { bookings: [] });
  const mine = await call('GET', '/bookings/mine', 200, { token: memberA });
  assert.equal(mine.bookings.length, 1);
  assert.equal(mine.bookings[0].workshop.title, 'Updated');

  await call('DELETE', `/bookings/${bookedA.booking._id}`, 204, { token: memberA });
  assert.deepEqual(await call('GET', '/bookings/mine', 200, { token: memberA }), { bookings: [] });
  const bookedB = await call('POST', bookingRoute, 201, { token: memberB });
  const bRoute = `/bookings/${bookedB.booking._id}`;
  assert.deepEqual(await call('GET', '/bookings/mine', 200, { token: memberA }), { bookings: [] });
  await call('GET', bRoute, 404, { token: memberA });
  const other = await call('DELETE', bRoute, 404, { token: memberA });
  const missing = await call('DELETE', `/bookings/${new mongoose.Types.ObjectId()}`, 404, { token: memberA });
  assert.deepEqual(other, missing);
  assert.equal((await call('GET', '/bookings/mine', 200, { token: memberB })).bookings.length, 1);
  await call('DELETE', bRoute, 204, { token: memberB });

  const attempts = await Promise.all([memberA, memberB].map((token) =>
    call('POST', bookingRoute, null, { token })));
  assert.deepEqual(attempts.map(({ status }) => status).sort(), [201, 409]);

  await call('PATCH', workshopRoute, 200, { token: staff, body: { capacity: 2 } });
  const loser = attempts[0].status === 409 ? memberA : memberB;
  await call('POST', bookingRoute, 201, { token: loser });
  await call('PATCH', workshopRoute, 409, { token: staff, body: { capacity: 1 } });
});
