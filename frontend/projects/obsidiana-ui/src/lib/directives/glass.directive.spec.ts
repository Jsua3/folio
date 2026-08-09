import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GlassDirective } from './glass.directive';

@Component({
  imports: [GlassDirective],
  template: `<div ogGlass>contenido</div>`,
})
class Anfitrion {}

/**
 * El sustrato del feDisplacementMap cambia de signo entre temas y el mismo
 * desplazamiento se percibe más duro sobre fondo claro, así que la directiva
 * instala DOS filtros (scale 6 en oscuro, scale 4 en claro) una sola vez por
 * documento; el CSS conmuta con url(#…) según [data-og-tema].
 *
 * La directiva instala el SVG de filtros directamente en `document.body`,
 * fuera del árbol que gestiona el fixture de Angular, así que el teardown de
 * TestBed no lo retira. Cada caso limpia ese residuo en `afterEach` para
 * arrancar de un documento en blanco y que el test de no-duplicación
 * verifique algo real, no el residuo de un test hermano.
 */
describe('[ogGlass] filtros de refracción compartidos', () => {
  beforeEach(() => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ imports: [Anfitrion] });
  });

  afterEach(() => {
    // La directiva cuelga el SVG de filtros de document.body, fuera del
    // fixture: hay que retirarlo a mano para no filtrar estado al siguiente test.
    document.getElementById('og-refract-oscuro')?.closest('svg')?.remove();
  });

  function montarSuperficie(): void {
    const fixture = TestBed.createComponent(Anfitrion);
    fixture.detectChanges();
  }

  it('instala los dos filtros de refracción en el documento', () => {
    montarSuperficie();

    expect(document.getElementById('og-refract-oscuro'), 'falta og-refract-oscuro').not.toBeNull();
    expect(document.getElementById('og-refract-claro'), 'falta og-refract-claro').not.toBeNull();
  });

  it('el filtro oscuro desplaza con scale 6 y el claro con scale 4', () => {
    montarSuperficie();

    const desplazamientoOscuro = document
      .getElementById('og-refract-oscuro')
      ?.querySelector('feDisplacementMap');
    const desplazamientoClaro = document
      .getElementById('og-refract-claro')
      ?.querySelector('feDisplacementMap');

    expect(desplazamientoOscuro?.getAttribute('scale'), 'scale del filtro oscuro').toBe('6');
    expect(desplazamientoClaro?.getAttribute('scale'), 'scale del filtro claro').toBe('4');
  });

  it('montar una segunda superficie de vidrio no duplica los filtros', () => {
    montarSuperficie();
    montarSuperficie();

    // El invariante real es "un solo SVG contenedor con los dos filtros
    // dentro", no solo "ids sin repetir en algún lugar del documento".
    expect(document.querySelectorAll('svg').length, 'debe haber un único SVG contenedor').toBe(1);
    expect(document.querySelectorAll('#og-refract-oscuro').length).toBe(1);
    expect(document.querySelectorAll('#og-refract-claro').length).toBe(1);
  });
});
