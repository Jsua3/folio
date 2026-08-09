import { ChangeDetectionStrategy, Component, computed, input, numberAttribute } from '@angular/core';

let liquidSeq = 0;

/**
 * og-progress-liquid (§3.3): anillo con "nivel de agua" — SVG clipPath con onda
 * de amplitud 1.5% en ciclo lento de 6s. Viva, pero serena (§10.3).
 */
@Component({
  selector: 'og-progress-liquid',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="og-liquid" [style.width.px]="size()" [style.height.px]="size()" role="img"
         [attr.aria-label]="label() + ': ' + pct() + '%'">
      <svg [attr.viewBox]="'0 0 100 100'" class="og-liquid__svg" aria-hidden="true">
        <defs>
          <clipPath [attr.id]="clipId">
            <!-- onda: amplitud 1.5 de 100 (1.5%), dos crestas, se desplaza en 6s -->
            <path class="og-liquid__wave"
              d="M -100 0
                 Q -87.5 -1.5, -75 0 T -50 0 T -25 0 T 0 0 T 25 0 T 50 0 T 75 0 T 100 0
                 L 100 120 L -100 120 Z" />
          </clipPath>
        </defs>
        <circle cx="50" cy="50" r="46" class="og-liquid__vessel" />
        <g [attr.clip-path]="'url(#' + clipId + ')'" [style.transform]="'translateY(' + waterY() + 'px)'" class="og-liquid__water-level">
          <circle cx="50" cy="50" r="44" class="og-liquid__water" [style.transform]="'translateY(' + (-waterY()) + 'px)'" />
        </g>
        <circle cx="50" cy="50" r="46" class="og-liquid__rim" />
      </svg>
      <div class="og-liquid__center og-liquid__center--fuera" aria-hidden="true">
        <span class="og-liquid__pct">{{ pct() }}%</span>
        @if (label()) {
          <span class="og-liquid__label">{{ label() }}</span>
        }
      </div>
      <div class="og-liquid__center og-liquid__center--dentro" aria-hidden="true"
           [style.clip-path]="'inset(' + waterY() + '% 0 0 0)'">
        <span class="og-liquid__pct">{{ pct() }}%</span>
        @if (label()) {
          <span class="og-liquid__label">{{ label() }}</span>
        }
      </div>
    </div>
  `,
  styles: `
    :host { display: inline-block; }
    .og-liquid { position: relative; }
    .og-liquid__svg { width: 100%; height: 100%; }
    .og-liquid__vessel {
      fill: var(--og-glass-bg);
      stroke: var(--og-glass-border);
      stroke-width: 1;
    }
    .og-liquid__water-level {
      transition: transform var(--og-t-settle) var(--og-water-out);
    }
    .og-liquid__water {
      fill: var(--og-tint-accent, var(--og-gold));
      opacity: 0.82;
      transition: transform var(--og-t-settle) var(--og-water-out);
    }
    .og-liquid__wave {
      animation: og-wave 6s linear infinite;   /* ciclo lento: serena */
    }
    @keyframes og-wave {
      from { transform: translateX(0); }
      to { transform: translateX(100px); }
    }
    .og-liquid__rim {
      fill: none;
      stroke: var(--og-glass-border);
      stroke-width: 1.5;
    }
    .og-liquid__center {
      position: absolute;
      inset: 0;
      display: grid;
      place-content: center;
      justify-items: center;
      gap: 1px;
      text-align: center;
      pointer-events: none;
    }
    /* La capa de dentro se recorta al nivel del agua y transiciona con él:
       no hay blend, así que el color es explícito y predecible en ambos temas. */
    .og-liquid__center--dentro {
      transition: clip-path var(--og-t-settle) var(--og-water-out);
    }
    .og-liquid__center--fuera .og-liquid__pct { color: var(--og-ink); }
    .og-liquid__center--dentro .og-liquid__pct { color: var(--og-gold-ink); }
    .og-liquid__center--fuera .og-liquid__label { color: var(--og-ink-dim); }
    .og-liquid__center--dentro .og-liquid__label { color: var(--og-gold-ink); opacity: 0.75; }
    .og-liquid__pct {
      font-family: var(--og-font-display);
      font-size: 1.1rem;
      font-variant-numeric: tabular-nums;
    }
    .og-liquid__label {
      font-size: 0.62rem;
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }
    @media (prefers-reduced-motion: reduce) {
      .og-liquid__wave { animation: none; }
    }
  `,
})
export class ProgressLiquidComponent {
  /** Valor 0..1. */
  readonly value = input(0, { transform: (v: unknown) => numberAttribute(v, 0) });
  readonly label = input('');
  readonly size = input(120, { transform: numberAttribute });

  protected readonly clipId = `og-liquid-clip-${++liquidSeq}`;
  readonly pct = computed(() => Math.round(Math.min(1, Math.max(0, this.value())) * 100));
  /** El nivel: 0% → agua bajo el vaso (y=100), 100% → llena (y=4). */
  readonly waterY = computed(() => 100 - Math.min(1, Math.max(0, this.value())) * 96);
}
