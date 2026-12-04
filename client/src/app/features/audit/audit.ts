import { CountComponent } from '../../core/utils/count.component';
import { I18nService } from '../../core/services/i18n.service';
import { TrPipe } from '../../core/utils/tr.pipe';
import { UserReport } from '../reports/user-report';
import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AdminService, AuthService } from '../../core/services';
import { AuditRow } from '../../core/models';
import { errMsg } from '../../core/utils/format';

const ACTION_LABELS: Record<string, string> = {
  Login: 'تسجيل دخول', LoginFailed: 'فشل تسجيل الدخول', Logout: 'تسجيل خروج', UnauthorizedAccess: 'وصول غير مصرّح', ForbiddenAccess: 'وصول مرفوض',
  DashboardUserProvisioned: 'إنشاء مستخدم من اللوحة', UserCreated: 'إنشاء مستخدم', UserUpdated: 'تعديل مستخدم', UserDeleted: 'حذف مستخدم', PasswordReset: 'إعادة تعيين كلمة المرور',
  GroupCreated: 'إنشاء مجموعة', GroupRenamed: 'إعادة تسمية مجموعة', GroupDeleted: 'حذف مجموعة',
  RoleCreated: 'إنشاء دور', RoleUpdated: 'تعديل دور', RoleDeleted: 'حذف دور', RolesAssigned: 'تعيين أدوار', FileDownloaded: 'تنزيل ملف', FileDeleted: 'حذف ملف', ReportExported: 'تصدير تقرير',
};

/** The audit log: sign-ins, refused calls, and every change of users, roles and files. */
@Component({
  selector: 'app-audit',
  imports: [CountComponent, TrPipe, DatePipe, FormsModule, UserReport],
  template: `
    <div class="dd-hero">
      <div class="dd-hero-ico"><i class="bi bi-journal-text"></i></div>
      <div class="dd-hero-t">
        <h1>{{ 'سجل التدقيق' | tr }}</h1>
        <p>{{ 'من سجّل الدخول، وما الذي رُفض، وكل تغيير في المستخدمين والمجموعات والأدوار والملفات. الأحدث أولًا.' | tr }}</p>
      </div>
      <div class="dd-hero-act d-flex flex-wrap gap-2 no-print">
        <button type="button" class="btn btn-outline-light" (click)="load()" [disabled]="loading()">
          <i class="bi bi-arrow-clockwise me-1" [class.spin]="loading()"></i>{{ 'تحديث' | tr }}</button>
        @if (auth.can('reports.print')) {
          <button type="button" class="btn btn-outline-light" (click)="exportCsv()" [disabled]="!rows().length || exporting()"><i class="bi bi-filetype-csv me-1"></i>{{ 'تصدير CSV' | tr }}</button>
          <button type="button" class="btn btn-primary" (click)="print()" [disabled]="!rows().length"><i class="bi bi-printer me-1"></i>{{ 'طباعة' | tr }}</button>
        }
      </div>
    </div>

    @if (msg()) {
      <div class="alert alert-danger alert-dismissible" role="alert">{{ msg() | tr }}<button type="button" class="btn-close" (click)="msg.set('')"></button></div>
    }

    <div class="row g-3 mb-4">
        <div class="col-6 col-lg-3"><div class="card stat h-100"><div class="card-body">
          <div class="stat-icon ft-blue"><i class="bi bi-journal-text"></i></div>
          <div class="stat-value"><app-count [value]="rows().length" /></div><div class="stat-label">{{ 'السجلات المعروضة' | tr }}</div></div></div></div>
        <div class="col-6 col-lg-3"><div class="card stat h-100"><div class="card-body">
          <div class="stat-icon ft-green"><i class="bi bi-check-circle"></i></div>
          <div class="stat-value"><app-count [value]="okCount()" /></div><div class="stat-label">{{ 'نجحت' | tr }}</div></div></div></div>
        <div class="col-6 col-lg-3"><div class="card stat h-100"><div class="card-body">
          <div class="stat-icon ft-red"><i class="bi bi-x-circle"></i></div>
          <div class="stat-value"><app-count [value]="failCount()" /></div><div class="stat-label">{{ 'رُفضت / فشلت' | tr }}</div></div></div></div>
        <div class="col-6 col-lg-3"><div class="card stat h-100"><div class="card-body">
          <div class="stat-icon ft-purple"><i class="bi bi-people"></i></div>
          <div class="stat-value"><app-count [value]="people()" /></div><div class="stat-label">{{ 'المستخدمون' | tr }}</div></div></div></div>
    </div>

    <div class="small text-body-secondary mb-2 d-none d-print-block">{{ filterSummary() }}</div>
    <div class="card">
      <div class="card-header py-3 no-print">
        <div class="row g-2 align-items-center">
          <div class="col-12 col-md-4">
            <div class="input-group">
              <span class="input-group-text bg-body"><i class="bi bi-search"></i></span>
              <input class="form-control" name="q" [placeholder]="'ابحث بالمستخدم أو التفاصيل أو العنوان…' | tr" [(ngModel)]="search" (keyup.enter)="load()">
            </div>
          </div>
          <div class="col-6 col-md-3">
            <select class="form-select" name="a" [(ngModel)]="action" (ngModelChange)="load()">
              <option value="">{{ 'كل الإجراءات' | tr }}</option>
              @for (a of actions(); track a) { <option [value]="a">{{ label(a) }}</option> }
            </select>
          </div>
          <div class="col-6 col-md-2">
            <select class="form-select" name="s" [(ngModel)]="result" (ngModelChange)="load()">
              <option value="">{{ 'أي نتيجة' | tr }}</option><option value="ok">{{ 'نجحت' | tr }}</option><option value="fail">{{ 'رُفضت / فشلت' | tr }}</option>
            </select>
          </div>
          <div class="col-6 col-md-2">
            <select class="form-select" name="t" [(ngModel)]="take" (ngModelChange)="load()">
              <option [ngValue]="100">{{ 'آخر 100' | tr }}</option><option [ngValue]="200">{{ 'آخر 200' | tr }}</option><option [ngValue]="500">{{ 'آخر 500' | tr }}</option><option [ngValue]="1000">{{ 'آخر 1000' | tr }}</option>
            </select>
          </div>
          <div class="col-6 col-md-auto text-md-end"><button type="button" class="btn btn-primary w-100 text-nowrap px-4" (click)="load()">{{ 'عرض' | tr }}</button></div>
        </div>
      </div>
      <div class="table-responsive">
        <table class="table table-hover align-middle mb-0 dd-audit">
          <thead class="table-light">
            <tr><th>{{ 'الوقت' | tr }}</th><th>{{ 'المستخدم' | tr }}</th><th>{{ 'الإجراء' | tr }}</th><th class="d-none d-lg-table-cell">{{ 'التفاصيل' | tr }}</th><th class="d-none d-md-table-cell">{{ 'العنوان' | tr }}</th><th>{{ 'النتيجة' | tr }}</th></tr>
          </thead>
          <tbody>
            @for (r of rows(); track r.id) {
              <tr>
                <td class="text-nowrap small">{{ r.createdAt | date:'medium':undefined:i18n.lang() }}</td>
                <td>{{ r.username || '—' }}
                  @if (r.userId && canUserReport()) { <button type="button" class="icon-btn c-red ms-1 no-print" (click)="reportFor.set(r.userId)" [title]="'تقرير المستخدم (طباعة / PDF)' | tr" [attr.aria-label]="'تقرير المستخدم' | tr"><i class="bi bi-file-earmark-pdf"></i></button> }</td>
                <td><span class="badge dd-action" [class]="'badge dd-action ' + tone(r)">{{ label(r.action) }}</span></td>
                <td class="d-none d-lg-table-cell small">{{ r.details }}@if (r.errorMessage) { <span class="text-danger"> · {{ r.errorMessage }}</span> }</td>
                <td class="d-none d-md-table-cell small text-body-secondary text-nowrap">{{ r.ipAddress }}</td>
                <td>@if (r.success) { <i class="bi bi-check-circle-fill text-success" [title]="'نجحت' | tr"></i> } @else { <i class="bi bi-x-circle-fill text-danger" [title]="'رُفضت / فشلت' | tr"></i> }</td>
              </tr>
            } @empty {
              <tr><td colspan="6" class="text-center text-body-secondary py-5"><i class="bi bi-journal-x fs-1 d-block mb-2"></i>{{ loading() ? ('جارٍ التحميل…' | tr) : ('لا توجد سجلات مطابقة.' | tr) }}</td></tr>
            }
          </tbody>
        </table>
      </div>
    </div>
    @if (reportFor(); as uid) { <app-user-report [userId]="uid" (closed)="reportFor.set(null)" /> }
  `,
})
export class Audit {
  i18n = inject(I18nService);
  label(a: string) { return this.i18n.t(ACTION_LABELS[a] ?? a); }
  auth = inject(AuthService);
  private admin = inject(AdminService);

