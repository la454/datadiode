import { Pipe, PipeTransform, inject } from '@angular/core';
import { I18nService } from '../services/i18n.service';

/** {{ 'نص عربي' | tr }} or {{ 'من {0} مستخدم' | tr: [count] }} - the text in the language the user picked. Impure so it follows the language switch. */
@Pipe({ name: 'tr', pure: false })
export class TrPipe implements PipeTransform {
  private i18n = inject(I18nService);
  transform(key: string, args?: unknown[]): string { return this.i18n.t(key, args); }
}
