import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  effect,
  inject,
  input,
  viewChild,
} from '@angular/core';
import type { Chart, ChartConfiguration } from 'chart.js';
import { MotionService } from '../services/motion.service';

/** Paleta dataviz sobria en orden fijo (§3.1). */
export const OG_DATAVIZ = ['#d6b57c', '#7d93a8', '#8ba888', '#b07a5a', '#a8a67c', '#6b7278'];

/**
 * og-chart-frame (§3.3): marco de vidrio + tema Chart.js Obsidiana + tooltips glass.
 * La gráfica se traza UNA sola vez al entrar al viewport (easing suave, 900ms)
 * y luego queda quieta (§8.4).
 */
@Component({
  selector: 'og-chart-frame',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="og-chart">
      @if (title()) {
        <figcaption class="og-chart__title">{{ title() }}</figcaption>
      }
      <div class="og-chart__canvas-wrap" [style.height.px]="height()">
        <canvas #canvas></canvas>
      </div>
    </figure>
  `,
  styles: `
    :host { display: block; }
    .og-chart {
      margin: 0;
      padding: 18px 20px;
      border-radius: var(--og-radius);
      background: var(--og-glass-bg);
      border: 1px solid var(--og-glass-border);
      backdrop-filter: blur(var(--og-glass-blur));
      box-shadow: var(--og-shadow-contact), var(--og-inset-top), var(--og-inset-bottom);
    }
    .og-chart__title {
      font-family: var(--og-font-display);
      font-size: 1rem;
      margin-bottom: 12px;
      color: var(--og-ink);
    }
    .og-chart__canvas-wrap { position: relative; }
  `,
})
export class ChartFrameComponent implements AfterViewInit, OnDestroy {
  readonly title = input('');
  readonly height = input(240);
  readonly config = input.required<ChartConfiguration>();

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly motion = inject(MotionService);
  private chart?: Chart;
  private observer?: IntersectionObserver;
  private rendered = false;

  constructor() {
    effect(() => {
      const config = this.config();
      if (this.rendered && this.chart) {
        this.chart.data = config.data;
        this.chart.update('none'); // actualizaciones en vivo sin re-animar (§8.4)
      }
    });
  }

  ngAfterViewInit(): void {
    this.observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting) && !this.rendered) {
          this.rendered = true;
          this.render();
          this.observer?.disconnect();
        }
      },
      { threshold: 0.2 },
    );
    this.observer.observe(this.canvas().nativeElement);
  }

  private async render(): Promise<void> {
    const { Chart: ChartCtor } = await import('chart.js/auto');
    const config = this.config();
    const ink = '#ece7dd';
    const dim = '#9aa1a8';
    const grid = 'rgba(255, 251, 243, 0.07)';

    // Tema Obsidiana: colores de la paleta fija si el dataset no trae los suyos
    config.data.datasets.forEach((ds, i) => {
      const tone = OG_DATAVIZ[i % OG_DATAVIZ.length];
      ds.borderColor ??= tone;
      ds.backgroundColor ??= config.type === 'line' ? `${tone}33` : tone;
    });

    this.chart = new ChartCtor(this.canvas().nativeElement, {
      ...config,
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: this.motion.reducedMotion()
          ? false
          : { duration: 900, easing: 'easeOutQuart' },
        color: dim,
        font: { family: "'Instrument Sans Variable', 'Instrument Sans', system-ui" },
        scales: ['line', 'bar'].includes(config.type as string)
          ? {
              x: { ticks: { color: dim }, grid: { color: grid } },
              y: { ticks: { color: dim }, grid: { color: grid } },
            }
          : undefined,
        plugins: {
          legend: { labels: { color: dim, usePointStyle: true, boxHeight: 7 } },
          tooltip: {
            backgroundColor: 'rgba(18, 21, 27, 0.88)',
            borderColor: 'rgba(255, 251, 243, 0.14)',
            borderWidth: 1,
            titleColor: ink,
            bodyColor: dim,
            cornerRadius: 12,
            padding: 12,
            displayColors: false,
          },
        },
        ...config.options,
      },
    });
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
    this.chart?.destroy();
  }
}
