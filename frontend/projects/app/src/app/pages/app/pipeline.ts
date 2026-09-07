import { HttpClient } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  NgZone,
  OnDestroy,
  computed,
  inject,
  signal,
} from '@angular/core';
import {
  ButtonComponent,
  EmptyStateComponent,
  InputComponent,
  ModalComponent,
  MotionService,
  SelectComponent,
  SkeletonComponent,
  ToastService,
} from 'obsidiana-ui';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../core/auth.service';
import { CopPipe } from '../../core/formato';
import {
  BorradorEmail,
  Cliente,
  Columna,
  ETIQUETA_ETAPA,
  Etapa,
  ScoreIa,
  Tarjeta,
} from '../../core/modelos';

interface DragEstado {
  tarjeta: Tarjeta;
  elemento: HTMLElement;
  inicioX: number;
  inicioY: number;
  dx: number;
  dy: number;
  vx: number;          // velocidad horizontal (px/ms) para la inclinación
  tilt: number;        // inclinación actual, amortiguada con lerp
  ultimoX: number;
  ultimoT: number;
  raf: number;
}

/**
 * MOMENTO FIRMA de Folio (§9.3) — drag líquido: la tarjeta escala a 1.03 y se
 * inclina ≤ 3° según la velocidad (amortiguada con lerp en rAF); la columna
 * destino se ilumina con specular; al soltar, UN solo asentamiento --og-water-out.
 */
