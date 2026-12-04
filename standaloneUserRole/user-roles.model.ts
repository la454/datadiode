export interface RoleRow {
  id: number;
  name: string;
  nameAr: string | null;
}

export interface UserRow {
  userId: number;
  fullName: string;
  email: string;
  externalId: string | null;
  isActive: boolean;
  roleIds: number[];
}

export interface Message {
  kind: 'success' | 'error';
  text: string;
}

/** A user line inside the sync result. */
export interface SyncUser {
  fullName: string;
  email?: string;
}

/** What the sync endpoint answers: who was added, updated, and who was deactivated (not found in the dashboard). */
export interface SyncResult {
  added: SyncUser[];
  updated: SyncUser[];
  deactivated: SyncUser[];
}
