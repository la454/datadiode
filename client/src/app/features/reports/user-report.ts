import { Component, OnDestroy, OnInit, inject, input, output, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { AdminService, AuthService } from '../../core/services';
import { I18nService } from '../../core/services/i18n.service';
import { UserRecordReport } from '../../core/models';
import { TrPipe } from '../../core/utils/tr.pipe';
import { errMsg, formatSize, roleLabel } from '../../core/utils/format';

const ACTION_LABELS: Record<string, string> = {
  Login: 'تسجيل دخول', LoginFailed: 'فشل تسجيل الدخول', Logout: 'تسجيل خروج', UnauthorizedAccess: 'وصول غير مصرّح', ForbiddenAccess: 'وصول مرفوض',
  DashboardUserProvisioned: 'إنشاء مستخدم من اللوحة', UserCreated: 'إنشاء مستخدم', UserUpdated: 'تعديل مستخدم', UserDeleted: 'حذف مستخدم', PasswordReset: 'إعادة تعيين كلمة المرور',
  GroupCreated: 'إنشاء مجموعة', GroupRenamed: 'إعادة تسمية مجموعة', GroupDeleted: 'حذف مجموعة',
  RoleCreated: 'إنشاء دور', RoleUpdated: 'تعديل دور', RoleDeleted: 'حذف دور', RolesAssigned: 'تعيين أدوار', FileDownloaded: 'تنزيل ملف', FileDeleted: 'حذف ملف', ReportExported: 'تصدير تقرير',
};

/**
 * One user's record: their details, an activity summary and every audit entry of theirs, ready to print or to save as PDF
 * (the browser's print window has "Save as PDF", which keeps the Arabic text perfect and works offline). Opened from the audit log and the users page.
 */
@Component({
  selector: 'app-user-report',
  imports: [TrPipe, DatePipe],
  template: `
    <div class="dd-backdrop" (click)="closed.emit()">
      <div class="dd-modal dd-print-area" (click)="$event.stopPropagation()" role="dialog" aria-modal="true" [attr.aria-label]="'تقرير المستخدم' | tr">
        <div class="dd-modal-head no-print">
          <div><h2 class="h5 mb-0">{{ 'تقرير المستخدم' | tr }}</h2><div class="small text-body-secondary">{{ 'لحفظ PDF اختر «حفظ كـ PDF» (Save as PDF) من نافذة الطباعة.' | tr }}</div></div>
          <button type="button" class="btn-close" (click)="closed.emit()" [attr.aria-label]="'إغلاق' | tr"></button>
        </div>

        <div class="dd-modal-body dd-report">
          @if (msg()) { <div class="alert alert-danger">{{ msg() | tr }}</div> }
          @if (!d() && !msg()) { <div class="text-center text-body-secondary py-5"><span class="spinner-border spinner-border-sm me-2"></span>{{ 'جارٍ إعداد التقرير…' | tr }}</div> }
          @if (d(); as r) {
            <header class="dd-rep-head">
              <img src="logo.png" alt="" width="54" height="60">
              <div class="flex-grow-1">
                <div class="dd-rep-brand">{{ 'ناقل الملفات الآمن' | tr }} <small>{{ 'Data Diode' | tr }}</small></div>
                <h1 class="h4 mb-0">{{ 'سجل المستخدم' | tr }}: {{ r.user.fullName }}</h1>
              </div>
              <div class="small text-body-secondary dd-rep-meta">{{ 'أُعدّ بواسطة {0}' | tr: [r.generatedBy || '—'] }}<br>{{ r.generatedAt | date:'medium':undefined:i18n.lang() }}</div>
            </header>

            <section class="dd-rep-sec">
              <h2>{{ 'بيانات المستخدم' | tr }}</h2>
              <div class="dd-rep-grid">
                <div><span>{{ 'اسم المستخدم' | tr }}</span><b dir="ltr">{{ r.user.username }}</b></div>
                <div><span>{{ 'الاسم الكامل' | tr }}</span><b>{{ r.user.fullName }}</b></div>
                <div><span>{{ 'البريد الإلكتروني' | tr }}</span><b dir="ltr">{{ r.user.email || '—' }}</b></div>
                <div><span>{{ 'المجموعة' | tr }}</span><b>{{ r.user.group || ('بلا مجموعة' | tr) }}</b></div>
                <div><span>{{ 'الأدوار' | tr }}</span><b>@for (n of r.user.roles; track n) { <span class="dd-rep-chip">{{ label(n) }}</span> }@if (!r.user.roles.length) { {{ 'بلا دور' | tr }} }</b></div>
                <div><span>{{ 'الحالة' | tr }}</span><b>{{ (r.user.isActive ? 'نشط' : 'معطّل') | tr }}</b></div>
                <div><span>{{ 'المصدر' | tr }}</span><b>{{ (r.user.fromDashboard ? 'من لوحة التحكم' : 'محلي') | tr }}</b></div>
                <div><span>{{ 'تاريخ الإنشاء' | tr }}</span><b>{{ r.user.createdAt | date:'mediumDate':undefined:i18n.lang() }}</b></div>
                <div><span>{{ 'عدد الملفات' | tr }}</span><b>{{ r.user.files }}</b></div>
                <div><span>{{ 'المساحة' | tr }}</span><b>{{ fmt(r.user.usedBytes) }} / {{ fmt(r.user.quotaBytes) }}</b></div>
              </div>
            </section>

            <section class="dd-rep-sec">
              <h2>{{ 'ملخص النشاط' | tr }}</h2>
              <div class="dd-rep-stats">
                <div><b>{{ r.summary.total }}</b><span>{{ 'كل السجلات' | tr }}</span></div>
                <div><b>{{ r.summary.logins }}</b><span>{{ 'تسجيلات الدخول' | tr }}</span></div>
                <div><b>{{ r.summary.failedLogins }}</b><span>{{ 'محاولات فاشلة' | tr }}</span></div>
                <div><b>{{ r.summary.downloads }}</b><span>{{ 'تنزيلات' | tr }}</span></div>
                <div><b>{{ r.summary.deletes }}</b><span>{{ 'ملفات محذوفة' | tr }}</span></div>
                <div><b>{{ r.summary.refused }}</b><span>{{ 'عمليات مرفوضة' | tr }}</span></div>
              </div>
              @if (r.summary.firstAt) {
                <div class="small text-body-secondary mt-2">{{ 'أول نشاط' | tr }}: {{ r.summary.firstAt | date:'medium':undefined:i18n.lang() }} · {{ 'آخر نشاط' | tr }}: {{ r.summary.lastAt | date:'medium':undefined:i18n.lang() }}</div>
              }
            </section>

            <section class="dd-rep-sec">
              <h2>{{ 'سجل العمليات' | tr }}@if (r.truncated) { <small class="text-body-secondary fw-normal"> — {{ 'آخر {0} سجل فقط' | tr: [r.records.length] }}</small> }</h2>
              <table class="table table-sm align-middle mb-0 dd-rep-table">
                <thead><tr><th>{{ 'الوقت' | tr }}</th><th>{{ 'الإجراء' | tr }}</th><th>{{ 'التفاصيل' | tr }}</th><th>{{ 'العنوان' | tr }}</th><th>{{ 'النتيجة' | tr }}</th></tr></thead>
                <tbody>
                  @for (a of r.records; track a.id) {
                    <tr>
                      <td class="text-nowrap">{{ a.createdAt | date:'medium':undefined:i18n.lang() }}</td>
                      <td class="text-nowrap fw-medium">{{ actionLabel(a.action) }}</td>
                      <td class="small">{{ a.details }}@if (a.errorMessage) { <span class="text-danger"> · {{ a.errorMessage }}</span> }</td>
                      <td class="small text-nowrap" dir="ltr">{{ a.ipAddress }}</td>
                      <td class="text-center">{{ a.success ? '✔' : '✖' }}</td>
                    </tr>
                  } @empty { <tr><td colspan="5" class="text-center text-body-secondary py-3">{{ 'لا توجد سجلات لهذا المستخدم.' | tr }}</td></tr> }
                </tbody>
              </table>
            </section>
          }
        </div>

        <div class="dd-modal-foot no-print">
          <button type="button" class="btn btn-outline-secondary" (click)="closed.emit()">{{ 'إغلاق' | tr }}</button>
          @if (auth.can('reports.print') && d()) {
            <button type="button" class="btn btn-outline-primary" (click)="exportCsv()" [disabled]="exporting()"><i class="bi bi-filetype-csv me-1"></i>{{ 'تصدير CSV' | tr }}</button>
            <button type="button" class="btn btn-outline-danger" (click)="print()"><i class="bi bi-file-earmark-pdf me-1"></i>{{ 'حفظ PDF' | tr }}</button>
            <button type="button" class="btn btn-primary" (click)="print()"><i class="bi bi-printer me-1"></i>{{ 'طباعة' | tr }}</button>
          }
        </div>
      </div>
    </div>
  `,
})
export class UserReport implements OnInit, OnDestroy {
  i18n = inject(I18nService);
  auth = inject(AuthService);
  private admin = inject(AdminService);

  readonly userId = input.required<number>();
  readonly closed = output<void>();

  d = signal<UserRecordReport | null>(null);
  msg = signal('');
  exporting = signal(false);
  fmt = formatSize;
  label = (n: string) => this.i18n.t(roleLabel(n));
  actionLabel = (a: string) => this.i18n.t(ACTION_LABELS[a] ?? a);

  private oldTitle = document.title;
  private afterPrint = () => { document.title = this.oldTitle; };

  ngOnInit() {
    // while the report is open, printing shows only the report (see shell-extra.css, "has-print-modal")
    document.documentElement.classList.add('has-print-modal');
    window.addEventListener('afterprint', this.afterPrint);
    this.admin.userRecord(this.userId()).subscribe({ next: r => this.d.set(r), error: e => this.msg.set(errMsg(e)) });
  }

  ngOnDestroy() {
    document.documentElement.classList.remove('has-print-modal');
    window.removeEventListener('afterprint', this.afterPrint);
    document.title = this.oldTitle;
  }

  /** the print window's "Save as PDF" proposes the page title as the file name */
  print() {
    const r = this.d();
    this.oldTitle = document.title;
    if (r) document.title = `${this.i18n.t('سجل المستخدم')} - ${r.user.username} - ${new Date().toISOString().slice(0, 10)}`;
    window.print();
  }

  exportCsv() {
    this.exporting.set(true);
    this.admin.userRecordCsv(this.userId()).subscribe({
      next: blob => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = `datadiode-user-${this.d()?.user.username ?? this.userId()}-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
        URL.revokeObjectURL(url);
        this.exporting.set(false);
      },
      error: e => { this.exporting.set(false); this.msg.set(errMsg(e)); },
    });
  }
}
