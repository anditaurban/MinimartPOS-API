export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(
    statusCode: number,
    code: string,
    message: string,
    details?: unknown,
  ) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    Object.setPrototypeOf(this, AppError.prototype);
  }
}

export const Errors = {
  badRequest: (message: string, details?: unknown, code = 'VALIDATION_ERROR') =>
    new AppError(400, code, message, details),
  unauthorized: (message = 'Autentikasi diperlukan.') =>
    new AppError(401, 'UNAUTHORIZED', message),
  forbidden: (message = 'Anda tidak memiliki izin untuk aksi ini.') =>
    new AppError(403, 'FORBIDDEN', message),
  notFound: (message = 'Data tidak ditemukan.', details?: unknown) =>
    new AppError(404, 'NOT_FOUND', message, details),
  conflict: (message: string, details?: unknown, code = 'CONFLICT') =>
    new AppError(409, code, message, details),
  unprocessable: (message: string, details?: unknown, code = 'BUSINESS_RULE_ERROR') =>
    new AppError(422, code, message, details),
};
