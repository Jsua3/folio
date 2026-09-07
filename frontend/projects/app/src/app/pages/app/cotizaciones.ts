import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import {
  ButtonComponent,
  EmptyStateComponent,
  InputComponent,
  ModalComponent,
  SegmentedComponent,
  SelectComponent,
  SkeletonComponent,
  ToastService,
} from 'obsidiana-ui';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../core/auth.service';
import { descargarPdf } from '../../core/descargas';
import { CopPipe, FechaCoPipe, formatearCop } from '../../core/formato';
import { Cliente, Cotizacion, ItemDocumento, ProductoServicio } from '../../core/modelos';

/** Cotizaciones (§9.2.3): constructor de items, envío con PDF y conversión en un clic. */
@Component({
  selector: 'app-cotizaciones',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ButtonComponent,
    EmptyStateComponent,
    InputComponent,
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
        <h1>Cotizaciones</h1>
        <p class="pagina__sub">Del borrador a la factura sin fricción.</p>
      </div>
      @if (auth.mutaPipeline()) {
        <og-button variant="champagne" (pressed)="abrirNueva()">Nueva cotización</og-button>
      }
    </header>

    <og-segmented [options]="filtros" [value]="filtro()" (valueChange)="cambiarFiltro($event)" />
    <div style="height: 18px"></div>

    @if (cargando()) {
      <div class="cotiz__skeletons">
        @for (i of [1, 2, 3, 4]; track i) {
          <og-skeleton height="86px" radius="20px" />
        }
      </div>
    } @else if (error()) {
      <og-empty-state icon="⚠" title="No pudimos cargar las cotizaciones" [message]="error()">
        <button type="button" class="enlace-reintento" (click)="cargar()">Reintentar</button>
      </og-empty-state>
    } @else if (lista().length === 0) {
      <og-empty-state
        icon="✎"
        title="Sin cotizaciones en este estado"
        message="Crea una cotización y envíala con su PDF en segundos."
      >
        @if (auth.mutaPipeline()) {
          <og-button variant="champagne" (pressed)="abrirNueva()">Nueva cotización</og-button>
        }
      </og-empty-state>
    } @else {
      <div class="cotiz__lista">
        @for (c of lista(); track c.id) {
          <article class="cotiz__fila">
            <div class="cotiz__info">
              <div class="cotiz__linea1">
                <span class="cotiz__numero">{{ c.numero }}</span>
                <span class="cotiz__estado" [attr.data-estado]="c.estado">{{ c.estado }}</span>
                @if (c.facturada) {
                  <span class="cotiz__estado" data-estado="FACTURADA">FACTURADA</span>
                }
              </div>
              <p class="cotiz__cliente">
                {{ c.clienteNombre }} · vence {{ c.vence | fechaCo }} · {{ c.items.length }} ítem(s)
              </p>
            </div>
            <span class="cotiz__total">{{ c.totalCop | cop }}</span>
            <div class="cotiz__acciones">
              <button type="button" class="cotiz__accion" [disabled]="operando()"
                      (click)="descargar(c)">PDF</button>
              @if (auth.mutaPipeline() && (c.estado === 'BORRADOR' || c.estado === 'ENVIADA')) {
                <button type="button" class="cotiz__accion" [disabled]="operando()"
                        (click)="enviar(c)">
                  {{ c.estado === 'BORRADOR' ? 'Enviar' : 'Reenviar' }}
                </button>
              }
              @if (auth.mutaPipeline() && c.estado === 'ENVIADA') {
                <button type="button" class="cotiz__accion" [disabled]="operando()"
                        (click)="cambiarEstado(c, 'RECHAZADA')">Rechazar</button>
              }
              @if (auth.veFacturacion() && !c.facturada
                   && (c.estado === 'ENVIADA' || c.estado === 'ACEPTADA')) {
                <button type="button" class="cotiz__accion cotiz__accion--primaria"
                        [disabled]="operando()" (click)="convertir(c)">
                  Aceptar → Factura
                </button>
              }
            </div>
          </article>
        }
      </div>
    }

    <og-modal title="Nueva cotización" size="ancho" [open]="modal()" (openChange)="modal.set($event)">
      <form class="cotiz__form" (submit)="crear($event)">
        <div class="cotiz__form-fila">
          <og-select label="Cliente *" [options]="opcionesClientes()" [(value)]="clienteId" />
          <og-input label="Válida hasta" type="date" [(value)]="vence" />
        </div>

        <fieldset class="cotiz__items">
          <legend>Ítems</legend>
          @for (item of items(); track $index; let i = $index) {
            <div class="cotiz__item">
              <og-select
                label="Catálogo"
                [options]="opcionesCatalogo()"
                [value]="texto(item.productoServicioId)"
                (valueChange)="usarCatalogo(i, $event)"
              />
              <og-input label="Descripción" [value]="item.descripcion"
                        (valueChange)="editar(i, 'descripcion', $event)" />
              <og-input label="Cant." type="number" [value]="texto(item.cantidad)"
                        (valueChange)="editar(i, 'cantidad', $event)" />
              <og-input label="Precio COP" type="number" [value]="texto(item.precioUnitarioCop)"
                        (valueChange)="editar(i, 'precioUnitarioCop', $event)" />
              <button type="button" class="cotiz__quitar" aria-label="Quitar ítem"
                      (click)="quitar(i)">✕</button>
            </div>
          }
          <button type="button" class="cotiz__agregar" (click)="agregarItem()">+ Agregar ítem</button>
        </fieldset>

        <p class="cotiz__resumen">
          Subtotal {{ subtotal() | cop }} · IVA 19% {{ iva() | cop }} ·
          <strong>Total {{ total() | cop }}</strong>
        </p>

        <og-button variant="champagne" [disabled]="guardando()" (pressed)="crear()">
          {{ guardando() ? 'Guardando…' : 'Guardar borrador' }}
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
    .cotiz__skeletons, .cotiz__lista { display: grid; gap: 10px; }
    .cotiz__fila {
      display: grid;
      grid-template-columns: 1fr auto auto;
      gap: 16px;
      align-items: center;
      padding: 14px 18px;
      border-radius: 20px;
      background: var(--og-glass-bg);
      border: 1px solid var(--og-glass-border);
      box-shadow: var(--og-inset-top), var(--og-inset-bottom);
      @media (max-width: 800px) { grid-template-columns: 1fr; }
    }
    .cotiz__linea1 { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
    .cotiz__numero { font-weight: 600; font-variant-numeric: tabular-nums; }
    .cotiz__estado {
      font-size: 0.64rem;
      letter-spacing: 0.1em;
      padding: 2px 8px;
      border-radius: 999px;
      border: 1px solid var(--og-glass-border);
      color: var(--og-ink-dim);
      &[data-estado='ENVIADA'] { color: var(--og-dv-2); border-color: var(--og-dv-2); }
      &[data-estado='ACEPTADA'] { color: var(--og-dv-3); border-color: var(--og-dv-3); }
      &[data-estado='RECHAZADA'] { color: var(--og-dv-4); border-color: var(--og-dv-4); }
      &[data-estado='FACTURADA'] { color: var(--og-gold); border-color: var(--og-gold); }
    }
    .cotiz__cliente { margin: 5px 0 0; font-size: 0.82rem; color: var(--og-ink-dim); }
    .cotiz__total { font-variant-numeric: tabular-nums; font-weight: 600; }
    .cotiz__acciones { display: flex; gap: 8px; flex-wrap: wrap; }
    .cotiz__accion {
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
    .cotiz__accion--primaria { color: var(--og-gold); border-color: var(--og-gold-deep); }
    .cotiz__form { display: grid; gap: 14px; min-width: min(640px, 86vw); }
    .cotiz__form-fila { display: grid; grid-template-columns: 2fr 1fr; gap: 12px; }
    .cotiz__items {
      border: 1px solid var(--og-glass-border);
      border-radius: 16px;
      padding: 12px;
      display: grid;
      gap: 12px;
      legend { padding: 0 8px; font-size: 0.78rem; color: var(--og-ink-dim); letter-spacing: 0.08em; }
    }
    .cotiz__item {
      display: grid;
      grid-template-columns: 1.2fr 1.6fr 0.5fr 0.9fr auto;
      gap: 8px;
      align-items: end;
      @media (max-width: 720px) { grid-template-columns: 1fr 1fr; }
    }
    .cotiz__quitar {
      all: unset;
      cursor: pointer;
      color: var(--og-ink-faint);
      padding: 8px;
      &:hover { color: var(--og-dv-4); }
      &:focus-visible { outline: 2px solid var(--og-gold); outline-offset: 2px; }
    }
    .cotiz__agregar {
      all: unset;
      cursor: pointer;
      justify-self: start;
      font-size: 0.84rem;
      color: var(--og-gold);
      &:hover { text-decoration: underline; }
      &:focus-visible { outline: 2px solid var(--og-gold); outline-offset: 2px; }
    }
    .cotiz__resumen { margin: 0; font-size: 0.9rem; color: var(--og-ink-dim);
      strong { color: var(--og-ink); } }
    .enlace-reintento {
      all: unset; cursor: pointer; color: var(--og-gold); text-decoration: underline;
      &:focus-visible { outline: 2px solid var(--og-gold); outline-offset: 2px; }
    }
  `,
})
export class CotizacionesPage {
  readonly auth = inject(AuthService);
  private readonly http = inject(HttpClient);
  private readonly toast = inject(ToastService);

  readonly cargando = signal(true);
  readonly error = signal('');
  readonly lista = signal<Cotizacion[]>([]);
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
    { value: 'BORRADOR', label: 'Borrador' },
    { value: 'ENVIADA', label: 'Enviada' },
    { value: 'ACEPTADA', label: 'Aceptada' },
    { value: 'RECHAZADA', label: 'Rechazada' },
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
    firstValueFrom(this.http.get<Cotizacion[]>('/api/cotizaciones',
        { params: estado ? { estado } : {} }))
      .then((l) => this.lista.set(l))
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

  async crear(event?: Event): Promise<void> {
    event?.preventDefault();
    const validos = this.items().filter((i) => i.descripcion.trim() && i.cantidad > 0);
    if (!this.clienteId || validos.length === 0) {
      this.toast.show('Cliente y al menos un ítem con descripción son obligatorios', 'error');
      return;
    }
    this.guardando.set(true);
    try {
      await firstValueFrom(this.http.post('/api/cotizaciones', {
        clienteId: Number(this.clienteId),
        vence: this.vence || null,
        notas: null,
        items: validos,
      }));
      this.toast.show('Cotización guardada como borrador', 'exito');
      this.modal.set(false);
      this.cargar();
    } catch {
      this.toast.show('No se pudo guardar la cotización', 'error');
    } finally {
      this.guardando.set(false);
    }
  }

  async descargar(c: Cotizacion): Promise<void> {
    this.operando.set(true);
    try {
      await descargarPdf(this.http, `/api/cotizaciones/${c.id}/pdf`, c.numero);
    } catch {
      this.toast.show('No se pudo generar el PDF', 'error');
    } finally {
      this.operando.set(false);
    }
  }

  async enviar(c: Cotizacion): Promise<void> {
    this.operando.set(true);
    try {
      await firstValueFrom(this.http.post(`/api/cotizaciones/${c.id}/enviar`, {}));
      this.toast.show(`Cotización ${c.numero} enviada con su PDF`, 'exito');
      this.cargar();
    } catch (e: unknown) {
      const detalle = (e as { error?: { detail?: string } })?.error?.detail;
      this.toast.show(detalle ?? 'No se pudo enviar la cotización', 'error');
    } finally {
      this.operando.set(false);
    }
  }

  async cambiarEstado(c: Cotizacion, estado: string): Promise<void> {
    this.operando.set(true);
    try {
      await firstValueFrom(this.http.post(`/api/cotizaciones/${c.id}/estado`, { estado }));
      this.cargar();
    } catch {
      this.toast.show('No se pudo cambiar el estado', 'error');
    } finally {
      this.operando.set(false);
    }
  }

  async convertir(c: Cotizacion): Promise<void> {
    this.operando.set(true);
    try {
      const factura = await firstValueFrom(
        this.http.post<{ numero: string }>(`/api/cotizaciones/${c.id}/convertir`, {}),
      );
      this.toast.show(`Factura ${factura.numero} emitida desde ${c.numero}`, 'exito');
      this.cargar();
    } catch (e: unknown) {
      const detalle = (e as { error?: { detail?: string } })?.error?.detail;
      this.toast.show(detalle ?? 'No se pudo convertir la cotización', 'error');
    } finally {
      this.operando.set(false);
    }
  }
}
