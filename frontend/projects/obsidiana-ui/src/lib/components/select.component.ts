import { DOCUMENT } from '@angular/common';
import {
  AfterRenderRef,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  EmbeddedViewRef,
  Injector,
  OnDestroy,
  TemplateRef,
  ViewContainerRef,
  afterEveryRender,
  booleanAttribute,
  computed,
  inject,
  input,
  model,
  signal,
  viewChild,
} from '@angular/core';

export interface OgOption {
  value: string;
  label: string;
}

/** Separacion entre el disparador y la lista, y tope de alto de la lista. */
const SEPARACION = 6;
const ALTO_MAXIMO = 280;
/** Ventana del buffer de escritura (APG recomienda ~500 ms). */
const VENTANA_BUFFER = 500;

/** Texto del disparador cuando el valor no corresponde a ninguna opcion. */
const SIN_ELECCION = 'Selecciona…';

let secuencia = 0;

/** Quita tildes y baja a minusculas: la busqueda por escritura no debe exigir acentos. */
function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

/**
 * og-select: combobox de SOLO SELECCION (APG) con desplegable propio.
 *
 * Antes era un `<select>` nativo. El desplegable de un select lo pinta el
 * sistema operativo —en Windows, una caja negra con resaltado azul— y no hay
 * CSS que lo alcance: en medio de una pantalla Obsidiana se veia como un
 * cuerpo extrano. Este componente lo reemplaza por un disparador + un listbox
 * propio.
 *
 * API PUBLICA CONGELADA: `label`, `options`, `value` (model, para que
 * `[(value)]` y `[value]`+`(valueChange)` sigan funcionando igual) y
 * `disabled`. `OgOption` se exporta desde aqui y la importa
 * `segmented.component.ts`.
 *
 * CONTRATO ARIA — implementado ENTERO, no declarado a medias. `role="combobox"`
 * + `aria-haspopup="listbox"` prometen un teclado concreto; D-049 ya tuvo que
 * retirar `role="menu"`, `aria-haspopup="menu"` y `role="tablist"` de otros
 * componentes por declararlo sin cumplirlo. Aqui SI se cumple, y cada fila
 * tiene su test en `select.component.spec.ts`:
 *
 *   ↓ / Alt+↓ / ↑ cerrado ...... abre resaltando la opcion seleccionada
 *   Enter / Espacio cerrado ..... abre (sin cambiar el valor)
 *   Home / End cerrado .......... abre resaltando la primera / la ultima
 *   ↓ / ↑ abierto ............... mueve el resaltado, circular (como og-segmented)
 *   Home / End abierto .......... primera / ultima
 *   letras ...................... salta a la primera coincidencia; el buffer
 *                                 acumula y se vacia tras 500 ms de inactividad
 *   Enter / Espacio abierto ..... selecciona la resaltada y cierra
 *   Alt+↑ abierto ............... idem (extra opcional de la APG)
 *   Escape ...................... cierra SIN cambiar el valor
 *   Tab ......................... cierra y deja seguir el flujo de foco
 *   clic fuera .................. cierra sin cambiar
 *
 * El foco NO se mueve nunca a la lista: se queda en el disparador y lo que
 * viaja es `aria-activedescendant` (eso es lo que distingue a este patron).
 * Por eso el panel cancela el `mousedown` — si dejara que el navegador moviera
 * el foco al hacer clic, el teclado dejaria de llegar al disparador.
 */