  rows = signal<AuditRow[]>([]);
  exporting = signal(false);
  reportFor = signal<number | null>(null);
  canUserReport = () => this.auth.can('reports.view') && this.auth.can('audit.view');
  okCount = computed(() => this.rows().filter(r => r.success).length);
  failCount = computed(() => this.rows().filter(r => !r.success).length);
  people = computed(() => new Set(this.rows().map(r => r.username).filter(Boolean)).size);
  actions = signal<string[]>([]);
  loading = signal(false);
  msg = signal('');
  search = ''; action = ''; result = ''; take = 200;

  constructor() {
    this.admin.auditActions().subscribe({ next: a => this.actions.set(a), error: () => { /* the filter just stays empty */ } });
    this.load();
  }

  load() {
    this.loading.set(true);
    const success = this.result === 'ok' ? true : this.result === 'fail' ? false : null;
    this.admin.audit({ action: this.action, search: this.search, success, take: this.take }).subscribe({
      next: r => { this.rows.set(r); this.loading.set(false); this.msg.set(''); },
      error: e => { this.loading.set(false); this.msg.set(errMsg(e)); },
    });
  }

  /** the filter that is applied, for the printed page */
  filterSummary() {
    const parts = [this.action ? this.label(this.action) : '', this.result === 'ok' ? this.i18n.t('نجحت') : this.result === 'fail' ? this.i18n.t('رُفضت / فشلت') : '', this.search.trim()].filter(Boolean);
    return parts.length ? this.i18n.t('التصفية: {0}', [parts.join(' · ')]) : '';
  }

  print() { window.print(); }

  /** the same rows the screen shows (same filter), as a CSV file */
  exportCsv() {
    this.exporting.set(true);
    const success = this.result === 'ok' ? true : this.result === 'fail' ? false : null;
    this.admin.auditCsv({ action: this.action, search: this.search, success, take: this.take }).subscribe({
      next: blob => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = `datadiode-audit-report-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
        URL.revokeObjectURL(url);
        this.exporting.set(false);
      },
      error: e => { this.exporting.set(false); this.msg.set(errMsg(e)); },
    });
  }

  tone(r: AuditRow) {
    if (!r.success) return 'bg-danger-subtle text-danger-emphasis';
    if (/Deleted|Reset/.test(r.action)) return 'bg-warning-subtle text-warning-emphasis';
    if (/Created|Assigned|Login$/.test(r.action)) return 'bg-success-subtle text-success-emphasis';
    return 'bg-primary-subtle text-primary-emphasis';
  }
}
