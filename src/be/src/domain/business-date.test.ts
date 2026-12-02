import { describe, expect, it } from 'vitest';
import {
  businessDateForShiftOpenedAt,
  saleLockInstant,
  vnDayStart,
  shouldAutoLock,
  vnCalendarDate,
} from './business-date';

// VN = UTC+7, no DST. All inputs below are written in UTC.
describe('vnCalendarDate (REQ-NFR-40)', () => {
  it('23:59:59 VN still belongs to the same day', () => {
    expect(vnCalendarDate(new Date('2026-11-30T16:59:59Z'))).toBe('2026-11-30');
  });
  it('00:00:00 VN is the next day', () => {
    expect(vnCalendarDate(new Date('2026-11-30T17:00:00Z'))).toBe('2026-12-01');
  });
  it('00:00:01 VN is the next day', () => {
    expect(vnCalendarDate(new Date('2026-11-30T17:00:01Z'))).toBe('2026-12-01');
  });
  it('a UTC date can differ from the VN date (06:10 VN = 23:10 UTC previous day)', () => {
    expect(vnCalendarDate(new Date('2026-11-29T23:10:00Z'))).toBe('2026-11-30');
  });
});

describe('business date of a shift (INV-09, AC-16)', () => {
  it('shift opened 06:10 VN on 30/11 has business date 30/11', () => {
    expect(businessDateForShiftOpenedAt(new Date('2026-11-29T23:10:00Z'))).toBe('2026-11-30');
  });
});

describe('automatic sale lock at 00:00 VN (REQ-SHF-04, AC-16)', () => {
  it('lock instant for 30/11 is 00:00 VN on 01/12 = 17:00 UTC on 30/11', () => {
    expect(saleLockInstant('2026-11-30').toISOString()).toBe('2026-11-30T17:00:00.000Z');
  });
  it('handles month and year boundaries', () => {
    expect(saleLockInstant('2026-12-31').toISOString()).toBe('2026-12-31T17:00:00.000Z');
  });
  it('22:50 VN on 30/11: not locked', () => {
    expect(shouldAutoLock('2026-11-30', new Date('2026-11-30T15:50:00Z'))).toBe(false);
  });
  it('23:59:59 VN on 30/11: not locked', () => {
    expect(shouldAutoLock('2026-11-30', new Date('2026-11-30T16:59:59Z'))).toBe(false);
  });
  it('00:00:00 VN on 01/12: locked', () => {
    expect(shouldAutoLock('2026-11-30', new Date('2026-11-30T17:00:00Z'))).toBe(true);
  });
  it('rejects malformed business dates', () => {
    expect(() => saleLockInstant('30/11/2026')).toThrow();
  });
});

describe('vnDayStart', () => {
  it('is 00:00 VN = 17:00 UTC of the previous day', () => {
    expect(vnDayStart('2026-12-02').toISOString()).toBe('2026-12-01T17:00:00.000Z');
    expect(vnDayStart('2027-01-01').toISOString()).toBe('2026-12-31T17:00:00.000Z');
  });
});
