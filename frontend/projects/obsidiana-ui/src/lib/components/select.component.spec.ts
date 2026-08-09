import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ModalComponent } from './modal.component';
import { OgOption, SelectComponent } from './select.component';

/**
 * og-select dejo de ser un <select> nativo: su desplegable lo pintaba el
 * sistema operativo (caja negra con el resaltado azul de Windows) y ningun
 * CSS lo alcanza. Aqui se verifica el combobox de SOLO SELECCION de la APG
 * implementado a mano — y, sobre todo, que el contrato de teclado que el
 * componente DECLARA (role="combobox", aria-haspopup="listbox") esta
 * implementado entero. Declararlo a medias es justo el defecto que D-049 ya
 * corrigio tres veces en esta libreria (og-menu, og-tabs-bottom,
 * og-segmented): por eso cada fila de la tabla de teclado tiene su test.
 *
 * LO QUE ESTOS TESTS NO PUEDEN CUBRIR: jsdom no hace layout. Todo lo que
 * dependa de pixeles reales (que la lista no se recorte de verdad dentro del
 * panel de og-modal, que quepa o no debajo del disparador con su altura real)
 * queda fuera. Lo que si se prueba es (a) lo estructural — la lista NO es
 * descendiente del contenedor con overflow, asi que no hay nada que la
 * recorte — y (b) la ARITMETICA del anclaje, alimentando cajas medidas a
 * mano en vez de comparar los ceros que jsdom devuelve.
 */

const MUNICIPIOS: OgOption[] = [
  { value: 'armenia', label: 'Armenia' },
  { value: 'calarca', label: 'Calarcá' },
  { value: 'circasia', label: 'Circasia' },
  { value: 'cordoba', label: 'Córdoba' },
  { value: 'filandia', label: 'Filandia' },
  { value: 'quimbaya', label: 'Quimbaya' },
  { value: 'salento', label: 'Salento' },
];

type Fixture = ReturnType<typeof TestBed.createComponent<SelectComponent>>;

function montar(valor = 'salento', opciones: OgOption[] = MUNICIPIOS): Fixture {
  const fixture = TestBed.createComponent(SelectComponent);
  fixture.componentRef.setInput('label', 'Ciudad');
  fixture.componentRef.setInput('options', opciones);
  fixture.componentInstance.value.set(valor);
  fixture.detectChanges();
  return fixture;
}

const disparadorDe = (fixture: Fixture) =>
  fixture.nativeElement.querySelector('[role="combobox"]') as HTMLElement;

/** La lista vive fuera del componente (portada al body): se busca en el documento. */
const lista = () => document.querySelector('[role="listbox"]') as HTMLElement | null;
const opciones = () => Array.from(document.querySelectorAll('[role="option"]')) as HTMLElement[];

function teclear(fixture: Fixture, key: string, extra: KeyboardEventInit = {}): KeyboardEvent {
  const evento = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...extra });
  disparadorDe(fixture).dispatchEvent(evento);
  fixture.detectChanges();
  return evento;
}

function abrirConRaton(fixture: Fixture): void {
  disparadorDe(fixture).click();
  fixture.detectChanges();
}

/**
 * jsdom no mueve el foco por su cuenta: no enfoca al hacer clic ni desenfoca
 * al pulsar sobre un nodo no enfocable. Si un test se limita a enfocar el
 * disparador y a comprobar despues que sigue enfocado, no verifica NADA — pasa
 * igual aunque el componente no devuelva el foco (comprobado: quitando el
 * `focus()` de cerrar(), esos tests seguian verdes). Este helper simula la
 * perdida de foco que en el navegador provoca pulsar dentro del panel, para
 * que la devolucion del foco sea de verdad lo que el test mide.
 */
function perderElFoco(fixture: Fixture): void {
  disparadorDe(fixture).focus();
  disparadorDe(fixture).blur();
  expect(document.activeElement).not.toBe(disparadorDe(fixture));
}

/**
 * Indice de la opcion resaltada, cruzando las DOS senales que tienen que
 * moverse juntas: `aria-activedescendant` (lo que oye el lector) y la clase
 * visual (lo que ve todo el mundo).
 *
 * Derivarlo solo del atributo dejaba el resaltado VISUAL sin un unico test:
 * borrando el `[class.og-select__opcion--resaltada]` la suite seguia entera en
 * verde y la lista se quedaba sin ninguna senal en pantalla. Esta libreria ya
 * mando dos bindings visuales rotos a los cinco proyectos —el relleno de
 * og-slider, que nunca se pinto, y el indicador de og-segmented, que iba una
 * seleccion por detras—, asi que el arnes cruza las dos o no verifica nada.
 */
function resaltada(fixture: Fixture): number {
  const id = disparadorDe(fixture).getAttribute('aria-activedescendant');
  const porAtributo = opciones().findIndex((o) => o.id === id);
  const marcadas = opciones().filter((o) => o.classList.contains('og-select__opcion--resaltada'));
  expect(
    marcadas.length,
    'el resaltado visual y aria-activedescendant no coinciden en cuantas opciones marcan',
  ).toBe(porAtributo >= 0 ? 1 : 0);
  if (porAtributo >= 0) {
    expect(
      opciones().indexOf(marcadas[0]),
      'la clase visual resalta una opcion distinta de la que anuncia aria-activedescendant',
    ).toBe(porAtributo);
  }
  return porAtributo;
}

