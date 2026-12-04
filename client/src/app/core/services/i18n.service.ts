import { Injectable, computed, signal } from '@angular/core';
import { EN } from '../utils/i18n-dict';

export type Lang = 'ar' | 'en';

/**
 * Arabic / English. The Arabic text IS the dictionary key: t('تحديث') answers 'تحديث' in Arabic and 'Refresh' in English
 * (the English side is core/utils/i18n-dict.ts). Text with a variable part uses {0}, {1}: t('من {0} مستخدم', [n]).
 * The server's Arabic messages are translated the same way, so an English user reads English errors too.
 */
@Injectable({ providedIn: 'root' })
export class I18nService {
  readonly lang = signal<Lang>(this.saved());
  readonly isRtl = computed(() => this.lang() === 'ar');

  constructor() { this.apply(); }

  /** Translates a key (an Arabic text). Reading the signal here makes every template that calls it update when the language changes. */
  t(key: string, args?: unknown[]): string {
    let s = this.lang() === 'en' ? (EN[key] ?? key) : key;
    if (args) args.forEach((a, i) => { s = s.split('{' + i + '}').join(String(a)); });
    return s;
  }

  /** The Arabic name or the English name of a thing that has both (roles, permissions). */
  pick(ar: string | null | undefined, en: string | null | undefined): string {
    return (this.lang() === 'ar' ? ar || en : en || ar) ?? '';
  }

  toggle() { this.set(this.lang() === 'ar' ? 'en' : 'ar'); }

  set(l: Lang) {
    this.lang.set(l);
    try { localStorage.setItem('dd_lang', l); } catch { /* storage blocked: the choice just is not remembered */ }
    this.apply();
  }

  private saved(): Lang {
    try { return localStorage.getItem('dd_lang') === 'en' ? 'en' : 'ar'; } catch { return 'ar'; }
  }

  private apply() {
    const d = document.documentElement;
    d.lang = this.lang();
    d.dir = this.lang() === 'ar' ? 'rtl' : 'ltr';
    const css = document.getElementById('bs-css') as HTMLLinkElement | null;
    if (css) css.href = 'css/bootstrap.' + (this.lang() === 'ar' ? 'rtl.' : '') + 'min.css';
  }
}
