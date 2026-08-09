import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { OgOption } from './select.component';
import { SegmentedComponent } from './segmented.component';

/**
 * El indicador liquido de og-segmented iba siempre una seleccion por detras:
 * flow() localizaba la opcion activa con
 * trackEl.querySelector('.og-seg__option--active'), pero el effect() que lo
 * dispara corria antes de que Angular aplicara el binding de clase del valor
 * nuevo, asi que medía la opcion que estaba activa ANTES del clic.
 *
 * jsdom no hace layout: offsetLeft/offsetWidth valen 0 para todo elemento,
 * asi que un test que compare 0 con 0 pasa por vacuidad. La opcion obvia
 * -Object.defineProperty por instancia, sobre cada boton ya montado- no
 * alcanza para el caso de "cambian las opciones" (mas abajo): ese boton
 * todavia no existe cuando se prepara el test, asi que no hay instancia
 * sobre la cual definir nada.
 *
 * En su lugar se sobreescribe el GETTER en HTMLElement.prototype, indexado
 * por el texto del boton (su label — unico por opcion en estos fixtures):
 * cualquier .og-seg__option, ya montado o recien creado por @for, reporta
 * geometria simulada en cuanto existe, sin depender de cuando se instalo el
 * mock. Se restaura el descriptor original en el afterEach.
 */
describe('og-segmented — el indicador mide la opcion realmente seleccionada', () => {
  interface Geo {
    left: number;
    width: number;
  }

  // left/width medidos en navegador para "Champagne" y "Cauce" (indice 0 y
  // 4 del reporte del bug); el resto son arbitrarios pero distinguibles.
  const GEOMETRIA: Record<string, Geo> = {
    Champagne: { left: 4, width: 118 },
    Vidrio: { left: 130, width: 90 },
    Oro: { left: 228, width: 70 },
    Pizarra: { left: 306, width: 95 },
    Cauce: { left: 347, width: 77 },
    A: { left: 4, width: 60 },
    B: { left: 68, width: 60 },
    C: { left: 132, width: 84 },
  };

  let restaurar: () => void;

  beforeEach(() => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ imports: [SegmentedComponent] });

    const original = {
      left: Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetLeft')!,
      width: Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth')!,
    };
    const geometriaDe = (el: HTMLElement): Geo | undefined =>
      el.classList?.contains('og-seg__option') ? GEOMETRIA[el.textContent?.trim() ?? ''] : undefined;

    Object.defineProperty(HTMLElement.prototype, 'offsetLeft', {
      configurable: true,
      get(this: HTMLElement) {
        return geometriaDe(this)?.left ?? original.left.get!.call(this);
      },
    });
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
      configurable: true,
      get(this: HTMLElement) {
        return geometriaDe(this)?.width ?? original.width.get!.call(this);
      },
    });
    restaurar = () => {
      Object.defineProperty(HTMLElement.prototype, 'offsetLeft', original.left);
      Object.defineProperty(HTMLElement.prototype, 'offsetWidth', original.width);
    };
  });

  afterEach(() => restaurar());

  const OPCIONES: OgOption[] = [
    { value: 'champagne', label: 'Champagne' },
    { value: 'vidrio', label: 'Vidrio' },
    { value: 'oro', label: 'Oro' },
    { value: 'pizarra', label: 'Pizarra' },
    { value: 'cauce', label: 'Cauce' },
  ];

  function montar(valorInicial: string) {
    const fixture = TestBed.createComponent(SegmentedComponent);
    fixture.componentRef.setInput('options', OPCIONES);
    fixture.componentInstance.value.set(valorInicial);
    fixture.detectChanges();
    return fixture;
  }

  const indicador = (fixture: ReturnType<typeof TestBed.createComponent<SegmentedComponent>>) =>
    fixture.nativeElement.querySelector('.og-seg__indicator') as HTMLElement;

  it('tras cambiar la seleccion, la geometria inline corresponde al boton realmente activo, no al anterior', () => {
    const fixture = montar('champagne');

    fixture.componentInstance.value.set('cauce');
    fixture.detectChanges();

    const ind = indicador(fixture);
    const esperado = GEOMETRIA['Cauce'];

    // El bug deja translateX(4px) y width 118px (geometria de "Champagne",
    // indice 0) en vez de translateX(347px)/77px (geometria de "Cauce",
    // indice 4 — la opcion realmente seleccionada).
    expect(ind.style.width).toBe(`${esperado.width}px`);
    expect(ind.style.transform).toContain(`translateX(${esperado.left}px)`);
  });

  it('funciona igual para una seleccion intermedia, no solo en los extremos', () => {
    const fixture = montar('champagne');

    fixture.componentInstance.value.set('oro');
    fixture.detectChanges();

    const ind = indicador(fixture);
    const esperado = GEOMETRIA['Oro'];
    expect(ind.style.width).toBe(`${esperado.width}px`);
    expect(ind.style.transform).toContain(`translateX(${esperado.left}px)`);
  });

  /**
   * Cuando la lista de OPCIONES cambia (no solo el valor), los botones se
   * crean/destruyen. A diferencia del caso de valor, aqui la busqueda por
   * posicion no alcanza por si sola si el DOM todavia tiene el juego de
   * botones VIEJO en el momento de medir: el boton en el indice nuevo puede
   * no existir todavia. El getter global resuelve la geometria del boton
   * "C" apenas @for lo crea, sin depender de cuando se instalo el mock —
   * asi que este test aisla puramente el problema de timing del efecto.
   */
  it('cuando cambian las opciones (no solo el valor), la geometria sigue a la opcion nueva', () => {
    const inicial: OgOption[] = [
      { value: 'a', label: 'A' },
      { value: 'b', label: 'B' },
    ];
    const fixture = TestBed.createComponent(SegmentedComponent);
    fixture.componentRef.setInput('options', inicial);
    fixture.componentInstance.value.set('a');
    fixture.detectChanges();

    // Lista nueva: crece a 3 opciones y la seleccion pasa a "C", que no
    // existia como boton en el DOM anterior.
    const nuevas: OgOption[] = [
      { value: 'a', label: 'A' },
      { value: 'b', label: 'B' },
      { value: 'c', label: 'C' },
    ];
    fixture.componentRef.setInput('options', nuevas);
    fixture.componentInstance.value.set('c');
    fixture.detectChanges();

    const ind = indicador(fixture);
    const esperado = GEOMETRIA['C'];
    expect(ind.style.width).toBe(`${esperado.width}px`);
    expect(ind.style.transform).toContain(`translateX(${esperado.left}px)`);
  });
});

