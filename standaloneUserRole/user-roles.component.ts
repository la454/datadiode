import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { Message, RoleRow, SyncResult, UserRow } from './user-roles.model';
import { UserRolesService } from './user-roles.service';

interface Confirm { text: string; yes: string; danger?: boolean; action: () => void | Promise<void>; }

/**
 * Standalone: assign roles to users.
 * The pop-up lists the user's roles in a table (delete icon per row, with confirmation);
 * "إضافة" adds a row with a dropdown of the roles the user doesn't have yet (save / cancel, with confirmation).
 */
@Component({
  selector: 'app-user-roles-admin',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, MatFormFieldModule, MatSelectModule],
  templateUrl: './user-roles.component.html',
  styleUrl: './user-roles.component.css',
})
export class UserRolesAdminComponent implements OnInit {
  private service = inject(UserRolesService);

  readonly users = signal<UserRow[]>([]);
  readonly roles = signal<RoleRow[]>([]);
  readonly saving = signal(false);
  readonly syncing = signal(false);
  readonly message = signal<Message | null>(null);
  search = '';

  // pop-up state
  readonly editing = signal<UserRow | null>(null);
  readonly adding = signal(false);
  readonly newRoleId = signal<number | null>(null);
  readonly confirm = signal<Confirm | null>(null);

  readonly assigned = computed(() => {
    const u = this.editing();
    return u ? this.roles().filter(r => u.roleIds.includes(r.id)) : [];
  });
  readonly available = computed(() => {
    const u = this.editing();
    return u ? this.roles().filter(r => !u.roleIds.includes(r.id)) : [];
  });
  /** A role was picked in the add row but not saved yet. */
  readonly dirty = computed(() => this.adding() && this.newRoleId() !== null);

  // filter: all users, or only users that have no role
  readonly roleFilter = signal<'all' | 'none'>('all');
  readonly noRolesCount = computed(() => this.users().filter(u => !u.roleIds.length).length);
  readonly filtered = computed(() => (this.roleFilter() === 'none' ? this.users().filter(u => !u.roleIds.length) : this.users()));
  setRoleFilter(v: 'all' | 'none') { this.roleFilter.set(v); this.page.set(1); }

