import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import {
  ButtonComponent,
  EmptyStateComponent,
  InputComponent,
  KpiComponent,
  ModalComponent,
  SegmentedComponent,
  SelectComponent,
  SkeletonComponent,
  ToastService,
} from 'obsidiana-ui';
import { firstValueFrom } from 'rxjs';
import { descargarPdf } from '../../core/descargas';
import { CopPipe, FechaCoPipe, formatearCop } from '../../core/formato';
import { AgingResumen, Cliente, Factura, ItemDocumento, ProductoServicio } from '../../core/modelos';

/** Facturación (§9.2.4): emisión con consecutivo, aging, pagar/anular y PDF. Solo ADMIN/CONTADOR. */
@Component({
  selector: 'app-facturas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ButtonComponent,
    EmptyStateComponent,
    InputComponent,
    KpiComponent,
    ModalComponent,
    SegmentedComponent,
    SelectComponent,
    SkeletonComponent,
    CopPipe,
    FechaCoPipe,
  ],
  template: `
    <header class="pagina__cabecera">
      <div>
        <h1>Facturas</h1>
        <p class="pagina__sub">Cartera clara: emitir, cobrar y conciliar.</p>
      </div>
      <og-button variant="champagne" (pressed)="abrirNueva()">Emitir factura</og-button>
    </header>

    @if (aging(); as a) {
      <div class="fact__aging">
        <og-kpi label="Corriente" [value]="a.corriente" format="cop" />
        <og-kpi label="1–30 días" [value]="a.d1a30" format="cop" />
        <og-kpi label="31–60 días" [value]="a.d31a60" format="cop" />
        <og-kpi label="Más de 60" [value]="a.mas60" format="cop" />
      </div>
    }

    <og-segmented [options]="filtros" [value]="filtro()" (valueChange)="cambiarFiltro($event)" />
    <div style="height: 18px"></div>

    @if (cargando()) {
      <div class="fact__skeletons">
        @for (i of [1, 2, 3, 4, 5]; track i) {
          <og-skeleton height="74px" radius="20px" />
        }
      </div>
    } @else if (error()) {
      <og-empty-state icon="⚠" title="No pudimos cargar las facturas" [message]="error()">
        <button type="button" class="enlace-reintento" (click)="cargar()">Reintentar</button>
      </og-empty-state>
    } @else if (lista().length === 0) {
      <og-empty-state
        icon="▤"
        title="Sin facturas en este estado"
        message="Emite tu primera factura o convierte una cotización aceptada."
      >
        <og-button variant="champagne" (pressed)="abrirNueva()">Emitir factura</og-button>
      </og-empty-state>
    } @else {
      <div class="fact__lista">
        @for (f of lista(); track f.id) {
          <article class="fact__fila">
            <div>
              <div class="fact__linea1">
                <span class="fact__numero">{{ f.numero }}</span>
                <span class="fact__estado" [attr.data-estado]="f.estado">{{ f.estado }}</span>
                @if (f.estado === 'VENCIDA') {
                  <span class="fact__mora">{{ f.diasVencida }} días · franja {{ f.aging }}</span>
                }
              </div>
              <p class="fact__cliente">
                {{ f.clienteNombre }} · emitida {{ f.emitidaEn | fechaCo }} · vence {{ f.vence | fechaCo }}
              </p>
            </div>
            <span class="fact__total">{{ f.totalCop | cop }}</span>
            <div class="fact__acciones">
              <button type="button" class="fact__accion" [disabled]="operando()"
                      (click)="descargar(f)">PDF</button>
              @if (f.estado === 'EMITIDA' || f.estado === 'VENCIDA') {
                <button type="button" class="fact__accion fact__accion--primaria"
                        [disabled]="operando()" (click)="pagar(f)">Marcar pagada</button>
                <button type="button" class="fact__accion" [disabled]="operando()"
                        (click)="anular(f)">Anular</button>
              }
            </div>
          </article>
        }
      </div>
    }

    <og-modal title="Emitir factura" size="ancho" [open]="modal()" (openChange)="modal.set($event)">
      <form class="fact__form" (submit)="emitir($event)">
        <div class="fact__form-fila">
          <og-select label="Cliente *" [options]="opcionesClientes()" [(value)]="clienteId" />
          <og-input label="Vence" type="date" [(value)]="vence" />
        </div>
        <fieldset class="fact__items">
          <legend>Ítems</legend>
          @for (item of items(); track $index; let i = $index) {
            <div class="fact__item">
              <og-select label="Catálogo" [options]="opcionesCatalogo()"
                         [value]="texto(item.productoServicioId)"
                         (valueChange)="usarCatalogo(i, $event)" />
              <og-input label="Descripción" [value]="item.descripcion"
                        (valueChange)="editar(i, 'descripcion', $event)" />
              <og-input label="Cant." type="number" [value]="texto(item.cantidad)"
                        (valueChange)="editar(i, 'cantidad', $event)" />
              <og-input label="Precio COP" type="number" [value]="texto(item.precioUnitarioCop)"
                        (valueChange)="editar(i, 'precioUnitarioCop', $event)" />
              <button type="button" class="fact__quitar" aria-label="Quitar ítem"
                      (click)="quitar(i)">✕</button>
            </div>
          }
          <button type="button" class="fact__agregar" (click)="agregarItem()">+ Agregar ítem</button>
        </fieldset>
        <p class="fact__resumen">
          Subtotal {{ subtotal() | cop }} · IVA 19% {{ iva() | cop }} ·
          <strong>Total {{ total() | cop }}</strong>
        </p>
        <og-button variant="champagne" [disabled]="guardando()" (pressed)="emitir()">
          {{ guardando() ? 'Emitiendo…' : 'Emitir (consume consecutivo)' }}
        </og-button>
      </form>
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
    .fact__aging {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 14px;
      margin-bottom: 20px;
    }
    .fact__skeletons, .fact__lista { display: grid; gap: 10px; }
    .fact__fila {
      display: grid;
      grid-template-columns: 1fr auto auto;
      gap: 16px;
      align-items: center;
      padding: 13px 18px;
      border-radius: 20px;
      background: var(--og-glass-bg);
      border: 1px solid var(--og-glass-border);
      box-shadow: var(--og-inset-top), var(--og-inset-bottom);
      @media (max-width: 800px) { grid-template-columns: 1fr; }
    }
    .fact__linea1 { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
    .fact__numero { font-weight: 600; font-variant-numeric: tabular-nums; }
    .fact__estado {
      font-size: 0.64rem;
      letter-spacing: 0.1em;
      padding: 2px 8px;
      border-radius: 999px;
      border: 1px solid var(--og-glass-border);
      color: var(--og-ink-dim);
      &[data-estado='PAGADA'] { color: var(--og-dv-3); border-color: var(--og-dv-3); }
      &[data-estado='VENCIDA'] { color: var(--og-dv-4); border-color: var(--og-dv-4); }
      &[data-estado='ANULADA'] { color: var(--og-ink-faint); text-decoration: line-through; }
    }
    .fact__mora { font-size: 0.72rem; color: var(--og-dv-4); }
    .fact__cliente { margin: 5px 0 0; font-size: 0.82rem; color: var(--og-ink-dim); }
    .fact__total { font-variant-numeric: tabular-nums; font-weight: 600; }
    .fact__acciones { display: flex; gap: 8px; flex-wrap: wrap; }
    .fact__accion {
      all: unset;
      cursor: pointer;
      font-size: 0.8rem;
      color: var(--og-ink-dim);
      padding: 6px 12px;
      border-radius: 999px;
      border: 1px solid var(--og-glass-border);
      transition: color var(--og-t-veil) var(--og-soft), background-color var(--og-t-veil) var(--og-soft);
      &:hover { color: var(--og-ink); background: var(--og-glass-bg-strong); }
      &:focus-visible { outline: 2px solid var(--og-gold); outline-offset: 2px; }
      &[disabled] { opacity: 0.5; cursor: default; }
    }
    .fact__accion--primaria { color: var(--og-gold); border-color: var(--og-gold-deep); }
    .fact__form { display: grid; gap: 14px; min-width: min(640px, 86vw); }
    .fact__form-fila { display: grid; grid-template-columns: 2fr 1fr; gap: 12px; }
    .fact__items {
      border: 1px solid var(--og-glass-border);
      border-radius: 16px;
      padding: 12px;
      display: grid;
      gap: 12px;
      legend { padding: 0 8px; font-size: 0.78rem; color: var(--og-ink-dim); letter-spacing: 0.08em; }
    }
    .fact__item {
      display: grid;
      grid-template-columns: 1.2fr 1.6fr 0.5fr 0.9fr auto;
      gap: 8px;
      align-items: end;
      @media (max-width: 720px) { grid-template-columns: 1fr 1fr; }
    }
    .fact__quitar {
      all: unset; cursor: pointer; color: var(--og-ink-faint); padding: 8px;
      &:hover { color: var(--og-dv-4); }
      &:focus-visible { outline: 2px solid var(--og-gold); outline-offset: 2px; }
    }
    .fact__agregar {
      all: unset; cursor: pointer; justify-self: start; font-size: 0.84rem; color: var(--og-gold);
      &:hover { text-decoration: underline; }
      &:focus-visible { outline: 2px solid var(--og-gold); outline-offset: 2px; }
    }
    .fact__resumen { margin: 0; font-size: 0.9rem; color: var(--og-ink-dim);
      strong { color: var(--og-ink); } }
    .enlace-reintento {
      all: unset; cursor: pointer; color: var(--og-gold); text-decoration: underline;
      &:focus-visible { outline: 2px solid var(--og-gold); outline-offset: 2px; }
    }
  `,
})
export class FacturasPage {
  private readonly http = inject(HttpClient);
  private readonly toast = inject(ToastService);

