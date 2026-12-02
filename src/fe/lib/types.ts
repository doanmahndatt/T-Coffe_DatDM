export type AccountRole = 'OWNER' | 'STAFF';

export interface Account {
  id: string;
  phone: string;
  fullName: string;
  role: AccountRole;
  isActive: boolean;
  hasPin: boolean;
  mustChangePassword: boolean;
  lastLoginAt: string | null;
}

export interface Me {
  account: Account;
  mustSetup: boolean;
  pinLocked: boolean;
  sessionExpiresAt: string;
}

export type ActorType = 'ACCOUNT' | 'GUEST_DEVICE' | 'BAR_DEVICE' | 'SYSTEM';

export interface AuditItem {
  id: number;
  actorType: ActorType;
  actorId: string | null;
  actorName: string | null;
  action: string;
  entityType: string;
  entityId: string;
  before: unknown;
  after: unknown;
  createdAt: string;
}

export const ROLE_LABEL: Record<AccountRole, string> = { OWNER: 'Chủ quán', STAFF: 'Nhân viên' };
