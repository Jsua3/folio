import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  ButtonComponent,
  CardComponent,
  EmptyStateComponent,
  RevealDirective,
  SegmentedComponent,
  SkeletonComponent,
  ToastService,
} from 'obsidiana-ui';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../core/auth.service';
import { CopPipe, haceDias } from '../../core/formato';
import { ClienteDetalle, ETIQUETA_ETAPA, Etapa, ResumenIa, TimelineEntry } from '../../core/modelos';

const ICONO_TIPO: Record<TimelineEntry['tipo'], string> = {
  NOTA: '✎',
  LLAMADA: '☎',
  REUNION: '⧉',
  EMAIL: '✉',
};

/** Ficha del cliente (§9.2.1): timeline tipo comentario + resumen IA de 5 líneas. */
@Component({
  selector: 'app-cliente-detalle',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ButtonComponent,
    CardComponent,
    EmptyStateComponent,
    RevealDirective,
    SegmentedComponent,
    SkeletonComponent,
    CopPipe,
    RouterLink,
  ],
  template: `
    @if (cargando()) {
      <og-skeleton height="90px" radius="24px" />
      <div style="height: 16px"></div>
      <og-skeleton height="320px" radius="24px" />
    } @else if (error()) {
      <og-empty-state icon="⚠" title="No pudimos cargar el cliente" [message]="error()">
        <button type="button" class="enlace-reintento" (click)="cargar()">Reintentar</button>
      </og-empty-state>
    } @else if (detalle(); as d) {
      <header class="pagina__cabecera">
        <div>
          <a routerLink="/app/clientes" class="cliente__volver">← Clientes</a>
          <h1>{{ d.cliente.nombre }}</h1>
          <p class="pagina__sub">
            {{ d.cliente.ciudad ?? 'Sin ciudad' }}
            @if (d.cliente.nitCc) { · NIT/CC {{ d.cliente.nitCc }} }
            @if (d.cliente.email) { · {{ d.cliente.email }} }
            @if (d.cliente.telefono) { · {{ d.cliente.telefono }} }
          </p>
        </div>
        @if (auth.mutaPipeline()) {
          <og-button [disabled]="generandoResumen()" (pressed)="generarResumen()">
            {{ generandoResumen() ? 'Analizando…' : '✦ Resumen IA' }}
          </og-button>
        }
      </header>

      @if (resumen()) {
        <og-card title="Lectura comercial (IA)" strong>
          <p class="cliente__resumen" ogReveal>{{ resumen() }}</p>
        </og-card>
        <div style="height: 16px"></div>
      }

      <div class="cliente__columnas">
        <og-card title="Timeline" strong>
          @if (auth.mutaPipeline()) {
            <form class="cliente__registro" (submit)="registrar($event)">
              <og-segmented
                [options]="tiposActividad"
                [value]="tipo()"
                (valueChange)="tipo.set($event)"
              />
              <div class="cliente__registro-fila">
                <input
                  class="cliente__comentario"
                  placeholder="Registra una llamada, reunión o nota…"
                  [value]="contenido()"
                  (input)="contenido.set($any($event.target).value)"
                />
                <og-button variant="champagne" [disabled]="registrando()" (pressed)="registrar()">
                  Registrar
                </og-button>
              </div>
            </form>
          }

          @if (d.timeline.length === 0) {
            <og-empty-state
              icon="✎"
              title="Sin actividades todavía"
              message="El historial de llamadas, reuniones y notas aparecerá aquí."
            />
          } @else {
            <ul class="cliente__timeline">
              @for (item of d.timeline; track item.id; let i = $index) {
                <li class="cliente__evento" ogReveal [ogReveal]="i < 6 ? i * 60 : 0">
                  <span class="cliente__evento-icono" aria-hidden="true">{{ icono(item.tipo) }}</span>
                  <div>
                    <p class="cliente__evento-texto">{{ item.contenido }}</p>
                    <p class="cliente__evento-meta">{{ item.tipo }} · {{ hace(item.fecha) }}</p>
                  </div>
                </li>
              }
            </ul>
          }
        </og-card>

        <og-card title="Oportunidades" strong>
          @if (d.oportunidades.length === 0) {
            <og-empty-state
              icon="≋"
              title="Sin oportunidades"
              message="Crea una desde el pipeline para empezar a negociar."
            />
          } @else {
            <ul class="cliente__ops">
              @for (op of d.oportunidades; track op.id) {
                <li class="cliente__op">
                  <a routerLink="/app/pipeline" class="cliente__op-enlace">
                    <span>{{ op.titulo }}</span>
                    <span class="cliente__op-etapa" [attr.data-etapa]="op.etapa">
                      {{ etiqueta(op.etapa) }}
                    </span>
                  </a>
                  <span class="cliente__op-valor">{{ op.valorEstimadoCop | cop }}</span>
                </li>
              }
            </ul>
          }
        </og-card>
      </div>
    }
  `,
  styles: `
    .pagina__cabecera {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 16px;
      margin-bottom: 20px;
      h1 { margin: 2px 0 0; font-size: 2rem; }
    }
    .pagina__sub { margin: 4px 0 0; color: var(--og-ink-dim); font-size: 0.92rem; }
    .cliente__volver {
      font-size: 0.8rem;
      color: var(--og-ink-faint);
      text-decoration: none;
      &:hover { color: var(--og-ink); }
      &:focus-visible { outline: 2px solid var(--og-gold); outline-offset: 2px; border-radius: 4px; }
    }
    .cliente__resumen { margin: 0; white-space: pre-line; line-height: 1.65; font-size: 0.94rem; }
    .cliente__columnas {
      display: grid;
      grid-template-columns: 3fr 2fr;
      gap: 16px;
      align-items: start;
      @media (max-width: 900px) { grid-template-columns: 1fr; }
    }
    .cliente__registro { display: grid; gap: 10px; margin-bottom: 18px; }
    .cliente__registro-fila { display: flex; gap: 10px; }
    .cliente__comentario {
      flex: 1;
      background: var(--og-glass-bg);
      border: 1px solid var(--og-glass-border);
      border-radius: 14px;
      color: var(--og-ink);
      padding: 10px 14px;
      font: inherit;
      font-size: 0.9rem;
      &::placeholder { color: var(--og-ink-faint); }
      &:focus-visible { outline: 2px solid var(--og-gold); outline-offset: 1px; }
    }
    .cliente__timeline { list-style: none; margin: 0; padding: 0; display: grid; gap: 14px; }
    .cliente__evento { display: flex; gap: 12px; }
    .cliente__evento-icono {
      width: 34px;
      height: 34px;
      flex: none;
      display: grid;
      place-items: center;
      border-radius: 50%;
      background: var(--og-glass-bg);
      border: 1px solid var(--og-glass-border);
      color: var(--og-tint-accent);
      font-size: 0.9rem;
    }
    .cliente__evento-texto { margin: 0; font-size: 0.9rem; line-height: 1.5; }
    .cliente__evento-meta { margin: 3px 0 0; font-size: 0.74rem; color: var(--og-ink-faint); letter-spacing: 0.04em; }
    .cliente__ops { list-style: none; margin: 0; padding: 0; display: grid; gap: 12px; }
    .cliente__op { display: grid; gap: 4px; }
    .cliente__op-enlace {
      display: flex;
      justify-content: space-between;
      gap: 10px;
      color: inherit;
      text-decoration: none;
      font-size: 0.9rem;
      &:hover { color: var(--og-gold); }
      &:focus-visible { outline: 2px solid var(--og-gold); outline-offset: 2px; border-radius: 6px; }
    }
    .cliente__op-etapa {
      font-size: 0.68rem;
      letter-spacing: 0.08em;
      color: var(--og-tint-accent);
      border: 1px solid var(--og-glass-border);
      border-radius: 999px;
      padding: 2px 9px;
      white-space: nowrap;
    }
    .cliente__op-valor { font-size: 0.82rem; color: var(--og-ink-dim); font-variant-numeric: tabular-nums; }
    .enlace-reintento {
      all: unset; cursor: pointer; color: var(--og-gold); text-decoration: underline;
      &:focus-visible { outline: 2px solid var(--og-gold); outline-offset: 2px; }
    }
  `,
})
export class ClienteDetallePage {
  readonly auth = inject(AuthService);
  private readonly http = inject(HttpClient);
  private readonly ruta = inject(ActivatedRoute);
  private readonly toast = inject(ToastService);

