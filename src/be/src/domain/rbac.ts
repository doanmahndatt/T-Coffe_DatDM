/**
 * SRS v1.3 §3.2 — RBAC matrix, one permission per row. GUEST rows that are limited to
 * "phiên của mình" grant the permission here; the session/device scope is checked by the service.
 */

export const ROLES = ['OWNER', 'STAFF', 'BAR', 'GUEST'] as const;
export type Role = (typeof ROLES)[number];
/** Roles that belong to a person with an account (`accounts.role`). */
export type AccountRole = Extract<Role, 'OWNER' | 'STAFF'>;

const O = 'OWNER';
const S = 'STAFF';
const B = 'BAR';
const G = 'GUEST';

export const PERMISSIONS = {
  'menu.view': [O, S, B, G],
  'catalog.manage': [O],
  /** REQ-PRD-06: OWNER only — the owner works the bar and knows the stock (Review 6.12). */
  'availability.toggle': [O],
  'category.archive': [O],
  'session.review': [O, S],
  'order.place': [O, S, G],
  'session.transfer': [O, S],
  'kds.operate': [O, S, B],
  'item.void_unprepared': [O, S, G],
  /** OWNER voids directly, STAFF creates VOID_PENDING (REQ-ORD-10). */
  'item.void_prepared': [O, S],
  'item.void_review': [O],
  'payment.request': [O, S, G],
  'payment.choose_method': [G],
  'payment.collect_cash': [O, S],
  'payment.confirm_manual_transfer': [O],
  'bank.reconcile': [O],
  'bill.cancel_partially_paid': [O],
  'refund.create': [O],
  'shift.open_and_cash_movement': [O, S],
  'shift.lock_unlock': [O, S],
  'shift.close': [O],
  'shift.view_money': [O],
  'report.view': [O],
  'shift.view_operations': [O, S],
  'account.manage': [O],
  'bar_device.manage': [O],
  'self.credentials': [O, S],
  'audit.view': [O],
  /** Not a §3.2 row: OWNER configures thresholds and sounds (REQ-SHF-08, O-17). */
  'settings.manage': [O],
  /** INV-03: nobody deletes orders, bills, payments, shifts or revenue. */
  'transaction.delete': [],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export function can(role: Role, permission: Permission): boolean {
  return (PERMISSIONS[permission] as readonly Role[]).includes(role);
}
