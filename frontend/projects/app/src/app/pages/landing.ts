import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonComponent, GlassDirective, RevealDirective } from 'obsidiana-ui';

/**
 * Landing placeholder del esqueleto. En la fase del proyecto se reemplaza por
 * la landing pública con scrollytelling (§5.1).
 */
@Component({
  selector: 'app-landing',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonComponent, GlassDirective, RevealDirective, RouterLink],
  template: `
    <main class="landing">
      <section class="landing__hero" ogGlass ogGlassStrong ogReveal>
        <p class="landing__kicker">Colección Líquida</p>
        <h1>Folio</h1>
        <p class="landing__lead">
          Esqueleto instanciado desde la plantilla de la fundación. La landing con
          scrollytelling y el producto (/app) se construyen en la fase del proyecto.
        </p>
        <a routerLink="/_lab">
          <og-button variant="champagne">Ver el sistema de diseño (/_lab)</og-button>
        </a>
      </section>
    </main>
  `,
  styles: `
    .landing {
      min-height: 100vh;
      display: grid;
      place-items: center;
      padding: 24px;
    }
    .landing__hero {
      max-width: 560px;
      padding: 44px 48px;
      text-align: center;
      display: grid;
      gap: 12px;
      justify-items: center;

      h1 { margin: 0; font-size: 3rem; }
    }
    .landing__kicker {
      margin: 0;
      font-size: 0.78rem;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: var(--og-tint-accent);
    }
    .landing__lead { margin: 0 0 10px; color: var(--og-ink-dim); }
  `,
})
export class LandingPage {}
