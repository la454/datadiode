import { CountComponent } from '../../core/utils/count.component';
import { I18nService } from '../../core/services/i18n.service';
import { TrPipe } from '../../core/utils/tr.pipe';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminService } from '../../core/services';
import { RoleName, UserRolesRow } from '../../core/models';
import { errMsg } from '../../core/utils/format';

/** Assign roles to users: a user can have many roles; a dashboard user with no role has no access yet. */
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

    @if (msg()) {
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
          <input class="form-control" name="q" [placeholder]="'ابحث بالاسم أو اسم المستخدم أو البريد…' | tr" [(ngModel)]="search" (keyup.enter)="load()">
          <button type="button" class="btn btn-outline-primary" (click)="load()">{{ 'بحث' | tr }}</button>
        </div>
        <span class="ms-auto small text-body-secondary">{{ '{0} مستخدم' | tr: [users().length] }}</span>
      </div>
      <div class="table-responsive">
        <table class="table table-hover align-middle mb-0">
          <thead class="table-light">
            <tr>
              <th>{{ 'المستخدم' | tr }}</th><th>{{ 'المصدر' | tr }}</th>
              @for (r of roles(); track r.roleId) { <th class="text-center">{{ i18n.pick(r.nameAr, r.name) }}</th> }
            </tr>
          </thead>
          <tbody>
            @for (u of users(); track u.userId) {
              <tr [class.table-warning]="!u.roleIds.length && u.isActive" [class.opacity-50]="!u.isActive">
                <td>
                  <div class="fw-medium">{{ u.fullName }}
                    @if (!u.isActive) { <span class="badge text-bg-secondary ms-1">{{ 'معطّل' | tr }}</span> }
                    @if (!u.roleIds.length) { <span class="badge text-bg-warning ms-1">{{ 'بلا دور' | tr }}</span> }
                  </div>
                  <div class="small text-body-secondary">{{ u.username }}@if (u.email) { · {{ u.email }} }</div>
                </td>
                <td>@if (u.externalId) { <span class="badge text-bg-primary">{{ 'لوحة التحكم' | tr }}</span> } @else { <span class="badge text-bg-light border">{{ 'محلي' | tr }}</span> }</td>
                @for (r of roles(); track r.roleId) {
                  <td class="text-center">
                    <input class="form-check-input" type="checkbox" [checked]="has(u, r.roleId)" [disabled]="saving() === u.userId"
                           (change)="toggle(u, r.roleId)" [attr.aria-label]="i18n.pick(r.nameAr, r.name) + ' - ' + u.username">
                  </td>
                }
              </tr>
            } @empty {
              <tr><td [attr.colspan]="roles().length + 2" class="text-center text-body-secondary py-5">
                <i class="bi bi-people fs-1 d-block mb-2"></i>{{ 'لا يوجد مستخدمون.' | tr }}</td></tr>
            }
          </tbody>
        </table>
      </div>
    </div>
  `,
})
export class UserRoles {
  i18n = inject(I18nService);
  private admin = inject(AdminService);

  users = signal<UserRolesRow[]>([]);
  roles = signal<RoleName[]>([]);
  saving = signal<number | null>(null);
  noRoleCount = computed(() => this.users().filter(u => u.isActive && !u.roleIds.length).length);
  dashboardCount = computed(() => this.users().filter(u => !!u.externalId).length);
  disabledCount = computed(() => this.users().filter(u => !u.isActive).length);
  msg = signal(''); isError = signal(false);
  search = '';

  constructor() { this.load(); }

  private ok(m: string) { this.isError.set(false); this.msg.set(m); }
  private fail(e: any) { this.isError.set(true); this.msg.set(errMsg(e)); }

  load() {
    this.admin.roleNames().subscribe({ next: r => this.roles.set(r), error: e => this.fail(e) });
    this.admin.userRoles(this.search).subscribe({ next: u => this.users.set(u), error: e => this.fail(e) });
  }

  has(u: UserRolesRow, id: number) { return u.roleIds.includes(id); }

  toggle(u: UserRolesRow, roleId: number) {
    const next = this.has(u, roleId) ? u.roleIds.filter(x => x !== roleId) : [...u.roleIds, roleId];
    this.saving.set(u.userId);
    this.admin.setUserRoles(u.userId, next).subscribe({
      next: () => {
        this.saving.set(null);
        this.users.update(list => list.map(x => (x.userId === u.userId ? { ...x, roleIds: next } : x)));
        this.ok(this.i18n.t('تم حفظ أدوار {0}.', [u.fullName]));
      },
      error: e => { this.saving.set(null); this.fail(e); this.load(); },   // reload so the checkboxes show the real state
    });
  }
}
