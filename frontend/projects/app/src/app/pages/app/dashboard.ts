import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  CardComponent,
  EmptyStateComponent,
  GlassDirective,
  KpiComponent,
  RevealDirective,
  SkeletonComponent,
} from 'obsidiana-ui';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../core/auth.service';
import { CopPipe } from '../../core/formato';
import { Dashboard, ETIQUETA_ETAPA, Etapa } from '../../core/modelos';

/** Dashboard comercial (§9.2.5): embudo, ventas del mes, vencidas, aging y top clientes. */
@Component({
  selector: 'app-dashboard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CardComponent,
    EmptyStateComponent,
    GlassDirective,
    KpiComponent,
    RevealDirective,
    SkeletonComponent,
    CopPipe,
    RouterLink,
  ],
  template: `
    <header class="pagina__cabecera">
      <h1>Dashboard</h1>
      <p class="pagina__sub">El pulso comercial de Cumbre Digital, en vivo.</p>
    </header>

    @if (cargando()) {
      <div class="dash__kpis">
        @for (i of [1, 2, 3, 4]; track i) {
          <og-skeleton height="110px" radius="24px" />
        }
      </div>
      <og-skeleton height="280px" radius="24px" />
    } @else if (error()) {
      <og-empty-state icon="⚠" title="No pudimos cargar el dashboard" [message]="error()">
        <button type="button" class="enlace-reintento" (click)="cargar()">Reintentar</button>
      </og-empty-state>
    } @else if (datos(); as d) {
      <div class="dash__kpis" ogReveal>
        <og-kpi label="Ventas del mes" [value]="d.ventasMesCop" format="cop" [delta]="deltaMes()" />
        <og-kpi label="Mes anterior" [value]="d.ventasMesAnteriorCop" format="cop" />
        @if (auth.veFacturacion()) {
          <og-kpi label="Cartera vencida" [value]="d.vencidasCop ?? 0" format="cop" />
          <og-kpi label="Facturas vencidas" [value]="d.vencidasCantidad ?? 0" />
        } @else {
          <og-kpi label="Oportunidades abiertas" [value]="abiertas()" />
          <og-kpi label="Valor del embudo" [value]="valorEmbudo()" format="cop" />
        }
      </div>

      <div class="dash__paneles">
        <og-card title="Embudo de ventas" strong>
          <div class="dash__embudo">
            @for (etapa of d.embudo; track etapa.etapa; let i = $index) {
              <a class="dash__etapa" routerLink="/app/pipeline" ogReveal [ogReveal]="i * 70">
                <span class="dash__etapa-nombre">{{ etiqueta(etapa.etapa) }}</span>
                <span class="dash__etapa-barra">
                  <span
                    class="dash__etapa-nivel"
                    [style.transform]="'scaleX(' + proporcion(etapa.totalCop) + ')'"
                  ></span>
                </span>
                <span class="dash__etapa-datos">
                  {{ etapa.cantidad }} · {{ etapa.totalCop | cop }}
                </span>
              </a>
            }
          </div>
        </og-card>

        @if (auth.veFacturacion() && d.aging; as aging) {
          <og-card title="Cartera por edades" strong>
            <div class="dash__aging">
              @for (fila of filasAging(); track fila.etiqueta) {
                <div class="dash__aging-fila">
                  <span class="dash__aging-etiqueta">{{ fila.etiqueta }}</span>
                  <span class="dash__aging-valor" [class.dash__aging-alerta]="fila.alerta">
                    {{ fila.valor | cop }}
                  </span>
                </div>
              }
            </div>
          </og-card>
        }

        @if (d.topClientes.length > 0) {
          <og-card title="Top clientes por facturación" strong>
            <ol class="dash__top">
              @for (cliente of d.topClientes; track cliente.clienteId; let i = $index) {
                <li ogReveal [ogReveal]="i * 60">
                  <a [routerLink]="['/app/clientes', cliente.clienteId]" class="dash__top-enlace">
                    <span class="dash__top-nombre">{{ cliente.nombre }}</span>
                    <span class="dash__top-valor">{{ cliente.facturadoCop | cop }}</span>
                  </a>
                </li>
              }
            </ol>
          </og-card>
        }
      </div>
    }
  `,
  styles: `
    .pagina__cabecera {
      margin-bottom: 26px;
      h1 { margin: 0; font-size: 2rem; }
    }
    .pagina__sub { margin: 4px 0 0; color: var(--og-ink-dim); font-size: 0.92rem; }
    .dash__kpis {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 16px;
      margin-bottom: 22px;
    }
    .dash__paneles {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
      gap: 16px;
      align-items: start;
    }
    .dash__embudo { display: grid; gap: 10px; }
    .dash__etapa {
      display: grid;
      grid-template-columns: 110px 1fr auto;
      gap: 12px;
      align-items: center;
      text-decoration: none;
      color: inherit;
      border-radius: 10px;
      padding: 4px 6px;
      &:focus-visible { outline: 2px solid var(--og-gold); outline-offset: 2px; }
    }
    .dash__etapa-nombre { font-size: 0.84rem; color: var(--og-ink-dim); }
    .dash__etapa-barra {
      height: 10px;
      border-radius: 999px;
      background: var(--og-glass-bg);
      border: 1px solid var(--og-glass-border);
      overflow: hidden;
    }
    .dash__etapa-nivel {
      display: block;
      height: 100%;
      border-radius: inherit;
      background: linear-gradient(90deg, var(--og-gold-deep), var(--og-gold));
      transform-origin: left center;
      transition: transform var(--og-t-settle) var(--og-water-out);
    }
    .dash__etapa-datos { font-size: 0.82rem; color: var(--og-ink); font-variant-numeric: tabular-nums; }
    .dash__aging { display: grid; gap: 12px; }
    .dash__aging-fila { display: flex; justify-content: space-between; font-size: 0.9rem; }
    .dash__aging-etiqueta { color: var(--og-ink-dim); }
    .dash__aging-valor { font-variant-numeric: tabular-nums; }
    .dash__aging-alerta { color: var(--og-dv-4); }
    .dash__top { margin: 0; padding: 0 0 0 20px; display: grid; gap: 10px; }
    .dash__top-enlace {
      display: flex;
      justify-content: space-between;
      gap: 12px;
      color: inherit;
      text-decoration: none;
      font-size: 0.9rem;
      border-radius: 8px;
      &:hover .dash__top-nombre { color: var(--og-gold); }
      &:focus-visible { outline: 2px solid var(--og-gold); outline-offset: 2px; }
    }
    .dash__top-valor { color: var(--og-ink-dim); font-variant-numeric: tabular-nums; }
    .enlace-reintento {
      all: unset;
      cursor: pointer;
      color: var(--og-gold);
      text-decoration: underline;
      &:focus-visible { outline: 2px solid var(--og-gold); outline-offset: 2px; }
    }
  `,
})
export class DashboardPage {
  readonly auth = inject(AuthService);
  private readonly http = inject(HttpClient);