/**
 * Cada caso limpia lo suyo: este componente porta nodos al <body> y registra
 * listeners de documento/ventana. Ya hubo en esta libreria un test que pasaba
 * por el residuo de otro, asi que el afterEach ademas AFIRMA que no queda
 * nada — si un cierre se olvida de desmontar, falla el test que lo dejo.
 */
function limpiar(fixture: Fixture | undefined): void {
  fixture?.destroy();
  const residuo = Array.from(document.querySelectorAll('[role="listbox"]'));
  residuo.forEach((n) => n.remove());
  expect(residuo.length, 'la lista portada sobrevivio al destroy() del componente').toBe(0);
}

describe('og-select — contrato publico congelado, sin <select> nativo', () => {
  let fixture: Fixture;

  beforeEach(() => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ imports: [SelectComponent] });
  });

  afterEach(() => limpiar(fixture));

  it('no queda ningun <select> nativo en el DOM: el desplegable es propio', () => {
    fixture = montar();
    abrirConRaton(fixture);
    expect(document.querySelector('select')).toBeNull();
    expect(document.querySelector('option')).toBeNull();
  });

  it('el disparador muestra la etiqueta de la opcion seleccionada', () => {
    fixture = montar('calarca');
    expect(disparadorDe(fixture).textContent).toContain('Calarcá');
  });

  it('un cambio de value desde fuera se refleja en el texto visible', () => {
    fixture = montar('salento');
    fixture.componentInstance.value.set('filandia');
    fixture.detectChanges();
    expect(disparadorDe(fixture).textContent).toContain('Filandia');
  });

  it('elegir una opcion con el raton escribe en el model value (asi funciona [(value)])', () => {
    fixture = montar('salento');
    // El model signal ES el OutputRef de (valueChange): suscribirse a el es
    // exactamente lo que hace [(value)] en los cinco proyectos.
    const emitidos: string[] = [];
    fixture.componentInstance.value.subscribe((v: string) => emitidos.push(v));

    abrirConRaton(fixture);
    opciones()[1].click();
    fixture.detectChanges();

    expect(fixture.componentInstance.value()).toBe('calarca');
    expect(emitidos).toEqual(['calarca']);
    expect(lista(), 'elegir cierra la lista').toBeNull();
  });

  it('disabled deshabilita el disparador y no abre', () => {
    fixture = montar();
    fixture.componentRef.setInput('disabled', true);
    fixture.detectChanges();
    expect((disparadorDe(fixture) as HTMLButtonElement).disabled).toBe(true);
    abrirConRaton(fixture);
    expect(lista()).toBeNull();
  });

  it('sin opciones no abre una lista vacia (no hay nada que elegir)', () => {
    fixture = montar('', []);
    abrirConRaton(fixture);
    expect(lista()).toBeNull();
    teclear(fixture, 'ArrowDown');
    expect(lista()).toBeNull();
  });

  it('si el valor no corresponde a ninguna opcion, el disparador no miente: muestra el marcador de vacio', () => {
    // El <select> nativo pintaba la PRIMERA opcion aunque el model siguiera
    // vacio: decia "Armenia" mientras enviaba "". Aqui se ve que no hay eleccion.
    fixture = montar('');
    // Se afirma sobre el literal y sobre el nodo del valor, no sobre el texto
    // del boton entero: `textContent.trim().length > 0` era tautologico —el
    // chevron ▾ vive dentro del disparador, asi que la longitud es SIEMPRE > 0
    // y el test pasaba igual con el disparador mudo.
    const valor = disparadorDe(fixture).querySelector('.og-field__valor') as HTMLElement;
    expect(valor.textContent?.trim()).toBe('Selecciona…');
    expect(disparadorDe(fixture).textContent).not.toContain('Armenia');
  });

  it('la opcion elegida se distingue de las demas: marca ✓ y aria-selected, y solo ella', () => {
    fixture = montar('circasia');
    abrirConRaton(fixture);
    const marcadas = opciones().filter((o) => o.getAttribute('aria-selected') === 'true');
    expect(marcadas.length).toBe(1);
    expect(marcadas[0].textContent).toContain('Circasia');
    expect(
      marcadas[0].textContent,
      'la marca ✓ es la senal visual de "esta es la elegida"',
    ).toContain('✓');
    expect(
      opciones().filter((o) => o.textContent?.includes('✓')).length,
      'solo la elegida lleva marca',
    ).toBe(1);
  });
});

