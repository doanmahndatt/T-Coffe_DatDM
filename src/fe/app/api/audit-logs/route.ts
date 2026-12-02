import { handlers as h } from '@tcoffee/be/api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// REQ-LOG-03: read-only. No PUT/PATCH/DELETE — Next.js answers 405 for them.
export const GET = h.auditList;
