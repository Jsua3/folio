import { describe, expect, it } from 'vitest';
import { contraste } from '../lib/services/color';
import {
  type Capa,
  type Tema,
  bloqueDeRegla,
  componerPila,
  lavado,
  leerFuente,
  resolverToken,
  tokensDeTema,
} from '../../testing/superficies';

/**
 * Contraste de la tinta sobre las superficies REALES del sistema (§13.3.9).
 *
 * `contraste.spec.ts` mide toda la tinta contra `--og-bg-0` y sólo contra
 * `--og-bg-0`. Eso no es donde vive medio sistema: casi todo el texto de
 * Obsidiana se apoya sobre vidrio translúcido, que **compone** con lo que
 * tiene debajo en vez de taparlo. Cada capa cambia el color efectivo bajo el
 * texto, así que «AA verificado» sin componer quiere decir «AA verificado
 * sobre el fondo de la página».
 *
 * Tres hechos gobiernan este arnés, y los tres salieron de inventariar la
 * librería componente por componente:
 *
 * 1. **El fondo de página no es un color, es una banda.** `obsidiana.scss`
 *    pinta `linear-gradient(--og-bg-1, --og-bg-0)` más dos halos radiales.
 *    Medir contra `--og-bg-0` es medir su extremo más favorable. Por eso aquí
 *    cada pila se evalúa sobre TODAS las bases posibles y se exige AA en la
 *    peor: `--og-topbar` flota justo en la franja mala.
 *
 * 2. **`--og-surface-solid` no es una capa de vidrio, es un reset.** Vale 72%
 *    (oscuro) / 86% (claro) de la propia base, así que devuelve la
 *    composición a la banda de página tape lo que tape. La cabecera pegajosa
 *    de `og-table` y el listbox portado de `og-select` no necesitan que se
 *    enumere la profundidad que hay debajo.
 *
 * 3. **El orden de severidad NO se conserva entre temas.** En oscuro el
 *    vidrio aclara y erosiona la tinta clara; en claro el vidrio también
 *    aclara, pero como la tinta es oscura el contraste MEJORA. Lo que hace
 *    daño en claro son las capas que oscurecen: `--og-fill-muted`, los
 *    lavados champagne y los halos. El catálogo es la UNIÓN de los dos temas,
 *    no la intersección: una pila irrelevante en un tema es la peor del otro.
 */

/** `--og-gold` no depende del tema (triada del relleno): los lavados tampoco. */
const ORO = '#d6b57c';

/**
 * Bases posibles bajo cualquier pila, tomadas de la geometría real de
 * `obsidiana.scss`: `linear-gradient(--og-bg-1, --og-bg-0)` con
 * `--og-halo-1` en `80% -10%` (arriba-derecha, sobre el extremo `--og-bg-1`)
 * y `--og-halo-2` en `-10% 100%` (abajo-izquierda, sobre el extremo
 * `--og-bg-0`). Cada halo sólo se combina con el extremo que de verdad cubre:
 * `bg-0 + halo-1` y `bg-1 + halo-2` son esquinas OPUESTAS y no existen.
 * Enumerarlas inflaría el arnés con casos imposibles, que es la otra forma de
 * que un instrumento deje de ser evidencia.
 *
 * Los halos se componen a su alfa de centro, que es su punto más fuerte: el
 * peor caso, que es lo que hay que exigir.
 *
 * **Esto aplica a TODOS los componentes, no sólo a los del borde de la
 * página:** el fondo lleva `background-attachment: fixed`, así que la banda
 * no se desplaza con el contenido — al hacer scroll, cualquier tarjeta pasa
 * por debajo de cualquier punto del degradado y de los dos halos.
 */
function basesPosibles(
  tokens: Map<string, string>,
  anclaje: Anclaje,
): { nombre: string; hex: string }[] {
  const arriba = {
    nombre: '--og-bg-1 + --og-halo-1',
    hex: componerPila(['--og-bg-1', '--og-halo-1'], tokens),
  };
  const abajo = {
    nombre: '--og-bg-0 + --og-halo-2',
    hex: componerPila(['--og-bg-0', '--og-halo-2'], tokens),
  };
  const lisas = ['--og-bg-0', '--og-bg-1'].map((f) => ({
    nombre: f,
    hex: componerPila([f], tokens),
  }));
  if (anclaje === 'arriba') return [arriba, lisas[1]];
  if (anclaje === 'abajo') return [abajo, lisas[0]];
  return [...lisas, arriba, abajo];
}

