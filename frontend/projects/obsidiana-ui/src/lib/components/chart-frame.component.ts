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
import { ThemeService } from '../services/theme.service';
import { fusionarOpciones } from './chart-frame.util';

/**
 * Paleta dataviz sobria en orden fijo (§3.1), tema OSCURO.
 * Se conserva exportada por compatibilidad; el código nuevo debe usar
 * `ogDataviz()`, que sigue al tema activo.
 */
export const OG_DATAVIZ = ['#d6b57c', '#7d93a8', '#8ba888', '#b07a5a', '#a8a67c', '#868d94'];

/** La rampa dataviz del tema activo, leída de los tokens `--og-dv-*`. */
export function ogDataviz(el?: Element): string[] {
  const raiz = el ?? document.documentElement;
  const estilos = getComputedStyle(raiz);
  return Array.from({ length: 6 }, (_, i) => {
    const v = estilos.getPropertyValue(`--og-dv-${i + 1}`).trim();
    return v || OG_DATAVIZ[i];
  });
}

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
  private readonly theme = inject(ThemeService);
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

    // Cambio de tema: se actualizan colores y se llama update('none').
    // La gráfica NO se vuelve a trazar — Motion Spec exige un único trazado (rector §3.2).
    effect(() => {
      const tema = this.theme.temaEfectivo();
      if (!this.rendered || !this.chart) return;
      void tema;
      const rampa = ogDataviz(this.canvas().nativeElement);
      // this.chart.config.type existe en runtime (lo expone la clase Config
      // interna de Chart.js), pero su tipo público es una unión donde una de
      // las ramas no declara `type`; this.config().type es la misma
      // informacion, ya tipada, sin necesitar un cast inseguro.
      const tipo = this.config().type as string;
      this.chart.data.datasets.forEach((ds, i) => {
        const tone = rampa[i % rampa.length];
        ds.borderColor = tone;
        ds.backgroundColor = tipo === 'line' ? `${tone}33` : tone;
      });
      // Misma fusión profunda que en render(): un Object.assign pelado
      // reemplaza `scales` y `plugins` ENTEROS y se lleva por delante lo que
      // el llamador puso en config.options (un `y.max`, un tooltip propio).
      // Era el bug de Pulso reintroducido en la única ruta que fusionarOpciones
      // no cubría — y solo se notaba al cambiar de tema, no al cargar.
      Object.assign(
        this.chart.options,
        fusionarOpciones(this.opcionesDeTema(tipo), this.config().options),
      );
      this.chart.update('none');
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

  /** Lee del DOM los colores del tema activo. Chart.js no entiende var(). */
  private paleta(): { ink: string; dim: string; grid: string; panel: string; borde: string } {
    const e = getComputedStyle(this.canvas().nativeElement);
    const leer = (t: string, defecto: string) => e.getPropertyValue(t).trim() || defecto;
    return {
      ink: leer('--og-ink', '#ece7dd'),
      dim: leer('--og-ink-dim', '#9aa1a8'),
      grid: leer('--og-grid', 'rgba(255, 251, 243, 0.07)'),
      panel: leer('--og-bg-1', '#12151b'),
      borde: leer('--og-glass-border', 'rgba(255, 251, 243, 0.14)'),
    };
  }

  private opcionesDeTema(tipo: string): Record<string, unknown> {
    const { ink, dim, grid, panel, borde } = this.paleta();
    return {
      color: dim,
      scales: ['line', 'bar'].includes(tipo)
        ? {
            x: { ticks: { color: dim }, grid: { color: grid } },
            y: { ticks: { color: dim }, grid: { color: grid } },
          }
        : undefined,
      plugins: {
        legend: { labels: { color: dim, usePointStyle: true, boxHeight: 7 } },
        tooltip: {
          backgroundColor: panel,
          borderColor: borde,
          borderWidth: 1,
          titleColor: ink,
          bodyColor: dim,
          cornerRadius: 12,
          padding: 12,
          displayColors: false,
        },
      },
    };
  }

  private async render(): Promise<void> {
    const { Chart: ChartCtor } = await import('chart.js/auto');
    const config = this.config();
    const rampa = ogDataviz(this.canvas().nativeElement);

    // Tema Obsidiana: colores de la rampa del tema activo si el dataset no trae los suyos
    config.data.datasets.forEach((ds, i) => {
      const tone = rampa[i % rampa.length];
      ds.borderColor ??= tone;
      ds.backgroundColor ??= config.type === 'line' ? `${tone}33` : tone;
    });

    const opcionesBase = {
      responsive: true,
      maintainAspectRatio: false,
      animation: this.motion.reducedMotion() ? false : { duration: 900, easing: 'easeOutQuart' },
      font: { family: "'Instrument Sans Variable', 'Instrument Sans', system-ui" },
      ...this.opcionesDeTema(config.type as string),
    };

    this.chart = new ChartCtor(this.canvas().nativeElement, {
      ...config,
      // Fusión profunda deliberada: un `scales` o `plugins` que venga en
      // config.options NO debe borrar los colores del tema (bug real en Pulso).
      options: fusionarOpciones(opcionesBase, config.options) as ChartConfiguration['options'],
    });
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
    this.chart?.destroy();
  }
}