/**
 * El rol ARIA es un defecto aparte, en el mismo archivo: el componente
 * declaraba role="tablist"/"tab" sin ningun tabpanel — el mismo patron que
 * D-049 ya quito de og-tabs-bottom y og-menu por prometer navegacion por
 * teclado que no existia.
 *
 * og-segmented SI es "elige una de N" (no navega rutas), asi que el rol
 * correcto es radiogroup/radio — pero ese rol tiene su propio contrato
 * (flechas, Home/End, una sola parada de tabulacion) y declararlo sin
 * cumplirlo seria repetir el mismo defecto. Estos tests verifican que el
 * contrato esta implementado de verdad, no solo el atributo role.
 */
describe('og-segmented — radiogroup implementado de verdad, no a medias', () => {
  const OPCIONES: OgOption[] = [
    { value: 'oscuro', label: 'Oscuro' },
    { value: 'claro', label: 'Claro' },
    { value: 'automatico', label: 'Automático' },
  ];

  function montar(valorInicial: string) {
    const fixture = TestBed.createComponent(SegmentedComponent);
    fixture.componentRef.setInput('options', OPCIONES);
    fixture.componentInstance.value.set(valorInicial);
    fixture.detectChanges();
    return fixture;
  }

  const contenedor = (fixture: ReturnType<typeof TestBed.createComponent<SegmentedComponent>>) =>
    fixture.nativeElement.querySelector('.og-seg') as HTMLElement;
  const botones = (fixture: ReturnType<typeof TestBed.createComponent<SegmentedComponent>>) =>
    Array.from(fixture.nativeElement.querySelectorAll('.og-seg__option')) as HTMLElement[];

  beforeEach(() => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ imports: [SegmentedComponent] });
  });

  it('no declara el patron de pestañas de widget: sin role="tablist" ni role="tab"', () => {
    const fixture = montar('oscuro');
    expect(contenedor(fixture).getAttribute('role')).not.toBe('tablist');
    for (const boton of botones(fixture)) {
      expect(boton.getAttribute('role')).not.toBe('tab');
    }
  });

  it('declara radiogroup/radio con aria-checked reflejando la seleccion', () => {
    const fixture = montar('claro');
    expect(contenedor(fixture).getAttribute('role')).toBe('radiogroup');
    const [oscuro, claro, automatico] = botones(fixture);
    expect(oscuro.getAttribute('role')).toBe('radio');
    expect(oscuro.getAttribute('aria-checked')).toBe('false');
    expect(claro.getAttribute('aria-checked')).toBe('true');
    expect(automatico.getAttribute('aria-checked')).toBe('false');
  });

  it('tabindex rotativo: solo la opcion marcada es parada de tabulacion', () => {
    const fixture = montar('claro');
    const [oscuro, claro, automatico] = botones(fixture);
    expect(oscuro.getAttribute('tabindex')).toBe('-1');
    expect(claro.getAttribute('tabindex')).toBe('0');
    expect(automatico.getAttribute('tabindex')).toBe('-1');
  });

  it('si el valor no coincide con ninguna opcion, la primera queda como parada (nunca cero paradas)', () => {
    const fixture = montar('inexistente');
    const [primero, ...resto] = botones(fixture);
    expect(primero.getAttribute('tabindex')).toBe('0');
    for (const b of resto) expect(b.getAttribute('tabindex')).toBe('-1');
  });

  it('ArrowRight mueve la seleccion Y el foco a la siguiente opcion', () => {
    const fixture = montar('oscuro');
    const [oscuro, claro] = botones(fixture);
    oscuro.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    fixture.detectChanges();
    expect(fixture.componentInstance.value()).toBe('claro');
    expect(document.activeElement).toBe(claro);
  });

  it('ArrowRight en la ultima opcion da la vuelta a la primera (ajuste circular)', () => {
    const fixture = montar('automatico');
    const [oscuro, , automatico] = botones(fixture);
    automatico.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    fixture.detectChanges();
    expect(fixture.componentInstance.value()).toBe('oscuro');
    expect(document.activeElement).toBe(oscuro);
  });

  it('ArrowLeft retrocede, con ajuste circular desde la primera hacia la ultima', () => {
    const fixture = montar('oscuro');
    const [oscuro, , automatico] = botones(fixture);
    oscuro.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    fixture.detectChanges();
    expect(fixture.componentInstance.value()).toBe('automatico');
    expect(document.activeElement).toBe(automatico);
  });

  it('ArrowUp/ArrowDown funcionan igual que Left/Right (radiogroup no asume una sola orientacion)', () => {
    const fixture = montar('oscuro');
    const [oscuro, claro] = botones(fixture);
    oscuro.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    fixture.detectChanges();
    expect(fixture.componentInstance.value()).toBe('claro');
    expect(document.activeElement).toBe(claro);
  });

  it('Home va a la primera opcion, End a la ultima', () => {
    const fixture = montar('claro');
    const [oscuro, claro, automatico] = botones(fixture);

    claro.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    fixture.detectChanges();
    expect(fixture.componentInstance.value()).toBe('automatico');
    expect(document.activeElement).toBe(automatico);

    automatico.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    fixture.detectChanges();
    expect(fixture.componentInstance.value()).toBe('oscuro');
    expect(document.activeElement).toBe(oscuro);
  });

  it('una tecla ajena (Tab, letras) no cambia la seleccion ni previene su comportamiento por defecto', () => {
    const fixture = montar('oscuro');
    const [oscuro] = botones(fixture);
    const evento = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    oscuro.dispatchEvent(evento);
    fixture.detectChanges();
    expect(fixture.componentInstance.value()).toBe('oscuro');
    expect(evento.defaultPrevented).toBe(false);
  });

  it('el grupo tiene aria-orientation="horizontal" y expone su aria-label cuando se provee', () => {
    const fixture = TestBed.createComponent(SegmentedComponent);
    fixture.componentRef.setInput('options', OPCIONES);
    fixture.componentRef.setInput('ariaLabel', 'Tema de la interfaz');
    fixture.componentInstance.value.set('oscuro');
    fixture.detectChanges();
    expect(contenedor(fixture).getAttribute('aria-orientation')).toBe('horizontal');
    expect(contenedor(fixture).getAttribute('aria-label')).toBe('Tema de la interfaz');
  });
});

