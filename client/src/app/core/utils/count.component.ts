import { ChangeDetectionStrategy, Component, effect, input, signal } from '@angular/core';

/** A number that counts up from 0 to its value (instant when the visitor prefers reduced motion). Same idea as Learny's dashboard cards. */
@Component({
  selector: 'app-count',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `{{ shown() }}{{ suffix() }}`,
})
export class CountComponent {
  readonly value = input.required<number>();
  readonly suffix = input('');
  readonly shown = signal(0);

  constructor() {
    effect(onCleanup => {
      const target = Number(this.value()) || 0;
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || target === 0) { this.shown.set(target); return; }
      const t0 = performance.now(), ms = 1100;
      let raf = 0;
      const tick = (now: number) => {
        const p = Math.min(1, (now - t0) / ms);
        this.shown.set(Math.round(target * (1 - Math.pow(1 - p, 3))));
        if (p < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
      onCleanup(() => cancelAnimationFrame(raf));
    });
  }
}
