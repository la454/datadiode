import { Injectable, signal } from '@angular/core';

export type ThemeId = 'light' | 'dark';
/** The two Arabic fonts the user can choose from (Latin letters always use IBM Plex Sans). */
export type FontId = 'simplified' | 'kufi';
export const FONT_OPTIONS: readonly { id: FontId; label: string }[] = [
  { id: 'simplified', label: 'Simplified Arabic' },
  { id: 'kufi', label: 'Kufi' },
];

function read(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}
function write(key: string, value: string) {
  try { localStorage.setItem(key, value); } catch { /* storage blocked: the choice just is not remembered */ }
}

/** Dark mode and the Arabic font. index.html already applied the saved choice before the first paint; this keeps the signals in step. */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  readonly theme = signal<ThemeId>(read('dd_theme') === 'dark' ? 'dark' : 'light');
  readonly font = signal<FontId>(read('dd_font') === 'kufi' ? 'kufi' : 'simplified');
  readonly fonts = FONT_OPTIONS;

  constructor() { this.apply(); }

  toggle() {
    this.theme.set(this.theme() === 'dark' ? 'light' : 'dark');
    write('dd_theme', this.theme());
    this.apply();
  }

  setFont(id: string) {
    this.font.set(id === 'kufi' ? 'kufi' : 'simplified');
    write('dd_font', this.font());
    this.apply();
  }

  private apply() {
    const d = document.documentElement;
    d.setAttribute('data-bs-theme', this.theme());      // Bootstrap 5.3 dark mode
    d.setAttribute('data-theme', this.theme());
    d.setAttribute('data-font', this.font());
  }
}