  readonly cargando = signal(true);
  readonly error = signal('');
  readonly detalle = signal<ClienteDetalle | null>(null);
  readonly resumen = signal('');
  readonly generandoResumen = signal(false);
  readonly registrando = signal(false);
  readonly tipo = signal('NOTA');
  readonly contenido = signal('');

  readonly tiposActividad = [
    { value: 'NOTA', label: 'Nota' },
    { value: 'LLAMADA', label: 'Llamada' },
    { value: 'REUNION', label: 'Reunión' },
    { value: 'EMAIL', label: 'Email' },
  ];

  private get id(): string {
    return this.ruta.snapshot.paramMap.get('id') ?? '';
  }

  constructor() {
    this.cargar();
  }

  cargar(): void {
    this.cargando.set(true);
    this.error.set('');
    firstValueFrom(this.http.get<ClienteDetalle>(`/api/clientes/${this.id}`))
      .then((d) => this.detalle.set(d))
      .catch(() => this.error.set('Revisa tu conexión e inténtalo de nuevo.'))
      .finally(() => this.cargando.set(false));
  }

  async generarResumen(): Promise<void> {
    this.generandoResumen.set(true);
    try {
      const r = await firstValueFrom(
        this.http.post<ResumenIa>(`/api/ia/clientes/${this.id}/resumen`, {}),
      );
      this.resumen.set(r.texto);
    } catch {
      this.toast.show('La IA no pudo generar el resumen; inténtalo de nuevo', 'error');
    } finally {
      this.generandoResumen.set(false);
    }
  }

  async registrar(event?: Event): Promise<void> {
    event?.preventDefault();
    const texto = this.contenido().trim();
    if (!texto) return;
    this.registrando.set(true);
    try {
      await firstValueFrom(
        this.http.post('/api/actividades', {
          clienteId: Number(this.id),
          tipo: this.tipo(),
          contenido: texto,
        }),
      );
      this.contenido.set('');
      this.cargar();
    } catch {
      this.toast.show('No se pudo registrar la actividad', 'error');
    } finally {
      this.registrando.set(false);
    }
  }

  icono(tipo: TimelineEntry['tipo']): string {
    return ICONO_TIPO[tipo];
  }

  hace(fecha: string): string {
    return haceDias(fecha);
  }

  etiqueta(etapa: string): string {
    return ETIQUETA_ETAPA[etapa as Etapa] ?? etapa;
  }
}
