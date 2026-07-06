import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';

export interface OgTab {
  id: string;
  label: string;
  icon: string; // emoji o carácter; los proyectos pueden proyectar SVG via CSS
}

/**
 * og-tabs-bottom (§3.3): navegación inferior móvil con safe-area-inset-bottom.
 * En ≥ 768px se oculta y manda og-topbar (patrón adaptativo obligatorio).
 */
@Component({
  selector: 'og-tabs-bottom',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nav class="og-tabs" role="tablist">
      @for (tab of tabs(); track tab.id) {
        <button
          type="button"
          role="tab"
          class="og-tabs__item"
          [class.og-tabs__item--active]="tab.id === active()"
          [attr.aria-selected]="tab.id === active()"
          (click)="active.set(tab.id)"
        >
          <span class="og-tabs__icon" aria-hidden="true">{{ tab.icon }}</span>
          <span class="og-tabs__label">{{ tab.label }}</span>
        </button>
      }
    </nav>
  `,
  styles: `
    .og-tabs {
      position: fixed;
      left: 12px;
      right: 12px;
      bottom: calc(10px + env(safe-area-inset-bottom, 0px));
      z-index: 60;
      display: flex;
      justify-content: space-around;
      padding: 8px;
      border-radius: 26px;
      background: var(--og-glass-bg-strong);
      border: 1px solid var(--og-glass-border);
      backdrop-filter: blur(var(--og-glass-blur)) saturate(1.25);
      box-shadow: var(--og-shadow-ambient), var(--og-shadow-contact), var(--og-inset-top), var(--og-inset-bottom);
    }
    .og-tabs__item {
      all: unset;
      display: grid;
      justify-items: center;
      gap: 2px;
      min-width: 64px;
      min-height: 44px;         /* target táctil ≥ 44px */
      padding: 4px 10px;
      border-radius: 18px;
      cursor: pointer;
      color: var(--og-ink-faint);
      transition: color var(--og-t-veil) var(--og-soft), background-color var(--og-t-veil) var(--og-soft);
    }
    .og-tabs__item:focus-visible { outline: 2px solid var(--og-gold); }
    .og-tabs__item--active {
      color: var(--og-gold);
      background: rgba(214, 181, 124, 0.1);
    }
    .og-tabs__icon { font-size: 1.15rem; line-height: 1; }
    .og-tabs__label { font-size: 0.68rem; letter-spacing: 0.02em; }
    @media (min-width: 768px) {
      .og-tabs { display: none; }   /* en desktop manda og-topbar */
    }
  `,
})
export class TabsBottomComponent {
  readonly tabs = input<OgTab[]>([]);
  readonly active = model('');
}
