import { CountComponent } from '../../core/utils/count.component';
import { I18nService } from '../../core/services/i18n.service';
import { TrPipe } from '../../core/utils/tr.pipe';
import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { AdminService, AuthService } from '../../core/services';
import { ReportSummary } from '../../core/models';
import { errMsg, formatSize, roleLabel } from '../../core/utils/format';

/**
 * Reports: folder usage per user and per group, and the activity of the last 30 days.
 * Viewing needs "reports.view"; the print button and the CSV export need "reports.print" (the server checks the export again).
 */
@Component({
  selector: 'app-reports',
  imports: [CountComponent, TrPipe, DatePipe],
  template: `
    <div class="dd-hero">
      <div class="dd-hero-ico"><i class="bi bi-bar-chart-line"></i></div>
      <div class="dd-hero-t">
        <h1>{{ 'التقارير' | tr }}</h1>
        <p>{{ 'استخدام المجلدات والمساحة لكل مستخدم ومجموعة، ونشاط آخر {0} يومًا.' | tr: [data()?.days ?? 30] }}</p>
      </div>
      <div class="dd-hero-act d-flex flex-wrap gap-2 no-print">
        <button type="button" class="btn btn-outline-light" (click)="load()" [disabled]="loading()"><i class="bi bi-arrow-clockwise me-1" [class.spin]="loading()"></i>{{ 'تحديث' | tr }}</button>
        @if (auth.can('reports.print')) {
          <button type="button" class="btn btn-outline-light" (click)="exportCsv()" [disabled]="!data() || exporting()"><i class="bi bi-filetype-csv me-1"></i>{{ 'تصدير CSV' | tr }}</button>
          <button type="button" class="btn btn-primary" (click)="print()" [disabled]="!data()"><i class="bi bi-printer me-1"></i>{{ 'طباعة' | tr }}</button>
        }
      </div>
    </div>

    @if (msg()) {
      <div class="alert alert-danger alert-dismissible no-print" role="alert">{{ msg() | tr }}<button type="button" class="btn-close" (click)="msg.set('')"></button></div>
    }

    @if (data(); as d) {
      <div class="small text-body-secondary mb-3">{{ 'تاريخ إعداد التقرير: {0}' | tr: [(d.generatedAt | date:'medium':undefined:i18n.lang())] }}</div>

      <div class="row g-3 mb-4">
        <div class="col-6 col-lg-3"><div class="card stat h-100"><div class="card-body">
          <div class="stat-icon ft-blue"><i class="bi bi-people"></i></div>
          <div class="stat-value"><app-count [value]="d.totals.users" /></div><div class="stat-label">{{ 'المستخدمون ({0} نشط)' | tr: [d.totals.activeUsers] }}</div></div></div></div>
        <div class="col-6 col-lg-3"><div class="card stat h-100"><div class="card-body">
          <div class="stat-icon ft-purple"><i class="bi bi-diagram-3"></i></div>
          <div class="stat-value"><app-count [value]="d.totals.groups" /></div><div class="stat-label">{{ 'المجموعات' | tr }}</div></div></div></div>
        <div class="col-6 col-lg-3"><div class="card stat h-100"><div class="card-body">
          <div class="stat-icon ft-green"><i class="bi bi-files"></i></div>
          <div class="stat-value"><app-count [value]="d.totals.files" /></div><div class="stat-label">{{ 'الملفات في كل المجلدات' | tr }}</div></div></div></div>
        <div class="col-6 col-lg-3"><div class="card stat h-100"><div class="card-body">
          <div class="stat-icon ft-orange"><i class="bi bi-hdd"></i></div>
          <div class="stat-value">{{ fmt(d.totals.usedBytes) }}</div><div class="stat-label">{{ 'من {0} ({1})' | tr: [fmt(d.totals.quotaBytes), pctText(d.totals.usedBytes, d.totals.quotaBytes)] }}</div></div></div></div>
      </div>

      <div class="row g-3 mb-4">
        <div class="col-6 col-lg-3"><div class="card stat h-100"><div class="card-body">
          <div class="stat-icon ft-blue"><i class="bi bi-box-arrow-in-right"></i></div>
          <div class="stat-value"><app-count [value]="d.totals.logins" /></div><div class="stat-label">{{ 'تسجيلات الدخول' | tr }}</div></div></div></div>
        <div class="col-6 col-lg-3"><div class="card stat h-100"><div class="card-body">
          <div class="stat-icon ft-green"><i class="bi bi-download"></i></div>
          <div class="stat-value"><app-count [value]="d.totals.downloads" /></div><div class="stat-label">{{ 'تنزيلات' | tr }}</div></div></div></div>
        <div class="col-6 col-lg-3"><div class="card stat h-100"><div class="card-body">
          <div class="stat-icon ft-orange"><i class="bi bi-trash3"></i></div>
          <div class="stat-value"><app-count [value]="d.totals.deletes" /></div><div class="stat-label">{{ 'ملفات محذوفة' | tr }}</div></div></div></div>
        <div class="col-6 col-lg-3"><div class="card stat h-100"><div class="card-body">
          <div class="stat-icon ft-red"><i class="bi bi-shield-exclamation"></i></div>
          <div class="stat-value"><app-count [value]="d.totals.failedLogins" /></div><div class="stat-label">{{ 'محاولات فاشلة' | tr }}</div></div></div></div>
      </div>

      <div class="card mb-4">
        <div class="card-header py-3 d-flex flex-wrap gap-3 align-items-center justify-content-between">
          <span><i class="bi bi-activity me-2"></i>{{ 'النشاط خلال آخر {0} يومًا' | tr: [d.days] }}</span>
          <span class="small d-flex flex-wrap gap-3">
            <span><i class="dd-key" style="background:#3d8bff"></i>{{ 'تسجيل دخول' | tr }}</span>
            <span><i class="dd-key" style="background:#34d399"></i>{{ 'تنزيلات' | tr }}</span>
            <span><i class="dd-key" style="background:#f59e0b"></i>{{ 'ملفات محذوفة' | tr }}</span>
            <span><i class="dd-key" style="background:#ff6b6b"></i>{{ 'محاولات فاشلة' | tr }}</span>
          </span>
        </div>
        <div class="card-body">
          <div class="dd-chart" dir="ltr" role="img" [attr.aria-label]="'النشاط اليومي' | tr">
            @for (a of d.activity; track a.day) {
              <div class="dd-day" [title]="'{0} — دخول {1} · تنزيل {2} · حذف {3} · فاشل {4}' | tr: [(a.day | date:'mediumDate':undefined:i18n.lang()), a.logins, a.downloads, a.deletes, a.failedLogins]">
                <div class="dd-bars">
                  <span class="b1" [style.height.%]="h(a.logins)"></span><span class="b2" [style.height.%]="h(a.downloads)"></span>
                  <span class="b3" [style.height.%]="h(a.deletes)"></span><span class="b4" [style.height.%]="h(a.failedLogins)"></span>
                </div>
                <small>{{ a.day | date:'d':undefined:i18n.lang() }}</small>
              </div>
            }
          </div>
        </div>
      </div>

      <div class="row g-4">
        <div class="col-12 col-xl-8">
          <div class="card h-100">
            <div class="card-header py-3"><i class="bi bi-person-lines-fill me-2"></i>{{ 'استخدام المستخدمين' | tr }}</div>
            <div class="table-responsive">
              <table class="table table-hover align-middle mb-0">
                <thead class="table-light"><tr><th>{{ 'المستخدم' | tr }}</th><th>{{ 'المجموعة' | tr }}</th><th>{{ 'الأدوار' | tr }}</th><th class="text-center">{{ 'الملفات' | tr }}</th><th style="min-width:11rem">{{ 'المساحة' | tr }}</th></tr></thead>
                <tbody>
                  @for (u of d.users; track u.id) {
                    <tr [class.opacity-50]="!u.isActive">
                      <td><div class="fw-medium">{{ u.fullName }}@if (!u.isActive) { <span class="badge text-bg-secondary ms-1">{{ 'معطّل' | tr }}</span> }</div><div class="small text-body-secondary">{{ u.username }}</div></td>
                      <td>{{ u.group || '—' }}</td>
                      <td>@for (r of u.roles; track r) { <span class="badge text-bg-light border fw-normal me-1">{{ label(r) }}</span> }@if (!u.roles.length) { <span class="badge text-bg-warning">{{ 'بلا دور' | tr }}</span> }</td>
                      <td class="text-center">{{ u.files }}</td>
                      <td>
                        <div class="d-flex justify-content-between small text-body-secondary"><span dir="ltr">{{ fmt(u.usedBytes) }}</span><span dir="ltr">{{ fmt(u.quotaBytes) }}</span></div>
                        <div class="progress" style="height:6px"><div class="progress-bar" [class.bg-danger]="pct(u.usedBytes, u.quotaBytes) > 90" [class.bg-warning]="pct(u.usedBytes, u.quotaBytes) > 70 && pct(u.usedBytes, u.quotaBytes) <= 90" [style.width.%]="pct(u.usedBytes, u.quotaBytes)"></div></div>
                      </td>
                    </tr>
                  } @empty { <tr><td colspan="5" class="text-center text-body-secondary py-4">{{ 'لا يوجد مستخدمون.' | tr }}</td></tr> }
                </tbody>
              </table>
            </div>
          </div>
        </div>
        <div class="col-12 col-xl-4">
          <div class="card h-100">
            <div class="card-header py-3"><i class="bi bi-diagram-3 me-2"></i>{{ 'المجموعات' | tr }}</div>
            <div class="table-responsive">
              <table class="table align-middle mb-0">
                <thead class="table-light"><tr><th>{{ 'المجموعة' | tr }}</th><th class="text-center">{{ 'الأعضاء' | tr }}</th><th class="text-center">{{ 'الملفات' | tr }}</th><th>{{ 'المساحة' | tr }}</th></tr></thead>
                <tbody>
                  @for (g of d.groups; track g.id) {
                    <tr><td class="fw-medium">{{ g.name }}</td><td class="text-center">{{ g.members }}</td><td class="text-center">{{ g.files }}</td><td dir="ltr" class="text-start">{{ fmt(g.usedBytes) }}</td></tr>
                  } @empty { <tr><td colspan="4" class="text-center text-body-secondary py-4">{{ 'لا توجد مجموعات.' | tr }}</td></tr> }
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    } @else if (loading()) {
      <div class="text-center text-body-secondary py-5"><span class="spinner-border spinner-border-sm me-2"></span>{{ 'جارٍ إعداد التقرير…' | tr }}</div>
    }
  `,
})
export class Reports {
  i18n = inject(I18nService);
  auth = inject(AuthService);
  private admin = inject(AdminService);