@Component({
  selector: 'og-select',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="og-field">
      @if (label()) {
        <span class="og-field__label" [id]="idEtiqueta">{{ label() }}</span>
      }
      <button
        #disparador
        type="button"
        class="og-field__control"
        [id]="idDisparador"
        role="combobox"
        aria-haspopup="listbox"
        [attr.aria-expanded]="abierta()"
        [attr.aria-controls]="abierta() ? idLista : null"
        [attr.aria-activedescendant]="idActivo()"
        [attr.aria-labelledby]="idsDelNombre()"
        [disabled]="disabled()"
        (click)="alternar()"
        (keydown)="alTeclado($event)"
      >
        <span
          class="og-field__valor"
          [id]="idValor"
          [class.og-field__valor--vacio]="indiceElegido() < 0"
          >{{ textoVisible() }}</span
        >
        <span class="og-field__chevron" aria-hidden="true">▾</span>
      </button>
    </div>

    <!--
      La lista NO se renderiza aqui: esta plantilla se instancia a mano y sus
      nodos se mueven al <body> (ver montarLista). Ver el comentario de
      posicionar() para el porque.
    -->
    <ng-template #plantillaLista>
      <ul
        class="og-select__lista"
        role="listbox"
        [id]="idLista"
        [attr.aria-labelledby]="label() ? idEtiqueta : null"
        (mousedown)="$event.preventDefault()"
      >
        @for (opcion of options(); track opcion.value; let i = $index) {
          <li
            class="og-select__opcion"
            role="option"
            [id]="idOpcion(i)"
            [attr.aria-selected]="opcion.value === value()"
            [class.og-select__opcion--resaltada]="i === resaltada()"
            [class.og-select__opcion--elegida]="opcion.value === value()"
            (click)="elegir(i)"
            (pointerenter)="resaltada.set(i)"
          >
            <span class="og-select__marca" aria-hidden="true">{{
              opcion.value === value() ? '✓' : ''
            }}</span>
            <span class="og-select__texto">{{ opcion.label }}</span>
          </li>
        }
      </ul>
    </ng-template>
  `,
  styles: `
    :host {
      display: block;
    }
    .og-field {
      display: grid;
      gap: 6px;
    }
    .og-field__label {
      font-size: 0.82rem;
      color: var(--og-ink-dim);
      letter-spacing: 0.02em;
    }
    .og-field__control {
      appearance: none;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      width: 100%;
      min-height: 44px; /* target tactil ≥ 44px (rector §1.4) */
      padding: 10px 16px;
      border-radius: 14px;
      border: 1px solid var(--og-glass-border);
      background: var(--og-glass-bg);
      backdrop-filter: blur(var(--og-glass-blur));
      box-shadow: var(--og-inset-top), var(--og-inset-bottom);
      color: var(--og-ink);
      font: inherit;
      text-align: left;
      cursor: pointer;
      transition:
        border-color var(--og-t-veil) var(--og-soft),
        background-color var(--og-t-veil) var(--og-soft);
    }
    .og-field__control:hover:not(:disabled) {
      background: var(--og-glass-bg-strong);
    }
    /*
     * Sin "outline: none". El disparador conserva el foco TODO el tiempo que
     * la lista esta abierta (patron aria-activedescendant), asi que apagarle
     * el anillo lo dejaria sin ninguna senal de foco justo cuando mas hace
     * falta. La version con <select> nativo si lo apagaba. El anillo lo pone
     * la hoja global (:focus-visible con var(--og-focus)); aqui solo se
     * refuerza el borde.
     */
    .og-field__control:focus-visible {
      border-color: var(--og-gold-text);
    }
    .og-field__control[aria-expanded='true'] {
      border-color: var(--og-gold-text);
      background: var(--og-glass-bg-strong);
    }
    .og-field__control:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }
    .og-field__valor {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .og-field__valor--vacio {
      color: var(--og-ink-faint);
    }
    .og-field__chevron {
      flex: none;
      color: var(--og-ink-dim);
      /* Responde a INTENCION (abrir), no a la presencia del cursor: un solo
         asentamiento, solo transform (§3.2.2, §3.2.3, §3.2.6). */
      transition: transform var(--og-t-move) var(--og-water-out);
    }
    .og-field__control[aria-expanded='true'] .og-field__chevron {
      transform: rotate(180deg);
    }

    /*
     * OJO: de ".og-select__lista" para abajo NADA puede colgar de :host. Estos
     * nodos viven en el <body>, fuera del componente, asi que un selector
     * compilado como "[_nghost-x] .og-select__lista" no casaria nunca. Como
     * clase suelta, la encapsulacion emulada los marca con _ngcontent y los
     * estilos siguen aplicando esten donde esten.
     */
    .og-select__lista {
      position: fixed;
      /*
       * Escala de la libreria: topbar/tabs 60, menu 70, modal/sheet 80,
       * toast 90, ⌘K 100. La lista tiene que tapar el panel del modal (80)
       * —ahi es donde la usan Folio y Atrio— pero no a los avisos ni a la
       * paleta de comandos, que son superficies de mayor rango.
       */
      z-index: 85;
      margin: 0;
      padding: 6px;
      list-style: none;
      overflow-y: auto;
      overscroll-behavior: contain;
      border-radius: 16px;
      /*
       * --og-surface-solid, no --og-glass-bg-strong: esta lista flota sobre
       * contenido vivo (filas de una tabla densa, otros campos del formulario)
       * y en oscuro el vidrio fuerte es un 10% de blanco — el texto de debajo
       * se leeria a traves. Es el mismo rol por el que la cabecera pegajosa de
       * og-table lo usa: superficies que deben TAPAR. El blur y el stack de
       * sombras mantienen la materia de vidrio.
       */
      background: var(--og-surface-solid);
      border: 1px solid var(--og-glass-border);
      backdrop-filter: blur(var(--og-glass-blur)) saturate(var(--og-glass-saturate));
      box-shadow:
        var(--og-shadow-ambient), var(--og-shadow-contact), var(--og-inset-top),
        var(--og-inset-bottom);
      /*
       * Un solo asentamiento, sin oscilacion (§3.2.2), solo transform y
       * opacity (§3.2.6). Sin bloque local de prefers-reduced-motion: la hoja
       * global ya fuerza 150ms sobre "*" y esta es una entrada de una sola
       * vez, no una animacion continua (mismo criterio que og-menu).
       */
      animation: og-select-in var(--og-t-move) var(--og-water-out) both;
    }
    @keyframes og-select-in {
      from {
        transform: translateY(-6px);
        opacity: 0;
      }
      to {
        transform: translateY(0);
        opacity: 1;
      }
    }
    .og-select__opcion {
      display: flex;
      align-items: center;
      gap: 10px;
      min-height: 44px; /* Sua eligio listbox propio tambien en movil: se usa con el dedo */
      padding: 8px 12px;
      border-radius: 12px;
      cursor: pointer;
      color: var(--og-ink);
      font-size: 0.94rem;
      /*
       * --og-t-react (170ms), no --og-t-veil (560ms): esto es realimentacion
       * inmediata a una pulsacion, no un velo. Con 560ms el resaltado no
       * alcanza a seguir la repeticion de teclas —a los 50ms la curva va por
       * el ~3%— y el usuario ve el rastro en vez de la fila donde esta.
       */
      transition: background-color var(--og-t-react) var(--og-soft);
    }
    /*
     * El lavado champagne se queda, pero NO puede ser lo unico: mientras la
     * lista esta abierta el foco real no se mueve de aqui, asi que esta fila
     * ES el indicador de foco del usuario y WCAG 1.4.11 le pide 3:1 contra su
     * propia superficie. El lavado al 12% da 1,21:1 en oscuro y 1,06:1 en
     * claro (medido con services/color.ts), y ningun ajuste del alfa lo salva:
     * el techo de un lavado al 12% esta por debajo de 1,15:1. El anillo si
     * llega — 9,97:1 en oscuro y 5,21:1 en claro. Lo vigila
     * roles-de-token.spec.ts, que tambien cazo el mismo defecto en la ⌘K.
     * outline-offset negativo: el anillo va por DENTRO, para no invadir la
     * fila vecina ni desbordar el padding del panel.
     */
    .og-select__opcion--resaltada {
      background: color-mix(in srgb, var(--og-gold) 12%, transparent);
      outline: 2px solid var(--og-focus);
      outline-offset: -2px;
    }
    .og-select__opcion--elegida {
      color: var(--og-gold-text);
    }
    .og-select__marca {
      flex: none;
      width: 1em;
      color: var(--og-gold-text);
    }
    .og-select__texto {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  `,
})
export class SelectComponent implements OnDestroy {
  readonly label = input('');
  readonly options = input<OgOption[]>([]);
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly value = model('');

  private readonly serie = ++secuencia;
  protected readonly idDisparador = `og-select-${this.serie}`;
  protected readonly idEtiqueta = `og-select-${this.serie}-etiqueta`;
  protected readonly idValor = `og-select-${this.serie}-valor`;
  protected readonly idLista = `og-select-${this.serie}-lista`;
  protected idOpcion = (i: number): string => `og-select-${this.serie}-op-${i}`;

  protected readonly abierta = signal(false);
  /** Indice resaltado (visual focus). -1 = ninguno. */
  protected readonly resaltada = signal(-1);

  protected readonly indiceElegido = computed(() =>
    this.options().findIndex((o) => o.value === this.value()),
  );

  /**
   * El `<select>` nativo pintaba la PRIMERA opcion cuando el valor no casaba
   * con ninguna: decia "Armenia" mientras el modelo seguia vacio. Aqui se
   * dice la verdad.
   */
  protected readonly textoVisible = computed(() => {
    const i = this.indiceElegido();
    return i >= 0 ? this.options()[i].label : SIN_ELECCION;
  });

  /** Nombre accesible del combobox: etiqueta + valor visible (ejemplo de la APG). */
  protected readonly idsDelNombre = computed(() =>
    this.label() ? `${this.idEtiqueta} ${this.idValor}` : this.idValor,
  );

  /**
   * aria-activedescendant no puede apuntar a un id que no exista. Si la lista
   * de opciones se encoge con el desplegable abierto (llegan datos nuevos), el
   * indice resaltado puede quedar fuera de rango: entonces no hay descendiente
   * activo que anunciar y el atributo se retira.
   */
  protected readonly idActivo = computed(() => {
    const i = this.resaltada();
    return this.abierta() && i >= 0 && i < this.options().length ? this.idOpcion(i) : null;
  });

  private readonly disparador = viewChild.required<ElementRef<HTMLButtonElement>>('disparador');
  private readonly plantillaLista = viewChild.required<TemplateRef<unknown>>('plantillaLista');
  private readonly vcr = inject(ViewContainerRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly doc = inject(DOCUMENT);
  private readonly injector = inject(Injector);

  private vista: EmbeddedViewRef<unknown> | null = null;
  private panel: HTMLElement | null = null;
  private vigilante: AfterRenderRef | null = null;
  private buffer = '';
  private ultimaTecla = 0;

  ngOnDestroy(): void {
    this.desmontarLista();
  }

  // ---------------------------------------------------------------- teclado

  protected alternar(): void {
    if (this.abierta()) this.cerrar();
    else this.abrir();
  }

  protected alTeclado(evento: KeyboardEvent): void {
    const total = this.options().length;

    if (!this.abierta()) {
      // Cerrado y sin opciones no hay nada que abrir.
      if (total === 0) return;
      switch (evento.key) {
        case 'ArrowDown': // con o sin Alt: la APG abre igual
        case 'ArrowUp':
        case 'Enter':
        case ' ':
          evento.preventDefault();
          this.abrir();
          return;
        case 'Home':
          evento.preventDefault();
          this.abrir(0);
          return;
        case 'End':
          evento.preventDefault();
          this.abrir(total - 1);
          return;
        default:
          if (esImprimible(evento)) {
            evento.preventDefault();
            this.abrir();
            this.buscarPorTexto(evento.key);
          }
          return;
      }
    }

    /*
     * Abierta. Salir y dejar de escuchar va PRIMERO, antes del guardia de
     * lista vacia: si las opciones se quedan en cero con el desplegable
     * abierto (una lista que se recarga), Escape y Tab tienen que seguir
     * cerrando. Con el guardia arriba dejaban de responder y la lista se
     * quedaba clavada sobre la pagina hasta el siguiente clic.
     */
    switch (evento.key) {
      case 'Escape':
        evento.preventDefault();
        this.cerrar();
        return;
      case 'Tab':
        // Sin preventDefault: Tab cierra pero el foco tiene que seguir su
        // camino. Por eso tampoco se le devuelve el foco al disparador.
        this.cerrar(false);
        return;
    }

    if (total === 0) return;

    switch (evento.key) {
      case 'ArrowDown':
        evento.preventDefault();
        this.mover(1);
        return;
      case 'ArrowUp':
        evento.preventDefault();
        // Alt+↑ confirma y cierra (extra opcional de la APG); ↑ solo se mueve.
        if (evento.altKey) this.confirmar();
        else this.mover(-1);
        return;
      case 'Home':
        evento.preventDefault();
        this.resaltar(0);
        return;
      case 'End':
        evento.preventDefault();
        this.resaltar(total - 1);
        return;
      case 'Enter':
        evento.preventDefault();
        this.confirmar();
        return;
      case ' ':
        evento.preventDefault();
        /*
         * El espacio CONTINUA una busqueda viva en vez de confirmar. Las
         * etiquetas reales de los cinco llevan espacios ("Turismo Valle del
         * Cocora", "Desarrollo web corporativo"), asi que cortar ahi no solo
         * partia la busqueda: ademas confirmaba lo que hubiera resaltado en
         * ese instante y escribia un valor que el usuario no eligio. El
         * <select> nativo que este componente reemplaza si lo plegaba dentro
         * de la sesion de escritura.
         */
        if (this.buscando()) this.buscarPorTexto(' ');
        else this.confirmar();
        return;
      default:
        if (esImprimible(evento)) {
          evento.preventDefault();
          this.buscarPorTexto(evento.key);
        }
    }
  }

  /** Hay una sesion de escritura en curso (buffer con contenido y sin caducar). */
  private buscando(): boolean {
    return this.buffer !== '' && Date.now() - this.ultimaTecla <= VENTANA_BUFFER;
  }

  /**
   * Buffer de escritura por marca de tiempo, no por temporizador: no deja
   * ningun setTimeout pendiente que limpiar al destruir el componente.
   */
  private buscarPorTexto(caracter: string): void {
    this.buffer = this.buscando() ? this.buffer + caracter : caracter;
    this.ultimaTecla = Date.now();

    const opciones = this.options();
    const total = opciones.length;
    /*
     * Se busca CIRCULARMENTE desde la siguiente a la resaltada, no desde el
     * principio de la lista. Barriendo siempre desde cero, de varias opciones
     * que empiezan igual solo se alcanzaba la primera: en la agenda de Atrio,
     * "m" caia en Martes y no habia forma de llegar a Miercoles escribiendo.
     */
    const desde = (this.resaltada() + 1) % total;
    const buscar = (objetivo: string): number => {
      for (let paso = 0; paso < total; paso++) {
        const i = (desde + paso) % total;
        if (normalizar(opciones[i].label).startsWith(objetivo)) return i;
      }
      return -1;
    };

    let i = buscar(normalizar(this.buffer));
    /*
     * Repetir la MISMA letra cicla entre las opciones que empiezan por ella
     * (regla propia de la APG). Sin esto, la segunda pulsacion componia un
     * buffer como "mm", que no casa con nada, y la tecla no hacia
     * absolutamente nada.
     */
    if (i < 0 && this.buffer.length > 1 && [...this.buffer].every((c) => c === this.buffer[0])) {
      this.buffer = this.buffer[0];
      i = buscar(normalizar(this.buffer));
    }
    if (i >= 0) this.resaltar(i);
  }

  /** Circular en los dos sentidos, igual que og-segmented. */
  private mover(delta: number): void {
    const total = this.options().length;
    const desde = this.resaltada();
    this.resaltar((desde + delta + total) % total);
  }

  private resaltar(i: number): void {
    this.resaltada.set(i);
    // Por atributo, no por "#id": los ids son generados y no hay que escapar
    // nada. jsdom no implementa scrollIntoView, de ahi la llamada opcional.
    this.panel
      ?.querySelector<HTMLElement>(`[id="${this.idOpcion(i)}"]`)
      ?.scrollIntoView?.({ block: 'nearest' });
  }

  private confirmar(): void {
    const opcion = this.options()[this.resaltada()];
    if (opcion) this.value.set(opcion.value);
    this.cerrar();
  }

  protected elegir(i: number): void {
    const opcion = this.options()[i];
    if (opcion) this.value.set(opcion.value);
    this.cerrar();
  }

  // ------------------------------------------------------- abrir  /  cerrar

  private abrir(indice?: number): void {
    if (this.abierta() || this.disabled()) return;
    // Una lista vacia no es un desplegable: no hay nada que elegir ni que
    // resaltar, y un listbox sin opciones no tiene contrato de teclado.
    if (this.options().length === 0) return;
    const elegida = this.indiceElegido();
    this.resaltada.set(indice ?? (elegida >= 0 ? elegida : 0));
    this.abierta.set(true);
    this.montarLista();
  }

  private cerrar(devolverFoco = true): void {
    if (!this.abierta()) return;
    this.abierta.set(false);
    this.resaltada.set(-1);
    this.desmontarLista();
    if (devolverFoco) this.disparador().nativeElement.focus();
  }

  // ------------------------------------------------------------ el portal

  /**
   * Los nodos de la lista se crean con la plantilla y se MUEVEN al <body>.
   * La vista sigue colgando del ViewContainerRef del componente, asi que las
   * expresiones de dentro se siguen refrescando con el resto de la vista;
   * lo unico que cambia es donde estan pintados.
   */
  private montarLista(): void {
    const vista = this.vcr.createEmbeddedView(this.plantillaLista());
    vista.detectChanges();
    this.vista = vista;
    this.panel = (vista.rootNodes as Node[]).find((n) => n.nodeType === 1) as HTMLElement | null;
    if (!this.panel) return;
    this.doc.body.appendChild(this.panel);
    this.posicionar();
    this.escuchar(true);
    this.vigilarAlAncla();
  }

  private desmontarLista(): void {
    this.escuchar(false);
    this.vigilante?.destroy();
    this.vigilante = null;
    this.panel?.remove();
    this.panel = null;
    if (this.vista) {
      this.vcr.clear();
      this.vista = null;
    }
  }

  /**
   * El ancla puede salir del documento SIN que este componente se destruya, y
   * entonces `ngOnDestroy` —la unica limpieza que habia— no corre.
   *
   * Pasa exactamente donde mas se usa: `og-modal` cierra con `@if (open())`
   * alrededor de un `<ng-content />`, y el contenido proyectado pertenece a la
   * vista que lo DECLARA, no al modal. Cerrar el `@if` saca los nodos del DOM
   * pero no destruye nada, asi que la lista se quedaba pegada al <body>
   * flotando sobre la pagina, con sus tres listeners vivos y el componente
   * convencido de seguir abierto (al reabrir el modal, el primer clic del
   * usuario CERRABA en vez de abrir). El camino es de raton puro: todos los
   * cierres programaticos de los cinco proyectos ocurren tras un `await`, asi
   * que basta con abrir el desplegable de al lado mientras viaja la peticion.
   *
   * Se vigila con `afterEveryRender` y solo mientras la lista esta abierta:
   * el desmontaje del `@if` ES un render, asi que el cierre llega en el mismo
   * ciclo, y fuera de ese rato no queda ningun coste colgando.
   */
  private vigilarAlAncla(): void {
    this.vigilante = afterEveryRender(
      () => {
        if (!this.disparador().nativeElement.isConnected) this.cerrar(false);
      },
      { injector: this.injector },
    );
  }

  /**
   * Por que un portal y no un `absolute` dentro del campo: og-select se usa
   * DENTRO de og-modal (Folio: cotizaciones y facturas; Atrio: catalogo). El
   * panel del modal tiene `overflow: auto`, asi que un desplegable absoluto se
   * recorta o le roba el scroll al modal. Y `position: fixed` a secas tampoco
   * salva: ese panel tambien tiene `backdrop-filter`, que lo convierte en
   * bloque contenedor de sus descendientes fijos — con lo cual vuelve a
   * quedar dentro de su recorte. La unica salida real es que la lista no sea
   * descendiente del panel. De ahi el <body>.
   *
   * Como el ancla queda fuera del flujo, la posicion se recalcula al abrir y
   * cada vez que algo se desplaza (en captura, para enterarse tambien del
   * scroll del propio panel del modal, que no burbujea) o cambia de tamano.
   */
  private posicionar(): void {
    const panel = this.panel;
    if (!panel) return;
    const caja = this.disparador().nativeElement.getBoundingClientRect();
    const alturaVentana = this.doc.defaultView?.innerHeight ?? 0;

    panel.style.position = 'fixed';
    panel.style.left = `${caja.left}px`;
    panel.style.width = `${caja.width}px`;

    // Se mide con el tope puesto para decidir el lado; despues se ajusta al
    // hueco real de ese lado.
    panel.style.maxHeight = `${ALTO_MAXIMO}px`;
    const alto = Math.min(panel.offsetHeight || ALTO_MAXIMO, ALTO_MAXIMO);
    const huecoAbajo = alturaVentana - caja.bottom - SEPARACION;
    const huecoArriba = caja.top - SEPARACION;
    const haciaArriba = alto > huecoAbajo && huecoArriba > huecoAbajo;

    panel.style.maxHeight = `${Math.min(ALTO_MAXIMO, Math.max(haciaArriba ? huecoArriba : huecoAbajo, 0))}px`;
    if (haciaArriba) {
      // Se ancla por abajo: asi no hace falta saber el alto final de la lista.
      panel.style.top = 'auto';
      panel.style.bottom = `${alturaVentana - caja.top + SEPARACION}px`;
    } else {
      panel.style.bottom = 'auto';
      panel.style.top = `${caja.bottom + SEPARACION}px`;
    }
  }

  private readonly alMoverseElMundo = (): void => this.posicionar();

  private readonly alPulsarFuera = (evento: Event): void => {
    const destino = evento.target as Node | null;
    if (!destino) return;
    // El host cubre el disparador (su clic ya alterna); el panel esta fuera
    // del host, asi que hay que preguntarle a el aparte.
    if (this.host.nativeElement.contains(destino) || this.panel?.contains(destino)) return;
    this.cerrar(false);
  };

  private escuchar(activar: boolean): void {
    const ventana = this.doc.defaultView;
    if (!ventana) return;
    if (activar) {
      ventana.addEventListener('scroll', this.alMoverseElMundo, true);
      ventana.addEventListener('resize', this.alMoverseElMundo);
      this.doc.addEventListener('pointerdown', this.alPulsarFuera, true);
    } else {
      ventana.removeEventListener('scroll', this.alMoverseElMundo, true);
      ventana.removeEventListener('resize', this.alMoverseElMundo);
      this.doc.removeEventListener('pointerdown', this.alPulsarFuera, true);
    }
  }
}

/** Una tecla de texto, no un atajo ni una tecla de control. */
function esImprimible(evento: KeyboardEvent): boolean {
  return (
    evento.key.length === 1 &&
    evento.key !== ' ' &&
    !evento.ctrlKey &&
    !evento.metaKey &&
    !evento.altKey
  );
}
