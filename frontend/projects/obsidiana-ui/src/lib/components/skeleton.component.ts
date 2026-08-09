import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** og-skeleton: estado de carga con shimmer especular (§1.2). */
@Component({
  selector: 'og-skeleton',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="og-skeleton" [style.width]="width()" [style.height]="height()" [style.border-radius]="radius()" aria-hidden="true"></span>`,
  styles: `
    :host { display: block; }
    .og-skeleton {
      display: block;
      background: var(--og-glass-bg);
      border: 1px solid var(--og-glass-border);   /* borde: cambia de signo */
      position: relative;
      overflow: hidden;
    }
    .og-skeleton::after {
      content: '';
      position: absolute;
      inset: 0;
      transform: translateX(-100%);
      background: linear-gradient(100deg, transparent 30%, var(--og-shimmer) 50%, transparent 70%);
      animation: og-shimmer 1.8s var(--og-water-inout) infinite;
    }
    @keyframes og-shimmer {
      to { transform: translateX(100%); }
    }
    @media (prefers-reduced-motion: reduce) {
      .og-skeleton::after { animation: none; opacity: 0.4; transform: none; }
    }
  `,
})
export class SkeletonComponent {
  readonly width = input('100%');
  readonly height = input('16px');
  readonly radius = input('10px');
}
