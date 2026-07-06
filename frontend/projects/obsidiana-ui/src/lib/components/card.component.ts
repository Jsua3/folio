import { ChangeDetectionStrategy, Component, booleanAttribute, input } from '@angular/core';
import { GlassDirective } from '../directives/glass.directive';

/** og-card: superficie de vidrio con cabecera opcional. */
@Component({
  selector: 'og-card',
  hostDirectives: [
    { directive: GlassDirective, inputs: ['ogGlassStrong: strong', 'ogGlassHover: hoverable'] },
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (title()) {
      <div class="og-card__head">
        <h3 class="og-card__title">{{ title() }}</h3>
        <div class="og-card__aside"><ng-content select="[aside]" /></div>
      </div>
    }
    <div class="og-card__body"><ng-content /></div>
  `,
  styles: `
    :host {
      display: block;
      padding: 20px 22px;
    }
    .og-card__head {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      margin-bottom: 12px;
    }
    .og-card__title {
      margin: 0;
      font-size: 1.05rem;
      font-weight: 560;
    }
    .og-card__body { position: relative; }
  `,
})
export class CardComponent {
  readonly title = input('');
  readonly strong = input(false, { transform: booleanAttribute });
  readonly hoverable = input(false, { transform: booleanAttribute });
}
