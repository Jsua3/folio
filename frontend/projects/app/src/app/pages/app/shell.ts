import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import {
  CommandBarComponent,
  OgCommand,
  OgTab,
  TabsBottomComponent,
  TopbarComponent,
} from 'obsidiana-ui';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../core/auth.service';
import { DemoInfo } from '../../core/modelos';

/** Cascarón autenticado: topbar ≥768px, tabs-bottom móvil, ⌘K y píldora demo (§5). */
@Component({
  selector: 'app-shell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    TopbarComponent,
    TabsBottomComponent,
    CommandBarComponent,
  ],
  template: `
    <og-topbar>
      <a brand routerLink="/app/dashboard" class="shell__marca">Folio<em>.</em></a>
      <a routerLink="/app/dashboard" routerLinkActive="shell__activo" class="shell__enlace">Dashboard</a>
      <a routerLink="/app/clientes" routerLinkActive="shell__activo" class="shell__enlace">Clientes</a>
      <a routerLink="/app/pipeline" routerLinkActive="shell__activo" class="shell__enlace">Pipeline</a>
      <a routerLink="/app/cotizaciones" routerLinkActive="shell__activo" class="shell__enlace">Cotizaciones</a>
      @if (auth.veFacturacion()) {
        <a routerLink="/app/facturas" routerLinkActive="shell__activo" class="shell__enlace">Facturas</a>
      }
      <span actions class="shell__usuario">
        <span class="shell__rol">{{ auth.usuario()?.rol }}</span>
        <button type="button" class="shell__salir" (click)="auth.logout()">Salir</button>
      </span>
    </og-topbar>

    <main class="shell__contenido">
      <router-outlet />
    </main>

    <og-tabs-bottom [tabs]="tabs" [active]="tabActiva()" (activeChange)="navegar($event)" />

    <og-command-bar [commands]="comandos" (run)="ejecutar($event)" />

    @if (demoMode()) {
      <div class="shell__demo-pildora" role="status">Modo demo</div>
    }
  `,
  styles: `
    .shell__marca {
      font-family: var(--og-font-display);
      color: var(--og-ink);
      text-decoration: none;
      em { color: var(--og-tint-accent); font-style: italic; }
    }
    .shell__enlace {
      color: var(--og-ink-dim);
      text-decoration: none;
      transition: color var(--og-t-veil) var(--og-soft);
      &:hover { color: var(--og-ink); }
      &:focus-visible { outline: 2px solid var(--og-gold); outline-offset: 3px; border-radius: 6px; }
    }
    .shell__activo { color: var(--og-gold); }
    .shell__usuario { display: flex; align-items: center; gap: 10px; }
    .shell__rol {
      font-size: 0.68rem;
      letter-spacing: 0.1em;
      color: var(--og-tint-accent);
      border: 1px solid var(--og-glass-border);
      border-radius: 999px;
      padding: 3px 9px;
    }
    .shell__salir {
      all: unset;
      cursor: pointer;
      font-size: 0.84rem;
      color: var(--og-ink-dim);
      &:hover { color: var(--og-ink); }
      &:focus-visible { outline: 2px solid var(--og-gold); outline-offset: 3px; border-radius: 6px; }
    }
    .shell__contenido {
      max-width: 1240px;
      margin: 0 auto;
      padding: 108px 24px 96px;

      @media (max-width: 767px) { padding-top: 28px; }
    }
    .shell__demo-pildora {
      position: fixed;
      left: 16px;
      bottom: calc(16px + env(safe-area-inset-bottom, 0px));
      z-index: 80;
      font-size: 0.72rem;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: var(--og-gold);
      padding: 6px 14px;
      border-radius: 999px;
      background: var(--og-glass-bg-strong);
      border: 1px solid var(--og-glass-border);
      backdrop-filter: blur(var(--og-glass-blur));
      box-shadow: var(--og-shadow-contact), var(--og-inset-top);
      pointer-events: none;

      @media (max-width: 767px) { bottom: calc(86px + env(safe-area-inset-bottom, 0px)); }
    }
  `,
})
export class ShellPage {
  readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly http = inject(HttpClient);

  readonly demoMode = signal(false);

  readonly tabs: OgTab[] = [
    { id: '/app/dashboard', label: 'Inicio', icon: '◈' },
    { id: '/app/clientes', label: 'Clientes', icon: '◧' },
    { id: '/app/pipeline', label: 'Pipeline', icon: '≋' },
    { id: '/app/cotizaciones', label: 'Cotizar', icon: '✎' },
    { id: '/app/facturas', label: 'Facturas', icon: '▤' },
  ];

  readonly comandos: OgCommand[] = [
    { id: '/app/dashboard', label: 'Ir al dashboard', keywords: 'inicio kpi ventas' },
    { id: '/app/clientes', label: 'Ir a clientes', keywords: 'crm contactos' },
    { id: '/app/pipeline', label: 'Ir al pipeline', keywords: 'kanban oportunidades embudo' },
    { id: '/app/cotizaciones', label: 'Ir a cotizaciones', keywords: 'cotizar propuesta' },
    { id: '/app/facturas', label: 'Ir a facturas', keywords: 'facturacion cartera aging' },
    { id: 'logout', label: 'Cerrar sesión', keywords: 'salir logout' },
  ];

  constructor() {
    firstValueFrom(this.http.get<DemoInfo>('/api/public/demo-info'))
      .then((info) => this.demoMode.set(info.demoMode))
      .catch(() => this.demoMode.set(false));
  }

  tabActiva(): string {
    const url = this.router.url;
    return this.tabs.find((t) => url.startsWith(t.id))?.id ?? '/app/dashboard';
  }

  navegar(ruta: string): void {
    this.router.navigateByUrl(ruta);
  }

  ejecutar(cmd: OgCommand): void {
    if (cmd.id === 'logout') {
      this.auth.logout();
      return;
    }
    this.router.navigateByUrl(cmd.id);
  }
}
