import { ChangeDetectionStrategy, Component, booleanAttribute, input, output } from '@angular/core';
import { DropletDirective } from '../directives/droplet.directive';

/**
 * og-button (§3.3): variantes glass | champagne. El press usa la física de gota
 * (composición de ogDroplet); en hover solo cambian luz y sombra.
 */
@Component({
  selector: 'og-button',
  hostDirectives: [DropletDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.og-btn--champagne]': 'variant() === "champagne"',
    '[class.og-btn--disabled]': 'disabled()',
  },
  template: `
    <button
      type="button"
      class="og-btn__native"
      [disabled]="disabled()"
      (click)="pressed.emit()"
    >
      <ng-content />
    </button>
  `,
  styles: `
    :host {
      display: inline-block;
      border-radius: 999px;
      background: var(--og-glass-bg);
      border: 1px solid var(--og-glass-border);
      backdrop-filter: blur(var(--og-glass-blur));
      box-shadow: var(--og-shadow-contact), var(--og-inset-top), var(--og-inset-bottom);
      transition: box-shadow var(--og-t-veil) var(--og-soft), background-color var(--og-t-veil) var(--og-soft), filter var(--og-t-veil) var(--og-soft);
    }
    :host(:hover:not(.og-btn--disabled)) {
      background: var(--og-glass-bg-strong);
      box-shadow: 0 8px 24px -8px var(--og-shadow-color), var(--og-inset-top), var(--og-inset-bottom);
    }
    :host(.og-btn--champagne) {
      background: linear-gradient(180deg, var(--og-gold), var(--og-gold-deep));
      border-color: transparent;
    }
    :host(.og-btn--champagne:hover:not(.og-btn--disabled)) {
      filter: saturate(1.15) brightness(1.06);
      background: linear-gradient(180deg, var(--og-gold), var(--og-gold-deep));
    }
    :host(.og-btn--champagne) .og-btn__native { color: var(--og-gold-ink); font-weight: 600; }
    :host(.og-btn--disabled) { opacity: 0.45; }
    .og-btn__native {
      all: unset;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 11px 22px;
      min-height: 22px;
      font-family: var(--og-font-ui);
      font-size: 0.95rem;
      color: var(--og-ink);
      border-radius: inherit;
    }
    .og-btn__native:focus-visible { outline: 2px solid var(--og-focus); outline-offset: 2px; }
    .og-btn__native:disabled { cursor: not-allowed; }
  `,
})
export class ButtonComponent {
  readonly variant = input<'glass' | 'champagne'>('glass');
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly pressed = output<void>();
}
