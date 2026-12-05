import { handlers as h } from '@tcoffee/be/api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = h.optionGroupsList;
export const POST = h.optionGroupsCreate;
