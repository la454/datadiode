import { CountComponent } from '../../core/utils/count.component';
import { I18nService } from '../../core/services/i18n.service';
import { TrPipe } from '../../core/utils/tr.pipe';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminService } from '../../core/services';
import { RoleName, UserRolesRow } from '../../core/models';
import { errMsg } from '../../core/utils/format';

interface Confirm { text: string; args: string[]; yes: string; danger: boolean; action: () => void; }

/**
 * Assign roles to users: a user can have many roles; a dashboard user with no role has no access yet.
 * The key button opens a pop-up that lists the user's roles; roles are added and removed there, one at a time, after a confirmation.
 */
@Component({
  selector: 'app-user-roles',
  imports: [CountComponent, TrPipe, FormsModule],
  template: `
    <div class="dd-hero">
      <div class="dd-hero-ico"><i class="bi bi-person-gear"></i></div>
      <div class="dd-hero-t">
        <h1>{{ 'المستخدمون والأدوار' | tr }}</h1>
        <p>{{ 'عيّن دورًا أو أكثر لكل مستخدم. المستخدم القادم من لوحة التحكم يكون بلا دور في البداية ولا يستطيع فتح أي صفحة حتى تعيّن له دورًا.' | tr }}</p>
      </div>
    </div>

    @if (msg() && !editing()) {
      <div class="alert alert-dismissible" [class.alert-danger]="isError()" [class.alert-success]="!isError()" role="alert">
        {{ msg() | tr }}<button type="button" class="btn-close" (click)="msg.set('')"></button>
      </div>
    }

    <div class="row g-3 mb-4">
        <div class="col-6 col-lg-3"><div class="card stat h-100"><div class="card-body">
          <div class="stat-icon ft-blue"><i class="bi bi-people"></i></div>
          <div class="stat-value"><app-count [value]="users().length" /></div><div class="stat-label">{{ 'المستخدمون' | tr }}</div></div></div></div>
        <div class="col-6 col-lg-3"><div class="card stat h-100"><div class="card-body">
          <div class="stat-icon ft-orange"><i class="bi bi-exclamation-triangle"></i></div>
          <div class="stat-value"><app-count [value]="noRoleCount()" /></div><div class="stat-label">{{ 'بلا دور' | tr }}</div></div></div></div>
        <div class="col-6 col-lg-3"><div class="card stat h-100"><div class="card-body">
          <div class="stat-icon ft-purple"><i class="bi bi-box-arrow-in-right"></i></div>
          <div class="stat-value"><app-count [value]="dashboardCount()" /></div><div class="stat-label">{{ 'من لوحة التحكم' | tr }}</div></div></div></div>
        <div class="col-6 col-lg-3"><div class="card stat h-100"><div class="card-body">
          <div class="stat-icon ft-gray"><i class="bi bi-person-slash"></i></div>
          <div class="stat-value"><app-count [value]="disabledCount()" /></div><div class="stat-label">{{ 'معطّلون' | tr }}</div></div></div></div>
    </div>

    <div class="card">
      <div class="card-header py-3 d-flex flex-wrap align-items-center gap-2">
        <div class="input-group search-wide">
          <span class="input-group-text bg-body"><i class="bi bi-search"></i></span>
          <input class="form-control" name="q" [placeholder]="'ابحث بالاسم أو اسم المستخدم أو البريد…' | tr" [(ngModel)]="search" (keyup.enter)="runSearch()">
          <button type="button" class="btn btn-outline-primary" (click)="runSearch()">{{ 'بحث' | tr }}</button>
        </div>
        <select class="form-select w-auto" name="roleFilter" [ngModel]="roleFilter()" (ngModelChange)="setRoleFilter($event)" [attr.aria-label]="'التصفية' | tr">
          <option value="all">{{ 'كل المستخدمين' | tr }}</option>
          <option value="none">{{ 'بلا أدوار ({0})' | tr: [withoutRoles().length] }}</option>
        </select>
        <button type="button" class="btn btn-outline-secondary" (click)="load()" [disabled]="loading()">
          @if (loading()) { <span class="spinner-border spinner-border-sm me-1"></span> } @else { <i class="bi bi-arrow-clockwise me-1"></i> }{{ 'تحديث' | tr }}
        </button>
        <span class="ms-auto small text-body-secondary">{{ '{0} مستخدم' | tr: [users().length] }}</span>
      </div>
      <div class="table-responsive">
        <table class="table table-hover align-middle mb-0">
          <thead class="table-light">
            <tr><th>{{ 'المستخدم' | tr }}</th><th>{{ 'المصدر' | tr }}</th><th>{{ 'الأدوار' | tr }}</th><th></th></tr>
          </thead>
          <tbody>
            @for (u of paged(); track u.userId) {
              <tr [class.table-warning]="!u.roleIds.length && u.isActive" [class.opacity-50]="!u.isActive">
                <td>
                  <div class="fw-medium">{{ u.fullName }}
                    @if (!u.isActive) { <span class="badge text-bg-secondary ms-1">{{ 'معطّل' | tr }}</span> }
                  </div>
                  <div class="small text-body-secondary">{{ u.username }}@if (u.email) { · {{ u.email }} }</div>
                </td>
                <td>@if (u.externalId) { <span class="badge text-bg-primary">{{ 'لوحة التحكم' | tr }}</span> } @else { <span class="badge text-bg-light border">{{ 'محلي' | tr }}</span> }</td>
                <td>
                  <div class="d-flex flex-wrap gap-1">
                    @for (r of rolesOf(u); track r.roleId) { <span class="badge text-bg-light border fw-normal">{{ roleName(r) }}</span> }
                    @empty { <span class="badge text-bg-warning">{{ 'بلا دور' | tr }}</span> }
                  </div>
                </td>
                <td class="text-end">
                  <button type="button" class="icon-btn c-blue" (click)="open(u)" [title]="'إدارة الأدوار' | tr" [attr.aria-label]="'إدارة الأدوار' | tr"><i class="bi bi-key"></i></button>
                </td>
              </tr>
            } @empty {
              <tr><td colspan="4" class="text-center text-body-secondary py-5">
                <i class="bi bi-people fs-1 d-block mb-2"></i>{{ 'لا يوجد مستخدمون.' | tr }}</td></tr>
            }
          </tbody>
        </table>
      </div>
      <div class="card-footer d-flex flex-wrap align-items-center justify-content-between gap-2">
        <span class="small text-body-secondary">{{ 'عرض {0}–{1} من {2}' | tr: [rangeFrom(), rangeTo(), filtered().length] }}</span>
        <div class="d-flex align-items-center gap-2">
          <button type="button" class="btn btn-sm btn-outline-secondary" (click)="goTo(currentPage() - 1)" [disabled]="currentPage() === 1">{{ 'السابق' | tr }}</button>
          <span class="small">{{ currentPage() }} / {{ totalPages() }}</span>
          <button type="button" class="btn btn-sm btn-outline-secondary" (click)="goTo(currentPage() + 1)" [disabled]="currentPage() === totalPages()">{{ 'التالي' | tr }}</button>
        </div>
        <label class="d-flex align-items-center gap-2 small text-body-secondary">{{ 'لكل صفحة' | tr }}
          <select class="form-select form-select-sm w-auto" name="pageSize" [ngModel]="pageSize()" (ngModelChange)="setPageSize($event)">
            @for (n of pageSizes; track n) { <option [ngValue]="n">{{ n }}</option> }
          </select>
        </label>
      </div>
    </div>

    @if (editing(); as u) {
      <div class="dd-backdrop" (click)="close()">
        <div class="dd-modal" style="width: min(40rem, 100%)" (click)="$event.stopPropagation()" role="dialog" aria-modal="true" [attr.aria-label]="'إدارة الأدوار' | tr">
          <div class="dd-modal-head">
            <div><h2 class="h5 mb-0">{{ u.fullName }}</h2><div class="small text-body-secondary">{{ 'إدارة أدوار المستخدم' | tr }}</div></div>
            <button type="button" class="btn-close" (click)="close()" [attr.aria-label]="'إغلاق' | tr"></button>
          </div>
          <div class="dd-modal-body">
            @if (msg()) {
              <div class="alert py-2 small" [class.alert-danger]="isError()" [class.alert-success]="!isError()" role="alert">{{ msg() | tr }}</div>
            }
            <table class="table align-middle mb-0">
              <thead class="table-light"><tr><th style="width: 3rem">#</th><th>{{ 'الدور' | tr }}</th><th></th></tr></thead>
              <tbody>
                @for (r of assigned(); track r.roleId; let i = $index) {
                  <tr>
                    <td class="text-body-secondary">{{ i + 1 }}</td>
                    <td class="fw-medium">{{ roleName(r) }}</td>
                    <td class="text-end">
                      <button type="button" class="icon-btn c-red" (click)="askRemove(r)" [disabled]="saving()" [title]="'حذف الدور' | tr" [attr.aria-label]="'حذف الدور' | tr"><i class="bi bi-trash3"></i></button>
                    </td>
                  </tr>
                } @empty {
                  @if (!adding()) {
                    <tr><td colspan="3" class="text-center text-body-secondary py-4">
                      <i class="bi bi-lock fs-2 d-block mb-2"></i>{{ 'لا توجد أدوار لهذا المستخدم' | tr }}</td></tr>
                  }
                }
                @if (adding()) {
                  <tr>
                    <td class="text-body-secondary">+</td>
                    <td>
                      <select class="form-select" name="newRole" [ngModel]="newRoleId()" (ngModelChange)="newRoleId.set($event)" [attr.aria-label]="'اختر الدور الذي تريد إضافته' | tr">
                        <option [ngValue]="null" disabled>{{ 'اختر الدور الذي تريد إضافته' | tr }}</option>
                        @for (r of available(); track r.roleId) { <option [ngValue]="r.roleId">{{ roleName(r) }}</option> }
                      </select>
                    </td>
                    <td class="text-end text-nowrap">
                      <button type="button" class="btn btn-sm btn-primary me-1" (click)="askAdd()" [disabled]="saving() || newRoleId() === null">{{ 'حفظ' | tr }}</button>
                      <button type="button" class="btn btn-sm btn-outline-secondary" (click)="cancelAdd()" [disabled]="saving()">{{ 'إلغاء' | tr }}</button>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          <div class="dd-modal-foot">
            <button type="button" class="btn btn-primary" (click)="startAdd()" [disabled]="adding() || saving() || !available().length"><i class="bi bi-plus-lg me-1"></i>{{ 'إضافة' | tr }}</button>
            <button type="button" class="btn btn-outline-secondary" (click)="close()" [disabled]="saving()">{{ 'إغلاق' | tr }}</button>
          </div>
        </div>
      </div>
    }

    @if (confirmBox(); as c) {
      <div class="dd-backdrop" (click)="dismiss()">
        <div class="dd-modal" style="width: min(28rem, 100%)" (click)="$event.stopPropagation()" role="alertdialog" aria-modal="true">
          <div class="dd-modal-body">{{ c.text | tr: c.args }}</div>
          <div class="dd-modal-foot">
            <button type="button" class="btn" [class.btn-danger]="c.danger" [class.btn-primary]="!c.danger" (click)="accept()">{{ c.yes | tr }}</button>
            <button type="button" class="btn btn-outline-secondary" (click)="dismiss()">{{ 'إلغاء' | tr }}</button>
          </div>
        </div>
      </div>
    }
  `,
})
export class UserRoles {
  i18n = inject(I18nService);
  private admin = inject(AdminService);

