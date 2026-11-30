function mongoUri() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGODB_URI is required.');
  return uri;
}

function loadConfig() {
  const uri = mongoUri();
  const secret = process.env.JWT_SECRET;
  if (!secret || Buffer.byteLength(secret) < 32 || secret.startsWith('<')) {
    throw new Error('JWT_SECRET must be a secret of at least 32 bytes.');
  }

  const port = Number(process.env.PORT ?? 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer from 1 to 65535.');
  }
  return { uri, secret: new TextEncoder().encode(secret), port };
}

module.exports = { loadConfig, mongoUri };