@Component({
  selector: 'app-pipeline',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ButtonComponent,
    EmptyStateComponent,
    InputComponent,
    ModalComponent,
    SelectComponent,
    SkeletonComponent,
    CopPipe,
  ],
  template: `
    <header class="pagina__cabecera">
      <div>
        <h1>Pipeline</h1>
        <p class="pagina__sub">
          @if (auth.mutaPipeline()) {
            Arrastra las tarjetas entre etapas — el vidrio te sigue.
          } @else {
            Vista de solo lectura para tu rol.
          }
        </p>
      </div>
      @if (auth.mutaPipeline()) {
        <og-button variant="champagne" (pressed)="abrirNueva()">Nueva oportunidad</og-button>
      }
    </header>

    @if (cargando()) {
      <div class="kanban">
        @for (i of [1, 2, 3, 4, 5, 6]; track i) {
          <og-skeleton height="380px" radius="24px" />
        }
      </div>
    } @else if (error()) {
      <og-empty-state icon="⚠" title="No pudimos cargar el pipeline" [message]="error()">
        <button type="button" class="enlace-reintento" (click)="cargar()">Reintentar</button>
      </og-empty-state>
    } @else {
      <div class="kanban">
        @for (col of columnas(); track col.etapa) {
          <section
            class="kanban__columna"
            [class.kanban__columna--destino]="destino() === col.etapa"
            [attr.data-etapa]="col.etapa"
          >
            <header class="kanban__cabecera">
              <h2>{{ etiqueta(col.etapa) }}</h2>
              <p class="kanban__total">{{ col.cantidad }} · {{ col.totalCop | cop }}</p>
            </header>
            <div class="kanban__tarjetas">
              @for (tarjeta of col.tarjetas; track tarjeta.id) {
                <article
                  class="kanban__tarjeta"
                  [class.kanban__tarjeta--arrastrando]="drag?.tarjeta?.id === tarjeta.id"
                  [class.kanban__tarjeta--asentando]="asentando() === tarjeta.id"
                  [attr.data-tarjeta]="tarjeta.id"
                  (pointerdown)="empezarDrag($event, tarjeta)"
                >
                  <h3 class="kanban__titulo">{{ tarjeta.titulo }}</h3>
                  <p class="kanban__cliente">{{ tarjeta.clienteNombre }}</p>
                  <div class="kanban__pie">
                    <span class="kanban__valor">{{ tarjeta.valorEstimadoCop | cop }}</span>
                    @if (auth.mutaPipeline()) {
                      <button
                        type="button"
                        class="kanban__ia"
                        aria-label="Analizar con IA"
                        title="Analizar con IA"
                        (click)="abrirIa(tarjeta, $event)"
                        (pointerdown)="$event.stopPropagation()"
                      >✦</button>
                    }
                  </div>
                </article>
              } @empty {
                <p class="kanban__vacio">Sin oportunidades aquí.</p>
              }
            </div>
          </section>
        }
      </div>
    }

    <og-modal title="Nueva oportunidad" [open]="modalNueva()" (openChange)="modalNueva.set($event)">
      <form class="pipeline__form" (submit)="crear($event)">
        <og-select label="Cliente *" [options]="opcionesClientes()" [(value)]="clienteId" />
        <og-input label="Título *" [(value)]="titulo" placeholder="Rediseño del sitio web" />
        <og-input label="Valor estimado (COP)" type="number" [(value)]="valor" placeholder="6500000" />
        <og-button variant="champagne" [disabled]="guardando()" (pressed)="crear()">
          {{ guardando() ? 'Creando…' : 'Crear en NUEVO' }}
        </og-button>
      </form>
    </og-modal>

    <og-modal [title]="'IA · ' + (tarjetaIa()?.titulo ?? '')" [open]="modalIa()" (openChange)="modalIa.set($event)">
      <div class="pipeline__ia">
        @if (score(); as s) {
          <div class="pipeline__score" [attr.data-score]="s.score">
            <span class="pipeline__score-valor">{{ etiquetaScore(s.score) }}</span>
            <ul class="pipeline__razones">
              @for (razon of s.razones; track razon) {
                <li>{{ razon }}</li>
              }
            </ul>
          </div>
        } @else {
          <og-button [disabled]="cargandoScore()" (pressed)="calcularScore()">
            {{ cargandoScore() ? 'Calculando…' : 'Calcular score (FRÍO/TIBIO/CALIENTE)' }}
          </og-button>
        }

        <div class="pipeline__email-controles">
          <og-select label="Tono del email" [options]="tonos" [(value)]="tono" />
          <og-button [disabled]="cargandoEmail()" (pressed)="generarEmail()">
            {{ cargandoEmail() ? 'Redactando…' : 'Borrador de seguimiento' }}
          </og-button>
        </div>
        @if (email(); as e) {
          <textarea class="pipeline__borrador" rows="12" [value]="e.borrador"></textarea>
          <p class="pipeline__nota">Borrador editable — Folio nunca envía correos por ti.</p>
        }
      </div>
    </og-modal>
  `,
  styles: `
    .pagina__cabecera {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 16px;
      margin-bottom: 20px;
      h1 { margin: 0; font-size: 2rem; }
    }
    .pagina__sub { margin: 4px 0 0; color: var(--og-ink-dim); font-size: 0.92rem; }
    .kanban {
      display: grid;
      grid-template-columns: repeat(6, minmax(228px, 1fr));
      gap: 12px;
      overflow-x: auto;
      padding-bottom: 12px;
      @media (max-width: 1100px) { grid-template-columns: repeat(6, 240px); }
    }
    .kanban__columna {
      border-radius: var(--og-radius);
      background: var(--og-glass-bg);
      border: 1px solid var(--og-glass-border);
      box-shadow: var(--og-inset-top), var(--og-inset-bottom);
      padding: 14px 12px;
      min-height: 380px;
      transition: background-color var(--og-t-veil) var(--og-soft),
                  border-color var(--og-t-veil) var(--og-soft),
                  box-shadow var(--og-t-veil) var(--og-soft);
    }
    /* La columna destino se ilumina con specular — luz, no movimiento (§3.2.3). */
    .kanban__columna--destino {
      background:
        radial-gradient(120% 60% at 50% 0%, rgba(255, 251, 243, 0.10), transparent 70%),
        var(--og-glass-bg-strong);
      border-color: rgba(214, 181, 124, 0.45);
      box-shadow: 0 0 0 1px rgba(214, 181, 124, 0.25), var(--og-inset-top), var(--og-inset-bottom);
    }
    .kanban__cabecera {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 8px;
      margin-bottom: 12px;
      h2 {
        margin: 0;
        font-size: 0.78rem;
        letter-spacing: 0.12em;
        text-transform: uppercase;
        color: var(--og-ink-dim);
      }
    }
    .kanban__total { margin: 0; font-size: 0.72rem; color: var(--og-ink-faint); font-variant-numeric: tabular-nums; white-space: nowrap; }
    .kanban__tarjetas { display: grid; gap: 10px; }
    .kanban__tarjeta {
      border-radius: 18px;
      background: var(--og-glass-bg-strong);
      border: 1px solid var(--og-glass-border);
      box-shadow: var(--og-shadow-contact), var(--og-inset-top), var(--og-inset-bottom);
      padding: 12px 14px;
      cursor: grab;
      user-select: none;
      touch-action: none;
      will-change: transform;
      /* Hover nunca mueve (§3.2.3): solo sombra y brillo. */
      transition: box-shadow var(--og-t-veil) var(--og-soft),
                  background-color var(--og-t-veil) var(--og-soft);
      &:hover { box-shadow: var(--og-shadow-ambient), var(--og-shadow-contact), var(--og-inset-top), var(--og-inset-bottom); }
      &:focus-visible { outline: 2px solid var(--og-gold); outline-offset: 2px; }
    }
    .kanban__tarjeta--arrastrando {
      position: relative;
      z-index: 30;
      cursor: grabbing;
      pointer-events: none;   /* elementFromPoint ve la columna, no la tarjeta */
      box-shadow: var(--og-shadow-ambient), var(--og-shadow-contact), var(--og-inset-top), var(--og-inset-bottom);
    }
    /* UN solo asentamiento al soltar: la curva water-out trae el sobrepaso ≤ 4%. */
    .kanban__tarjeta--asentando {
      animation: kanban-asentar var(--og-t-settle) var(--og-water-out) both;
    }
    @keyframes kanban-asentar {
      from { transform: scale(1.03); }
      to { transform: scale(1); }
    }
    .kanban__titulo { margin: 0; font-size: 0.9rem; font-weight: 600; line-height: 1.35; }
    .kanban__cliente { margin: 4px 0 10px; font-size: 0.78rem; color: var(--og-ink-dim); }
    .kanban__pie { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
    .kanban__valor { font-size: 0.8rem; color: var(--og-tint-accent); font-variant-numeric: tabular-nums; }
    .kanban__ia {
      all: unset;
      cursor: pointer;
      width: 28px;
      height: 28px;
      display: grid;
      place-items: center;
      border-radius: 50%;
      color: var(--og-gold);
      border: 1px solid var(--og-glass-border);
      transition: background-color var(--og-t-veil) var(--og-soft);
      &:hover { background: var(--og-glass-bg-strong); }
      &:focus-visible { outline: 2px solid var(--og-gold); outline-offset: 2px; }
    }
    .kanban__vacio { margin: 8px 2px; font-size: 0.8rem; color: var(--og-ink-faint); }
    .pipeline__form { display: grid; gap: 12px; min-width: min(380px, 80vw); }
    .pipeline__ia { display: grid; gap: 16px; min-width: min(460px, 82vw); }
    .pipeline__score { display: grid; gap: 8px; }
    .pipeline__score-valor {
      justify-self: start;
      font-size: 0.8rem;
      font-weight: 700;
      letter-spacing: 0.14em;
      padding: 5px 14px;
      border-radius: 999px;
      border: 1px solid var(--og-glass-border);
    }
    .pipeline__score[data-score='CALIENTE'] .pipeline__score-valor { color: var(--og-dv-4); border-color: var(--og-dv-4); }
    .pipeline__score[data-score='TIBIO'] .pipeline__score-valor { color: var(--og-dv-1); border-color: var(--og-dv-1); }
    .pipeline__score[data-score='FRIO'] .pipeline__score-valor { color: var(--og-dv-2); border-color: var(--og-dv-2); }
    .pipeline__razones { margin: 0; padding-left: 18px; display: grid; gap: 4px; font-size: 0.86rem; color: var(--og-ink-dim); }
    .pipeline__email-controles { display: flex; gap: 10px; align-items: end; flex-wrap: wrap; }
    .pipeline__borrador {
      width: 100%;
      box-sizing: border-box;
      background: var(--og-glass-bg);
      border: 1px solid var(--og-glass-border);
      border-radius: 14px;
      color: var(--og-ink);
      padding: 12px 14px;
      font: inherit;
      font-size: 0.86rem;
      line-height: 1.6;
      resize: vertical;
      &:focus-visible { outline: 2px solid var(--og-gold); outline-offset: 1px; }
    }
    .pipeline__nota { margin: 0; font-size: 0.76rem; color: var(--og-ink-faint); }
    .enlace-reintento {
      all: unset; cursor: pointer; color: var(--og-gold); text-decoration: underline;
      &:focus-visible { outline: 2px solid var(--og-gold); outline-offset: 2px; }
    }
  `,
})
export class PipelinePage implements OnDestroy {
  readonly auth = inject(AuthService);
  private readonly http = inject(HttpClient);
  private readonly toast = inject(ToastService);
  private readonly motion = inject(MotionService);
  private readonly zone = inject(NgZone);

