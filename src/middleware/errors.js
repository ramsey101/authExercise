class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function handleError(error, _request, response, next) {
  if (response.headersSent) return next(error);
  if (error instanceof HttpError) {
    return response.status(error.status).json({ error: error.message });
  }
  if (error.type === 'entity.parse.failed' || error.name === 'ValidationError') {
    return response.status(400).json({ error: 'Invalid request data.' });
  }
  if (error.type === 'entity.too.large') {
    return response.status(413).json({ error: 'Request body is too large.' });
  }
  if (error.type === 'encoding.unsupported' || error.type === 'charset.unsupported') {
    return response.status(415).json({ error: 'Unsupported request encoding.' });
  }
  console.error('Request failed.');
  return response.status(500).json({ error: 'Internal server error.' });
}

module.exports = { HttpError, handleError };
