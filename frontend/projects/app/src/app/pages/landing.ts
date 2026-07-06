import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  ButtonComponent,
  GlassDirective,
  RevealDirective,
  ScrollStory,
  ScrollStoryService,
} from 'obsidiana-ui';

/**
 * Landing pública con scrollytelling (§5.1): hero + capítulos pineados con
 * ScrollStoryService — el problema → el momento firma (drag líquido) → la IA
 * en acción → CTA "Probar demo". Todo con transform/opacity y lerp (§3.2).
 */
@Component({
  selector: 'app-landing',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonComponent, GlassDirective, RevealDirective, RouterLink],
  template: `
    <main class="landing">
      <!-- HERO -->
      <section class="hero">
        <p class="hero__kicker" ogReveal>Colección Líquida · 04</p>
        <h1 class="hero__titulo" ogReveal [ogReveal]="80">
          Folio<em>.</em>
        </h1>
        <p class="hero__pitch" ogReveal [ogReveal]="160">
          Clientes, pipeline de ventas, cotizaciones y facturas en PDF.<br />
          El sistema operativo comercial de tu pyme.
        </p>
        <div class="hero__cta" ogReveal [ogReveal]="240">
          <a routerLink="/login">
            <og-button variant="champagne">Probar demo</og-button>
          </a>
          <a routerLink="/login" class="hero__cred">admin&#64;cumbre.demo · Demo123!</a>
        </div>
      </section>

      <!-- CAPÍTULOS PINEADOS -->
      <section #historia class="historia">
        <div class="historia__viewport">
          <!-- Capítulo 1: el problema -->
          <article class="capitulo" [class.capitulo--activo]="paso() === 0">
            <h2 class="capitulo__titulo">Tu operación comercial vive<br />en siete archivos distintos.</h2>
            <p class="capitulo__texto">
              Los clientes en una hoja de cálculo, las cotizaciones en documentos sueltos,
              las facturas en plantillas que nadie versiona y la cartera… en la memoria de alguien.
            </p>
            <div class="capitulo__caos">
              <span class="caos__chip" style="--r: -6deg">clientes_FINAL_v3.xlsx</span>
              <span class="caos__chip" style="--r: 4deg">cotizacion_cafe_ULTIMA.docx</span>
              <span class="caos__chip" style="--r: -3deg">facturas2026.pdf</span>
              <span class="caos__chip" style="--r: 7deg">¿quién debe qué?</span>
            </div>
          </article>

          <!-- Capítulo 2: momento firma — drag líquido -->
          <article class="capitulo" [class.capitulo--activo]="paso() === 1">
            <h2 class="capitulo__titulo">Un pipeline que se mueve<br />como el agua.</h2>
            <p class="capitulo__texto">
              Arrastra una oportunidad y el vidrio responde: la tarjeta se inclina con tu
              velocidad, la columna destino se ilumina y todo se asienta en un solo gesto.
            </p>
            <div class="demo-kanban" ogGlass>
              <div class="demo-kanban__col" [class.demo-kanban__col--activa]="progresoTarjeta() <= 0.45">
                <span class="demo-kanban__etiqueta">Propuesta</span>
              </div>
              <div class="demo-kanban__col" [class.demo-kanban__col--destino]="progresoTarjeta() > 0.45">
                <span class="demo-kanban__etiqueta">Negociación</span>
              </div>
              <div class="demo-kanban__tarjeta" [style.transform]="transformTarjeta()">
                <strong>Motor de reservas en línea</strong>
                <span>Hotel Mirador de Salento</span>
                <span class="demo-kanban__valor">$ 9.800.000</span>
              </div>
            </div>
          </article>

          <!-- Capítulo 3: la IA en acción -->
          <article class="capitulo" [class.capitulo--activo]="paso() === 2">
            <h2 class="capitulo__titulo">La IA que asiste,<br />no la que decide.</h2>
            <p class="capitulo__texto">
              Resumen del cliente en 5 líneas, borrador de email de seguimiento y score
              FRÍO/TIBIO/CALIENTE — siempre con tus datos estructurados, nunca a ciegas.
            </p>
            <div class="demo-ia" ogGlass>
              <span class="demo-ia__score">CALIENTE</span>
              <ul class="demo-ia__razones">
                <li>En NEGOCIACIÓN desde hace 6 días</li>
                <li>Última actividad: reunión hace 2 días</li>
                <li>4 actividades en los últimos 30 días</li>
              </ul>
              <p class="demo-ia__nota">El borrador se edita antes de enviarse. Siempre.</p>
            </div>
          </article>
        </div>
      </section>

      <!-- CTA FINAL -->
      <section class="cierre" ogGlass ogGlassStrong>
        <h2 class="cierre__titulo" ogReveal>Pruébalo con datos reales de demo.</h2>
        <p class="cierre__texto" ogReveal [ogReveal]="70">
          Cumbre Digital SAS te espera con 24 clientes, un embudo vivo y cartera por cobrar.
          Sin registro: entra con un clic.
        </p>
        <div class="cierre__acciones" ogReveal [ogReveal]="140">
          <a routerLink="/login"><og-button variant="champagne">Probar demo</og-button></a>
          <a routerLink="/_lab" class="cierre__lab">Ver el sistema de diseño</a>
        </div>
      </section>

      <footer class="pie">
        <span>Folio — Colección Líquida · Liquid Glass · Obsidiana</span>
        <span>Hecho en el Quindío, Colombia</span>
      </footer>
    </main>
  `,
  styles: `
    .landing { overflow-x: clip; }

    /* HERO */
    .hero {
      min-height: 92vh;
      display: grid;
      place-content: center;
      justify-items: center;
      text-align: center;
      padding: 48px 24px 24px;
      gap: 10px;
    }
    .hero__kicker {
      margin: 0;
      font-size: 0.78rem;
      letter-spacing: 0.22em;
      text-transform: uppercase;
      color: var(--og-tint-accent);
    }
    .hero__titulo {
      margin: 0;
      font-family: var(--og-font-display);
      font-size: clamp(4rem, 12vw, 8rem);
      line-height: 1;
      em { color: var(--og-gold); font-style: italic; }
    }
    .hero__pitch {
      margin: 8px 0 0;
      color: var(--og-ink-dim);
      font-size: clamp(1rem, 2.4vw, 1.2rem);
      line-height: 1.6;
    }
    .hero__cta { display: grid; gap: 12px; justify-items: center; margin-top: 22px; }
    .hero__cred {
      font-size: 0.8rem;
      color: var(--og-ink-faint);
      text-decoration: none;
      font-variant-numeric: tabular-nums;
      &:hover { color: var(--og-ink-dim); }
      &:focus-visible { outline: 2px solid var(--og-gold); outline-offset: 3px; border-radius: 6px; }
    }

    /* HISTORIA PINEADA (3 capítulos) */
    .historia { height: 340vh; position: relative; }
    .historia__viewport {
      position: sticky;
      top: 0;
      height: 100vh;
      display: grid;
      place-items: center;
      overflow: clip;
    }
    .capitulo {
      grid-area: 1 / 1;
      max-width: 720px;
      padding: 24px;
      text-align: center;
      display: grid;
      justify-items: center;
      gap: 14px;
      opacity: 0;
      transform: translateY(14px);
      pointer-events: none;
      /* El velo es más lento que su transform pareja (§3.2.5). */
      transition: opacity var(--og-t-veil) var(--og-soft),
                  transform var(--og-t-move) var(--og-water-inout);
    }
    .capitulo--activo { opacity: 1; transform: none; pointer-events: auto; }
    .capitulo__titulo {
      margin: 0;
      font-family: var(--og-font-display);
      font-size: clamp(1.7rem, 4.6vw, 2.6rem);
      line-height: 1.15;
    }
    .capitulo__texto { margin: 0; color: var(--og-ink-dim); line-height: 1.65; max-width: 56ch; }

    .capitulo__caos { display: flex; gap: 14px; flex-wrap: wrap; justify-content: center; margin-top: 12px; }
    .caos__chip {
      font-size: 0.82rem;
      color: var(--og-ink-dim);
      padding: 8px 14px;
      border-radius: 12px;
      border: 1px dashed var(--og-glass-border);
      transform: rotate(var(--r));
    }

    /* Demo kanban del capítulo firma */
    .demo-kanban {
      position: relative;
      width: min(560px, 88vw);
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 14px;
      padding: 18px;
      margin-top: 14px;
      border-radius: var(--og-radius);
    }
    .demo-kanban__col {
      height: 190px;
      border-radius: 18px;
      border: 1px solid var(--og-glass-border);
      background: var(--og-glass-bg);
      display: grid;
      align-content: start;
      padding: 12px;
      transition: background-color var(--og-t-veil) var(--og-soft),
                  border-color var(--og-t-veil) var(--og-soft);
    }
    .demo-kanban__col--destino {
      background:
        radial-gradient(120% 60% at 50% 0%, rgba(255, 251, 243, 0.10), transparent 70%),
        var(--og-glass-bg-strong);
      border-color: rgba(214, 181, 124, 0.45);
    }
    .demo-kanban__etiqueta {
      font-size: 0.68rem;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: var(--og-ink-faint);
    }
    .demo-kanban__tarjeta {
      position: absolute;
      left: 26px;
      top: 58px;
      width: calc(50% - 40px);
      border-radius: 16px;
      padding: 12px 14px;
      display: grid;
      gap: 4px;
      text-align: left;
      font-size: 0.82rem;
      background: var(--og-glass-bg-strong);
      border: 1px solid var(--og-glass-border);
      box-shadow: var(--og-shadow-ambient), var(--og-shadow-contact), var(--og-inset-top), var(--og-inset-bottom);
      will-change: transform;
      strong { font-size: 0.86rem; }
      span { color: var(--og-ink-dim); font-size: 0.76rem; }
    }
    .demo-kanban__valor { color: var(--og-tint-accent) !important; font-variant-numeric: tabular-nums; }

    /* Demo IA */
    .demo-ia {
      width: min(460px, 86vw);
      margin-top: 14px;
      padding: 22px 24px;
      border-radius: var(--og-radius);
      display: grid;
      gap: 12px;
      justify-items: start;
      text-align: left;
    }
    .demo-ia__score {
      font-size: 0.78rem;
      font-weight: 700;
      letter-spacing: 0.16em;
      color: var(--og-dv-4);
      border: 1px solid var(--og-dv-4);
      padding: 5px 14px;
      border-radius: 999px;
    }
    .demo-ia__razones {
      margin: 0;
      padding-left: 18px;
      display: grid;
      gap: 5px;
      color: var(--og-ink-dim);
      font-size: 0.88rem;
    }
    .demo-ia__nota { margin: 0; font-size: 0.76rem; color: var(--og-ink-faint); }

    /* CIERRE */
    .cierre {
      max-width: 780px;
      margin: 10vh auto;
      padding: 56px 40px;
      border-radius: var(--og-radius);
      text-align: center;
      display: grid;
      gap: 12px;
      justify-items: center;
    }
    .cierre__titulo {
      margin: 0;
      font-family: var(--og-font-display);
      font-size: clamp(1.6rem, 4vw, 2.3rem);
    }
    .cierre__texto { margin: 0; color: var(--og-ink-dim); line-height: 1.6; max-width: 52ch; }
    .cierre__acciones { display: grid; gap: 10px; justify-items: center; margin-top: 10px; }
    .cierre__lab {
      font-size: 0.82rem;
      color: var(--og-ink-faint);
      &:hover { color: var(--og-ink-dim); }
      &:focus-visible { outline: 2px solid var(--og-gold); outline-offset: 3px; border-radius: 6px; }
    }

    .pie {
      display: flex;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
      padding: 26px 32px calc(26px + env(safe-area-inset-bottom, 0px));
      color: var(--og-ink-faint);
      font-size: 0.78rem;
    }

    @media (prefers-reduced-motion: reduce) {
      .capitulo { transition: opacity 150ms linear; transform: none; }
    }
  `,
})
export class LandingPage implements AfterViewInit, OnDestroy {
  private readonly scrollStory = inject(ScrollStoryService);
  private readonly historia = viewChild.required<ElementRef<HTMLElement>>('historia');

