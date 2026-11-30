const mongoose = require('mongoose');
const User = require('../models/User');
const Workshop = require('../models/Workshop');
const Booking = require('../models/Booking');

async function connectDatabase(uri, options = {}) {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000, ...options });
  const topology = await mongoose.connection.db.admin().command({ hello: 1 });
  if (!topology.setName && topology.msg !== 'isdbgrid') {
    throw new Error('MongoDB must be a replica set or sharded cluster.');
  }
  await Promise.all([User.init(), Workshop.init(), Booking.init()]);
}

module.exports = connectDatabase;