  readonly cargando = signal(true);
  readonly error = signal('');
  readonly columnas = signal<Columna[]>([]);
  readonly destino = signal<Etapa | null>(null);
  readonly asentando = signal<number | null>(null);

  readonly modalNueva = signal(false);
  readonly guardando = signal(false);
  readonly clientes = signal<Cliente[]>([]);
  clienteId = '';
  titulo = '';
  valor = '';

  readonly modalIa = signal(false);
  readonly tarjetaIa = signal<Tarjeta | null>(null);
  readonly score = signal<ScoreIa | null>(null);
  readonly email = signal<BorradorEmail | null>(null);
  readonly cargandoScore = signal(false);
  readonly cargandoEmail = signal(false);
  tono = 'formal';
  readonly tonos = [
    { value: 'formal', label: 'Formal (usted)' },
    { value: 'cercano', label: 'Cercano (tú)' },
  ];

  drag: DragEstado | null = null;

  readonly opcionesClientes = computed(() =>
    this.clientes().map((c) => ({ value: String(c.id), label: c.nombre })),
  );

  constructor() {
    this.cargar();
    firstValueFrom(this.http.get<Cliente[]>('/api/clientes'))
      .then((lista) => this.clientes.set(lista))
      .catch(() => undefined);
  }

  ngOnDestroy(): void {
    if (this.drag) cancelAnimationFrame(this.drag.raf);
  }