/**
 * Dónde puede estar el componente respecto de la banda de fondo.
 *
 * `libre` es lo normal: el componente hace scroll con el contenido, así que
 * con `background-attachment: fixed` pasa por debajo de TODOS los puntos de
 * la banda y hay que exigirle el peor.
 *
 * `arriba` y `abajo` son para componentes con `position: fixed` anclados a un
 * borde del viewport: nunca alcanzan el extremo contrario. No es una
 * comodidad para ahorrarse contraste — es geometría, y se verificó componente
 * por componente antes de usarla. `og-tabs-bottom`
 * (`bottom: calc(10px + safe-area)`) y `og-toast`
 * (`bottom: calc(16px + safe-area)`) son los dos únicos sitios donde
 * `--og-ink-faint` se apoya en vidrio fuerte, y los dos están clavados al
 * borde inferior, es decir sobre el extremo `--og-bg-0` del degradado. Si
 * alguno dejara de ser `fixed`, este anclaje deja de valer.
 */
type Anclaje = 'libre' | 'arriba' | 'abajo';

interface Superficie {
  /** Nombre corto para los mensajes de error. */
  clave: string;
  /** Capas SOBRE la base, de la más externa a la más interna. */
  capas: readonly (string | Capa)[];
  /** Dónde ocurre de verdad. Si esto queda vacío, la pila sobra. */
  donde: string;
  /** Tokens de tinta que se apoyan aquí, del inventario de la librería. */
  tintas: readonly string[];
  /** Posición respecto de la banda de fondo. Por defecto, la conservadora. */
  anclaje?: Anclaje;
}

/**
 * Catálogo de superficies. Es un inventario EXPLÍCITO, igual que
 * `RESALTADOS_DE_TECLADO` en `roles-de-token.spec.ts`, y por la misma razón:
 * ninguna expresión regular sabe deducir la anidación real de un componente
 * dentro de otro. Cada entrada se ganó leyendo dónde se usa el componente en
 * los cinco productos, no suponiendo.
 *
 * Sólo se cataloga lo que ocurre EN PRODUCTO. La cuarta capa de vidrio
 * (`.lab__menu-link:hover`) existe únicamente en `/_lab` y se deja fuera a
 * propósito: `og-menu` todavía no tiene consumidores en las cinco apps.
 */
