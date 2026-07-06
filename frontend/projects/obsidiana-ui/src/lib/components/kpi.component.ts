import {
  ChangeDetectionStrategy,
  Component,
  NgZone,
  OnDestroy,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { MotionService } from '../services/motion.service';

/**
 * og-kpi (§3.3): el número interpola con lerp hacia su objetivo — los valores
 * nunca saltan. Formato es-CO; modo moneda COP sin decimales (§1.3).
 */
@Component({
  selector: 'og-kpi',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="og-kpi">
      <span class="og-kpi__label">{{ label() }}</span>
      <span class="og-kpi__value">{{ formatted() }}</span>
      @if (delta() !== null) {
        <span class="og-kpi__delta" [class.og-kpi__delta--down]="delta()! < 0">
          {{ delta()! >= 0 ? '▲' : '▼' }} {{ deltaAbs() }}%
        </span>
      }
    </div>
  `,
  styles: `
    :host { display: block; }
    .og-kpi { display: grid; gap: 4px; }
    .og-kpi__label {
      font-size: 0.78rem;
      letter-spacing: 0.05em;
      text-transform: uppercase;
      color: var(--og-ink-faint);
    }
    .og-kpi__value {
      font-family: var(--og-font-display);
      font-size: 1.9rem;
      font-weight: 560;
      letter-spacing: -0.01em;
      font-variant-numeric: tabular-nums;
      color: var(--og-ink);
    }
    .og-kpi__delta { font-size: 0.8rem; color: var(--og-dv-3); }
    .og-kpi__delta--down { color: var(--og-dv-4); }
  `,
})
export class KpiComponent implements OnDestroy {
  readonly label = input('');
  readonly value = input(0);
  /** 'entero' | 'cop' (moneda COP $ 1.234.500 sin decimales) */
  readonly format = input<'entero' | 'cop'>('entero');
  readonly delta = input<number | null>(null);

  private readonly motion = inject(MotionService);
  private readonly zone = inject(NgZone);
  private readonly shown = signal(0);
  private rafId = 0;

  private readonly copFormat = new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  });
  private readonly intFormat = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 });

  readonly formatted = () =>
    this.format() === 'cop'
      ? this.copFormat.format(Math.round(this.shown()))
      : this.intFormat.format(Math.round(this.shown()));

  readonly deltaAbs = () => Math.abs(this.delta() ?? 0).toFixed(1);

  constructor() {
    effect(() => {
      const target = this.value();
      cancelAnimationFrame(this.rafId);
      if (this.motion.reducedMotion()) {
        this.shown.set(target);
        return;
      }
      this.zone.runOutsideAngular(() => {
        const tick = () => {
          const next = this.motion.lerp(this.shown(), target, 0.12);
          if (Math.abs(next - target) < 0.5) {
            this.zone.run(() => this.shown.set(target));
            return;
          }
          this.zone.run(() => this.shown.set(next));
          this.rafId = requestAnimationFrame(tick);
        };
        this.rafId = requestAnimationFrame(tick);
      });
    });
  }

  ngOnDestroy(): void {
    cancelAnimationFrame(this.rafId);
  }
}
