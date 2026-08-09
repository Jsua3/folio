import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  effect,
  inject,
  input,
  model,
  viewChild,
} from '@angular/core';
import { MotionService } from '../services/motion.service';
import { OgOption } from './select.component';

/**
 * og-segmented: el indicador líquido fluye entre opciones — translate con
 * estiramiento máx 1.15 en ruta y UN asentamiento (§3.2.1, indicador líquido).
 */
@Component({
  selector: 'og-segmented',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <!--
      role="radiogroup" + role="radio", implementado de verdad, no a medias.

      Antes declaraba role="tablist"/"tab" sin ningun tabpanel — el mismo
      defecto que D-049 ya quito de og-tabs-bottom y og-menu: ese patron ARIA
      promete navegacion por flechas, Home/End, roving tabindex y un panel
      controlado por aria-controls, y nada de eso existia. Es la tercera vez
      que aparece en esta libreria.

      Aqui la eleccion es la otra mitad de la misma regla: og-segmented SI es
      "elige una de N" (selector de tema, de vista, de filtro de estado) — no
      navega rutas como og-tabs-bottom, asi que el rol correcto es
      radiogroup/radio, y a diferencia de los casos anteriores, el contrato
      completo SI esta implementado abajo: flechas izquierda/derecha y
      arriba/abajo mueven la seleccion (con ajuste circular), Home/End van al
      primer/ultimo, y tabindex rotativo (roving) hace que el grupo sea una
      sola parada de tabulacion. Declarar el rol a medias otra vez —sin este
      teclado— seria repetir exactamente el defecto de D-049.
    -->
    <div class="og-seg" role="radiogroup" aria-orientation="horizontal" [attr.aria-label]="ariaLabel() || null" #track>
      <span class="og-seg__indicator" #indicator aria-hidden="true"></span>
      @for (option of options(); track option.value; let i = $index) {
        <button
          type="button"
          role="radio"
          class="og-seg__option"
          [attr.aria-checked]="option.value === value()"
          [class.og-seg__option--active]="option.value === value()"
          [attr.tabindex]="esTabbable(i) ? 0 : -1"
          (click)="value.set(option.value)"
          (keydown)="onKeydown($event, i)"
        >
          {{ option.label }}
        </button>
      }
    </div>
  `,
  styles: `
    :host { display: inline-block; }
    .og-seg {
      position: relative;
      display: inline-flex;
      gap: 4px;
      padding: 4px;
      border-radius: 999px;
      background: var(--og-glass-bg);
      border: 1px solid var(--og-glass-border);
      backdrop-filter: blur(var(--og-glass-blur));
      box-shadow: var(--og-inset-top), var(--og-inset-bottom);
    }
    .og-seg__indicator {
      position: absolute;
      top: 4px;
      bottom: 4px;
      left: 0;
      width: 40px;
      border-radius: 999px;
      background: linear-gradient(180deg, var(--og-gold), var(--og-gold-deep));
      transform-origin: center;
      will-change: transform;
      opacity: 0;
    }
    .og-seg__option {
      all: unset;
      position: relative;
      cursor: pointer;
      padding: 8px 18px;
      border-radius: 999px;
      font-size: 0.88rem;
      color: var(--og-ink-dim);
      transition: color var(--og-t-veil) var(--og-soft);
    }
    .og-seg__option:focus-visible { outline: 2px solid var(--og-focus); outline-offset: 2px; }
    /*
     * Solo color, nunca una propiedad que afecte al layout (font-weight,
     * padding, letter-spacing...). flow() mide en el mismo effect() que
     * puede correr antes de que Angular aplique esta clase al DOM (la causa
     * raiz del bug del indicador desfasado) — cualquier estilo activo/inactivo
     * que cambie el ancho del boton hereda esa misma condicion de carrera,
     * aunque ya se mida el boton correcto por posicion. Un font-weight: 600
     * aqui ensanchaba el boton activo (y por lo tanto corria a los de
     * despues) y el indicador quedaba medido con el ancho de ANTES del
     * cambio de peso. El contraste no depende de el: --og-gold-ink sobre la
     * pildora champagne contra --og-ink-dim sobre vidrio ya es enorme.
     */
    .og-seg__option--active { color: var(--og-gold-ink); }
  `,
})
export class SegmentedComponent implements AfterViewInit {
  readonly options = input<OgOption[]>([]);
  readonly value = model('');
  /** Nombre accesible del radiogroup; opcional (no todo uso necesita uno propio). */
  readonly ariaLabel = input('');

  private readonly track = viewChild.required<ElementRef<HTMLElement>>('track');
  private readonly indicator = viewChild.required<ElementRef<HTMLElement>>('indicator');
  private readonly motion = inject(MotionService);
  private readonly injector = inject(Injector);
  private ready = false;
  private opcionesPrevias: OgOption[] | undefined;

  constructor() {
    effect(() => {
      const opciones = this.options(); // reaccionar a la lista...
      this.value(); // ...y a la selección
      if (!this.ready) return;

      // Para un cambio de VALOR los botones ya existen: flow() puede medir
      // de inmediato (ver su comentario). Para un cambio de OPCIONES, @for
      // crea/destruye botones — el mismo condicionamiento de temporización
      // del bug original, pero esta vez sobre nodos en vez de una clase: el
      // botón del índice nuevo puede no existir todavía cuando el effect
      // corre (confirmado con test: sin esto, mide el botón viejo que
      // sobrevive en esa posición, o no encuentra ninguno). afterNextRender
      // espera al render real de Angular — no es una espera arbitraria — así
      // que aquí sí hace falta medir después de que el DOM se ponga al día.
      if (opciones !== this.opcionesPrevias) {
        this.opcionesPrevias = opciones;
        afterNextRender(() => this.flow(true), { injector: this.injector });
      } else {
        this.flow(true);
      }
    });
  }

  ngAfterViewInit(): void {
    this.ready = true;
    // Fija la base de comparación del effect: sin esto, opcionesPrevias
    // sigue siendo undefined y el primer cambio de VALOR tras el montaje se
    // trataría como cambio de OPCIONES (diferir de más, no de menos, pero
    // sin necesidad: los botones del montaje inicial ya existen).
    this.opcionesPrevias = this.options();
    this.flow(false);
  }

  /**
   * Contrato de roving tabindex del radiogroup: solo la opcion marcada es
   * parada de Tab. Si ninguna opcion coincide con `value()` (valor fuera de
   * la lista), la primera queda como parada — un radiogroup nunca se queda
   * sin ninguna parada, igual que un grupo nativo de <input type="radio">.
   */
  protected esTabbable(i: number): boolean {
    const opciones = this.options();
    if (opciones[i]?.value === this.value()) return true;
    const hayMarcada = opciones.some((o) => o.value === this.value());
    return !hayMarcada && i === 0;
  }

  /**
   * Flechas mueven Y seleccionan (seleccion sigue al foco, patron estandar
   * de radiogroup — no hace falta Space): izquierda/arriba retrocede,
   * derecha/abajo avanza, con ajuste circular; Home/End van al primer/ultimo.
   */
  protected onKeydown(event: KeyboardEvent, i: number): void {
    const opciones = this.options();
    if (opciones.length === 0) return;
    let destino: number;
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        destino = (i + 1) % opciones.length;
        break;
      case 'ArrowLeft':
      case 'ArrowUp':
        destino = (i - 1 + opciones.length) % opciones.length;
        break;
      case 'Home':
        destino = 0;
        break;
      case 'End':
        destino = opciones.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    this.value.set(opciones[destino].value);
    this.enfocarBoton(destino);
  }

  /** Los botones no cambian con un cambio de valor: se pueden tomar por posicion de inmediato (ver flow()). */
  private enfocarBoton(i: number): void {
    const botones = this.track().nativeElement.querySelectorAll<HTMLElement>('.og-seg__option');
    botones[i]?.focus();
  }

  /**
   * Mueve el indicador: estira ≤ 1.15 en ruta, un solo asentamiento al llegar.
   *
   * No localiza el boton activo por clase (`.og-seg__option--active`): el
   * effect() del constructor corre antes de que Angular aplique el binding
   * de clase del valor nuevo, asi que esa consulta media siempre la opcion
   * PREVIA (bug confirmado: un clic en "Cauce" seguia midiendo "Champagne").
   * La geometria de los botones no depende de la clase — ya existen y ya
   * estan colocados — asi que el indice se deriva de los signals (fuente de
   * verdad siempre al dia) y el boton se toma por POSICION en la lista.
   */
  private flow(animate: boolean): void {
    const trackEl = this.track().nativeElement;
    const botones = trackEl.querySelectorAll<HTMLElement>('.og-seg__option');
    const i = this.options().findIndex((o) => o.value === this.value());
    const active = i >= 0 ? botones[i] : undefined;
    const ind = this.indicator().nativeElement;
    if (!active) {
      ind.style.opacity = '0';
      return;
    }
    const x = active.offsetLeft;
    const w = active.offsetWidth;
    ind.style.opacity = '1';
    ind.style.width = `${w}px`; // medida discreta, no animada (§3.2.6)

    if (!animate || this.motion.reducedMotion()) {
      ind.style.transition = animate ? 'transform 150ms linear' : 'none';
      ind.style.transform = `translateX(${x}px)`;
      return;
    }
    // fase 1: viaje con estiramiento (react) — fase 2: asentamiento water-out
    ind.style.transition = `transform ${this.motion.tReact}ms ${this.motion.soft}`;
    ind.style.transform = `translateX(${x}px) scale(1.15, 0.87)`;
    setTimeout(() => {
      ind.style.transition = `transform ${this.motion.tSettle}ms ${this.motion.waterOut}`;
      ind.style.transform = `translateX(${x}px) scale(1, 1)`;
    }, this.motion.tReact);
  }
}
