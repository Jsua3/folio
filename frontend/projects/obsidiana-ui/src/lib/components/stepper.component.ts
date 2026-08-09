import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';

/**
 * og-stepper: cabecera de asistente por pasos (onboarding de Atrio, import de Cauce).
 * La línea de progreso fluye con scaleX (transform, nunca width).
 */
@Component({
  selector: 'og-stepper',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ol class="og-stepper">
      @for (step of steps(); track $index; let i = $index) {
        <li
          class="og-stepper__step"
          [class.og-stepper__step--done]="i < current()"
          [class.og-stepper__step--active]="i === current()"
        >
          <button type="button" class="og-stepper__dot" (click)="goTo(i)" [attr.aria-label]="'Paso ' + (i + 1) + ': ' + step">
            @if (i < current()) { ✓ } @else { {{ i + 1 }} }
          </button>
          <span class="og-stepper__label">{{ step }}</span>
          @if (i < steps().length - 1) {
            <span class="og-stepper__line" aria-hidden="true">
              <span class="og-stepper__line-fill" [style.transform]="'scaleX(' + (i < current() ? 1 : 0) + ')'"></span>
            </span>
          }
        </li>
      }
    </ol>
  `,
  styles: `
    .og-stepper {
      display: flex;
      align-items: flex-start;
      list-style: none;
      margin: 0;
      padding: 0;
    }
    .og-stepper__step {
      position: relative;
      display: grid;
      justify-items: center;
      gap: 6px;
      flex: 1;
    }
    .og-stepper__dot {
      all: unset;
      cursor: pointer;
      width: 34px;
      height: 34px;
      display: grid;
      place-items: center;
      border-radius: 50%;
      font-size: 0.82rem;
      color: var(--og-ink-dim);
      background: var(--og-glass-bg);
      border: 1px solid var(--og-glass-border);
      backdrop-filter: blur(var(--og-glass-blur));
      box-shadow: var(--og-inset-top), var(--og-inset-bottom);
      transition: background-color var(--og-t-veil) var(--og-soft), color var(--og-t-veil) var(--og-soft), border-color var(--og-t-veil) var(--og-soft);
    }
    .og-stepper__dot:focus-visible { outline: 2px solid var(--og-focus); outline-offset: 2px; }
    .og-stepper__step--active .og-stepper__dot {
      color: var(--og-gold-text);
      border-color: var(--og-gold-text);
    }
    .og-stepper__step--done .og-stepper__dot {
      color: var(--og-gold-ink);
      background: linear-gradient(180deg, var(--og-gold), var(--og-gold-deep));
      border-color: transparent;
    }
    .og-stepper__label {
      font-size: 0.74rem;
      color: var(--og-ink-faint);
      text-align: center;
    }
    .og-stepper__step--active .og-stepper__label { color: var(--og-ink); }
    .og-stepper__line {
      position: absolute;
      top: 17px;
      left: calc(50% + 22px);
      right: calc(-50% + 22px);
      height: 2px;
      /* Pista SIN rellenar del conector entre pasos (el tramo rellenado es
         .og-stepper__line-fill, champagne): mismo rol que la pista del
         slider, y por tanto --og-fill-muted. */
      background: var(--og-fill-muted);
      border-radius: 2px;
      overflow: hidden;
    }
    .og-stepper__line-fill {
      display: block;
      height: 100%;
      background: linear-gradient(90deg, var(--og-gold), var(--og-gold-deep));
      transform-origin: left center;
      transition: transform var(--og-t-settle) var(--og-water-out);
    }
  `,
})
export class StepperComponent {
  readonly steps = input<string[]>([]);
  readonly current = model(0);
  /** Solo permite volver a pasos ya visitados (los futuros los habilita la app). */
  readonly lastIndex = computed(() => this.steps().length - 1);

  goTo(index: number): void {
    if (index <= this.current()) this.current.set(index);
  }

  next(): void {
    if (this.current() < this.lastIndex()) this.current.update((v) => v + 1);
  }

  previous(): void {
    if (this.current() > 0) this.current.update((v) => v - 1);
  }
}