describe('og-select — ARIA de combobox de solo seleccion', () => {
  let fixture: Fixture;

  beforeEach(() => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ imports: [SelectComponent] });
  });

  afterEach(() => limpiar(fixture));

  it('cerrado: role="combobox", aria-haspopup="listbox", aria-expanded="false" y sin referencias colgando', () => {
    fixture = montar();
    const d = disparadorDe(fixture);
    expect(d.getAttribute('role')).toBe('combobox');
    expect(d.getAttribute('aria-haspopup')).toBe('listbox');
    expect(d.getAttribute('aria-expanded')).toBe('false');
    expect(d.getAttribute('aria-controls'), 'sin lista no hay id que controlar').toBeNull();
    expect(d.getAttribute('aria-activedescendant')).toBeNull();
  });

  it('abierto: aria-controls apunta al id del listbox que existe de verdad en el documento', () => {
    fixture = montar();
    abrirConRaton(fixture);
    const d = disparadorDe(fixture);
    expect(d.getAttribute('aria-expanded')).toBe('true');
    const id = d.getAttribute('aria-controls');
    expect(id).not.toBeNull();
    expect(document.getElementById(id!)).toBe(lista());
  });

  it('cada opcion es role="option" con id unico y aria-selected reflejando la seleccion', () => {
    fixture = montar('circasia');
    abrirConRaton(fixture);
    const items = opciones();
    expect(items.length).toBe(MUNICIPIOS.length);
    expect(new Set(items.map((o) => o.id)).size).toBe(items.length);
    expect(items.map((o) => o.getAttribute('aria-selected'))).toEqual([
      'false',
      'false',
      'true',
      'false',
      'false',
      'false',
      'false',
    ]);
  });

  it('aria-activedescendant apunta a la opcion resaltada y la sigue', () => {
    fixture = montar('armenia');
    abrirConRaton(fixture);
    expect(disparadorDe(fixture).getAttribute('aria-activedescendant')).toBe(opciones()[0].id);
    teclear(fixture, 'ArrowDown');
    expect(disparadorDe(fixture).getAttribute('aria-activedescendant')).toBe(opciones()[1].id);
  });

  it('una sola parada de tabulacion: el disparador; las opciones no son tabbables', () => {
    fixture = montar();
    abrirConRaton(fixture);
    const paradas = Array.from(
      document.querySelectorAll(
        'a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])',
      ),
    );
    expect(paradas).toEqual([disparadorDe(fixture)]);
  });

  it('el nombre accesible sale de la etiqueta y del valor visible (patron de la APG)', () => {
    fixture = montar('quimbaya');
    const ids = (disparadorDe(fixture).getAttribute('aria-labelledby') ?? '').split(/\s+/);
    const textos = ids.map((id) => document.getElementById(id)?.textContent?.trim());
    expect(textos).toContain('Ciudad');
    expect(textos).toContain('Quimbaya');
  });

  it('dos og-select en la misma pagina no comparten ids', () => {
    fixture = montar();
    const otra = TestBed.createComponent(SelectComponent);
    otra.componentRef.setInput('options', MUNICIPIOS);
    otra.detectChanges();
    expect(disparadorDe(fixture).id).not.toBe(disparadorDe(otra).id);
    expect(disparadorDe(fixture).getAttribute('aria-labelledby')).not.toBe(
      disparadorDe(otra).getAttribute('aria-labelledby'),
    );
    otra.destroy();
  });
});