  users = signal<UserRolesRow[]>([]);
  roles = signal<RoleName[]>([]);
  loading = signal(false);
  saving = signal(false);
  noRoleCount = computed(() => this.users().filter(u => u.isActive && !u.roleIds.length).length);
  dashboardCount = computed(() => this.users().filter(u => !!u.externalId).length);
  disabledCount = computed(() => this.users().filter(u => !u.isActive).length);
  msg = signal(''); isError = signal(false);
  search = '';

  // ---- filter and paging (done in the browser on the loaded users)
  roleFilter = signal<'all' | 'none'>('all');
  withoutRoles = computed(() => this.users().filter(u => !u.roleIds.length));
  filtered = computed(() => (this.roleFilter() === 'none' ? this.withoutRoles() : this.users()));
  page = signal(1);
  pageSize = signal(10);
  pageSizes = [10, 25, 50, 100];
  totalPages = computed(() => Math.max(1, Math.ceil(this.filtered().length / this.pageSize())));
  currentPage = computed(() => Math.min(this.page(), this.totalPages()));
  paged = computed(() => {
    const start = (this.currentPage() - 1) * this.pageSize();
    return this.filtered().slice(start, start + this.pageSize());
  });
  rangeFrom = computed(() => (this.filtered().length ? (this.currentPage() - 1) * this.pageSize() + 1 : 0));
  rangeTo = computed(() => Math.min(this.currentPage() * this.pageSize(), this.filtered().length));

