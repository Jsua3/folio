import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { MenuComponent } from './menu.component';

@Component({
  standalone: true,
  imports: [MenuComponent],
  template: `
    <og-menu>
      <span og-menu-trigger>Cuenta</span>
      <div og-menu-panel><a href="#uno">Uno</a></div>
    </og-menu>
  `,
})
class Anfitrion {}

/**
 * Selector de "parada de tabulación": lo que el navegador visita con Tab.
 * `[tabindex="-1"]` es enfocable por script pero NO es una parada.
 */
const PARADA_DE_TABULACION =
  'a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])';

/** El disparador cuenta como parada si él mismo lo es, más lo que contenga. */
function paradasDeTabulacion(raiz: HTMLElement): Element[] {
  const dentro = Array.from(raiz.querySelectorAll(PARADA_DE_TABULACION));
  return raiz.matches(PARADA_DE_TABULACION) ? [raiz, ...dentro] : dentro;
}

describe('og-menu', () => {
  let fixture: ReturnType<typeof TestBed.createComponent<Anfitrion>>;

  beforeEach(() => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ imports: [Anfitrion] });
    fixture = TestBed.createComponent(Anfitrion);
    fixture.detectChanges();
  });

  const disparador = () => fixture.nativeElement.querySelector('.og-menu__trigger') as HTMLElement;
  const panel = () => fixture.nativeElement.querySelector('.og-menu__panel') as HTMLElement | null;

  it('nace cerrado y anunciado como cerrado, sin aria-controls colgando de un id ausente ni aria-haspopup', () => {
    expect(panel()).toBeNull();
    expect(disparador().getAttribute('aria-expanded')).toBe('false');
    expect(disparador().getAttribute('aria-controls')).toBeNull();
    expect(disparador().hasAttribute('aria-haspopup')).toBe(false);
  });

  it('el disparador es UNA sola parada de tabulacion: lo proyectado no puede ser interactivo', () => {
    // El disparador de og-menu ya ES el control (span con role="button" y
    // tabindex="0") y ENVUELVE lo proyectado. Un <button> dentro daba dos
    // paradas de Tab para una sola accion, doble anuncio en el lector de
    // pantalla, y aria-expanded colgando del envoltorio en vez del elemento
    // que el usuario enfoca.
    const paradas = paradasDeTabulacion(disparador());
    expect(
      paradas.map((e) => e.tagName.toLowerCase()),
      'proyecta un <span> (o un icono) en [og-menu-trigger], nunca un <button> ni un <a href>',
    ).toEqual(['span']);
  });

  it('abierto tampoco anade paradas dentro del disparador', () => {
    disparador().click();
    fixture.detectChanges();
    expect(paradasDeTabulacion(disparador()).length).toBe(1);
  });

  it('abre al pulsar el disparador, aria-controls apunta a un id que existe en el DOM, y sigue sin aria-haspopup', () => {
    disparador().click();
    fixture.detectChanges();
    expect(panel()).not.toBeNull();
    expect(disparador().getAttribute('aria-expanded')).toBe('true');
    const idReferenciado = disparador().getAttribute('aria-controls');
    expect(idReferenciado).not.toBeNull();
    expect(panel()!.id).toBe(idReferenciado);
    // Regresion: aria-haspopup="menu" prometeria el mismo contrato ARIA de menu
    // de aplicacion que role="menu" — y og-menu es el patron disclosure, no ese.
    // No debe reaparecer "para que sea mas accesible" en ningun estado.
    expect(disparador().hasAttribute('aria-haspopup')).toBe(false);
  });

  it('cierra con Escape y devuelve el foco al disparador', () => {
    disparador().click();
    fixture.detectChanges();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(disparador());
  });

  it('cierra al pulsar fuera', () => {
    disparador().click();
    fixture.detectChanges();
    document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    fixture.detectChanges();
    expect(panel()).toBeNull();
  });

  it('Espacio abre y previene la accion por defecto del navegador (evita el scroll de pagina)', () => {
    const evento = new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true });
    disparador().dispatchEvent(evento);
    fixture.detectChanges();
    expect(panel()).not.toBeNull();
    expect(evento.defaultPrevented).toBe(true);
  });

  it('Enter abre y tambien previene la accion por defecto del navegador', () => {
    const evento = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    disparador().dispatchEvent(evento);
    fixture.detectChanges();
    expect(panel()).not.toBeNull();
    expect(evento.defaultPrevented).toBe(true);
  });
});

/**
 * Dos <og-menu> en la misma pagina: cada instancia registra sus propios
 * @HostListener de documento (Escape / pointerdown). Esto prueba que no
 * comparten estado: abrir uno no abre el otro, Escape solo cierra el que
 * esta abierto y le devuelve el foco a SU disparador, y un pointerdown sobre
 * el disparador de uno cierra al otro (por estar "fuera") sin abrirlo.
 */
@Component({
  standalone: true,
  imports: [MenuComponent],
  template: `
    <og-menu>
      <span og-menu-trigger>Cuenta A</span>
      <div og-menu-panel><a href="#a">A</a></div>
    </og-menu>
    <og-menu>
      <span og-menu-trigger>Cuenta B</span>
      <div og-menu-panel><a href="#b">B</a></div>
    </og-menu>
  `,
})
class AnfitrionDoble {}

describe('og-menu — dos instancias en la misma pagina', () => {
  let fixture: ReturnType<typeof TestBed.createComponent<AnfitrionDoble>>;

  beforeEach(() => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ imports: [AnfitrionDoble] });
    fixture = TestBed.createComponent(AnfitrionDoble);
    fixture.detectChanges();
  });

  const disparadores = () =>
    Array.from(fixture.nativeElement.querySelectorAll('.og-menu__trigger')) as HTMLElement[];
  const paneles = () => Array.from(fixture.nativeElement.querySelectorAll('.og-menu__panel')) as HTMLElement[];

  it('abrir el primero no abre el segundo, y cada uno anuncia su propio id de panel', () => {
    const [a, b] = disparadores();
    a.click();
    fixture.detectChanges();
    expect(paneles().length).toBe(1);
    expect(a.getAttribute('aria-expanded')).toBe('true');
    expect(b.getAttribute('aria-expanded')).toBe('false');
    expect(a.getAttribute('aria-controls')).not.toBe(b.getAttribute('aria-controls'));
  });

  it('un pointerdown sobre el disparador de B, con A abierto, cierra A y no abre B', () => {
    const [a, b] = disparadores();
    a.click();
    fixture.detectChanges();
    b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    fixture.detectChanges();
    expect(a.getAttribute('aria-expanded')).toBe('false');
    expect(b.getAttribute('aria-expanded')).toBe('false');
  });

  it('Escape cierra solo el que esta abierto y le devuelve el foco a su propio disparador', () => {
    const [a, b] = disparadores();
    b.click();
    fixture.detectChanges();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(a.getAttribute('aria-expanded')).toBe('false');
    expect(b.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(b);
  });
});