  cargar(): void {
    this.cargando.set(true);
    this.error.set('');
    firstValueFrom(this.http.get<Columna[]>('/api/pipeline'))
      .then((cols) => this.columnas.set(cols))
      .catch(() => this.error.set('Revisa tu conexión e inténtalo de nuevo.'))
      .finally(() => this.cargando.set(false));
  }

  etiqueta(etapa: Etapa): string {
    return ETIQUETA_ETAPA[etapa];
  }

  etiquetaScore(score: ScoreIa['score']): string {
    return score === 'FRIO' ? 'FRÍO' : score;
  }

  // ---------- MOMENTO FIRMA: drag líquido ----------

  empezarDrag(evento: PointerEvent, tarjeta: Tarjeta): void {
    if (!this.auth.mutaPipeline() || evento.button !== 0) return;
    const elemento = (evento.currentTarget as HTMLElement);
    elemento.setPointerCapture(evento.pointerId);

    this.drag = {
      tarjeta,
      elemento,
      inicioX: evento.clientX,
      inicioY: evento.clientY,
      dx: 0,
      dy: 0,
      vx: 0,
      tilt: 0,
      ultimoX: evento.clientX,
      ultimoT: performance.now(),
      raf: 0,
    };

    const alMover = (e: PointerEvent) => this.moverDrag(e);
    const alSoltar = (e: PointerEvent) => {
      elemento.removeEventListener('pointermove', alMover);
      elemento.removeEventListener('pointerup', alSoltar);
      elemento.removeEventListener('pointercancel', alSoltar);
      this.soltarDrag(e);
    };
    elemento.addEventListener('pointermove', alMover);
    elemento.addEventListener('pointerup', alSoltar);
    elemento.addEventListener('pointercancel', alSoltar);

    // Física fuera de Angular: solo transform, amortiguada con lerp (§3.2.4/6).
    this.zone.runOutsideAngular(() => {
      const paso = () => {
        const d = this.drag;
        if (!d) return;
        const objetivo = this.motion.reducedMotion()
          ? 0
          : Math.max(-3, Math.min(3, d.vx * 22));   // ≤ 3° según velocidad
        d.tilt = this.motion.lerp(d.tilt, objetivo, 0.12);
        const escala = this.motion.reducedMotion() ? 1 : 1.03;
        d.elemento.style.transform =
          `translate(${d.dx}px, ${d.dy}px) rotate(${d.tilt.toFixed(2)}deg) scale(${escala})`;
        d.raf = requestAnimationFrame(paso);
      };
      this.drag!.raf = requestAnimationFrame(paso);
    });
  }

  private moverDrag(evento: PointerEvent): void {
    const d = this.drag;
    if (!d) return;
    d.dx = evento.clientX - d.inicioX;
    d.dy = evento.clientY - d.inicioY;
    const ahora = performance.now();
    const dt = Math.max(ahora - d.ultimoT, 1);
    d.vx = (evento.clientX - d.ultimoX) / dt;
    d.ultimoX = evento.clientX;
    d.ultimoT = ahora;

    const columna = document
      .elementFromPoint(evento.clientX, evento.clientY)
      ?.closest<HTMLElement>('[data-etapa]');
    const etapa = (columna?.dataset['etapa'] as Etapa | undefined) ?? null;
    if (etapa !== this.destino()) {
      this.zone.run(() => this.destino.set(etapa));
    }
  }