describe('og-select — teclado completo (cada fila de la tabla del contrato)', () => {
  let fixture: Fixture;

  beforeEach(() => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ imports: [SelectComponent] });
  });

  afterEach(() => {
    vi.useRealTimers();
    limpiar(fixture);
  });

  it('cerrado, ArrowDown abre resaltando la opcion SELECCIONADA (no la primera)', () => {
    fixture = montar('filandia');
    teclear(fixture, 'ArrowDown');
    expect(lista()).not.toBeNull();
    expect(resaltada(fixture)).toBe(4);
  });

  it('cerrado, Alt+ArrowDown abre igual', () => {
    fixture = montar('filandia');
    teclear(fixture, 'ArrowDown', { altKey: true });
    expect(lista()).not.toBeNull();
    expect(resaltada(fixture)).toBe(4);
  });

  it('cerrado, ArrowUp abre resaltando la seleccionada', () => {
    fixture = montar('filandia');
    teclear(fixture, 'ArrowUp');
    expect(lista()).not.toBeNull();
    expect(resaltada(fixture)).toBe(4);
  });

  it('cerrado, Enter y Espacio abren sin cambiar el valor', () => {
    fixture = montar('salento');
    teclear(fixture, 'Enter');
    expect(lista()).not.toBeNull();
    expect(fixture.componentInstance.value()).toBe('salento');
    teclear(fixture, 'Escape');

    teclear(fixture, ' ');
    expect(lista()).not.toBeNull();
    expect(fixture.componentInstance.value()).toBe('salento');
  });

  it('cerrado, Enter y Espacio previenen el default (un boton no debe scrollear la pagina)', () => {
    fixture = montar();
    expect(teclear(fixture, 'Enter').defaultPrevented).toBe(true);
    teclear(fixture, 'Escape');
    expect(teclear(fixture, ' ').defaultPrevented).toBe(true);
  });

  it('abierto, ArrowDown y ArrowUp mueven el resaltado sin tocar el valor', () => {
    fixture = montar('armenia');
    teclear(fixture, 'ArrowDown');
    teclear(fixture, 'ArrowDown');
    expect(resaltada(fixture)).toBe(1);
    teclear(fixture, 'ArrowUp');
    expect(resaltada(fixture)).toBe(0);
    expect(fixture.componentInstance.value()).toBe('armenia');
  });

  it('abierto, el resaltado es circular en los dos sentidos (igual que og-segmented)', () => {
    fixture = montar('salento'); // ultima
    teclear(fixture, 'ArrowDown'); // abre resaltando la ultima
    expect(resaltada(fixture)).toBe(6);
    teclear(fixture, 'ArrowDown');
    expect(resaltada(fixture)).toBe(0);
    teclear(fixture, 'ArrowUp');
    expect(resaltada(fixture)).toBe(6);
  });

  it('abierto, Home va a la primera y End a la ultima', () => {
    fixture = montar('cordoba');
    teclear(fixture, 'ArrowDown');
    teclear(fixture, 'Home');
    expect(resaltada(fixture)).toBe(0);
    teclear(fixture, 'End');
    expect(resaltada(fixture)).toBe(MUNICIPIOS.length - 1);
  });

  it('cerrado, Home y End abren resaltando la primera y la ultima', () => {
    fixture = montar('cordoba');
    teclear(fixture, 'Home');
    expect(lista()).not.toBeNull();
    expect(resaltada(fixture)).toBe(0);
    teclear(fixture, 'Escape');
    teclear(fixture, 'End');
    expect(resaltada(fixture)).toBe(MUNICIPIOS.length - 1);
  });

  it('escribir una letra salta a la primera opcion que empieza por ella', () => {
    fixture = montar('armenia');
    teclear(fixture, 'ArrowDown');
    teclear(fixture, 'c');
    expect(resaltada(fixture)).toBe(1); // Calarcá
  });

  it('el buffer ACUMULA: "c" lleva a Calarcá y "ci" a Circasia', () => {
    fixture = montar('armenia');
    teclear(fixture, 'ArrowDown');
    teclear(fixture, 'c');
    expect(resaltada(fixture)).toBe(1);
    teclear(fixture, 'i');
    expect(resaltada(fixture)).toBe(2); // Circasia, no "la primera con i"
  });

  it('la busqueda ignora las tildes: "co" llega a Córdoba', () => {
    fixture = montar('armenia');
    teclear(fixture, 'ArrowDown');
    teclear(fixture, 'c');
    teclear(fixture, 'o');
    expect(resaltada(fixture)).toBe(3);
  });

  it('el buffer se vacia tras ~500 ms de inactividad', () => {
    vi.useFakeTimers();
    fixture = montar('armenia');
    teclear(fixture, 'ArrowDown');
    teclear(fixture, 'c');
    expect(resaltada(fixture)).toBe(1);

    vi.advanceTimersByTime(600);

    // Con el buffer vivo, "cq" no casaria con nada y el resaltado se quedaria
    // en Calarcá; con el buffer vacio, "q" salta a Quimbaya.
    teclear(fixture, 'q');
    expect(resaltada(fixture)).toBe(5);
  });

  it('cerrado, escribir una letra abre la lista y salta a la coincidencia', () => {
    fixture = montar('armenia');
    teclear(fixture, 'f');
    expect(lista()).not.toBeNull();
    expect(resaltada(fixture)).toBe(4); // Filandia
  });

  it('Enter selecciona la resaltada, cierra y devuelve el foco al disparador', () => {
    fixture = montar('armenia');
    teclear(fixture, 'ArrowDown');
    teclear(fixture, 'ArrowDown'); // Calarcá
    perderElFoco(fixture);
    teclear(fixture, 'Enter');
    expect(fixture.componentInstance.value()).toBe('calarca');
    expect(lista()).toBeNull();
    expect(document.activeElement).toBe(disparadorDe(fixture));
  });

  it('Espacio selecciona la resaltada y cierra', () => {
    fixture = montar('armenia');
    teclear(fixture, 'ArrowDown');
    teclear(fixture, 'End');
    teclear(fixture, ' ');
    expect(fixture.componentInstance.value()).toBe('salento');
    expect(lista()).toBeNull();
  });

  it('Escape cierra SIN cambiar el valor, aunque el resaltado se haya movido', () => {
    fixture = montar('armenia');
    teclear(fixture, 'ArrowDown');
    teclear(fixture, 'End'); // resaltado en Salento
    perderElFoco(fixture);
    teclear(fixture, 'Escape');
    expect(lista()).toBeNull();
    expect(fixture.componentInstance.value()).toBe('armenia');
    expect(document.activeElement).toBe(disparadorDe(fixture));
  });

  it('Tab cierra, no cambia el valor y NO previene el default (el foco sigue su flujo)', () => {
    fixture = montar('armenia');
    teclear(fixture, 'ArrowDown');
    teclear(fixture, 'End');
    const evento = teclear(fixture, 'Tab');
    expect(lista()).toBeNull();
    expect(fixture.componentInstance.value()).toBe('armenia');
    expect(evento.defaultPrevented).toBe(false);
  });

  it('una tecla ajena no previene su default ni mueve nada', () => {
    fixture = montar('armenia');
    teclear(fixture, 'ArrowDown');
    const evento = teclear(fixture, 'F5');
    expect(evento.defaultPrevented).toBe(false);
    expect(resaltada(fixture)).toBe(0);
  });

  it('abierta, las teclas que consume previenen su default (o la pagina se desplaza debajo)', () => {
    // Sin esto, ArrowDown/Home/End hacen scroll de la pagina mientras el
    // usuario recorre la lista, y Escape puede llegar a cerrar el og-modal
    // que la contiene. Cada rama lo hacia ya; nada lo verificaba.
    fixture = montar('armenia');
    for (const key of ['ArrowDown', 'ArrowUp', 'Home', 'End']) {
      if (!lista()) teclear(fixture, 'ArrowDown');
      expect(teclear(fixture, key).defaultPrevented, `${key} debe prevenir su default`).toBe(true);
    }
    if (!lista()) teclear(fixture, 'ArrowDown');
    expect(teclear(fixture, 'Escape').defaultPrevented, 'Escape debe prevenir su default').toBe(
      true,
    );
    teclear(fixture, 'ArrowDown');
    expect(teclear(fixture, ' ').defaultPrevented, 'Espacio debe prevenir su default').toBe(true);
  });

  it('el buffer NO se vacia entre teclas rapidas: a los 300 ms sigue acumulando', () => {
    // El test hermano solo acota VENTANA_BUFFER por arriba (a los 600 ms ya se
    // vacio). Sin esta cota inferior, bajar la ventana a 5 ms —o borrarla—
    // dejaba la suite en verde con la busqueda por escritura rota.
    vi.useFakeTimers();
    fixture = montar('armenia');
    teclear(fixture, 'ArrowDown');
    teclear(fixture, 'c');
    vi.advanceTimersByTime(300);
    teclear(fixture, 'i');
    expect(resaltada(fixture), 'con el buffer vivo, "c"+"i" lleva a Circasia').toBe(2);
  });

  it('el espacio continua una busqueda en curso en vez de confirmar (las etiquetas reales llevan espacios)', () => {
    // Regresion frente al <select> nativo, que si pliega el espacio dentro de
    // la sesion de escritura. Con etiquetas de dos palabras —los clientes de
    // Folio, los servicios de Atrio, el catalogo— la busqueda se cortaba en el
    // primer espacio Y ademas confirmaba lo que hubiera resaltado en ese
    // instante, escribiendo un valor que el usuario no eligio.
    fixture = montar('armenia', [
      { value: 'valle', label: 'Turismo Valle del Cocora' },
      { value: 'tostion', label: 'Turismo de tostion' },
    ]);
    teclear(fixture, 'ArrowDown');
    for (const k of ['t', 'u', 'r', 'i', 's', 'm', 'o']) teclear(fixture, k);
    const espacio = teclear(fixture, ' ');

    expect(lista(), 'el espacio no debe cerrar mientras hay una busqueda viva').not.toBeNull();
    expect(fixture.componentInstance.value(), 'ni confirmar nada').toBe('armenia');
    expect(espacio.defaultPrevented).toBe(true);

    teclear(fixture, 'V');
    expect(resaltada(fixture), '"turismo v" resuelve a Turismo Valle del Cocora').toBe(0);
  });

  it('sin busqueda en curso el espacio sigue confirmando (contrato declarado en la cabecera)', () => {
    vi.useFakeTimers();
    fixture = montar('armenia');
    teclear(fixture, 'ArrowDown');
    teclear(fixture, 'c'); // deja buffer vivo
    vi.advanceTimersByTime(600); // ...que caduca
    teclear(fixture, ' ');
    expect(fixture.componentInstance.value()).toBe('calarca');
    expect(lista()).toBeNull();
  });

  it('repetir la misma letra cicla entre las opciones que empiezan por ella', () => {
    // Antes, la segunda "c" componia el buffer "cc", que no casa con nada, y
    // el resaltado se quedaba quieto: la tecla no hacia absolutamente nada.
    fixture = montar('armenia');
    teclear(fixture, 'ArrowDown');
    teclear(fixture, 'c');
    expect(resaltada(fixture)).toBe(1); // Calarcá
    teclear(fixture, 'c');
    expect(resaltada(fixture)).toBe(2); // Circasia
    teclear(fixture, 'c');
    expect(resaltada(fixture)).toBe(3); // Córdoba
    teclear(fixture, 'c');
    expect(resaltada(fixture), 'y vuelve a empezar').toBe(1);
  });

  it('la busqueda arranca DESPUES de la opcion resaltada, no siempre desde el principio', () => {
    fixture = montar('circasia');
    teclear(fixture, 'ArrowDown'); // abre resaltando la elegida: Circasia (2)
    expect(resaltada(fixture)).toBe(2);
    teclear(fixture, 'ArrowDown'); // Córdoba (3)
    teclear(fixture, 'c');
    expect(resaltada(fixture), 'desde Córdoba, la siguiente "c" cicla a Calarcá').toBe(1);
  });

  it('abierta, Escape cierra aunque las opciones se hayan quedado en cero', () => {
    // El guardia `if (total === 0) return` estaba antes de TODO el teclado, asi
    // que si las opciones llegaban a cero con la lista abierta (datos que se
    // recargan), Escape y Tab dejaban de responder y la lista se quedaba
    // clavada sobre la pagina hasta el siguiente clic.
    fixture = montar('armenia');
    teclear(fixture, 'ArrowDown');
    expect(lista()).not.toBeNull();

    fixture.componentRef.setInput('options', []);
    fixture.detectChanges();

    teclear(fixture, 'Escape');
    expect(lista(), 'la lista debe cerrarse').toBeNull();
    expect(disparadorDe(fixture).getAttribute('aria-expanded')).toBe('false');
  });
});

