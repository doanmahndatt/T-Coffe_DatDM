import { handlers as h } from '@tcoffee/be/api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = h.productsGet;
export const PATCH = h.productsUpdate;
export const PUT = h.productsSave;
