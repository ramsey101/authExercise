const mongoose = require('mongoose');
const createApp = require('./app');
const connectDatabase = require('./config/database');
const { loadConfig } = require('./config/env');

async function start() {
  const { uri, secret, port } = loadConfig();
  try {
    await connectDatabase(uri);
  } catch (error) {
    if (error.message === 'MongoDB must be a replica set or sharded cluster.') throw error;
    throw new Error('MongoDB startup failed. Check the connection settings and database permissions.');
  }
  const server = createApp(secret).listen(port);
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  console.log(`Workshop API listening on port ${port}.`);
}

start().catch(async (error) => {
  console.error(`Startup failed. ${error.code ? 'Could not listen on the configured port.' : error.message}`);
  process.exitCode = 1;
  await mongoose.disconnect();
});
