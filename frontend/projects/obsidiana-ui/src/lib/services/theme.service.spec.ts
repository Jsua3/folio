import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { contraste } from './color';
import { OG_PROJECT_TONES, ThemeService } from './theme.service';

function crear(): ThemeService {
  TestBed.configureTestingModule({});
  return TestBed.inject(ThemeService);
}

describe('ThemeService', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    document.documentElement.removeAttribute('data-og-tema');
    document.documentElement.style.cssText = '';
    TestBed.resetTestingModule();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('sin elección previa no reporta tema y el efectivo sigue al DOM', () => {
    const s = crear();
    expect(s.tema()).toBeNull();
    expect(s.temaEfectivo()).toBe('oscuro');
  });

  it('restaura la elección persistida al construirse, sin que nadie llame a setTema', () => {
    // El escenario real: recargar la página con `claro` ya guardado. Antes del
    // fix el servicio reportaba 'claro' y el DOM se quedaba oscuro para
    // siempre — no era un parpadeo, era una desincronía permanente.
    localStorage.setItem('og-tema', 'claro');
    const s = crear();
    expect(document.documentElement.getAttribute('data-og-tema')).toBe('claro');
    expect(s.tema()).toBe('claro');
    expect(s.temaEfectivo()).toBe('claro');
  });

  it('sin elección persistida no ensucia el DOM al construirse', () => {
    crear();
    expect(document.documentElement.hasAttribute('data-og-tema')).toBe(false);
  });

  it('setTema("claro") estampa el atributo y persiste la elección', () => {
    const s = crear();
    s.setTema('claro');
    expect(document.documentElement.getAttribute('data-og-tema')).toBe('claro');
    expect(localStorage.getItem('og-tema')).toBe('claro');
    expect(s.temaEfectivo()).toBe('claro');
  });

  it('setTema("oscuro") quita el atributo', () => {
    const s = crear();
    s.setTema('claro');
    s.setTema('oscuro');
    expect(document.documentElement.hasAttribute('data-og-tema')).toBe(false);
    expect(s.temaEfectivo()).toBe('oscuro');
  });

  it('una elección explícita anula el valor de sesión del script inline', () => {
    sessionStorage.setItem('og-tema-sesion', 'claro');
    const s = crear();
    s.setTema('oscuro');
    expect(sessionStorage.getItem('og-tema-sesion')).toBeNull();
  });

  it('si localStorage lanza, el atributo del DOM se aplica igual', () => {
    const s = crear();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('almacenamiento bloqueado (modo privado, cuota, etc.)');
    });

    expect(() => s.setTema('claro')).not.toThrow();
    expect(document.documentElement.getAttribute('data-og-tema')).toBe('claro');
    expect(s.temaEfectivo()).toBe('claro');
  });

  it('rechaza un hex inválido sin romper la página', () => {
    const s = crear();
    s.applyAccent('rojo');
    expect(s.accent()).toBeNull();
  });

  it('deriva un tinte legible: el texto derivado es más oscuro y cumple AA (>= 4.5:1) en tema claro', () => {
    const s = crear();
    s.setTema('claro');
    s.applyAccent('#d6b57c');
    const raiz = document.documentElement.style;
    expect(raiz.getPropertyValue('--og-tint-accent').trim()).toBe('#d6b57c');
    const derivado = raiz.getPropertyValue('--og-tint-accent-text').trim();
    expect(derivado).toMatch(/^#[0-9a-f]{6}$/i);
    expect(derivado.toLowerCase()).not.toBe('#d6b57c');
    // Formato y "distinto del original" no bastan: el punto de la tarea es
    // que el resultado LEE. Un refactor que invirtiera el signo o bajara el
    // tope de iteraciones seguiría pasando las dos aserciones de arriba.
    expect(contraste(derivado, '#e8e4da')).toBeGreaterThanOrEqual(4.5);
  });

  it('deriva un tinte legible en tema oscuro aclarando (rama nunca antes ejercida)', () => {
    const s = crear(); // tema por defecto: oscuro
    const original = '#402a1a'; // café oscuro: 1.45:1 sobre grafito, no cumple AA
    s.applyAccent(original);
    const raiz = document.documentElement.style;
    const derivado = raiz.getPropertyValue('--og-tint-accent-text').trim();
    expect(derivado.toLowerCase()).not.toBe(original);
    expect(contraste(derivado, '#0b0d10')).toBeGreaterThanOrEqual(4.5);
  });

  it('un tono de PROYECTO se re-resuelve al cambiar de tema, no se congela en el hex anterior', () => {
    const s = crear(); // tema por defecto: oscuro
    s.applyProjectTone('atrio');
    expect(document.documentElement.style.getPropertyValue('--og-tint-accent').trim()).toBe(
      OG_PROJECT_TONES.atrio.oscuro,
    );

    s.setTema('claro');

    // Antes del fix se quedaba clavado en el hex de oscuro: anulaba el
    // propósito de tener un valor distinto por tema en OG_PROJECT_TONES.
    expect(document.documentElement.style.getPropertyValue('--og-tint-accent').trim()).toBe(
      OG_PROJECT_TONES.atrio.claro,
    );
  });

  it('un hex de TENANT no cambia con el tema; solo se re-deriva su variante de texto', () => {
    const s = crear(); // tema por defecto: oscuro
    s.applyAccent('#d6b57c');
    const textoOscuro = document.documentElement.style.getPropertyValue('--og-tint-accent-text').trim();

    s.setTema('claro');

    expect(document.documentElement.style.getPropertyValue('--og-tint-accent').trim()).toBe('#d6b57c');
    const textoClaro = document.documentElement.style.getPropertyValue('--og-tint-accent-text').trim();
    expect(textoClaro).not.toBe(textoOscuro);
  });

  it('los cinco tonos de firma existen y el proyecto 02 se llama savia', () => {
    expect(Object.keys(OG_PROJECT_TONES).sort()).toEqual(
      ['atrio', 'cauce', 'folio', 'pulso', 'savia'],
    );
    expect((OG_PROJECT_TONES as unknown as Record<string, string>)['claro']).toBeUndefined();
  });
});
