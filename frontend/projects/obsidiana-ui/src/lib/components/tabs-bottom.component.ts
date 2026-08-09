import { ChangeDetectionStrategy, Component, input, model, output } from '@angular/core';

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
    <!--
      Sin role="tablist"/"tab" a proposito: ese patron de ARIA promete un
      tabpanel por cada pestaña y navegacion por flechas con roving tabindex.
      Esto es una barra de navegacion que cambia de ruta, no un conmutador de
      paneles — no hay ningun tabpanel que mostrar. Declarar el rol sin
      cumplir su contrato es peor que no declararlo (mismo defecto ya
      corregido en og-menu con aria-haspopup). Un <nav> con botones y
      aria-current="page" en el activo ya es accesible sin prometer teclado
      que no existe.
    -->
    <nav class="og-tabs" aria-label="Navegacion principal">
      @for (tab of tabs(); track tab.id) {
        <button
          type="button"
          class="og-tabs__item"
          [class.og-tabs__item--active]="tab.id === active()"
          [attr.aria-current]="tab.id === active() ? 'page' : null"
          (click)="active.set(tab.id)"
        >
          <span class="og-tabs__icon" aria-hidden="true">{{ tab.icon }}</span>
          <span class="og-tabs__label">{{ tab.label }}</span>
        </button>
      }
      @if (overflow(); as etiqueta) {
        <button
          type="button"
          class="og-tabs__overflow"
          [attr.aria-label]="etiqueta"
          (click)="overflowElegido.emit()"
        >⋯</button>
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
      backdrop-filter: blur(var(--og-glass-blur)) saturate(var(--og-glass-saturate));
      box-shadow: var(--og-shadow-ambient), var(--og-shadow-contact), var(--og-inset-top), var(--og-inset-bottom);
    }
    .og-tabs__item {
      all: unset;
      box-sizing: border-box;  /* "all: unset" reinicia box-sizing a content-box: sin esto, min-width no representa el ancho total y la aritmetica de 390px no cierra */
      display: grid;
      justify-items: center;
      gap: 2px;
      min-width: 60px;   /* era 64: deja sitio al control de desbordamiento */
      min-height: 44px;         /* target táctil ≥ 44px */
      padding: 4px 10px;
      border-radius: 18px;
      cursor: pointer;
      color: var(--og-ink-faint);
      transition: color var(--og-t-veil) var(--og-soft), background-color var(--og-t-veil) var(--og-soft);
    }
    .og-tabs__item:focus-visible { outline: 2px solid var(--og-focus); outline-offset: 2px; }
    .og-tabs__item--active {
      color: var(--og-gold-text);
      background: color-mix(in srgb, var(--og-gold) 12%, transparent);
    }
    .og-tabs__icon { font-size: 1.15rem; line-height: 1; }
    /*
     * La aritmetica de D-041 (5 x 60 + 44 = 344 sobre 350) da por supuesto que
     * cada etiqueta cabe en los 40px de caja de contenido del item. La etiqueta
     * real de Cauce es "Movimientos" (~65px a 0.68rem): sin esto se derramaba
     * 10.9px fuera de su propio item y chocaba con los vecinos.
     *
     * max-width: 100% es la pieza que hace el trabajo. Medido en Chromium a
     * 390px: solo con overflow/text-overflow la etiqueta seguia midiendo 64.9px
     * (el track auto del grid la sizea por su min-content y "justify-items:
     * center" la centra desbordando); con max-width cae a la caja de contenido
     * y la elipsis se activa. min-width: 0 en la etiqueta no aporta nada aqui
     * (medido: identico con y sin el), asi que no se pone.
     *
     * min-width: 0 en el ITEM, en cambio, NO es la solucion: quita el suelo de
     * 60px, los items se encogen a su contenido y a 360px bajan a 43.6px, por
     * debajo del target tactil de 44px — y como no se llega a truncar nunca, con
     * etiquetas mas largas el derrame vuelve. Se descarto con medidas.
     */
    .og-tabs__label {
      font-size: 0.68rem;
      letter-spacing: 0.02em;
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    /* No es un destino, así que no se ve como un tab. */
    .og-tabs__overflow {
      all: unset;
      box-sizing: border-box;  /* mismo motivo: que 44px sea el diametro total, borde incluido */
      display: grid;
      place-content: center;
      flex: none;
      width: 44px;
      height: 44px;
      border-radius: 50%;
      cursor: pointer;
      color: var(--og-ink-dim);
      background: var(--og-glass-bg);
      border: 1px solid var(--og-glass-border);
      transition: color var(--og-t-veil) var(--og-soft), background-color var(--og-t-veil) var(--og-soft);
    }
    .og-tabs__overflow:hover { color: var(--og-ink); }
    .og-tabs__overflow:focus-visible { outline: 2px solid var(--og-focus); outline-offset: 2px; }
    @media (min-width: 768px) {
      .og-tabs { display: none; }   /* en desktop manda og-topbar */
    }
  `,
})
export class TabsBottomComponent {
  readonly tabs = input<OgTab[]>([]);
  readonly active = model('');
  /** Etiqueta accesible del control de desbordamiento. `null` ⇒ no se renderiza. */
  readonly overflow = input<string | null>(null);
  readonly overflowElegido = output<void>();
}