  private soltarDrag(evento: PointerEvent): void {
    const d = this.drag;
    if (!d) return;
    cancelAnimationFrame(d.raf);
    d.elemento.style.transform = '';
    this.drag = null;

    const etapaDestino = this.destino();
    this.zone.run(() => {
      this.destino.set(null);
      const seMovio = Math.hypot(evento.clientX - d.inicioX, evento.clientY - d.inicioY) > 6;
      if (!seMovio || !etapaDestino || etapaDestino === d.tarjeta.etapa) return;
      this.mover(d.tarjeta, etapaDestino);
    });
  }

  private async mover(tarjeta: Tarjeta, etapa: Etapa): Promise<void> {
    const anterior = this.columnas();
    // Optimista: la tarjeta cae en su nueva columna y se asienta UNA vez.
    this.columnas.update((cols) =>
      cols.map((col) => {
        if (col.etapa === tarjeta.etapa) {
          const tarjetas = col.tarjetas.filter((t) => t.id !== tarjeta.id);
          return { ...col, tarjetas, cantidad: tarjetas.length,
            totalCop: col.totalCop - tarjeta.valorEstimadoCop };
        }
        if (col.etapa === etapa) {
          const tarjetas = [{ ...tarjeta, etapa }, ...col.tarjetas];
          return { ...col, tarjetas, cantidad: tarjetas.length,
            totalCop: col.totalCop + tarjeta.valorEstimadoCop };
        }
        return col;
      }),
    );
    if (!this.motion.reducedMotion()) {
      this.asentando.set(tarjeta.id);
      setTimeout(() => this.asentando.set(null), this.motion.tSettle);
    }
    try {
      await firstValueFrom(
        this.http.patch(`/api/oportunidades/${tarjeta.id}/etapa`, { etapa }),
      );
    } catch {
      this.columnas.set(anterior);
      this.toast.show('No se pudo mover la oportunidad', 'error');
    }
  }

  // ---------- alta ----------

  abrirNueva(): void {
    this.titulo = '';
    this.valor = '';
    this.clienteId = this.clientes()[0] ? String(this.clientes()[0].id) : '';
    this.modalNueva.set(true);
  }

  async crear(event?: Event): Promise<void> {
    event?.preventDefault();
    if (!this.clienteId || !this.titulo.trim()) {
      this.toast.show('Cliente y título son obligatorios', 'error');
      return;
    }
    this.guardando.set(true);
    try {
      await firstValueFrom(
        this.http.post('/api/oportunidades', {
          clienteId: Number(this.clienteId),
          titulo: this.titulo.trim(),
          valorEstimadoCop: Number(this.valor) || 0,
        }),
      );
      this.toast.show('Oportunidad creada', 'exito');
      this.modalNueva.set(false);
      this.cargar();
    } catch {
      this.toast.show('No se pudo crear la oportunidad', 'error');
    } finally {
      this.guardando.set(false);
    }
  }

  // ---------- IA ----------

  abrirIa(tarjeta: Tarjeta, evento: Event): void {
    evento.stopPropagation();
    this.tarjetaIa.set(tarjeta);
    this.score.set(null);
    this.email.set(null);
    this.modalIa.set(true);
  }

  async calcularScore(): Promise<void> {
    const tarjeta = this.tarjetaIa();
    if (!tarjeta) return;
    this.cargandoScore.set(true);
    try {
      this.score.set(await firstValueFrom(
        this.http.post<ScoreIa>(`/api/ia/oportunidades/${tarjeta.id}/score`, {}),
      ));
    } catch {
      this.toast.show('La IA no pudo calcular el score', 'error');
    } finally {
      this.cargandoScore.set(false);
    }
  }

  async generarEmail(): Promise<void> {
    const tarjeta = this.tarjetaIa();
    if (!tarjeta) return;
    this.cargandoEmail.set(true);
    try {
      this.email.set(await firstValueFrom(
        this.http.post<BorradorEmail>(
          `/api/ia/oportunidades/${tarjeta.id}/email-seguimiento`,
          {},
          { params: { tono: this.tono } },
        ),
      ));
    } catch {
      this.toast.show('La IA no pudo redactar el borrador', 'error');
    } finally {
      this.cargandoEmail.set(false);
    }
  }
}
