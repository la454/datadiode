import { I18nService } from '../core/services/i18n.service';
import { ThemeService } from '../core/services/theme.service';
import { TrPipe } from '../core/utils/tr.pipe';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../core/services';
import { roleLabel } from '../core/utils/format';

interface NavItem { path: string; label: string; icon: string; need?: string; n?: number; }
interface NavGroup { title: string; icon: string; items: NavItem[]; }

function saved(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}
function save(key: string, value: string) {
  try { localStorage.setItem(key, value); } catch { /* storage blocked: the choice just is not remembered */ }
}

/**
 * The app frame: a black top navbar (logo on the left) and a black navigation pane on the right. The menu shows only what the
 * signed-in user's permissions allow (the server checks the same permission on every request).
 */
@Component({
  selector: 'app-shell',
  imports: [TrPipe, RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <header class="dd-topbar">
      <!-- left: menu button (phones), sign out, the user, the secure-transfer tag -->
      <button type="button" class="dd-tb-btn dd-tb-menu" (click)="open.set(true)" [attr.aria-label]="'فتح القائمة' | tr"><i class="bi bi-list"></i></button>
      <button type="button" class="dd-tb-btn dd-logout" (click)="auth.logout()" [title]="'تسجيل الخروج' | tr" [attr.aria-label]="'تسجيل الخروج' | tr"><i class="bi bi-box-arrow-right"></i></button>
      <span class="dd-user">
        <span class="dd-av">{{ auth.initials() }}</span>
        <span class="dd-user-t"><b>{{ auth.displayName() }}</b><small>{{ roleText() }}</small></span>
      </span>
      <span class="dd-secure d-none d-lg-inline-flex"><i class="bi bi-shield-lock"></i>{{ 'نقل آمن أحادي الاتجاه' | tr }}</span>
      <span class="dd-sp"></span>
      <!-- right: the words, then the logo at the far right edge (two separate pieces, both open the home page) -->
      <a class="dd-brand-t" routerLink="/home" [title]="'الرئيسية' | tr"><b>{{ 'ناقل الملفات الآمن' | tr }}</b><small>{{ 'Data Diode' | tr }}</small></a>
      <a class="dd-logolink" routerLink="/home" [title]="'الرئيسية' | tr" [attr.aria-label]="'الرئيسية' | tr">
        <span class="dd-logowrap"><img class="dd-logo" src="logo.png" [alt]="'ناقل الملفات الآمن' | tr"></span>
      </a>
    </header>

    <div class="dd-layout" [class.mini]="collapsed()">
      <main class="dd-main" [class.full]="isHome()"><router-outlet /></main>

      <aside class="dd-pane" [class.open]="open()" [attr.aria-label]="'القائمة' | tr">
        <div class="dd-hello"><small>{{ 'مرحبًا بعودتك' | tr }}</small><b>{{ firstName() }}</b></div>
        <div class="dd-status">
          <span class="dd-pulse"></span>
          <span class="dd-status-t">
            <b>{{ 'جلسة آمنة' | tr }}</b>
            <small>{{ auth.user()?.fromDashboard ? ('تم الدخول عبر لوحة التحكم' | tr) : ('مشفّرة · يتم تسجيل الوصول' | tr) }}</small>
          </span>
        </div>

        <nav (click)="open.set(false)" (mousemove)="spot($event)">
          @for (g of visible(); track g.title) {
            <div class="dd-sec" [class.shut]="isShut(g.title)">
              <button type="button" class="dd-group" (click)="toggleGroup(g.title); $event.stopPropagation()"
                      [attr.aria-expanded]="!isShut(g.title)" [attr.title]="collapsed() ? (g.title | tr) : null">
                <span class="dd-gicon"><i class="bi bi-{{ g.icon }}"></i></span>
                <span class="dd-gtitle">{{ g.title | tr }}</span>
                <span class="dd-gcount">{{ g.items.length }}</span>
                <i class="dd-chev" aria-hidden="true"></i>
              </button>
              <div class="dd-items"><div class="dd-items-in">
                @for (i of g.items; track i.path) {
                  <a [routerLink]="i.path" routerLinkActive="active" [attr.title]="collapsed() ? (i.label | tr) : null" [style.animation-delay.s]="0.05 + i.n * 0.045">
                    <span class="dd-ico"><i class="bi bi-{{ i.icon }}"></i></span><span class="dd-lbl">{{ i.label | tr }}</span>
                  </a>
                }
              </div></div>
            </div>
          }
        </nav>

        <button type="button" class="dd-fold" (click)="toggleCollapsed()" [attr.title]="collapsed() ? ('توسيع القائمة' | tr) : ('طيّ القائمة' | tr)">
          <span class="dd-ico"><i class="bi" [class.bi-layout-sidebar-inset-reverse]="!collapsed()" [class.bi-layout-sidebar-reverse]="collapsed()"></i></span>
          <span class="dd-lbl">{{ collapsed() ? ('توسيع القائمة' | tr) : ('طيّ القائمة' | tr) }}</span>
        </button>

        <div class="dd-prefs">
          <button type="button" class="dd-pref dd-pref-btn" (click)="theme.toggle()" [attr.title]="(theme.theme() === 'dark' ? 'الوضع النهاري' : 'الوضع الليلي') | tr">
            <span class="dd-ico"><i class="bi" [class.bi-sun]="theme.theme() === 'dark'" [class.bi-moon-stars]="theme.theme() !== 'dark'"></i></span>
            <span class="dd-lbl">{{ (theme.theme() === 'dark' ? 'الوضع النهاري' : 'الوضع الليلي') | tr }}</span>
          </button>
          <button type="button" class="dd-pref dd-pref-btn" (click)="i18n.toggle()" [attr.title]="'اللغة' | tr">
            <span class="dd-ico"><i class="bi bi-translate"></i></span>
            <span class="dd-lbl">{{ 'اللغة' | tr }}</span><span class="dd-chip">{{ i18n.lang() === 'ar' ? 'English' : 'العربية' }}</span>
          </button>
          <div class="dd-pref dd-pref-font">
            <span class="dd-ico"><i class="bi bi-fonts"></i></span><span class="dd-lbl">{{ 'الخط' | tr }}</span>
            <select class="dd-select" [value]="theme.font()" (change)="theme.setFont($any($event.target).value)" [attr.aria-label]="'الخط' | tr">
              @for (f of theme.fonts; track f.id) { <option [value]="f.id" [selected]="f.id === theme.font()">{{ f.label }}</option> }
            </select>
          </div>
        </div>

        <div class="dd-me">
          <span class="dd-av lg">{{ auth.initials() }}</span>
          <div class="dd-me-t">
            <b class="text-truncate">{{ auth.displayName() }}</b>
            @if (auth.user()?.email; as mail) { <small class="text-truncate" dir="ltr">{{ mail }}</small> }
            <span class="dd-role">{{ roleText() }}</span>
          </div>
        </div>
      </aside>
      @if (open()) { <div class="dd-scrim" (click)="open.set(false)"></div> }
    </div>
  `,
})
export class Shell {
  i18n = inject(I18nService);
  theme = inject(ThemeService);
  auth = inject(AuthService);
  private router = inject(Router);

  open = signal(false);
  collapsed = signal(saved('dd_sb_mini') === '1');
  private url = signal(this.router.url);
  isHome = computed(() => this.url().split('?')[0] === '/home');

  /** feeds the pointer position to the hovered menu item so its light follows the cursor */
  spot(ev: MouseEvent) {
    const a = (ev.target as HTMLElement).closest('a');
    if (!a) return;
    const r = a.getBoundingClientRect();
    a.style.setProperty('--mx', (ev.clientX - r.left) + 'px');
    a.style.setProperty('--my', (ev.clientY - r.top) + 'px');
  }

  private shut = signal<Set<string>>(this.savedShut());
  isShut(title: string) { return this.shut().has(title) && !this.collapsed(); }
  toggleGroup(title: string) {
    if (this.collapsed()) return;
    const next = new Set(this.shut());
    if (!next.delete(title)) next.add(title);
    this.shut.set(next);
    save('dd_sb_shut', JSON.stringify([...next]));
  }
  toggleCollapsed() {
    const v = !this.collapsed();
    this.collapsed.set(v);
    save('dd_sb_mini', v ? '1' : '0');
  }
  private savedShut(): Set<string> {
    try { return new Set<string>(JSON.parse(saved('dd_sb_shut') ?? '[]')); } catch { return new Set<string>(); }
  }

  readonly firstName = computed(() => (this.auth.displayName().trim().split(/\s+/)[0]) || '');
  readonly roleText = computed(() => {
    const roles = this.auth.access()?.roles ?? [];
    return roles.length ? roles.map(r => this.i18n.t(roleLabel(r))).join(' · ') : this.i18n.t(roleLabel(this.auth.role() || 'None'));
  });

  private readonly groups: NavGroup[] = [
    { title: 'نظرة عامة', icon: 'grid-1x2', items: [
      { path: '/files', label: 'ملفاتي', icon: 'folder2-open', need: 'files.view' },
      { path: '/reports', label: 'التقارير', icon: 'bar-chart-line', need: 'reports.view' },
    ] },
    { title: 'الإدارة', icon: 'people', items: [
      { path: '/users', label: 'المستخدمون والمجموعات', icon: 'people', need: 'users.manage' },
    ] },
    { title: 'الأمان', icon: 'shield-lock', items: [
      { path: '/roles', label: 'الأدوار والصلاحيات', icon: 'shield-check', need: 'roles.manage' },
      { path: '/user-roles', label: 'المستخدمون والأدوار', icon: 'person-gear', need: 'userroles.manage' },
      { path: '/audit', label: 'سجل التدقيق', icon: 'journal-text', need: 'audit.view' },
    ] },
  ];

  /** the menu the signed-in user may see: items without permission are hidden, empty sections disappear; items are numbered for the staggered entrance */
  readonly visible = computed(() => {
    let n = 0;
    return this.groups
      .map(g => ({ ...g, items: g.items.filter(i => !i.need || this.auth.can(i.need)).map(i => ({ ...i, n: n++ })) }))
      .filter(g => g.items.length > 0);
  });

  constructor() {
    this.router.events.pipe(takeUntilDestroyed()).subscribe(e => {
      if (e instanceof NavigationEnd) { this.url.set(e.urlAfterRedirects); this.open.set(false); }
    });
  }
}
