import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';

/** Ancho del panel: `normal` para diálogos; `ancho` para formularios densos. */
export type ModalSize = 'normal' | 'ancho';

/**
 * og-modal: panel de vidrio centrado. Entrada scale 0.96→1 con --og-water-out;
 * el velo (backdrop) es más lento que el transform (§3.2.5).
 *
 * `size="ancho"` existe para la UI densa empresarial (constructores de ítems,
 * tablas de líneas): con el ancho normal esos formularios desbordan el panel y
 * quedan cortados tras el scroll horizontal.
 */
@Component({
  selector: 'og-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (open()) {
      <div class="og-modal" role="dialog" aria-modal="true" [attr.aria-label]="title() || 'diálogo'">
        <div class="og-modal__backdrop" (click)="dismiss()"></div>
        <div class="og-modal__panel" [class.og-modal__panel--ancho]="size() === 'ancho'">
          <div class="og-modal__head">
            @if (title()) {
              <h3 class="og-modal__title">{{ title() }}</h3>
            }
            <button type="button" class="og-modal__close" aria-label="Cerrar" (click)="dismiss()">✕</button>
          </div>
          <div class="og-modal__body"><ng-content /></div>
        </div>
      </div>
    }
  `,
  styles: `
    .og-modal {
      position: fixed;
      inset: 0;
      z-index: 80;
      display: grid;
      place-items: center;
      padding: 20px;
    }
    .og-modal__backdrop {
      position: absolute;
      inset: 0;
      background: rgba(6, 8, 10, 0.55);
      backdrop-filter: blur(8px);
      animation: og-modal-veil var(--og-t-veil) var(--og-soft) both;
    }
    .og-modal__panel {
      position: relative;
      width: min(560px, 100%);
      max-height: min(78vh, 720px);
      overflow: auto;
      padding: 22px 24px;
      border-radius: var(--og-radius);
      background: var(--og-glass-bg-strong);
      border: 1px solid var(--og-glass-border);
      backdrop-filter: blur(var(--og-glass-blur)) saturate(1.25);
      box-shadow: var(--og-shadow-ambient), var(--og-shadow-contact), var(--og-inset-top), var(--og-inset-bottom);
      animation: og-modal-enter var(--og-t-move) var(--og-water-out) both;
      will-change: transform, opacity;
    }
    /* Formularios densos: cabe una fila de ítems completa sin scroll horizontal. */
    .og-modal__panel--ancho { width: min(760px, 100%); }
    .og-modal__head { display: flex; justify-content: space-between; align-items: start; gap: 12px; }
    .og-modal__title { margin: 0 0 10px; font-size: 1.2rem; }
    .og-modal__close {
      all: unset;
      cursor: pointer;
      width: 32px;
      height: 32px;
      display: grid;
      place-items: center;
      border-radius: 50%;
      color: var(--og-ink-dim);
      background: var(--og-glass-bg);
      border: 1px solid var(--og-glass-border);
      transition: color var(--og-t-veil) var(--og-soft), background-color var(--og-t-veil) var(--og-soft);
    }
    .og-modal__close:hover { color: var(--og-ink); background: var(--og-glass-bg-strong); }
    .og-modal__close:focus-visible { outline: 2px solid var(--og-gold); }
    @keyframes og-modal-enter {
      from { transform: scale(0.96); opacity: 0; }
      to { transform: scale(1); opacity: 1; }
    }
    @keyframes og-modal-veil {
      from { opacity: 0; }
      to { opacity: 1; }
    }
  `,
})
export class ModalComponent {
  readonly title = input('');
  readonly size = input<ModalSize>('normal');
  readonly open = model(false);

  dismiss(): void {
    this.open.set(false);
  }
}
