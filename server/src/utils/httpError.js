class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    if (details) this.details = details;
  }
}

const badRequest = (msg, details) => new HttpError(400, msg, details);
const notFound = (msg = 'Not found') => new HttpError(404, msg);
const forbidden = (msg = 'You do not have permission to do this') => new HttpError(403, msg);
const unauthorized = (msg = 'Please log in') => new HttpError(401, msg);

module.exports = { HttpError, badRequest, notFound, forbidden, unauthorized };