  readonly cargando = signal(true);
  readonly error = signal('');
  readonly lista = signal<Factura[]>([]);
  readonly aging = signal<AgingResumen | null>(null);
  readonly filtro = signal('');
  readonly operando = signal(false);

  readonly modal = signal(false);
  readonly guardando = signal(false);
  readonly clientes = signal<Cliente[]>([]);
  readonly catalogo = signal<ProductoServicio[]>([]);
  readonly items = signal<ItemDocumento[]>([]);
  clienteId = '';
  vence = '';

  readonly filtros = [
    { value: '', label: 'Todas' },
    { value: 'EMITIDA', label: 'Emitidas' },
    { value: 'VENCIDA', label: 'Vencidas' },
    { value: 'PAGADA', label: 'Pagadas' },
    { value: 'ANULADA', label: 'Anuladas' },
  ];

  readonly opcionesClientes = computed(() =>
    this.clientes().map((c) => ({ value: String(c.id), label: c.nombre })),
  );

  readonly opcionesCatalogo = computed(() => [
    { value: '', label: 'Línea libre' },
    ...this.catalogo().map((p) => ({
      value: String(p.id),
      label: `${p.nombre} (${formatearCop(p.precioCop)})`,
    })),
  ]);

  readonly subtotal = computed(() =>
    this.items().reduce((s, i) => s + i.cantidad * i.precioUnitarioCop, 0),
  );
  readonly iva = computed(() => Math.round(this.subtotal() * 0.19));
  readonly total = computed(() => this.subtotal() + this.iva());

