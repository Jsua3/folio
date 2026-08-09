import { describe, expect, it } from 'vitest';
import { contraste } from '../lib/services/color';
import { OG_FONDO_RESPALDO } from '../lib/services/theme.service';
import { extraerBloqueClaro, resolverToken, tokensDeTema } from '../../testing/superficies';

/**
 * Tokens que se usan como TEXTO o como línea fina y deben cumplir AA (4.5:1)
 * contra el fondo de su tema.
 *
 * Ojo con la categoría: aquí van tokens de TINTA. Los de RELLENO no —ni
 * `--og-gold` ni `--og-tint-accent`—, porque exigirles contraste de texto
 * obliga a oscurecer un relleno que se ve perfectamente sobre su superficie
 * (pasó una vez: el agua del anillo líquido, momento firma de Cauce, terminó
 * en marrón). A esos los protege una regla ESTRUCTURAL en
 * `roles-de-token.spec.ts` que prohíbe usarlos crudos como `color:`, y su
 * pareja de tinta (`--og-gold-text`, `--og-tint-accent-text`) es la que sí
 * responde por la legibilidad.
 *
 * Aquí NO hay exenciones. Hubo una para `--og-ink-faint` ("rol decorativo:
 * texto deshabilitado, marcas de agua") que no describía sus usos reales:
 * cabeceras de columna de og-table, la etiqueta de og-kpi, las etiquetas de
 * los destinos inactivos de og-tabs-bottom, las etiquetas de paso del
 * stepper, los textos de ayuda de og-input y de la ⌘K, y el glifo de cerrar
 * del toast. Todo eso es texto que se lee. Peor: la exención se verificaba
 * con `toBeLessThan(4.5)`, así que ARREGLAR el color rompía el arnés — el
 * test fijaba el incumplimiento en vez de vigilarlo. Si algún día aparece un
 * rol de verdad decorativo, será un token nuevo con ese nombre, no una
 * excepción a esta lista.
 */
const SOBRE_FONDO_AA = [
  '--og-ink',
  '--og-ink-dim',
  '--og-ink-faint',
  '--og-dv-1',
  '--og-dv-2',
  '--og-dv-3',
  '--og-dv-4',
  '--og-dv-5',
  '--og-dv-6',
  '--og-gold-text',
  '--og-focus',
];

/**
 * `--og-ink-faint` ya cumple AA, pero su razón de ser es ser el escalón MÁS
 * TENUE de la jerarquía de tinta. Sin este par de tests, "subir el contraste"
 * en una pasada futura podría empujarlo hasta igualar a `--og-ink-dim` y dejar
 * la jerarquía de tres niveles en dos, sin que nada se pusiera rojo.
 */
function jerarquiaDeTinta(tokens: Map<string, string>, fondo: string): void {
  const faint = contraste(resolverToken('--og-ink-faint', tokens), fondo);
  const dim = contraste(resolverToken('--og-ink-dim', tokens), fondo);
  expect(
    faint,
    `--og-ink-faint da ${faint.toFixed(2)}:1 y --og-ink-dim ${dim.toFixed(2)}:1: ` +
      `faint debe quedar por debajo de dim o la jerarquía de tinta se aplana.`,
  ).toBeLessThan(dim);
}

describe('contraste de tokens — tema oscuro', () => {
  const tokens = tokensDeTema('oscuro');
  const fondo = resolverToken('--og-bg-0', tokens);

  it.each(SOBRE_FONDO_AA)('%s cumple AA sobre --og-bg-0', (token) => {
    const ratio = contraste(resolverToken(token, tokens), fondo);
    expect(ratio, `${token} da ${ratio.toFixed(2)}:1 sobre ${fondo}`).toBeGreaterThanOrEqual(4.5);
  });

  it('--og-ink-faint sigue siendo más tenue que --og-ink-dim', () => {
    jerarquiaDeTinta(tokens, fondo);
  });
});

describe('contraste de tokens — tema claro', () => {
  const tokens = tokensDeTema('claro');
  const fondo = resolverToken('--og-bg-0', tokens);

  it.each(SOBRE_FONDO_AA)('%s cumple AA sobre --og-bg-0', (token) => {
    const ratio = contraste(resolverToken(token, tokens), fondo);
    expect(ratio, `${token} da ${ratio.toFixed(2)}:1 sobre ${fondo}`).toBeGreaterThanOrEqual(4.5);
  });

  it('--og-ink-faint sigue siendo más tenue que --og-ink-dim', () => {
    jerarquiaDeTinta(tokens, fondo);
  });
});