describe('og-select — cierre por raton', () => {
  let fixture: Fixture;

  beforeEach(() => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ imports: [SelectComponent] });
  });

  afterEach(() => limpiar(fixture));

  it('un pointerdown fuera cierra sin cambiar el valor', () => {
    fixture = montar('armenia');
    abrirConRaton(fixture);
    document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    fixture.detectChanges();
    expect(lista()).toBeNull();
    expect(fixture.componentInstance.value()).toBe('armenia');
  });

  it('un pointerdown DENTRO de la lista no la cierra (esta portada al body: no vale con mirar el host)', () => {
    fixture = montar('armenia');
    abrirConRaton(fixture);
    opciones()[2].dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    fixture.detectChanges();
    expect(lista()).not.toBeNull();
  });

  it('elegir con el raton devuelve el foco al disparador', () => {
    fixture = montar('armenia');
    abrirConRaton(fixture);
    perderElFoco(fixture);
    opciones()[3].click();
    fixture.detectChanges();
    expect(document.activeElement).toBe(disparadorDe(fixture));
  });

  it('la lista cancela el mousedown: el foco no se le escapa al disparador', () => {
    // Es el mecanismo que sostiene el patron aria-activedescendant: el foco
    // se queda en el combobox y lo que viaja es el resaltado. Si el navegador
    // pudiera moverlo al pulsar en la lista, el teclado dejaria de llegar.
    fixture = montar('armenia');
    abrirConRaton(fixture);
    const evento = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
    opciones()[2].dispatchEvent(evento);
    expect(evento.defaultPrevented).toBe(true);
  });

  it('pulsar el disparador con la lista abierta la cierra', () => {
    fixture = montar('armenia');
    abrirConRaton(fixture);
    abrirConRaton(fixture);
    expect(lista()).toBeNull();
  });

  it('pasar el puntero por una opcion mueve el resaltado (y solo eso)', () => {
    fixture = montar('armenia');
    abrirConRaton(fixture);
    opciones()[5].dispatchEvent(new PointerEvent('pointerenter', { bubbles: false }));
    fixture.detectChanges();
    expect(resaltada(fixture)).toBe(5);
    expect(fixture.componentInstance.value()).toBe('armenia');
  });
});

