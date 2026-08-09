import { ChangeDetectionStrategy, Component, NgZone, OnDestroy, OnInit, inject, signal } from '@angular/core';

/**
 * og-topbar (§3.3): píldora de vidrio que se compacta al hacer scroll.
 * La compactación es transform + sombra (nunca width/height). En < 768px se
 * oculta y manda og-tabs-bottom (patrón adaptativo obligatorio §5.3).
 */
@Component({
  selector: 'og-topbar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="og-topbar" [class.og-topbar--compact]="compact()">
      <div class="og-topbar__pill">
        <div class="og-topbar__brand"><ng-content select="[brand]" /></div>
        <nav class="og-topbar__nav"><ng-content /></nav>
        <div class="og-topbar__actions"><ng-content select="[actions]" /></div>
      </div>
    </header>
  `,
  styles: `
    .og-topbar {
      position: fixed;
      top: 14px;
      left: 0;
      right: 0;
      z-index: 60;
      display: flex;
      justify-content: center;
      pointer-events: none;
    }
    .og-topbar__pill {
      pointer-events: auto;
      display: flex;
      align-items: center;
      gap: 22px;
      padding: 10px 22px;
      border-radius: 999px;
      background: var(--og-glass-bg);
      border: 1px solid var(--og-glass-border);
      backdrop-filter: blur(var(--og-glass-blur)) saturate(var(--og-glass-saturate));
      box-shadow: var(--og-shadow-ambient), var(--og-shadow-contact), var(--og-inset-top), var(--og-inset-bottom);
      transform-origin: top center;
      transition: transform var(--og-t-settle) var(--og-water-out),
                  background-color var(--og-t-veil) var(--og-soft),
                  box-shadow var(--og-t-veil) var(--og-soft);
      will-change: transform;
    }
    .og-topbar--compact .og-topbar__pill {
      transform: scale(0.92);
      background: var(--og-glass-bg-strong);
      box-shadow: 0 10px 32px -10px var(--og-shadow-color), var(--og-shadow-contact), var(--og-inset-top), var(--og-inset-bottom);
    }
    .og-topbar__brand { font-family: var(--og-font-display); font-size: 1.05rem; }
    .og-topbar__nav { display: flex; align-items: center; gap: 16px; font-size: 0.9rem; }
    .og-topbar__actions { display: flex; align-items: center; gap: 10px; }
    @media (max-width: 767px) {
      .og-topbar { display: none; }   /* en móvil manda og-tabs-bottom */
    }
  `,
})
export class TopbarComponent implements OnInit, OnDestroy {
  readonly compact = signal(false);
  private readonly zone = inject(NgZone);
  private readonly onScroll = () => {
    const next = window.scrollY > 24;
    if (next !== this.compact()) this.zone.run(() => this.compact.set(next));
  };

  ngOnInit(): void {
    window.addEventListener('scroll', this.onScroll, { passive: true });
  }

  ngOnDestroy(): void {
    window.removeEventListener('scroll', this.onScroll);
  }
}
