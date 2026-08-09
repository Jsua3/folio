import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';

/**
 * og-menu: popover accesible y agnóstico del contenido.
 * Resuelve apertura, cierre por Escape y clic fuera, devolución del foco y
 * aria-expanded/aria-controls. El contenido lo pone quien lo usa.
 *
 * CONTRATO — lo que se proyecta en `[og-menu-trigger]` debe ser NO
 * INTERACTIVO: un `<span>`, un `<img>`, un icono. Nunca un `<button>`, un
 * `<a href>` ni nada con `tabindex`.
 *
 * El disparador de este componente ya ES el control: un `span` con
 * `role="button"` y `tabindex="0"` que ENVUELVE lo proyectado. Meter dentro
 * otro elemento interactivo produce un botón dentro de un botón: dos paradas
 * de tabulación para una sola acción, doble anuncio en el lector de pantalla,
 * y `aria-expanded` colgando del envoltorio en vez de del elemento que el
 * usuario enfoca. Lo vigila `menu.component.spec.ts` ("una sola parada de
 * tabulación").
 *
 * @example
 * <og-menu>
 *   <span og-menu-trigger class="avatar">SU</span>
 *   <div og-menu-panel><a href="/salir">Salir</a></div>
 * </og-menu>
 */
@Component({
  selector: 'og-menu',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="og-menu">
      <!--
        Patron disclosure a proposito, NO un menu de aplicacion ARIA: el
        disparador no lleva aria-haspopup="menu" y el panel (mas abajo) no
        lleva role="menu". Son las dos mitades del MISMO contrato — juntas
        activarian en el lector de pantalla la navegacion por flechas/Home/End
        con roving tabindex y descendientes role="menuitem". Nada de eso esta
        implementado, ni puede estarlo: el panel es agnostico del contenido
        proyectado (el consumidor mete lo que quiera: enlaces, botones, lo que
        sea) y og-menu no puede imponerle roles a ese contenido para completar
        ese contrato. Prometer el contrato de un lado (aria-haspopup en el
        disparador) y no del otro (sin role="menu" en el panel) seria PEOR que
        no prometerlo en ninguno: dos senales contradictorias del mismo
        componente — antes al menos mentia de forma coherente. Declarar
        cualquiera de los dos sin cumplir el contrato completo es peor que no
        declarar ninguno (APG desaconseja aria-haspopup="menu"/role="menu" para
        desplegables de navegacion como este). Lo que si cumplimos de punta a
        punta es el patron disclosure de la APG: aria-expanded en el disparador
        + aria-controls (solo mientras el panel existe) + el contenedor
        revelado. Ese patron usa UNICAMENTE aria-expanded en el disparador;
        aria-haspopup no forma parte de el. No vuelvas a anadir aria-haspopup
        ni role="menu" sin implementar el patron de menu de aplicacion completo
        (flechas, Home/End, roving tabindex, menuitem en cada item).
      -->
      <span
        #trigger
        class="og-menu__trigger"
        role="button"
        tabindex="0"
        [attr.aria-expanded]="abierto()"
        [attr.aria-controls]="abierto() ? panelId : null"
        (click)="alternar()"
        (keydown.enter)="activarConTeclado($event)"
        (keydown.space)="activarConTeclado($event)"
      >
        <ng-content select="[og-menu-trigger]" />
      </span>
      @if (abierto()) {
        <div
          class="og-menu__panel"
          [class.og-menu__panel--izquierda]="alineacion() === 'izquierda'"
          [id]="panelId"
        >
          <ng-content select="[og-menu-panel]" />
        </div>
      }
    </div>
  `,
  styles: `
    :host { display: inline-block; }
    .og-menu { position: relative; display: inline-block; }
    .og-menu__trigger { display: inline-flex; cursor: pointer; }
    .og-menu__trigger:focus-visible { outline: 2px solid var(--og-focus); outline-offset: 2px; border-radius: 999px; }
    .og-menu__panel {
      position: absolute;
      top: calc(100% + 8px);
      right: 0;
      z-index: 70;
      min-width: 200px;
      padding: 8px;
      border-radius: 18px;
      background: var(--og-glass-bg-strong);
      border: 1px solid var(--og-glass-border);
      backdrop-filter: blur(var(--og-glass-blur)) saturate(var(--og-glass-saturate));
      box-shadow: var(--og-shadow-ambient), var(--og-shadow-contact), var(--og-inset-top), var(--og-inset-bottom);
      animation: og-menu-in var(--og-t-move) var(--og-water-out) both;
    }
    .og-menu__panel--izquierda { right: auto; left: 0; }
    /*
     * Un solo asentamiento, sin oscilacion (rector §3.2.2). No lleva bloque
     * local de prefers-reduced-motion: la hoja global (obsidiana.scss) ya
     * fuerza "animation-duration: 150ms !important" sobre "*", y esta es una
     * entrada de una sola vez (no continua), asi que ese acortamiento global
     * le basta. Los componentes que si llevan bloque local (toggle, skeleton,
     * el anillo liquido) lo necesitan para APAGAR animaciones continuas, que
     * !important en la duracion no resuelve.
     */
    @keyframes og-menu-in {
      from { transform: translateY(-6px); opacity: 0; }
      to { transform: translateY(0); opacity: 1; }
    }
  `,
})
export class MenuComponent {
  readonly alineacion = input<'izquierda' | 'derecha'>('derecha');

  private static seq = 0;

  protected readonly abierto = signal(false);
  protected readonly panelId = `og-menu-${++MenuComponent.seq}`;

  private readonly trigger = viewChild.required<ElementRef<HTMLElement>>('trigger');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected alternar(): void {
    this.abierto.update((v) => !v);
  }

  /**
   * Un `<button>` real no deja que Espacio haga scroll de la pagina: eso es
   * lo que "da gratis". Nuestro disparador es un span con role="button", asi
   * que lo replicamos a mano — si no, Espacio scrollea la pagina mientras
   * abre el panel.
   */
  protected activarConTeclado(event: Event): void {
    event.preventDefault();
    this.alternar();
  }

  /** Cierra y devuelve el foco a quien lo abrio. */
  cerrar(devolverFoco = true): void {
    if (!this.abierto()) return;
    this.abierto.set(false);
    if (devolverFoco) this.trigger().nativeElement.focus();
  }

  @HostListener('document:keydown.escape')
  protected alEscape(): void {
    this.cerrar();
  }

  @HostListener('document:pointerdown', ['$event'])
  protected alPulsarFuera(event: PointerEvent): void {
    if (!this.abierto()) return;
    if (!this.host.nativeElement.contains(event.target as Node)) this.cerrar(false);
  }
}
