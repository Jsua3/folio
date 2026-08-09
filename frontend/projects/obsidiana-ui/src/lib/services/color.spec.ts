import { describe, expect, it } from 'vitest';
import { contraste, derivarLegible } from './color';

/**
 * Ancla la fórmula WCAG a valores verificados a mano, fuera del código.
 * `contraste.spec.ts` (el arnés de tokens) importa `contraste`/`luminancia`
 * de este mismo módulo: si esta fórmula se rompe, ese arnés deja de estar de
 * acuerdo con lo que `ThemeService` deriva, y estos casos son los que lo
 * detectan primero.
 */
describe('contraste — valores verificados a mano', () => {
  it('#6b7278 (--og-dv-6 anterior) sobre grafito ≈ 3.99 (por eso incumplía AA)', () => {
    expect(contraste('#6b7278', '#0b0d10')).toBeCloseTo(3.99, 2);
  });

  it('#8a563a (--og-dv-4 en tema claro) sobre papel ≈ 4.76', () => {
    expect(contraste('#8a563a', '#e8e4da')).toBeCloseTo(4.76, 2);
  });

  it('blanco sobre negro es el máximo teórico: 21', () => {
    expect(contraste('#ffffff', '#000000')).toBe(21);
  });

  it('un color contra sí mismo no tiene contraste: 1', () => {
    expect(contraste('#d6b57c', '#d6b57c')).toBe(1);
  });
});

describe('derivarLegible', () => {
  it('sobre fondo claro oscurece hasta cruzar AA (4.5)', () => {
    const derivado = derivarLegible('#d6b57c', '#e8e4da');
    expect(contraste(derivado, '#e8e4da')).toBeGreaterThanOrEqual(4.5);
  });

  it('sobre fondo oscuro aclara hasta cruzar AA (4.5) — rama no ejercida antes', () => {
    const original = '#402a1a';
    expect(contraste(original, '#0b0d10')).toBeLessThan(4.5); // de partida no cumple
    const derivado = derivarLegible(original, '#0b0d10');
    expect(contraste(derivado, '#0b0d10')).toBeGreaterThanOrEqual(4.5);
    expect(derivado).not.toBe(original);
  });

  it('converge con blanco y negro puros como tinte, en ambos temas', () => {
    expect(contraste(derivarLegible('#ffffff', '#e8e4da'), '#e8e4da')).toBeGreaterThanOrEqual(4.5);
    expect(contraste(derivarLegible('#000000', '#0b0d10'), '#0b0d10')).toBeGreaterThanOrEqual(4.5);
  });
});