/**
 * El problema que motiva el portal: og-select se usa DENTRO de og-modal en
 * Folio (cotizaciones, facturas) y Atrio (catalogo). El panel del modal tiene
 * `overflow: auto`, y ademas `backdrop-filter`, que lo convierte en bloque
 * contenedor de sus descendientes `position: fixed` — asi que ni `absolute`
 * ni `fixed` DENTRO del panel se salvan del recorte. La unica salida es que
 * la lista no sea descendiente suya.
 */
@Component({
  standalone: true,
  imports: [SelectComponent],
  template: `
    <div class="recortador" style="overflow: auto; max-height: 120px">
      <og-select label="Cliente" [options]="opciones()" [(value)]="cliente" />
    </div>
  `,
})
class AnfitrionQueRecorta {
  readonly opciones = signal<OgOption[]>(MUNICIPIOS);
  readonly cliente = signal('armenia');
}

describe('og-select — la lista se porta al body y se ancla al disparador', () => {
  let fixture: ReturnType<typeof TestBed.createComponent<AnfitrionQueRecorta>>;
  let caja = { left: 120, top: 300, width: 300, height: 44, bottom: 344, right: 420 };
  let altoLista = 240;
  let restaurar: () => void;

  const ALTO_VENTANA = 800;

  beforeEach(() => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ imports: [AnfitrionQueRecorta] });

    caja = { left: 120, top: 300, width: 300, height: 44, bottom: 344, right: 420 };
    altoLista = 240;

    const rectOriginal = HTMLElement.prototype.getBoundingClientRect;
    const altoOriginal = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight')!;
    const ventanaOriginal = Object.getOwnPropertyDescriptor(window, 'innerHeight')!;

    HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
      if (this.getAttribute?.('role') === 'combobox') {
        return { ...caja, x: caja.left, y: caja.top, toJSON: () => caja } as DOMRect;
      }
      return rectOriginal.call(this);
    };
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
      configurable: true,
      get(this: HTMLElement) {
        return this.getAttribute?.('role') === 'listbox' ? altoLista : altoOriginal.get!.call(this);
      },
    });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: ALTO_VENTANA });

    restaurar = () => {
      HTMLElement.prototype.getBoundingClientRect = rectOriginal;
      Object.defineProperty(HTMLElement.prototype, 'offsetHeight', altoOriginal);
      Object.defineProperty(window, 'innerHeight', ventanaOriginal);
    };

    fixture = TestBed.createComponent(AnfitrionQueRecorta);
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    const residuo = Array.from(document.querySelectorAll('[role="listbox"]'));
    residuo.forEach((n) => n.remove());
    restaurar();
    expect(residuo.length, 'la lista portada sobrevivio al destroy() del componente').toBe(0);
  });

  const disparador = () => fixture.nativeElement.querySelector('[role="combobox"]') as HTMLElement;
  const abrir = () => {
    disparador().click();
    fixture.detectChanges();
  };

  it('abierta, la lista cuelga del <body>: ni del componente ni del contenedor con overflow', () => {
    abrir();
    const panel = lista()!;
    expect(panel.parentElement).toBe(document.body);

    const recortador = fixture.nativeElement.querySelector('.recortador') as HTMLElement;
    expect(
      recortador.contains(panel),
      'si la lista desciende del contenedor con overflow, ese contenedor la recorta o se lleva su scroll',
    ).toBe(false);
    expect(fixture.nativeElement.contains(panel)).toBe(false);
  });

  it('se posiciona fixed, con el ancho del disparador y justo debajo de su caja', () => {
    abrir();
    const panel = lista()!;
    expect(panel.style.position).toBe('fixed');
    expect(panel.style.left).toBe('120px');
    expect(panel.style.width).toBe('300px');
    expect(panel.style.top).toBe('350px'); // bottom (344) + 6 de separacion
    expect(panel.style.bottom).toBe('auto');
  });

  it('si no cabe debajo, se abre hacia arriba', () => {
    caja = { left: 120, top: 700, width: 300, height: 44, bottom: 744, right: 420 };
    abrir();
    const panel = lista()!;
    // Debajo quedan 800 - 744 - 6 = 50px para una lista de 240: se voltea.
    expect(panel.style.top).toBe('auto');
    expect(panel.style.bottom).toBe('106px'); // 800 - 700 + 6
  });

  it('se reposiciona cuando algo hace scroll (incluido el panel del modal, que no burbujea)', () => {
    abrir();
    caja = { left: 120, top: 200, width: 300, height: 44, bottom: 244, right: 420 };
    const recortador = fixture.nativeElement.querySelector('.recortador') as HTMLElement;
    recortador.dispatchEvent(new Event('scroll', { bubbles: false }));
    fixture.detectChanges();
    expect(lista()!.style.top).toBe('250px');
  });

  it('se reposiciona al redimensionar la ventana', () => {
    abrir();
    caja = { left: 40, top: 100, width: 220, height: 44, bottom: 144, right: 260 };
    window.dispatchEvent(new Event('resize'));
    fixture.detectChanges();
    expect(lista()!.style.left).toBe('40px');
    expect(lista()!.style.width).toBe('220px');
  });

  it('al cerrar, la lista desaparece del body y se retiran TODOS los listeners que puso', () => {
    // El `not.toThrow()` que habia aqui no podia fallar: si un listener
    // sobrevive, posicionar() sale por su `if (!panel) return` sin reventar ni
    // mover nada. Con eso, el error clasico —quitar el listener de scroll con
    // el flag de captura desemparejado, que NO lo quita— pasaba entero.
    // Se cuentan los pares alta/baja, que es donde vive ese error.
    const altas: string[] = [];
    const bajas: string[] = [];
    type Alta = Parameters<EventTarget['addEventListener']>;
    type Baja = Parameters<EventTarget['removeEventListener']>;
    const marca = (destino: EventTarget) => {
      const original = destino.addEventListener.bind(destino);
      const originalBaja = destino.removeEventListener.bind(destino);
      return [
        vi.spyOn(destino, 'addEventListener').mockImplementation((...args: Alta) => {
          altas.push(`${args[0]}|${JSON.stringify(args[2] ?? null)}`);
          original(...args);
        }),
        vi.spyOn(destino, 'removeEventListener').mockImplementation((...args: Baja) => {
          bajas.push(`${args[0]}|${JSON.stringify(args[2] ?? null)}`);
          originalBaja(...args);
        }),
      ];
    };
    const espias = [...marca(window), ...marca(document)];

    abrir();
    expect(document.querySelectorAll('[role="listbox"]').length).toBe(1);
    expect(altas.length, 'abrir registra scroll(captura) + resize + pointerdown(captura)').toBe(3);

    disparador().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();

    expect(document.querySelectorAll('[role="listbox"]').length).toBe(0);
    expect(
      bajas.sort(),
      'cada listener debe darse de baja con el MISMO flag de captura con que se dio de alta',
    ).toEqual(altas.sort());

    espias.forEach((e) => e.mockRestore());
  });

  it('destruir el componente con la lista abierta no deja residuo en el body', () => {
    abrir();
    expect(document.querySelectorAll('[role="listbox"]').length).toBe(1);
    fixture.destroy();
    expect(document.querySelectorAll('[role="listbox"]').length).toBe(0);
  });

  it('la lista mantiene el binding con el componente aunque viva en el body', () => {
    abrir();
    expect(opciones().map((o) => o.textContent?.trim())).toContain('Salento');
    fixture.componentInstance.opciones.set([{ value: 'x', label: 'Solo una' }]);
    fixture.detectChanges();
    expect(opciones().map((o) => o.textContent?.trim())).toEqual(['Solo una']);
  });

  it('si las opciones se encogen con la lista abierta, aria-activedescendant no queda colgando', () => {
    abrir();
    disparador().dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    fixture.detectChanges();
    expect(disparador().getAttribute('aria-activedescendant')).not.toBeNull();

    fixture.componentInstance.opciones.set([{ value: 'x', label: 'Solo una' }]);
    fixture.detectChanges();

    const id = disparador().getAttribute('aria-activedescendant');
    expect(id === null || document.getElementById(id) !== null).toBe(true);
  });

  it('elegir desde la lista portada actualiza el [(value)] del anfitrion', () => {
    abrir();
    opciones()[6].click();
    fixture.detectChanges();
    expect(fixture.componentInstance.cliente()).toBe('salento');
  });
});