  private story: ScrollStory | null = null;
  private rafId = 0;
  readonly paso = signal(0);
  readonly progreso = signal(0);

  /** Progreso 0..1 de la tarjeta demo DENTRO del capítulo firma (tercio central). */
  readonly progresoTarjeta = computed(() => {
    const p = this.progreso();
    return Math.min(1, Math.max(0, (p - 1 / 3) * 3));
  });

  readonly transformTarjeta = computed(() => {
    const t = this.progresoTarjeta();
    // Viaje a la columna vecina: inclinación ≤ 3° y escala 1.03 que se disuelven al llegar.
    const x = t * 108;
    const tilt = Math.sin(t * Math.PI) * 3;
    const escala = 1 + Math.sin(t * Math.PI) * 0.03;
    return `translateX(${x}%) rotate(${tilt.toFixed(2)}deg) scale(${escala.toFixed(3)})`;
  });

  ngAfterViewInit(): void {
    this.story = this.scrollStory.observe(this.historia().nativeElement, 3);
    // El servicio ya suaviza con lerp; aquí solo se reflejan sus signals.
    const sincronizar = () => {
      if (!this.story) return;
      this.paso.set(this.story.step());
      this.progreso.set(this.story.progress());
      this.rafId = requestAnimationFrame(sincronizar);
    };
    this.rafId = requestAnimationFrame(sincronizar);
  }

  ngOnDestroy(): void {
    cancelAnimationFrame(this.rafId);
    this.story?.destroy();
    this.story = null;
  }
}
