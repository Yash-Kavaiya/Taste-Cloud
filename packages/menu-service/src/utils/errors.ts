export class MenuError extends Error {
  public statusCode: number;
  public code: string;

  constructor(message: string, statusCode: number = 500, code: string = 'MENU_ERROR') {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.code = code;
    Error.captureStackTrace(this, this.constructor);
  }
}

export class MenuValidationError extends MenuError {
  public validationErrors: string[];

  constructor(message: string, validationErrors: string[] = []) {
    super(message, 400, 'MENU_VALIDATION_ERROR');
    this.validationErrors = validationErrors;
  }
}

export class MenuNotFoundError extends MenuError {
  constructor(message: string) {
    super(message, 404, 'MENU_NOT_FOUND');
  }
}

export class MenuConflictError extends MenuError {
  constructor(message: string) {
    super(message, 409, 'MENU_CONFLICT');
  }
}