/**
 * El caso que de verdad ocurre en Folio y en Atrio: og-select vive DENTRO de
 * un og-modal, y og-modal cierra con `@if (open())` alrededor de un
 * `<ng-content />`.
 *
 * Ahi esta la trampa: el contenido proyectado pertenece a la vista que lo
 * DECLARA, no a og-modal. Cerrar el `@if` saca los nodos del documento pero no
 * destruye el componente proyectado —`ngOnDestroy` no corre—, asi que la unica
 * limpieza que tenia og-select no se disparaba: la lista se quedaba pegada al
 * <body>, flotando sobre la pagina, con sus tres listeners vivos y el
 * componente convencido de seguir abierto.
 *
 * El camino es de raton puro y nada exotico: todos los cierres programaticos de
 * los cinco proyectos ocurren tras un `await` (guardar una cotizacion, una
 * factura, una cita), asi que basta con abrir el desplegable de al lado
 * mientras viaja la peticion.
 */
@Component({
  selector: 'og-anfitrion-con-modal',
  imports: [SelectComponent, ModalComponent],
  template: `
    <og-modal [open]="visible()" title="Nueva cotización">
      <og-select label="Ciudad" [options]="opciones()" [(value)]="ciudad" />
    </og-modal>
  `,
})
class AnfitrionConModal {
  readonly visible = signal(true);
  readonly opciones = signal<OgOption[]>(MUNICIPIOS);
  readonly ciudad = signal('armenia');
}

