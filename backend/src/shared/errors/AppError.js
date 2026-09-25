export class AppError extends Error {
  constructor(message, statusCode = 500, errorCode = 'INTERNAL_ERROR', details = null) {
    super(message);
    this.statusCode = statusCode;
    this.errorCode = errorCode;
    this.details = details;
    this.isOperational = true; // Operational errors are expected errors (e.g. bad user input, not found)

    Error.captureStackTrace(this, this.constructor);
  }
}
