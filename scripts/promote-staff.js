const mongoose = require('mongoose');
const { mongoUri } = require('../src/config/env');
const connectDatabase = require('../src/config/database');
const User = require('../src/models/User');

async function promote() {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email || !User.emailPattern.test(email)) {
    throw new Error('Usage: npm run staff:promote -- <registered-email>');
  }
  const uri = mongoUri();
  try {
    await connectDatabase(uri);
    const { matchedCount } = await User.updateOne({ email }, { $set: { role: 'staff' } });
    if (matchedCount === 0) throw new Error('account-missing');
  } catch (error) {
    if (error.message === 'account-missing') throw new Error('Register the account before promoting it.');
    throw new Error('Could not update the account in MongoDB.');
  }
  console.log('Staff role assigned.');
}

promote().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
}).finally(() => mongoose.disconnect());
