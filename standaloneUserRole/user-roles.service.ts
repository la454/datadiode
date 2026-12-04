import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { RoleRow, SyncResult, SyncUser, UserRow } from './user-roles.model';

/** Base URL of the backend API. Change it to match the other application. */
export const API_URL = 'http://localhost:5080/api';

/** NOT used by the page any more: the GUID lives in the backend (appsettings.json -> DashboardAppId). Kept only for reference. */
export const APP_ID = '00000000-0000-0000-0000-000000000000';

/** Base of the API that holds the sync endpoint (use the dashboard's address if it is a different server). */
export const SYNC_BASE_URL = API_URL;

/** Sync endpoint of YOUR backend (AdminController.Sync). The backend calls the dashboard itself, using ApiBackendPath + DashboardAppId from appsettings.json. */
export const SYNC_PATH = '/admin/users/sync';

/** HTTP method of the sync endpoint. */
export const SYNC_METHOD: 'GET' | 'POST' = 'POST';

/** Promise-based calls for the user-roles screen. */
@Injectable({ providedIn: 'root' })
export class UserRolesService {
  private http = inject(HttpClient);

  getRoles(): Promise<RoleRow[]> {
    return firstValueFrom(this.http.get<RoleRow[]>(`${API_URL}/admin/roles`));
  }

  getUsers(search = ''): Promise<UserRow[]> {
    const params = new HttpParams().set('search', search);
    return firstValueFrom(this.http.get<UserRow[]>(`${API_URL}/admin/users`, { params }));
  }

  /** Add one role to a user: PUT /admin/users/{userId}/roles/{roleId} */
  addRole(userId: number, roleId: number): Promise<unknown> {
    return firstValueFrom(this.http.put(`${API_URL}/admin/users/${userId}/roles/${roleId}`, {}));
  }

  /** Remove one role from a user: DELETE /admin/users/{userId}/roles/{roleId} */
  removeRole(userId: number, roleId: number): Promise<unknown> {
    return firstValueFrom(this.http.delete(`${API_URL}/admin/users/${userId}/roles/${roleId}`));
  }

  /** Pull the users from the dashboard. The server answers with { added, updated, deactivated } (lists of users). */
  async syncUsers(): Promise<SyncResult> {
    const url = `${SYNC_BASE_URL}${SYNC_PATH}`;
    const r: any = await firstValueFrom(SYNC_METHOD === 'GET' ? this.http.get<any>(url) : this.http.post<any>(url, {}));
    const list = (x: any): SyncUser[] => (Array.isArray(x) ? x.map(u => ({
      fullName: u?.fullName ?? u?.FullName ?? u?.displayName ?? u?.name ?? '',
      email: u?.email ?? u?.Email ?? '',
    })) : []);
    return { added: list(r?.added ?? r?.Added), updated: list(r?.updated ?? r?.Updated), deactivated: list(r?.deactivated ?? r?.Deactivated) };
  }

  /** Best human-readable message from an HttpErrorResponse. */
  errorMessage(e: unknown): string {
    const err = e as { error?: { message?: string; title?: string }; status?: number; message?: string };
    if (err?.status === 0) return 'تعذّر الوصول إلى الخادم.';
    return err?.error?.message ?? err?.error?.title ?? err?.message ?? 'حدث خطأ ما.';
  }
}
