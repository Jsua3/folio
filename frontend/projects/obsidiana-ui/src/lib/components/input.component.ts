import { ChangeDetectionStrategy, Component, booleanAttribute, input, model } from '@angular/core';

/** og-input: campo de vidrio con etiqueta; binding con [(value)]. */
@Component({
  selector: 'og-input',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <label class="og-field">
      @if (label()) {
        <span class="og-field__label">{{ label() }}</span>
      }
      <input
        class="og-field__control"
        [type]="type()"
        [placeholder]="placeholder()"
        [disabled]="disabled()"
        [value]="value()"
        (input)="value.set($any($event.target).value)"
      />
      @if (hint()) {
        <span class="og-field__hint">{{ hint() }}</span>
      }
    </label>
  `,
  styles: `
    :host { display: block; }
    .og-field { display: grid; gap: 6px; }
    .og-field__label {
      font-size: 0.82rem;
      color: var(--og-ink-dim);
      letter-spacing: 0.02em;
    }
    .og-field__control {
      appearance: none;
      width: 100%;
      padding: 12px 16px;
      border-radius: 14px;
      border: 1px solid var(--og-glass-border);
      background: var(--og-glass-bg);
      backdrop-filter: blur(var(--og-glass-blur));
      box-shadow: var(--og-inset-top), var(--og-inset-bottom);
      color: var(--og-ink);
      font: inherit;
      transition: border-color var(--og-t-veil) var(--og-soft), background-color var(--og-t-veil) var(--og-soft);
    }
    .og-field__control::placeholder { color: var(--og-ink-faint); }
    .og-field__control:hover:not(:disabled) { background: var(--og-glass-bg-strong); }
    .og-field__control:focus {
      outline: none;
      border-color: var(--og-gold);
      background: var(--og-glass-bg-strong);
    }
    .og-field__control:disabled { opacity: 0.45; }
    .og-field__hint { font-size: 0.75rem; color: var(--og-ink-faint); }
  `,
})
export class InputComponent {
  readonly label = input('');
  readonly placeholder = input('');
  readonly hint = input('');
  readonly type = input('text');
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly value = model('');
}
