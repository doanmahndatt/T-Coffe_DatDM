import { handlers as h } from '@tcoffee/be/api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Dev only: photos stored by the local media driver. Staging/production serve them from R2.
export const GET = h.mediaGet;