const SUPERFICIES: readonly Superficie[] = [
  {
    clave: 'V1 · un vidrio tenue',
    capas: ['--og-glass-bg'],
    donde: 'og-card, og-kpi dentro de su tarjeta, celdas de og-table, og-chart-frame, og-upload-drop, og-toggle',
    tintas: ['--og-ink', '--og-ink-dim', '--og-ink-faint', '--og-gold-text', '--og-dv-3', '--og-dv-4'],
  },
  {
    clave: 'V2 · vidrio fuerte (= dos tenues), con scroll',
    capas: ['--og-glass-bg-strong'],
    donde: 'og-card strong, og-progress-liquid, og-topbar compactada — hacen scroll o cuelgan del borde superior',
    tintas: ['--og-ink', '--og-ink-dim'],
  },
  {
    clave: 'V2b · vidrio fuerte anclado al borde inferior',
    capas: ['--og-glass-bg-strong'],
    anclaje: 'abajo',
    donde: 'og-tabs-bottom (destino inactivo) y og-toast (glifo de cerrar): los dos únicos sitios donde --og-ink-faint se apoya en vidrio fuerte, y los dos son position: fixed contra el borde inferior',
    tintas: ['--og-ink', '--og-ink-dim', '--og-ink-faint'],
  },
  {
    clave: 'V3 · fuerte + tenue (= tres tenues)',
    capas: ['--og-glass-bg-strong', '--og-glass-bg'],
    donde: 'pastilla de cita de og-chat, desbordamiento de og-tabs-bottom, og-stepper en el onboarding de Atrio, og-segmented dentro de og-card strong',
    tintas: ['--og-ink', '--og-ink-dim', '--og-gold-text'],
  },
  {
    clave: 'RESET · superficie sólida',
    capas: ['--og-surface-solid'],
    donde: 'cabecera pegajosa de og-table, listbox portado de og-select',
    tintas: ['--og-ink', '--og-ink-dim', '--og-ink-faint', '--og-gold-text'],
  },
  {
    clave: 'MV0 · velo + panel de superposición',
    capas: ['--og-veil', '--og-surface-solid'],
    donde: 'og-modal, og-sheet, og-command-bar: títulos, cuerpo, etiquetas y ayudas de og-input/og-select',
    tintas: ['--og-ink', '--og-ink-dim', '--og-ink-faint', '--og-gold-text'],
  },
  {
    clave: 'MV1 · velo + panel + control',
    capas: ['--og-veil', '--og-surface-solid', '--og-glass-bg'],
    donde: 'og-input y disparador de og-select DENTRO de un og-modal (Folio/clientes.ts, Folio/cotizaciones.ts)',
    tintas: ['--og-ink', '--og-ink-dim', '--og-ink-faint'],
  },
  {
    clave: 'MV1f · disparador de og-select en hover o desplegado',
    capas: ['--og-veil', '--og-surface-solid', '--og-glass-bg-strong'],
    donde: 'og-select conserva el realce de fondo que se quitó de og-input (`:hover` y `[aria-expanded="true"]`), y el texto «Selecciona…» sigue visible mientras el desplegable está abierto',
    tintas: ['--og-ink', '--og-ink-dim', '--og-ink-faint'],
  },
  {
    clave: 'C1 · lavado champagne en la ⌘K',
    capas: ['--og-veil', '--og-surface-solid', lavado(ORO, 12)],
    donde: 'og-command-bar: la fila --active, que en el bloque @empty está SIEMPRE activa',
    tintas: ['--og-ink', '--og-ink-faint'],
  },
  {
    clave: 'C2 · lavado champagne en la barra de tabs',
    capas: ['--og-glass-bg-strong', lavado(ORO, 12)],
    donde: 'og-tabs-bottom: el destino activo, en las cinco apps y en toda pantalla móvil',
    tintas: ['--og-gold-text'],
  },
  {
    clave: 'C3 · lavado champagne en el listbox',
    capas: ['--og-surface-solid', lavado(ORO, 12)],
    donde: 'og-select: fila resaltada, y el peor combinado — elegida Y resaltada a la vez',
    tintas: ['--og-ink', '--og-gold-text'],
  },
  {
    clave: 'C4 · burbuja del usuario en og-chat',
    capas: ['--og-glass-bg', lavado(ORO, 13)],
    donde: 'og-chat: la burbuja propia',
    tintas: ['--og-ink'],
  },
  {
    clave: 'C5 · og-upload-drop con archivo encima',
    capas: [lavado(ORO, 8)],
    donde: 'og-upload-drop en --over: el momento firma de Savia, y sólo existe cuando el usuario está mirando',
    tintas: ['--og-ink', '--og-ink-faint', '--og-gold-text'],
  },
  {
    clave: 'F1 · fila de og-table en hover',
    capas: ['--og-glass-bg', '--og-fill-muted'],
    // Sólo --og-ink: la fila del estado vacío, que es la única de la tabla
    // pintada con --og-ink-faint, quedó excluida del hover (og-table usa
    // `tbody tr:not(.og-table__fila-vacia):hover`). Si alguien reintroduce
    // tinta débil aquí, este catálogo tiene que enterarse.
    donde: 'og-table: `tbody tr:hover` sobre filas de datos, que usan --og-ink',
    tintas: ['--og-ink'],
  },
];

interface Medida {
  superficie: string;
  tinta: string;
  base: string;
  hexSuperficie: string;
  ratio: number;
}

/** Para cada (superficie, tinta) devuelve la medida sobre la PEOR base. */
function medirPeorCaso(tema: Tema): Medida[] {
  const tokens = tokensDeTema(tema);
  const medidas: Medida[] = [];

  for (const superficie of SUPERFICIES) {
    const bases = basesPosibles(tokens, superficie.anclaje ?? 'libre');
    for (const tinta of superficie.tintas) {
      const hexTinta = resolverToken(tinta, tokens);
      let peor: Medida | null = null;
      for (const base of bases) {
        const hexSuperficie = componerPila([base.hex, ...superficie.capas], tokens);
        const ratio = contraste(hexTinta, hexSuperficie);
        if (peor === null || ratio < peor.ratio) {
          peor = { superficie: superficie.clave, tinta, base: base.nombre, hexSuperficie, ratio };
        }
      }
      medidas.push(peor!);
    }
  }
  return medidas;
}

