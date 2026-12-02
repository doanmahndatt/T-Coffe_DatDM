import pino from 'pino';

/**
 * REQ-NFR-32: structured JSON technical log (stdout → `docker logs`).
 * Business audit trail is a different thing: `audit_logs` table (INV-06).
 */
export const logger = pino({
  level: process.env.LOG_LEVEL ?? 'info',
  base: { app: 't-coffee', env: process.env.APP_ENV ?? 'local' },
  timestamp: pino.stdTimeFunctions.isoTime,
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      ...[
        'password',
        'newPassword',
        'currentPassword',
        'temporaryPassword',
        'pin',
        'newPin',
        'apiKey',
        'token',
      ].flatMap((k) => [k, `*.${k}`]),
    ],
    censor: '[redacted]',
  },
});