  // pagination (done in the browser on the loaded users)
  readonly page = signal(1);
  readonly pageSize = signal(10);
  readonly pageSizes = [10, 25, 50, 100];
  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.filtered().length / this.pageSize())));
  readonly currentPage = computed(() => Math.min(this.page(), this.totalPages()));
  readonly pagedUsers = computed(() => {
    const start = (this.currentPage() - 1) * this.pageSize();
    return this.filtered().slice(start, start + this.pageSize());
  });
  readonly rangeFrom = computed(() => (this.filtered().length ? (this.currentPage() - 1) * this.pageSize() + 1 : 0));
  readonly rangeTo = computed(() => Math.min(this.currentPage() * this.pageSize(), this.filtered().length));
  /** Up to 5 page numbers around the current page. */
  readonly pageNumbers = computed(() => {
    const total = this.totalPages();
    const cur = this.currentPage();
    const start = Math.max(1, Math.min(cur - 2, total - 4));
    const end = Math.min(total, start + 4);
    return Array.from({ length: end - start + 1 }, (_, i) => start + i);
  });

  goTo(p: number) { this.page.set(Math.min(Math.max(1, p), this.totalPages())); }
  setPageSize(n: number) { this.pageSize.set(Number(n)); this.page.set(1); }
  async runSearch() { this.page.set(1); await this.load(); }

  readonly refreshing = signal(false);
  /** Reload the roles and users (keeps the current search, filter and page). */
  async refresh() {
    this.refreshing.set(true);
    try { await this.load(); } finally { this.refreshing.set(false); }
  }

  async ngOnInit() { await this.load(); }

  async load() {
    try {
      const [r, u] = await Promise.all([this.service.getRoles(), this.service.getUsers(this.search)]);
      this.roles.set(r);
      this.users.set(u);
    } catch (e) { this.notify('error', this.service.errorMessage(e)); }
  }

  /** The result pop-up shown after a sync (null = closed). */
  readonly syncResult = signal<SyncResult | null>(null);

  async sync() {
    this.syncing.set(true);
    try {
      const result = await this.service.syncUsers();
      await this.load();
      this.syncResult.set(result);
    } catch (e) { this.notify('error', this.service.errorMessage(e)); }
    finally { this.syncing.set(false); }
  }

  closeSyncResult() { this.syncResult.set(null); }

  roleName(r: RoleRow) { return r.nameAr || r.name; }
  rolesOf(u: UserRow) { return this.roles().filter(r => u.roleIds.includes(r.id)); }

  // ---- pop-up
  openEdit(u: UserRow) {
    this.editing.set(u);
    this.adding.set(false);
    this.newRoleId.set(null);
    this.confirm.set(null);
  }

  /** Close the pop-up; warns first when there is something unsaved. */
  closeEdit() {
    if (this.saving()) return;
    if (this.dirty()) {
      this.ask({ text: 'لديك تغييرات غير محفوظة. هل تريد الإغلاق دون حفظ؟', yes: 'إغلاق دون حفظ', danger: true, action: () => this.editing.set(null) });
    } else this.editing.set(null);
  }

  // ---- add a role
  startAdd() {
    if (!this.available().length) { this.notify('error', 'لا توجد أدوار أخرى لإضافتها.'); return; }
    this.newRoleId.set(null);
    this.adding.set(true);
  }

  cancelAdd() {
    if (this.dirty()) {
      this.ask({ text: 'لديك تغييرات غير محفوظة. هل تريد الإلغاء؟', yes: 'نعم، إلغاء', danger: true, action: () => this.resetAdd() });
    } else this.resetAdd();
  }

  askSaveAdd() {
    const id = this.newRoleId();
    const role = this.roles().find(r => r.id === id);
    if (!role) return;
    this.ask({ text: `هل أنت متأكد من حفظ إضافة الدور «${this.roleName(role)}»؟`, yes: 'نعم، حفظ', action: () => this.persist(() => this.service.addRole(this.editing()!.userId, role.id), [...this.editing()!.roleIds, role.id], 'تمت إضافة الدور.') });
  }

  // ---- remove a role
  askRemove(r: RoleRow) {
    this.ask({ text: `هل أنت متأكد من حذف الدور «${this.roleName(r)}» من هذا المستخدم؟`, yes: 'نعم، حذف', danger: true, action: () => this.persist(() => this.service.removeRole(this.editing()!.userId, r.id), this.editing()!.roleIds.filter(x => x !== r.id), 'تم حذف الدور.') });
  }

  // ---- confirm layer
  private ask(c: Confirm) { this.confirm.set(c); }
  dismissConfirm() { if (!this.saving()) this.confirm.set(null); }
  async acceptConfirm() {
    const c = this.confirm();
    if (!c) return;
    await c.action();
    this.confirm.set(null);
  }

  private resetAdd() { this.adding.set(false); this.newRoleId.set(null); }

  private async persist(call: () => Promise<unknown>, roleIds: number[], okText: string) {
    const u = this.editing();
    if (!u) return;
    this.saving.set(true);
    try {
      await call();
      const updated = { ...u, roleIds };
      this.users.update(list => list.map(x => (x.userId === u.userId ? updated : x)));
      this.editing.set(updated);
      this.resetAdd();
      this.notify('success', okText);
    } catch (e) { this.notify('error', this.service.errorMessage(e)); }
    finally { this.saving.set(false); }
  }

  private notify(kind: Message['kind'], text: string) {
    this.message.set({ kind, text });
    setTimeout(() => this.message.set(null), kind === 'error' ? 6000 : 3000);
  }
}
