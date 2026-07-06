import { ChangeDetectionStrategy, Component, booleanAttribute, input, model } from '@angular/core';

/**
 * og-toggle: el knob viaja con estiramiento de gota scale(1.18, 1/1.18) y se
 * asienta con un solo sobrepaso (§3.2.1: tope 1.18 en viaje).
 */
@Component({
  selector: 'og-toggle',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      type="button"
      class="og-toggle"
      role="switch"
      [attr.aria-checked]="checked()"
      [attr.aria-label]="label() || null"
      [disabled]="disabled()"
      [class.og-toggle--on]="checked()"
      (click)="flip()"
    >
      <span class="og-toggle__track" aria-hidden="true"></span>
      <span class="og-toggle__knob" aria-hidden="true"></span>
    </button>
    @if (label()) {
      <span class="og-toggle__label">{{ label() }}</span>
    }
  `,
  styles: `
    :host { display: inline-flex; align-items: center; gap: 10px; }
    .og-toggle {
      all: unset;
      position: relative;
      width: 52px;
      height: 30px;
      cursor: pointer;
      border-radius: 999px;
    }
    .og-toggle:focus-visible { outline: 2px solid var(--og-gold); outline-offset: 2px; }
    .og-toggle:disabled { opacity: 0.45; cursor: not-allowed; }
    .og-toggle__track {
      position: absolute;
      inset: 0;
      border-radius: 999px;
      background: var(--og-glass-bg);
      border: 1px solid var(--og-glass-border);
      box-shadow: var(--og-inset-top), var(--og-inset-bottom);
      transition: background-color var(--og-t-veil) var(--og-soft), border-color var(--og-t-veil) var(--og-soft);
    }
    .og-toggle--on .og-toggle__track {
      background: linear-gradient(180deg, var(--og-gold), var(--og-gold-deep));
      border-color: transparent;
    }
    .og-toggle__knob {
      position: absolute;
      top: 3px;
      left: 3px;
      width: 24px;
      height: 24px;
      border-radius: 50%;
      background: var(--og-ink);
      box-shadow: 0 2px 6px rgba(0, 0, 0, 0.45);
      /* viaje en dos fases: estira en ruta (keyframe implícito por transición encadenada) */
      transition: transform var(--og-t-settle) var(--og-water-out);
      will-change: transform;
    }
    .og-toggle--on .og-toggle__knob {
      transform: translateX(22px);
      background: var(--og-gold-ink);
    }
    /* estiramiento del knob mientras el gesto está activo (intención, no hover) */
    .og-toggle:active:not(:disabled) .og-toggle__knob {
      transition: transform var(--og-t-react) var(--og-soft);
      transform: scale(1.18, 0.847);
    }
    .og-toggle--on:active:not(:disabled) .og-toggle__knob {
      transform: translateX(22px) scale(1.18, 0.847);
    }
    .og-toggle__label { color: var(--og-ink-dim); font-size: 0.9rem; }
    @media (prefers-reduced-motion: reduce) {
      .og-toggle__knob { transition: transform 150ms linear; }
    }
  `,
})
export class ToggleComponent {
  readonly label = input('');
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly checked = model(false);

  flip(): void {
    if (!this.disabled()) this.checked.set(!this.checked());
  }
}
