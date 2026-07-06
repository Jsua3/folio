import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** og-empty-state: estado vacío sobrio con CTA proyectado (§1.2). */
@Component({
  selector: 'og-empty-state',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="og-empty">
      <span class="og-empty__icon" aria-hidden="true">{{ icon() }}</span>
      <h3 class="og-empty__title">{{ title() }}</h3>
      @if (message()) {
        <p class="og-empty__message">{{ message() }}</p>
      }
      <div class="og-empty__cta"><ng-content /></div>
    </div>
  `,
  styles: `
    .og-empty {
      display: grid;
      justify-items: center;
      gap: 8px;
      padding: 44px 24px;
      text-align: center;
    }
    .og-empty__icon {
      font-size: 2rem;
      opacity: 0.7;
      filter: grayscale(0.3);
    }
    .og-empty__title {
      margin: 0;
      font-size: 1.1rem;
      color: var(--og-ink);
    }
    .og-empty__message {
      margin: 0;
      max-width: 380px;
      font-size: 0.88rem;
      color: var(--og-ink-dim);
    }
    .og-empty__cta { margin-top: 10px; }
  `,
})
export class EmptyStateComponent {
  readonly icon = input('◦');
  readonly title = input('Nada por aquí todavía');
  readonly message = input('');
}