  // ---- pop-up
  editing = signal<UserRolesRow | null>(null);
  adding = signal(false);
  newRoleId = signal<number | null>(null);
  confirmBox = signal<Confirm | null>(null);
  assigned = computed(() => this.roles().filter(r => this.editing()?.roleIds.includes(r.roleId)));
  available = computed(() => this.roles().filter(r => !this.editing()?.roleIds.includes(r.roleId)));

  constructor() { this.load(); }

  private ok(m: string) { this.isError.set(false); this.msg.set(m); }
  private fail(e: any) { this.isError.set(true); this.msg.set(errMsg(e)); }

  load() {
    this.loading.set(true);
    this.admin.roleNames().subscribe({ next: r => this.roles.set(r), error: e => this.fail(e) });
    this.admin.userRoles(this.search).subscribe({
      next: u => { this.users.set(u); this.loading.set(false); },
      error: e => { this.loading.set(false); this.fail(e); },
    });
  }

  runSearch() { this.page.set(1); this.load(); }
  setRoleFilter(v: 'all' | 'none') { this.roleFilter.set(v); this.page.set(1); }
  setPageSize(n: number) { this.pageSize.set(n); this.page.set(1); }
  goTo(p: number) { this.page.set(Math.min(Math.max(1, p), this.totalPages())); }