  readonly cargando = signal(true);
  readonly error = signal('');
  readonly datos = signal<Dashboard | null>(null);

  readonly deltaMes = computed(() => {
    const d = this.datos();
    if (!d || d.ventasMesAnteriorCop === 0) return null;
    return Math.round(((d.ventasMesCop - d.ventasMesAnteriorCop) / d.ventasMesAnteriorCop) * 100);
  });

  readonly abiertas = computed(() =>
    (this.datos()?.embudo ?? [])
      .filter((e) => e.etapa !== 'GANADO' && e.etapa !== 'PERDIDO')
      .reduce((suma, e) => suma + e.cantidad, 0),
  );

  readonly valorEmbudo = computed(() =>
    (this.datos()?.embudo ?? [])
      .filter((e) => e.etapa !== 'GANADO' && e.etapa !== 'PERDIDO')
      .reduce((suma, e) => suma + e.totalCop, 0),
  );

  constructor() {
    this.cargar();
  }

  cargar(): void {
    this.cargando.set(true);
    this.error.set('');
    firstValueFrom(this.http.get<Dashboard>('/api/dashboard'))
      .then((d) => this.datos.set(d))
      .catch(() => this.error.set('Revisa tu conexión e inténtalo de nuevo.'))
      .finally(() => this.cargando.set(false));
  }

  etiqueta(etapa: Etapa): string {
    return ETIQUETA_ETAPA[etapa];
  }

  proporcion(totalCop: number): number {
    const max = Math.max(...(this.datos()?.embudo ?? []).map((e) => e.totalCop), 1);
    return Math.max(totalCop / max, totalCop > 0 ? 0.04 : 0);
  }

  filasAging(): { etiqueta: string; valor: number; alerta: boolean }[] {
    const aging = this.datos()?.aging;
    if (!aging) return [];
    return [
      { etiqueta: 'Corriente', valor: aging.corriente, alerta: false },
      { etiqueta: '1–30 días', valor: aging.d1a30, alerta: aging.d1a30 > 0 },
      { etiqueta: '31–60 días', valor: aging.d31a60, alerta: aging.d31a60 > 0 },
      { etiqueta: 'Más de 60', valor: aging.mas60, alerta: aging.mas60 > 0 },
    ];
  }
}
