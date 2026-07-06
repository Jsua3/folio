import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import {
  ButtonComponent,
  EmptyStateComponent,
  InputComponent,
  ModalComponent,
  OgColumn,
  RevealDirective,
  SkeletonComponent,
  TableComponent,
  ToastService,
} from 'obsidiana-ui';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../core/auth.service';
import { Cliente } from '../../core/modelos';

/** Directorio de clientes (§9.2.1): tabla densa con búsqueda y alta rápida. */
@Component({
  selector: 'app-clientes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ButtonComponent,
    EmptyStateComponent,
    InputComponent,
    ModalComponent,
    RevealDirective,
    SkeletonComponent,
    TableComponent,
  ],
  template: `
    <header class="pagina__cabecera">
      <div>
        <h1>Clientes</h1>
        <p class="pagina__sub">{{ lista().length }} cuentas activas</p>
      </div>
      @if (auth.mutaPipeline()) {
        <og-button variant="champagne" (pressed)="abrirNuevo()">Nuevo cliente</og-button>
      }
    </header>

    <div class="clientes__busqueda">
      <og-input placeholder="Buscar por nombre…" [value]="q()" (valueChange)="buscar($event)" />
    </div>

    @if (cargando()) {
      <div class="clientes__skeletons">
        @for (i of [1, 2, 3, 4, 5, 6]; track i) {
          <og-skeleton height="52px" radius="14px" />
        }
      </div>
    } @else if (error()) {
      <og-empty-state icon="⚠" title="No pudimos cargar los clientes" [message]="error()">
        <button type="button" class="enlace-reintento" (click)="cargar()">Reintentar</button>
      </og-empty-state>
    } @else if (lista().length === 0) {
      <og-empty-state
        icon="◧"
        title="Aún no hay clientes"
        message="Crea tu primer cliente para empezar a vender."
      >
        @if (auth.mutaPipeline()) {
          <og-button variant="champagne" (pressed)="abrirNuevo()">Crear cliente</og-button>
        }
      </og-empty-state>
    } @else {
      <div ogReveal>
        <og-table [columns]="columnas" [rows]="filas()" (rowClick)="abrir($event)" />
      </div>
    }

    <og-modal title="Nuevo cliente" [open]="modal()" (openChange)="modal.set($event)">
      <form class="clientes__form" (submit)="crear($event)">
        <og-input label="Nombre *" [(value)]="nombre" placeholder="Café Andino Tostadores" />
        <og-input label="NIT / CC" [(value)]="nitCc" placeholder="900.101.201-1" />
        <og-input label="Email" type="email" [(value)]="email" placeholder="gerencia@empresa.co" />
        <og-input label="Teléfono" [(value)]="telefono" placeholder="+57 606 741 0000" />
        <og-input label="Ciudad" [(value)]="ciudad" placeholder="Armenia" />
        <og-button variant="champagne" [disabled]="guardando()" (pressed)="crear()">
          {{ guardando() ? 'Guardando…' : 'Guardar cliente' }}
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
    .clientes__busqueda { max-width: 360px; margin-bottom: 18px; }
    .clientes__skeletons { display: grid; gap: 10px; }
    .clientes__form { display: grid; gap: 12px; min-width: min(380px, 80vw); }
    .enlace-reintento {
      all: unset; cursor: pointer; color: var(--og-gold); text-decoration: underline;
      &:focus-visible { outline: 2px solid var(--og-gold); outline-offset: 2px; }
    }
  `,
})
export class ClientesPage {
  readonly auth = inject(AuthService);
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  readonly cargando = signal(true);
  readonly error = signal('');
  readonly lista = signal<Cliente[]>([]);
  readonly q = signal('');
  readonly modal = signal(false);
  readonly guardando = signal(false);

  nombre = '';
  nitCc = '';
  email = '';
  telefono = '';
  ciudad = '';

  readonly columnas: OgColumn[] = [
    { key: 'nombre', label: 'Cliente' },
    { key: 'ciudad', label: 'Ciudad' },
    { key: 'email', label: 'Email' },
    { key: 'telefono', label: 'Teléfono', align: 'right' },
  ];

  private debounce: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.cargar();
  }

  filas(): Record<string, unknown>[] {
    return this.lista().map((c) => ({
      id: c.id,
      nombre: c.nombre,
      ciudad: c.ciudad ?? '—',
      email: c.email ?? '—',
      telefono: c.telefono ?? '—',
    }));
  }

  cargar(): void {
    this.cargando.set(true);
    this.error.set('');
    const q = this.q().trim();
    firstValueFrom(this.http.get<Cliente[]>('/api/clientes', { params: q ? { q } : {} }))
      .then((clientes) => this.lista.set(clientes))
      .catch(() => this.error.set('Revisa tu conexión e inténtalo de nuevo.'))
      .finally(() => this.cargando.set(false));
  }

  buscar(texto: string): void {
    this.q.set(texto);
    if (this.debounce) clearTimeout(this.debounce);
    this.debounce = setTimeout(() => this.cargar(), 250);
  }

  abrir(fila: Record<string, unknown>): void {
    this.router.navigate(['/app/clientes', fila['id']]);
  }

  abrirNuevo(): void {
    this.nombre = this.nitCc = this.email = this.telefono = this.ciudad = '';
    this.modal.set(true);
  }

  async crear(event?: Event): Promise<void> {
    event?.preventDefault();
    if (!this.nombre.trim()) {
      this.toast.show('El nombre es obligatorio', 'error');
      return;
    }
    this.guardando.set(true);
    try {
      const creado = await firstValueFrom(
        this.http.post<Cliente>('/api/clientes', {
          nombre: this.nombre.trim(),
          nitCc: this.nitCc.trim() || null,
          email: this.email.trim() || null,
          telefono: this.telefono.trim() || null,
          ciudad: this.ciudad.trim() || null,
          notas: null,
        }),
      );
      this.toast.show(`Cliente ${creado.nombre} creado`, 'exito');
      this.modal.set(false);
      this.router.navigate(['/app/clientes', creado.id]);
    } catch {
      this.toast.show('No se pudo crear el cliente', 'error');
    } finally {
      this.guardando.set(false);
    }
  }
}
