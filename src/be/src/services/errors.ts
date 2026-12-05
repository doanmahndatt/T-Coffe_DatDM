/**
 * Errors a service can raise on purpose. API routes map them to HTTP; anything else is a 500.
 * `message` is plain Vietnamese for the UI (UIUX §1.5: no technical codes shown to STAFF).
 */
export type AppErrorCode =
  | 'VALIDATION'
  | 'UNAUTHENTICATED'
  | 'INVALID_CREDENTIALS'
  | 'ACCOUNT_LOCKED'
  | 'DEVICE_NOT_TRUSTED'
  | 'CREDENTIALS_CHANGE_REQUIRED'
  | 'PIN_REQUIRED'
  | 'PASSWORD_REQUIRED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'PHONE_TAKEN'
  | 'LAST_OWNER'
  | 'CONFLICT'
  | 'PAYLOAD_TOO_LARGE'
  | 'UNSUPPORTED_MEDIA'
  | 'IDEMPOTENCY_KEY_REQUIRED'
  | 'IDEMPOTENCY_MISMATCH'
  | 'IDEMPOTENCY_IN_PROGRESS'
  | 'RATE_LIMITED';

const HTTP_STATUS: Record<AppErrorCode, number> = {
  VALIDATION: 400,
  UNAUTHENTICATED: 401,
  INVALID_CREDENTIALS: 401,
  ACCOUNT_LOCKED: 423,
  DEVICE_NOT_TRUSTED: 401,
  CREDENTIALS_CHANGE_REQUIRED: 403,
  PIN_REQUIRED: 423,
  PASSWORD_REQUIRED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  PHONE_TAKEN: 409,
  LAST_OWNER: 409,
  CONFLICT: 409,
  PAYLOAD_TOO_LARGE: 413,
  UNSUPPORTED_MEDIA: 415,
  IDEMPOTENCY_KEY_REQUIRED: 400,
  IDEMPOTENCY_MISMATCH: 422,
  IDEMPOTENCY_IN_PROGRESS: 409,
  RATE_LIMITED: 429,
};

export class AppError extends Error {
  readonly status: number;

  constructor(
    readonly code: AppErrorCode,
    message: string,
    readonly details: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = 'AppError';
    this.status = HTTP_STATUS[code];
  }

  toBody() {
    return { error: { code: this.code, message: this.message, ...this.details } };
  }
}
