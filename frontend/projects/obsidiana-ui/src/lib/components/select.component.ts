import { ChangeDetectionStrategy, Component, booleanAttribute, input, model } from '@angular/core';

export interface OgOption {
  value: string;
  label: string;
}

/** og-select: select nativo (accesible por defecto) vestido de vidrio. */
@Component({
  selector: 'og-select',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <label class="og-field">
      @if (label()) {
        <span class="og-field__label">{{ label() }}</span>
      }
      <span class="og-field__wrap">
        <select
          class="og-field__control"
          [disabled]="disabled()"
          [value]="value()"
          (change)="value.set($any($event.target).value)"
        >
          @for (option of options(); track option.value) {
            <option [value]="option.value" [selected]="option.value === value()">{{ option.label }}</option>
          }
        </select>
        <span class="og-field__chevron" aria-hidden="true">▾</span>
      </span>
    </label>
  `,
  styles: `
    :host { display: block; }
    .og-field { display: grid; gap: 6px; }
    .og-field__label { font-size: 0.82rem; color: var(--og-ink-dim); letter-spacing: 0.02em; }
    .og-field__wrap { position: relative; display: block; }
    .og-field__control {
      appearance: none;
      width: 100%;
      padding: 12px 40px 12px 16px;
      border-radius: 14px;
      border: 1px solid var(--og-glass-border);
      background: var(--og-glass-bg);
      backdrop-filter: blur(var(--og-glass-blur));
      box-shadow: var(--og-inset-top), var(--og-inset-bottom);
      color: var(--og-ink);
      font: inherit;
      cursor: pointer;
      transition: border-color var(--og-t-veil) var(--og-soft), background-color var(--og-t-veil) var(--og-soft);
    }
    .og-field__control:hover:not(:disabled) { background: var(--og-glass-bg-strong); }
    .og-field__control:focus { outline: none; border-color: var(--og-gold); }
    .og-field__control:disabled { opacity: 0.45; cursor: not-allowed; }
    .og-field__control option { background: var(--og-bg-1); color: var(--og-ink); }
    .og-field__chevron {
      position: absolute;
      right: 16px;
      top: 50%;
      transform: translateY(-50%);
      color: var(--og-ink-dim);
      pointer-events: none;
    }
  `,
})
export class SelectComponent {
  readonly label = input('');
  readonly options = input<OgOption[]>([]);
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly value = model('');
}
