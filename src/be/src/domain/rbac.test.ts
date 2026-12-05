import { describe, expect, it } from 'vitest';
import { PERMISSIONS, ROLES, can, type Permission, type Role } from './rbac';

/**
 * Copy of SRS v1.3 §3.2, written out by hand so a change to the code without a change to
 * the SRS (or the reverse) fails here. ✓ = allowed, — = denied. Every cell is one test.
 */
const MATRIX: Record<Permission, [owner: boolean, staff: boolean, bar: boolean, guest: boolean]> = {
  'menu.view': [true, true, true, true],
  'catalog.manage': [true, false, false, false],
  'availability.toggle': [true, false, false, false],
  'category.archive': [true, false, false, false],
  'session.review': [true, true, false, false],
  'order.place': [true, true, false, true],
  'session.transfer': [true, true, false, false],
  'kds.operate': [true, true, true, false],
  'item.void_unprepared': [true, true, false, true],
  'item.void_prepared': [true, true, false, false],
  'item.void_review': [true, false, false, false],
  'payment.request': [true, true, false, true],
  'payment.choose_method': [false, false, false, true],
  'payment.collect_cash': [true, true, false, false],
  'payment.confirm_manual_transfer': [true, false, false, false],
  'bank.reconcile': [true, false, false, false],
  'bill.cancel_partially_paid': [true, false, false, false],
  'refund.create': [true, false, false, false],
  'shift.open_and_cash_movement': [true, true, false, false],
  'shift.lock_unlock': [true, true, false, false],
  'shift.close': [true, false, false, false],
  'shift.view_money': [true, false, false, false],
  'report.view': [true, false, false, false],
  'shift.view_operations': [true, true, false, false],
  'account.manage': [true, false, false, false],
  'bar_device.manage': [true, false, false, false],
  'self.credentials': [true, true, false, false],
  'audit.view': [true, false, false, false],
  'settings.manage': [true, false, false, false],
  'transaction.delete': [false, false, false, false],
};

const cells = (Object.keys(MATRIX) as Permission[]).flatMap((permission) =>
  ROLES.map((role, i) => [permission, role, MATRIX[permission][i]] as [Permission, Role, boolean]),
);

describe('RBAC matrix (SRS 3.2)', () => {
  it('covers exactly the permissions defined in code', () => {
    expect(Object.keys(MATRIX).sort()).toEqual(Object.keys(PERMISSIONS).sort());
  });

  it.each(cells)('%s × %s → %s', (permission, role, allowed) => {
    expect(can(role, permission)).toBe(allowed);
  });

  it('only the guest device chooses the payment method (REQ-PAY-21)', () => {
    expect(ROLES.filter((r) => can(r, 'payment.choose_method'))).toEqual(['GUEST']);
  });

  it('BAR never touches money', () => {
    const money: Permission[] = [
      'payment.request',
      'payment.collect_cash',
      'payment.confirm_manual_transfer',
      'bank.reconcile',
      'refund.create',
      'shift.open_and_cash_movement',
      'shift.view_money',
    ];
    for (const p of money) expect(can('BAR', p)).toBe(false);
  });
});