describe('el respaldo de fondo del ThemeService no se despega de los tokens', () => {
  /**
   * `ThemeService.fondoActual()` necesita un hex literal cuando
   * `getComputedStyle` no resuelve `--og-bg-0` (SSR, jsdom). Ese par de
   * literales era una segunda fuente de verdad sin nada que la vigilara: si
   * alguien recalibrara el papel o el grafito en `_tokens.scss`, el tinte de
   * un tenant se derivaría contra un fondo que ya no existe y podría quedar
   * ilegible sin que ningún test se quejara.
   */
  it.each(['oscuro', 'claro'] as const)(
    'OG_FONDO_RESPALDO.%s es exactamente --og-bg-0 de ese tema',
    (tema) => {
      expect(OG_FONDO_RESPALDO[tema]).toBe(resolverToken('--og-bg-0', tokensDeTema(tema)));
    },
  );
});

describe('paridad de roles entre temas', () => {
  const ROLES_OBLIGATORIOS = [
    '--og-veil', '--og-veil-blur', '--og-surface-solid', '--og-specular',
    '--og-specular-blend', '--og-shimmer', '--og-refract', '--og-refract-fin',
    '--og-knob', '--og-grid', '--og-focus', '--og-halo-1', '--og-halo-2',
    '--og-gold-text', '--og-glass-saturate', '--og-shadow-color',
    '--og-fill-muted', '--og-glass-border-fuerte',
  ];

  it('todo rol dependiente del tema está definido en claro, no heredado por accidente', () => {
    const claro = extraerBloqueClaro();
    for (const rol of ROLES_OBLIGATORIOS) {
      expect(claro.has(rol), `${rol} falta en [data-og-tema='claro']`).toBe(true);
    }
  });
});

describe('triada del relleno champagne no se desdobla por tema', () => {
  /**
   * --og-gold, --og-gold-deep y --og-gold-ink son el MISMO relleno solido
   * (boton champagne, indicador del segmented, punto del stepper, pista del
   * toggle...) y siempre llevan --og-gold-ink encima como texto, que ya es
   * oscuro en los dos temas. Por eso ninguno de los tres depende del tema:
   * si [data-og-tema='claro'] redefine --og-gold-deep, el degradado del
   * relleno termina en marron y se lee como un boton biselado de 2008 sobre
   * el papel claro (regresion real de la Tarea 2, D-0xx). Lo que SI cambia
   * por tema es --og-gold-text (el acento como texto/tinta, no relleno) —
   * por eso queda fuera de esta lista.
   */
  const TRIADA_RELLENO = ['--og-gold', '--og-gold-deep', '--og-gold-ink'];

  it.each(TRIADA_RELLENO)('%s resuelve al mismo valor en oscuro y en claro', (token) => {
    const oscuro = resolverToken(token, tokensDeTema('oscuro'));
    const claro = resolverToken(token, tokensDeTema('claro'));
    expect(
      claro,
      `${token} da ${claro} en claro pero ${oscuro} en oscuro: la triada del relleno ` +
        `champagne no debe desdoblarse por tema (ver comentario junto a --og-gold en ` +
        `:root, _tokens.scss). Si de verdad necesitas una variante clara, es un token ` +
        `nuevo con otro rol — no una redefinicion de este.`,
    ).toBe(oscuro);
  });

  it('--og-gold-deep no se redefine dentro de [data-og-tema=\'claro\'] (debe heredar de :root)', () => {
    const claro = extraerBloqueClaro();
    expect(
      claro.has('--og-gold-deep'),
      '--og-gold-deep aparece redefinido en [data-og-tema=\'claro\']: borralo, no lo ' +
        'iguales a mano — la ausencia es la que documenta que pertenece a la triada de ' +
        'relleno que no depende del tema (si alguien lo reintroduce identico, invita a ' +
        '"corregirlo" mas adelante y a repetir la regresion de la Tarea 2).',
    ).toBe(false);
  });
});