/**
 * Ronda 1 de revision: `.og-seg__option--active` llevaba `font-weight: 600`
 * ademas del cambio de color. font-weight afecta el layout (ensancha el
 * texto), y flow() mide en el mismo effect() que puede correr ANTES de que
 * Angular aplique la clase activa al DOM — la misma causa raiz del bug
 * original, pero esta vez no importa que boton se mida (ya se mide el
 * correcto, por posicion): importa que SU PROPIA geometria todavia no
 * refleja el peso que esa clase le va a traer. Medido en navegador: al
 * pulsar "Pulso" el indicador quedaba en 271/72 cuando la geometria final
 * asentada era 270/73 — Y ademas los botones siguientes se corrian, porque
 * el que se activa ya no es el mismo ancho.
 *
 * jsdom no calcula metricas de texto reales (offsetWidth es siempre 0 para
 * cualquier elemento), asi que no se puede reproducir "271 vs 270" tal
 * cual. Lo que SI hace jsdom de verdad es aplicar el cascade CSS real: la
 * misma tecnica que progress-liquid.component.spec.ts ya usa para leer
 * mix-blend-mode del stylesheet real del componente. Este mock deriva el
 * ancho simulado de cada boton de su font-weight COMPUTADO
 * (getComputedStyle real, no inventado): si `.og-seg__option--active` deja
 * de fijar font-weight, el ancho computado deja de depender de si la clase
 * ya llego o no al DOM en el momento en que flow() mide — y por lo tanto la
 * geometria capturada por el indicador coincide EXACTO (sin tolerancia de
 * pixeles) con la geometria real ya asentada, sea cual sea el momento en el
 * que el effect corrio. Con el font-weight todavia puesto, este test debe
 * fallar; sin el, debe pasar — ese es el rojo→verde de esta ronda.
 */
