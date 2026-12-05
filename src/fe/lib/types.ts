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

// ── Catalog (Sprint 2) ────────────────────────────────────────────────────────

export interface Variant {
  id: string;
  name: string;
  price: number;
  isAvailable: boolean;
  sortOrder: number;
  archivedAt: string | null;
}

export interface Category {
  id: string;
  name: string;
  sortOrder: number;
  archivedAt: string | null;
  activeProducts: number;
  availableProducts: number;
}

export interface ProductSummary {
  id: string;
  name: string;
  description: string | null;
  categoryId: string;
  categoryName: string;
  imageKey: string | null;
  imageUrl: string | null;
  isAvailable: boolean;
  isFeatured: boolean;
  sortOrder: number;
  archivedAt: string | null;
  variants: Variant[];
}

export interface ProductDetail extends ProductSummary {
  optionGroups: {
    id: string;
    name: string;
    isRequired: boolean;
    minSelect: number;
    maxSelect: number;
    archivedAt: string | null;
  }[];
}

export interface Modifier {
  id: string;
  name: string;
  priceDelta: number;
  isAvailable: boolean;
  sortOrder: number;
  archivedAt: string | null;
}

export interface OptionGroup {
  id: string;
  name: string;
  isRequired: boolean;
  minSelect: number;
  maxSelect: number;
  archivedAt: string | null;
  productCount: number;
  modifiers: Modifier[];
  warnings: string[];
}
