import type { Db } from '@tcoffee/db';

/** An open drizzle transaction. Every mutation + its audit row run on one of these (INV-06). */
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

/** The pool or a transaction — for reads. */
export type Executor = Db | Tx;

/** Dependencies of every service call. `now` comes from the caller so tests control time. */
export interface Ctx {
  db: Db;
  now: Date;
}
