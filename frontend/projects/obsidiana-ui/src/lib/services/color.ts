/**
 * Matemática de color pura para el sistema de temas (§3.1, spec §3.4).
 *
 * Interno de la librería: NO se exporta desde `public-api.ts`. Vive aquí y no
 * en `theme.service.ts` porque la fórmula WCAG tenía dos implementaciones
 * independientes en el repo (esta y la de `contraste.spec.ts`) — el mismo
 * problema de dos fuentes de verdad que ya se resolvió para el filtro de
 * refracción (Tarea 4), en otra forma. Ahora el arnés que juzga los colores y
 * el servicio que los deriva comparten una única fórmula.
 */

/** Umbral WCAG AA para texto normal. No subir buscando margen: AA es 4.5. */
export const OBJETIVO_AA = 4.5;

export function hexARgb(hex: string): [number, number, number] {
  const m = hex.trim().match(/^#([0-9a-fA-F]{6})$/);
  if (!m) throw new Error(`No es un hex sólido de 6 dígitos: "${hex}"`);
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Luminancia relativa WCAG (0..1) de un color hex. */
export function luminancia(hex: string): number {
  const canal = (c: number) => {
    const x = c / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  };
  const [r, g, b] = hexARgb(hex);
  return 0.2126 * canal(r) + 0.7152 * canal(g) + 0.0722 * canal(b);
}

/** Ratio de contraste WCAG entre dos colores hex (1..21). */
export function contraste(hexA: string, hexB: string): number {
  const la = luminancia(hexA);
  const lb = luminancia(hexB);
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

export function hexAHsl(hex: string): [number, number, number] {
  const [r, g, b] = hexARgb(hex).map((c) => c / 255) as [number, number, number];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h =
    max === r ? ((g - b) / d + (g < b ? 6 : 0)) / 6
    : max === g ? ((b - r) / d + 2) / 6
    : ((r - g) / d + 4) / 6;
  return [h, s, l];
}

export function hslAHex(h: number, s: number, l: number): string {
  const f = (n: number) => {
    const k = (n + h * 12) % 12;
    const a = s * Math.min(l, 1 - l);
    const v = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(255 * v);
  };
  return `#${[f(0), f(8), f(4)].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

/**
 * Baja (o sube) la luminancia de `hex` conservando hue y saturación hasta
 * cruzar `objetivo` de contraste contra `fondo`. Sobre fondo claro oscurece;
 * sobre fondo oscuro aclara. El negocio elige el color que quiera; esto
 * garantiza que se lea (spec §3.4).
 */
export function derivarLegible(hex: string, fondo: string, objetivo = OBJETIVO_AA): string {
  let [h, s, l] = hexAHsl(hex);
  for (let i = 0; i < 40; i++) {
    const candidato = hslAHex(h, s, l);
    if (contraste(candidato, fondo) >= objetivo) return candidato;
    // Sobre fondo claro hay que oscurecer; sobre fondo oscuro, aclarar.
    l += luminancia(fondo) > 0.5 ? -0.025 : 0.025;
    if (l <= 0 || l >= 1) break;
  }
  return hslAHex(h, s, Math.min(1, Math.max(0, l)));
}