  data = signal<ReportSummary | null>(null);
  loading = signal(false);
  exporting = signal(false);
  msg = signal('');
  fmt = formatSize;
  label = (n: string) => this.i18n.t(roleLabel(n));

  /** the tallest bar of the chart (so the bars use the full height) */
  private peak = computed(() => Math.max(1, ...(this.data()?.activity ?? []).flatMap(a => [a.logins, a.downloads, a.deletes, a.failedLogins])));

  constructor() { this.load(); }

  h(n: number) { return n ? Math.max(6, (n / this.peak()) * 100) : 0; }
  /** "12%" as a left-to-right isolate (so the % stays after the digits in Arabic text) */
  pctText(used: number, quota: number) { return '\u2066' + this.pct(used, quota).toFixed(0) + '%\u2069'; }
  pct(used: number, quota: number) { return quota ? Math.min(100, (used / quota) * 100) : 0; }

  load() {
    this.loading.set(true);
    this.admin.reportSummary().subscribe({
      next: d => { this.data.set(d); this.loading.set(false); },
      error: e => { this.msg.set(errMsg(e)); this.loading.set(false); },
    });
  }

  print() { window.print(); }

  exportCsv() {
    this.exporting.set(true);
    this.admin.reportUsersCsv().subscribe({
      next: blob => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = `datadiode-users-report-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
        URL.revokeObjectURL(url);
        this.exporting.set(false);
      },
      error: e => { this.exporting.set(false); this.msg.set(errMsg(e)); },
    });
  }
}