function informe(fallos: Medida[]): string {
  const filas = fallos
    .sort((a, b) => a.ratio - b.ratio)
    .map(
      (f) =>
        `  ${f.ratio.toFixed(2)}:1  ${f.tinta.padEnd(16)} sobre ${f.superficie}` +
        `  [base ${f.base} → ${f.hexSuperficie}]`,
    )
    .join('\n');
  return `${fallos.length} par(es) tinta/superficie por debajo de AA (4.5:1):\n${filas}`;
}

describe.each(['oscuro', 'claro'] as const)('tinta sobre vidrio compuesto — tema %s', (tema) => {
  const medidas = medirPeorCaso(tema);

  it('toda la tinta cumple AA sobre la superficie real donde se apoya, en su peor base', () => {
    const fallos = medidas.filter((m) => m.ratio < 4.5);
    expect(fallos, informe(fallos)).toEqual([]);
  });

  it('el catálogo mide algo: cada superficie declarada aporta al menos una medida', () => {
    for (const superficie of SUPERFICIES) {
      const suyas = medidas.filter((m) => m.superficie === superficie.clave);
      expect(
        suyas.length,
        `${superficie.clave} no aportó ninguna medida: ¿se quedó sin tintas declaradas?`,
      ).toBeGreaterThan(0);
    }
  });
});

/**
 * El catálogo de arriba codifica las pilas A MANO. Eso lo hace preciso y
 * también frágil: si un componente cambia el fondo que declara, el catálogo
 * sigue midiendo la pila vieja y el arnés se queda **verde midiendo una
 * ficción**. Se comprobó por mutación: devolver el panel de `og-modal` a
 * `--og-glass-bg-strong` dejaba los 173 tests en verde.
 *
 * Estos anclajes atan cada afirmación del catálogo al fuente del componente.
 * Es la misma técnica que `RESALTADOS_DE_TECLADO` en `roles-de-token.spec.ts`,
 * y por la misma razón: si el selector desaparece, el test falla ruidosamente
 * en vez de quedarse sin nada que vigilar.
 */
const ANCLAJES: readonly {
  archivo: string;
  selector: string;
  /** Declaración que el catálogo da por supuesta. */
  exige: RegExp;
  porque: string;
}[] = [
  {
    archivo: 'lib/components/modal.component.ts',
    selector: '.og-modal__panel',
    exige: /background:\s*var\(--og-surface-solid\)/,
    porque: 'MV0 y MV1 suponen que el panel del modal es un RESET, no otra capa de vidrio',
  },
  {
    archivo: 'lib/components/sheet.component.ts',
    selector: '.og-sheet__panel',
    exige: /background:\s*var\(--og-surface-solid\)/,
    porque: 'MV0 cubre og-sheet con la misma pila que og-modal',
  },
  {
    archivo: 'lib/components/command-bar.component.ts',
    selector: '.og-cmdk__panel',
    exige: /background:\s*var\(--og-surface-solid\)/,
    porque: 'MV0 y C1 suponen panel de reset bajo el lavado champagne de la fila activa',
  },
  {
    archivo: 'lib/components/select.component.ts',
    selector: '.og-select__lista',
    exige: /background:\s*var\(--og-surface-solid\)/,
    porque: 'RESET y C3 miden el listbox portado sobre superficie sólida',
  },
  {
    archivo: 'lib/components/table.component.ts',
    selector: 'th',
    exige: /background:\s*var\(--og-surface-solid\)/,
    porque: 'RESET mide la cabecera pegajosa de og-table',
  },
  {
    archivo: 'lib/components/table.component.ts',
    selector: '.og-table__scroll',
    exige: /background:\s*var\(--og-glass-bg\)/,
    porque: 'V1 y F1 miden las celdas sobre el vidrio del contenedor de scroll',
  },
  {
    archivo: 'lib/components/input.component.ts',
    selector: '.og-field__control',
    exige: /background:\s*var\(--og-glass-bg\)/,
    porque: 'MV1 mide el control de og-input sobre vidrio tenue',
  },
  {
    archivo: 'lib/components/tabs-bottom.component.ts',
    selector: '.og-tabs',
    exige: /background:\s*var\(--og-glass-bg-strong\)/,
    porque: 'V2b mide el destino inactivo sobre la barra de vidrio fuerte',
  },
  {
    archivo: 'lib/components/toast.component.ts',
    selector: '.og-toast',
    exige: /background:\s*var\(--og-glass-bg-strong\)/,
    porque: 'V2b mide el glifo de cerrar sobre el vidrio fuerte del aviso',
  },
];

