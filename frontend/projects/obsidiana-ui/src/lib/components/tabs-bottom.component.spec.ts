import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TabsBottomComponent } from './tabs-bottom.component';

describe('og-tabs-bottom', () => {
  let fixture: ReturnType<typeof TestBed.createComponent<TabsBottomComponent>>;

  beforeEach(() => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ imports: [TabsBottomComponent] });
    fixture = TestBed.createComponent(TabsBottomComponent);
    fixture.componentRef.setInput('tabs', [
      { id: 'a', label: 'Uno', icon: '◈' },
      { id: 'b', label: 'Dos', icon: '▤' },
    ]);
    fixture.detectChanges();
  });

  const boton = () => fixture.nativeElement.querySelector('.og-tabs__overflow') as HTMLElement | null;
  const items = () => Array.from(fixture.nativeElement.querySelectorAll('.og-tabs__item')) as HTMLElement[];

  it('sin overflow declarado no renderiza el control: comportamiento identico al actual', () => {
    expect(boton()).toBeNull();
  });

  it('con overflow declarado lo renderiza con su etiqueta accesible', () => {
    fixture.componentRef.setInput('overflow', 'Mas opciones');
    fixture.detectChanges();
    expect(boton()).not.toBeNull();
    expect(boton()!.getAttribute('aria-label')).toBe('Mas opciones');
  });

  it('emite overflowElegido al pulsarlo', () => {
    fixture.componentRef.setInput('overflow', 'Mas opciones');
    fixture.detectChanges();
    const espia = vi.fn();
    fixture.componentInstance.overflowElegido.subscribe(espia);
    boton()!.click();
    expect(espia).toHaveBeenCalledOnce();
  });

  it('el tab activo lleva aria-current="page"', () => {
    fixture.componentInstance.active.set('a');
    fixture.detectChanges();
    expect(items()[0].getAttribute('aria-current')).toBe('page');
  });

  it('los tabs inactivos no llevan aria-current: se omite, no se niega con "false"', () => {
    fixture.componentInstance.active.set('a');
    fixture.detectChanges();
    expect(items()[1].hasAttribute('aria-current')).toBe(false);
  });

  /**
   * jsdom no hace layout: no se puede medir el derrame aqui. Lo que si se
   * puede fijar es el contrato de estilo que lo evita, medido aparte en
   * Chromium a 390px con la etiqueta real de Cauce ("Movimientos", ~65px en
   * una caja de contenido de 40px: se derramaba 10.9px fuera de su item).
   *
   * Las cuatro propiedades van juntas: max-width acota la caja (es la que
   * hace el trabajo — sin ella el track auto del grid sizea la etiqueta por
   * su min-content y "justify-items: center" la desborda), nowrap impide el
   * salto de linea, overflow recorta y text-overflow pone la elipsis.
   *
   * min-width del item se afirma aqui a proposito: bajarlo a 0 "arregla" el
   * derrame encogiendo los items por debajo del target tactil de 44px (43.6px
   * medidos a 360px) y rompe la aritmetica de D-041.
   */
  it('la etiqueta trunca en vez de derramarse, y el item conserva el suelo de 60px de D-041', () => {
    const etiqueta = fixture.nativeElement.querySelector('.og-tabs__label') as HTMLElement;
    const estilo = getComputedStyle(etiqueta);
    expect(estilo.maxWidth).toBe('100%');
    expect(estilo.whiteSpace).toBe('nowrap');
    expect(estilo.overflow).toBe('hidden');
    expect(estilo.textOverflow).toBe('ellipsis');
    expect(getComputedStyle(items()[0]).minWidth).toBe('60px');
  });

  it('no declara el patron de pestañas de widget: sin role="tablist" ni role="tab"', () => {
    const nav = fixture.nativeElement.querySelector('nav.og-tabs') as HTMLElement;
    expect(nav.getAttribute('role')).toBeNull();
    expect(nav.getAttribute('aria-label')).toBe('Navegacion principal');
    for (const item of items()) {
      expect(item.getAttribute('role')).toBeNull();
    }
  });
});
