import { ChangeDetectionStrategy, Component, Injectable, inject, signal } from '@angular/core';

export interface OgToastAccion {
  label: string;
  run: () => void;
}

export interface OgToast {
  id: number;
  kind: 'exito' | 'error' | 'info';
  message: string;
  accion?: OgToastAccion;
}

@Injectable({ providedIn: 'root' })
export class ToastService {
  private readonly _toasts = signal<OgToast[]>([]);
  readonly toasts = this._toasts.asReadonly();
  private seq = 0;

  /** `ttlMs = 0` ⇒ permanece hasta que lo cierren (avisos accionables). */
  show(
    message: string,
    kind: OgToast['kind'] = 'info',
    ttlMs = 4200,
    accion?: OgToastAccion,
  ): number {
    const toast: OgToast = { id: ++this.seq, kind, message, accion };
    this._toasts.update((list) => [...list, toast]);
    if (ttlMs > 0) setTimeout(() => this.dismiss(toast.id), ttlMs);
    return toast.id;
  }

  ejecutar(toast: OgToast): void {
    toast.accion?.run();
    this.dismiss(toast.id);
  }

  dismiss(id: number): void {
    this._toasts.update((list) => list.filter((t) => t.id !== id));
  }
}

/** og-toast: pila de avisos de vidrio, montada una vez por app. */
@Component({
  selector: 'og-toast',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="og-toasts" aria-live="polite">
      @for (toast of service.toasts(); track toast.id) {
        <div class="og-toast" [class]="'og-toast--' + toast.kind">
          <span class="og-toast__dot" aria-hidden="true"></span>
          <span class="og-toast__msg">{{ toast.message }}</span>
          @if (toast.accion; as accion) {
            <button type="button" class="og-toast__accion" (click)="service.ejecutar(toast)">
              {{ accion.label }}
            </button>
          }
          <button type="button" class="og-toast__close" aria-label="Cerrar aviso" (click)="service.dismiss(toast.id)">✕</button>
        </div>
      }
    </div>
  `,
  styles: `
    .og-toasts {
      position: fixed;
      right: 16px;
      bottom: calc(16px + env(safe-area-inset-bottom, 0px));
      z-index: 90;
      display: grid;
      gap: 10px;
      max-width: min(380px, calc(100vw - 32px));
    }
    .og-toast {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 12px 14px;
      border-radius: 16px;
      background: var(--og-glass-bg-strong);
      border: 1px solid var(--og-glass-border);
      backdrop-filter: blur(var(--og-glass-blur));
      box-shadow: var(--og-shadow-ambient), var(--og-shadow-contact), var(--og-inset-top), var(--og-inset-bottom);
      animation: og-toast-in var(--og-t-move) var(--og-water-out) both;
    }
    .og-toast__dot { width: 8px; height: 8px; border-radius: 50%; flex: none; }
    .og-toast--exito .og-toast__dot { background: var(--og-dv-3); }
    .og-toast--error .og-toast__dot { background: var(--og-dv-4); }
    .og-toast--info .og-toast__dot { background: var(--og-dv-2); }
    .og-toast__msg { flex: 1; font-size: 0.88rem; color: var(--og-ink); }
    .og-toast__accion {
      all: unset;
      cursor: pointer;
      flex: none;
      padding: 6px 12px;
      min-height: 32px;
      border-radius: 12px;
      font-size: 0.8rem;
      color: var(--og-gold-ink);
      background: var(--og-gold);
      transition: filter var(--og-t-react) var(--og-soft);
    }
    .og-toast__accion:hover { filter: brightness(1.06); }
    .og-toast__accion:focus-visible { outline: 2px solid var(--og-focus); outline-offset: 2px; }
    .og-toast__close {
      all: unset;
      cursor: pointer;
      margin-left: 0;
      color: var(--og-ink-faint);
      font-size: 0.8rem;
      min-width: 44px;
      min-height: 44px;
      display: grid;
      place-content: center;
    }
    .og-toast__close:hover { color: var(--og-ink); }
    .og-toast__close:focus-visible { outline: 2px solid var(--og-focus); outline-offset: 2px; }
    @keyframes og-toast-in {
      from { transform: translateY(10px); opacity: 0; }
      to { transform: translateY(0); opacity: 1; }
    }
  `,
})
export class ToastComponent {
  readonly service = inject(ToastService);
}