describe('og-select — el anfitrion lo saca del DOM sin destruirlo (og-modal cierra con @if)', () => {
  let fixture: ReturnType<typeof TestBed.createComponent<AnfitrionConModal>>;

  beforeEach(() => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ imports: [AnfitrionConModal] });
    fixture = TestBed.createComponent(AnfitrionConModal);
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    const residuo = Array.from(document.querySelectorAll('[role="listbox"]'));
    residuo.forEach((n) => n.remove());
    expect(residuo.length, 'quedo una lista huerfana en el body').toBe(0);
  });

  const disparador = () => fixture.nativeElement.querySelector('[role="combobox"]') as HTMLElement;

  it('si el disparador sale del documento con la lista abierta, la lista no se queda huerfana en el body', () => {
    disparador().click();
    fixture.detectChanges();
    expect(document.querySelectorAll('[role="listbox"]').length).toBe(1);

    fixture.componentInstance.visible.set(false);
    fixture.detectChanges();

    expect(
      document.querySelectorAll('[role="listbox"]').length,
      'la lista sigue pegada al <body> flotando sobre la pagina',
    ).toBe(0);
  });

  it('al volver a montarlo, el desplegable arranca cerrado y el primer clic lo ABRE', () => {
    disparador().click();
    fixture.detectChanges();
    fixture.componentInstance.visible.set(false);
    fixture.detectChanges();

    fixture.componentInstance.visible.set(true);
    fixture.detectChanges();

    // Si el estado sobrevive, el disparador vuelve con aria-expanded="true" y
    // el primer clic del usuario CIERRA en vez de abrir: el desplegable
    // "no responde" a la primera.
    expect(disparador().getAttribute('aria-expanded')).toBe('false');
    disparador().click();
    fixture.detectChanges();
    expect(document.querySelectorAll('[role="listbox"]').length).toBe(1);
  });
});