  roleName(r: RoleName) { return this.i18n.pick(r.nameAr, r.name); }
  rolesOf(u: UserRolesRow) { return this.roles().filter(r => u.roleIds.includes(r.roleId)); }

  open(u: UserRolesRow) {
    this.msg.set('');
    this.resetAdd();
    this.editing.set(u);
  }

  /** Close the pop-up; warns first when a role was picked but not saved. */
  close() {
    if (this.saving()) return;
    const leave = () => { this.msg.set(''); this.resetAdd(); this.editing.set(null); };
    if (this.newRoleId() === null) leave();
    else this.confirmBox.set({ text: 'لديك تغييرات غير محفوظة. هل تريد الإغلاق دون حفظ؟', args: [], yes: 'إغلاق دون حفظ', danger: true, action: leave });
  }

  startAdd() { this.msg.set(''); this.newRoleId.set(null); this.adding.set(true); }
  cancelAdd() { this.resetAdd(); }
  private resetAdd() { this.adding.set(false); this.newRoleId.set(null); }

  askAdd() {
    const u = this.editing();
    const role = this.roles().find(r => r.roleId === this.newRoleId());
    if (!u || !role) return;
    this.confirmBox.set({
      text: 'هل أنت متأكد من حفظ إضافة الدور «{0}»؟', args: [this.roleName(role)], yes: 'نعم، حفظ', danger: false,
      action: () => this.save(u, [...u.roleIds, role.roleId], 'تمت إضافة الدور.'),
    });
  }

  askRemove(r: RoleName) {
    const u = this.editing();
    if (!u) return;
    this.confirmBox.set({
      text: 'هل أنت متأكد من حذف الدور «{0}» من هذا المستخدم؟', args: [this.roleName(r)], yes: 'نعم، حذف', danger: true,
      action: () => this.save(u, u.roleIds.filter(x => x !== r.roleId), 'تم حذف الدور.'),
    });
  }

  dismiss() { this.confirmBox.set(null); }
  accept() {
    const c = this.confirmBox();
    this.confirmBox.set(null);
    c?.action();
  }

  private save(u: UserRolesRow, roleIds: number[], okText: string) {
    this.saving.set(true);
    this.msg.set('');
    this.admin.setUserRoles(u.userId, roleIds).subscribe({
      next: () => {
        const updated = { ...u, roleIds };
        this.saving.set(false);
        this.users.update(list => list.map(x => (x.userId === u.userId ? updated : x)));
        this.editing.set(updated);
        this.resetAdd();
        this.ok(okText);
      },
      error: e => { this.saving.set(false); this.fail(e); },
    });
  }
}