  constructor() {
    this.cargar();
    firstValueFrom(this.http.get<Cliente[]>('/api/clientes'))
      .then((l) => this.clientes.set(l)).catch(() => undefined);
    firstValueFrom(this.http.get<ProductoServicio[]>('/api/catalogo'))
      .then((l) => this.catalogo.set(l)).catch(() => undefined);
  }

  cargar(): void {
    this.cargando.set(true);
    this.error.set('');
    const estado = this.filtro();
    Promise.all([
      firstValueFrom(this.http.get<Factura[]>('/api/facturas', { params: estado ? { estado } : {} })),
      firstValueFrom(this.http.get<AgingResumen>('/api/facturas/aging')),
    ])
      .then(([facturas, aging]) => {
        this.lista.set(facturas);
        this.aging.set(aging);
      })
      .catch(() => this.error.set('Revisa tu conexión e inténtalo de nuevo.'))
      .finally(() => this.cargando.set(false));
  }

  cambiarFiltro(valor: string): void {
    this.filtro.set(valor);
    this.cargar();
  }

  abrirNueva(): void {
    this.clienteId = this.clientes()[0] ? String(this.clientes()[0].id) : '';
    this.vence = '';
    this.items.set([{ productoServicioId: null, descripcion: '', cantidad: 1, precioUnitarioCop: 0 }]);
    this.modal.set(true);
  }

