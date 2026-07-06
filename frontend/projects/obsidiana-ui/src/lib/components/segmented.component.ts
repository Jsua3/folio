import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  effect,
  inject,
  input,
  model,
  viewChild,
} from '@angular/core';
import { MotionService } from '../services/motion.service';
import { OgOption } from './select.component';

/**
 * og-segmented: el indicador líquido fluye entre opciones — translate con
 * estiramiento máx 1.15 en ruta y UN asentamiento (§3.2.1, indicador líquido).
 */
@Component({
  selector: 'og-segmented',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="og-seg" role="tablist" #track>
      <span class="og-seg__indicator" #indicator aria-hidden="true"></span>
      @for (option of options(); track option.value) {
        <button
          type="button"
          role="tab"
          class="og-seg__option"
          [attr.aria-selected]="option.value === value()"
          [class.og-seg__option--active]="option.value === value()"
          (click)="value.set(option.value)"
        >
          {{ option.label }}
        </button>
      }
    </div>
  `,
  styles: `
    :host { display: inline-block; }
    .og-seg {
      position: relative;
      display: inline-flex;
      gap: 4px;
      padding: 4px;
      border-radius: 999px;
      background: var(--og-glass-bg);
      border: 1px solid var(--og-glass-border);
      backdrop-filter: blur(var(--og-glass-blur));
      box-shadow: var(--og-inset-top), var(--og-inset-bottom);
    }
    .og-seg__indicator {
      position: absolute;
      top: 4px;
      bottom: 4px;
      left: 0;
      width: 40px;
      border-radius: 999px;
      background: linear-gradient(180deg, var(--og-gold), var(--og-gold-deep));
      transform-origin: center;
      will-change: transform;
      opacity: 0;
    }
    .og-seg__option {
      all: unset;
      position: relative;
      cursor: pointer;
      padding: 8px 18px;
      border-radius: 999px;
      font-size: 0.88rem;
      color: var(--og-ink-dim);
      transition: color var(--og-t-veil) var(--og-soft);
    }
    .og-seg__option:focus-visible { outline: 2px solid var(--og-gold); outline-offset: 2px; }
    .og-seg__option--active { color: var(--og-gold-ink); font-weight: 600; }
  `,
})
export class SegmentedComponent implements AfterViewInit {
  readonly options = input<OgOption[]>([]);
  readonly value = model('');

  private readonly track = viewChild.required<ElementRef<HTMLElement>>('track');
  private readonly indicator = viewChild.required<ElementRef<HTMLElement>>('indicator');
  private readonly motion = inject(MotionService);
  private ready = false;

  constructor() {
    effect(() => {
      this.value(); // reaccionar al cambio de selección
      if (this.ready) this.flow(true);
    });
  }

  ngAfterViewInit(): void {
    this.ready = true;
    this.flow(false);
  }

  /** Mueve el indicador: estira ≤ 1.15 en ruta, un solo asentamiento al llegar. */
  private flow(animate: boolean): void {
    const trackEl = this.track().nativeElement;
    const active = trackEl.querySelector<HTMLElement>('.og-seg__option--active');
    const ind = this.indicator().nativeElement;
    if (!active) {
      ind.style.opacity = '0';
      return;
    }
    const x = active.offsetLeft;
    const w = active.offsetWidth;
    ind.style.opacity = '1';
    ind.style.width = `${w}px`; // medida discreta, no animada (§3.2.6)

    if (!animate || this.motion.reducedMotion()) {
      ind.style.transition = animate ? 'transform 150ms linear' : 'none';
      ind.style.transform = `translateX(${x}px)`;
      return;
    }
    // fase 1: viaje con estiramiento (react) — fase 2: asentamiento water-out
    ind.style.transition = `transform ${this.motion.tReact}ms ${this.motion.soft}`;
    ind.style.transform = `translateX(${x}px) scale(1.15, 0.87)`;
    setTimeout(() => {
      ind.style.transition = `transform ${this.motion.tSettle}ms ${this.motion.waterOut}`;
      ind.style.transform = `translateX(${x}px) scale(1, 1)`;
    }, this.motion.tReact);
  }
}