/**
 * Afirmaciones NEGATIVAS: cosas que el catálogo da por AUSENTES. Sin esto,
 * reintroducir un realce de fondo deja el arnés verde porque la pila que
 * volvería a existir no está catalogada.
 */
const AUSENCIAS: readonly {
  archivo: string;
  selector: string;
  prohibe: RegExp;
  porque: string;
}[] = [
  {
    archivo: 'lib/components/input.component.ts',
    selector: '.og-field__control:hover:not(:disabled)',
    prohibe: /background:/,
    porque:
      'subir el FONDO en hover reintroduce la pila velo+panel+control-fuerte, que ninguna ' +
      'recalibración de tinta salva; el realce va al borde',
  },
  {
    archivo: 'lib/components/input.component.ts',
    selector: '.og-field__control:focus',
    prohibe: /background:/,
    porque:
      'el placeholder sigue visible mientras el campo está enfocado y vacío: subir el fondo ' +
      'ahí era el peor par del sistema. El anillo de foco ya es el indicador',
  },
];

describe('el catálogo no puede despegarse de los componentes', () => {
  it.each(ANCLAJES)('$archivo · $selector sostiene el catálogo', ({ archivo, selector, exige, porque }) => {
    const bloque = bloqueDeRegla(leerFuente(archivo), selector);
    expect(bloque, `no existe la regla ${selector} en ${archivo}: ¿se renombró?`).not.toBeNull();
    expect(
      exige.test(bloque!),
      `${archivo} · ${selector} ya no declara ${exige.source}.\n` +
        `El catálogo de contraste-vidrio.spec.ts lo da por supuesto: ${porque}.\n` +
        'Actualiza el catálogo O revierte el componente — pero no dejes que midan cosas distintas.',
    ).toBe(true);
  });

  it.each(AUSENCIAS)('$archivo · $selector no reintroduce lo prohibido', ({ archivo, selector, prohibe, porque }) => {
    const bloque = bloqueDeRegla(leerFuente(archivo), selector);
    expect(bloque, `no existe la regla ${selector} en ${archivo}: ¿se renombró?`).not.toBeNull();
    expect(
      prohibe.test(bloque!),
      `${archivo} · ${selector} volvió a declarar ${prohibe.source}: ${porque}.`,
    ).toBe(false);
  });

  it('og-tabs-bottom y og-toast siguen anclados al borde INFERIOR (lo exige el anclaje "abajo")', () => {
    for (const [archivo, selector] of [
      ['lib/components/tabs-bottom.component.ts', '.og-tabs'],
      ['lib/components/toast.component.ts', '.og-toasts'],
    ]) {
      const bloque = bloqueDeRegla(leerFuente(archivo), selector);
      expect(bloque, `no existe la regla ${selector} en ${archivo}`).not.toBeNull();
      expect(
        /position:\s*fixed/.test(bloque!) && /(?<![\w-])bottom:/.test(bloque!),
        `${archivo} · ${selector} ya no es position: fixed contra el borde inferior. ` +
          'V2b mide --og-ink-faint contra la base de ABAJO por eso; si el componente puede ' +
          'llegar arriba, la superficie que le toca es otra y el catálogo miente.',
      ).toBe(true);
    }
  });
});

describe('el catálogo de superficies se mantiene honesto', () => {
  it('ninguna superficie se declara sin decir dónde ocurre', () => {
    const mudas = SUPERFICIES.filter((s) => s.donde.trim().length === 0);
    expect(
      mudas.map((s) => s.clave),
      'una pila sin uso real es una pila que sobra: bórrala o documenta dónde ocurre',
    ).toEqual([]);
  });

  it('las claves de superficie son únicas (si no, medirPeorCaso agrupa mal)', () => {
    const claves = SUPERFICIES.map((s) => s.clave);
    expect(new Set(claves).size).toBe(claves.length);
  });
});