  agregarItem(): void {
    this.items.update((l) => [...l,
      { productoServicioId: null, descripcion: '', cantidad: 1, precioUnitarioCop: 0 }]);
  }

  texto(v: number | null): string {
    return v == null ? '' : String(v);
  }

  quitar(i: number): void {
    this.items.update((l) => l.filter((_, ix) => ix !== i));
  }

  usarCatalogo(i: number, valor: string): void {
    const producto = this.catalogo().find((p) => String(p.id) === valor) ?? null;
    this.items.update((l) => l.map((item, ix) => ix !== i ? item : {
      ...item,
      productoServicioId: producto?.id ?? null,
      descripcion: producto?.nombre ?? item.descripcion,
      precioUnitarioCop: producto?.precioCop ?? item.precioUnitarioCop,
    }));
  }

  editar(i: number, campo: 'descripcion' | 'cantidad' | 'precioUnitarioCop', valor: string): void {
    this.items.update((l) => l.map((item, ix) => ix !== i ? item : {
      ...item,
      [campo]: campo === 'descripcion' ? valor : Math.max(Number(valor) || 0, 0),
    }));
  }

  async emitir(event?: Event): Promise<void> {
    event?.preventDefault();
    const validos = this.items().filter((i) => i.descripcion.trim() && i.cantidad > 0);
    if (!this.clienteId || validos.length === 0) {
      this.toast.show('Cliente y al menos un ítem con descripción son obligatorios', 'error');
      return;
    }
    this.guardando.set(true);
    try {
      const factura = await firstValueFrom(this.http.post<Factura>('/api/facturas', {
        clienteId: Number(this.clienteId),
        vence: this.vence || null,
        items: validos,
      }));
      this.toast.show(`Factura ${factura.numero} emitida`, 'exito');
      this.modal.set(false);
      this.cargar();
    } catch {
      this.toast.show('No se pudo emitir la factura', 'error');
    } finally {
      this.guardando.set(false);
    }
  }

  async descargar(f: Factura): Promise<void> {
    this.operando.set(true);
    try {
      await descargarPdf(this.http, `/api/facturas/${f.id}/pdf`, f.numero);
    } catch {
      this.toast.show('No se pudo generar el PDF', 'error');
    } finally {
      this.operando.set(false);
    }
  }

  async pagar(f: Factura): Promise<void> {
    this.operando.set(true);
    try {
      await firstValueFrom(this.http.post(`/api/facturas/${f.id}/pagar`, {}));
      this.toast.show(`Factura ${f.numero} marcada como pagada`, 'exito');
      this.cargar();
    } catch {
      this.toast.show('No se pudo marcar como pagada', 'error');
    } finally {
      this.operando.set(false);
    }
  }

  async anular(f: Factura): Promise<void> {
    this.operando.set(true);
    try {
      await firstValueFrom(this.http.post(`/api/facturas/${f.id}/anular`, {}));
      this.toast.show(`Factura ${f.numero} anulada`, 'info');
      this.cargar();
    } catch (e: unknown) {
      const detalle = (e as { error?: { detail?: string } })?.error?.detail;
      this.toast.show(detalle ?? 'No se pudo anular la factura', 'error');
    } finally {
      this.operando.set(false);
    }
  }
}
