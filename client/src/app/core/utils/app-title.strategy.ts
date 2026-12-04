import { Injectable, effect, inject, signal } from '@angular/core';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { I18nService } from '../services/i18n.service';

/** The browser tab title: the page name (a dictionary key) + the product name, in the language the user picked, and it follows a language switch. */
@Injectable({ providedIn: 'root' })
export class AppTitleStrategy extends TitleStrategy {
  private i18n = inject(I18nService);
  private page = signal<string | undefined>(undefined);

  constructor() {
    super();
    effect(() => {
      const p = this.page();
      document.title = (p ? this.i18n.t(p) + ' · ' : '') + this.i18n.t('ناقل الملفات الآمن');
    });
  }

  override updateTitle(snapshot: RouterStateSnapshot) { this.page.set(this.buildTitle(snapshot)); }
}
