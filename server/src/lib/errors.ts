export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.name = 'AppError';
  }
}

export const Errors = {
  badRequest: (code: string, message: string) => new AppError(400, code, message),
  unauthorized: (code = 'UNAUTHORIZED', message = 'Authentication required') =>
    new AppError(401, code, message),
  forbidden: (code = 'FORBIDDEN', message = 'Access denied') =>
    new AppError(403, code, message),
  notFound: (code = 'NOT_FOUND', message = 'Resource not found') =>
    new AppError(404, code, message),
  conflict: (code = 'CONFLICT', message = 'Resource conflict') =>
    new AppError(409, code, message),
  tooManyRequests: (code = 'RATE_LIMITED', message = 'Too many requests, please try again later') =>
    new AppError(429, code, message),
  serviceUnavailable: (code = 'SERVICE_UNAVAILABLE', message = 'Service temporarily unavailable') =>
    new AppError(503, code, message),
};