describe('og-segmented — el peso de la clase activa no puede ensanchar el boton (jitter de layout)', () => {
  const ANCHO_BASE: Record<string, number> = { Uno: 60, Dos: 50, Tres: 55 };
  const EXTRA_NEGRITA = 8; // simula cuanto ensancharia un font-weight: 600 real
  const PADDING = 4;
  const GAP = 4;

  let restaurar: () => void;

  beforeEach(() => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ imports: [SegmentedComponent] });

    const original = {
      left: Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetLeft')!,
      width: Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth')!,
    };

    // "Negrita" se decide por el font-weight REAL computado contra el
    // stylesheet del componente (cascade real de jsdom) — no por una bandera
    // que el test controle a mano. Es lo que hace que quitar font-weight del
    // .scss sea, por si solo, lo que pone este test en verde.
    const esNegrita = (el: HTMLElement): boolean => {
      const peso = parseInt(getComputedStyle(el).fontWeight, 10);
      return Number.isFinite(peso) && peso >= 600;
    };
    const anchoDe = (el: HTMLElement): number => {
      const base = ANCHO_BASE[el.textContent?.trim() ?? ''] ?? 0;
      return base + (esNegrita(el) ? EXTRA_NEGRITA : 0);
    };
    const esOpcion = (el: HTMLElement): boolean => !!el.classList?.contains('og-seg__option');

    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
      configurable: true,
      get(this: HTMLElement) {
        if (!esOpcion(this)) return original.width.get!.call(this);
        return anchoDe(this);
      },
    });
    Object.defineProperty(HTMLElement.prototype, 'offsetLeft', {
      configurable: true,
      get(this: HTMLElement) {
        if (!esOpcion(this)) return original.left.get!.call(this);
        // Suma los anchos (con o sin negrita, cada uno segun SU estado
        // actual) de todos los hermanos anteriores — asi el ensanche del
        // boton activo empuja de verdad a los que vienen despues, igual
        // que en el navegador real.
        const hermanos = Array.from(
          this.parentElement?.querySelectorAll<HTMLElement>('.og-seg__option') ?? [],
        );
        const i = hermanos.indexOf(this);
        let left = PADDING;
        for (let k = 0; k < i; k++) left += anchoDe(hermanos[k]) + GAP;
        return left;
      },
    });

    restaurar = () => {
      Object.defineProperty(HTMLElement.prototype, 'offsetLeft', original.left);
      Object.defineProperty(HTMLElement.prototype, 'offsetWidth', original.width);
    };
  });

  afterEach(() => restaurar());

  it('la geometria del indicador coincide exacto con la del boton ya asentado, sin tolerancia de pixeles', () => {
    const opciones: OgOption[] = [
      { value: 'a', label: 'Uno' },
      { value: 'b', label: 'Dos' },
      { value: 'c', label: 'Tres' },
    ];
    const fixture = TestBed.createComponent(SegmentedComponent);
    fixture.componentRef.setInput('options', opciones);
    fixture.componentInstance.value.set('a');
    fixture.detectChanges();

    fixture.componentInstance.value.set('c');
    fixture.detectChanges();

    const ind = fixture.nativeElement.querySelector('.og-seg__indicator') as HTMLElement;
    const botonC = (
      Array.from(fixture.nativeElement.querySelectorAll('.og-seg__option')) as HTMLElement[]
    )[2];

    // Geometria REAL, ya asentada (la clase activa definitivamente esta en
    // "c" para cuando el test lee esto): la fuente de verdad contra la que
    // se compara, sin inventar el numero esperado a mano.
    const anchoReal = botonC.offsetWidth;
    const izquierdaReal = botonC.offsetLeft;

    expect(ind.style.width).toBe(`${anchoReal}px`);
    expect(ind.style.transform).toContain(`translateX(${izquierdaReal}px)`);
  });
});
