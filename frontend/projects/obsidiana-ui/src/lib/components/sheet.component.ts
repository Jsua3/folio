import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';

/**
 * og-sheet: panel inferior móvil. Sube con translateY (water-out) y respeta
 * safe-area-inset-bottom; el velo entra más lento que el panel (§3.2.5).
 */
@Component({
  selector: 'og-sheet',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (open()) {
      <div class="og-sheet" role="dialog" aria-modal="true" [attr.aria-label]="title() || 'panel'">
        <div class="og-sheet__backdrop" (click)="dismiss()"></div>
        <div class="og-sheet__panel">
          <div class="og-sheet__grip" aria-hidden="true"></div>
          @if (title()) {
            <h3 class="og-sheet__title">{{ title() }}</h3>
          }
          <div class="og-sheet__body"><ng-content /></div>
        </div>
      </div>
    }
  `,
  styles: `
    .og-sheet { position: fixed; inset: 0; z-index: 80; }
    .og-sheet__backdrop {
      position: absolute;
      inset: 0;
      background: var(--og-veil);
      backdrop-filter: blur(var(--og-veil-blur));
      animation: og-sheet-veil var(--og-t-veil) var(--og-soft) both;
    }
    .og-sheet__panel {
      position: absolute;
      left: 0;
      right: 0;
      bottom: 0;
      max-height: 82vh;
      overflow: auto;
      padding: 10px 20px calc(24px + env(safe-area-inset-bottom, 0px));
      border-radius: 26px 26px 0 0;
      /* Panel que TAPA contenido vivo, igual que og-modal y el listbox
         portado de og-select: --og-surface-solid, no vidrio fuerte apilado.
         Ver contraste-vidrio.spec.ts. */
      background: var(--og-surface-solid);
      border: 1px solid var(--og-glass-border);
      border-bottom: none;
      backdrop-filter: blur(var(--og-glass-blur)) saturate(var(--og-glass-saturate));
      box-shadow: 0 -18px 48px -18px var(--og-shadow-color), var(--og-inset-top);
      animation: og-sheet-rise var(--og-t-settle) var(--og-water-out) both;
      will-change: transform;
    }
    .og-sheet__grip {
      width: 44px;
      height: 5px;
      margin: 6px auto 12px;
      border-radius: 999px;
      /* Forma rellena (no borde) => --og-fill-muted. Baja de 0.22 a 0.12 en
         oscuro: el asa se lee igual y, sobre papel, por fin se ve. */
      background: var(--og-fill-muted);
    }
    .og-sheet__title { margin: 0 0 12px; font-size: 1.15rem; }
    @keyframes og-sheet-rise {
      from { transform: translateY(100%); }
      to { transform: translateY(0); }
    }
    @keyframes og-sheet-veil {
      from { opacity: 0; }
      to { opacity: 1; }
    }
  `,
})
export class SheetComponent {
  readonly title = input('');
  readonly open = model(false);

  dismiss(): void {
    this.open.set(false);
  }
}
