import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * El escaneo arranca en `src/`, no en `lib/`: la hoja global
 * `src/styles/obsidiana.scss` es justamente donde vive el `:focus-visible`
 * que el primer test de este arnés existe para proteger, y arrancando en
 * `lib/` quedaba fuera del barrido.
 */
const RAIZ = dirname(dirname(fileURLToPath(import.meta.url)));

/**
 * `_tokens.scss` es la fuente de verdad, no un consumidor: ahí
 * `--og-focus: var(--og-gold)` y `--og-glass-border: rgba(var(--og-glass-tint), …)`
 * son correctos POR DEFINICIÓN. Es la única exclusión, y es estructural.
 */
const FUENTE_DE_VERDAD = 'styles/_tokens.scss';

/**
 * Exclusiones TEMPORALES: componentes con un defecto de rol de token conocido
 * y pendiente, cada uno resuelto en su propia tarea.
 */
const EXCLUIDOS_TEMPORALES: string[] = [];

interface ArchivoFuente {
  ruta: string; // relativa a src/, para mensajes de error legibles
  rutaAbsoluta: string;
  contenido: string;
}

/** Recorre src/** recogiendo .ts y .scss; salta los *.spec.ts (no tienen CSS). */
function recogerArchivos(dir: string, acc: ArchivoFuente[] = []): ArchivoFuente[] {
  for (const nombre of readdirSync(dir)) {
    const rutaAbsoluta = join(dir, nombre);
    const info = statSync(rutaAbsoluta);
    if (info.isDirectory()) {
      recogerArchivos(rutaAbsoluta, acc);
    } else if (/\.(ts|scss)$/.test(nombre) && !nombre.endsWith('.spec.ts')) {
      const ruta = relative(RAIZ, rutaAbsoluta).replace(/\\/g, '/');
      if (ruta === FUENTE_DE_VERDAD) continue;
      acc.push({ ruta, rutaAbsoluta, contenido: readFileSync(rutaAbsoluta, 'utf8') });
    }
  }
  return acc;
}

const ARCHIVOS = recogerArchivos(RAIZ);

function estaExcluido(archivo: ArchivoFuente): boolean {
  return EXCLUIDOS_TEMPORALES.some((nombre) => archivo.ruta.endsWith(nombre));
}

/**
 * Resaltados que siguen al teclado: la fila sobre la que "está" el cursor
 * dentro de una lista, mientras el foco real se queda en otro elemento.
 *
 * No es lo mismo que un estado de navegación (`og-tabs-bottom`, `og-stepper`):
 * aquellos dicen *dónde estás* y se acompañan de un cambio de tinta; estos son
 * el ÚNICO indicador de foco que ve el usuario, así que WCAG 1.4.11 les exige
 * 3:1 contra su propia superficie. Un lavado translúcido no puede llegar: el
 * champagne al 12% sobre el panel del listbox da **1,21:1 en oscuro y 1,06:1
 * en claro** (medido con `lib/services/color.ts`), y el techo matemático de un
 * lavado al 12% está por debajo de 1,15:1 — es un defecto estructural, no de
 * calibración. El lavado se queda porque es bonito; lo que responde por la
 * visibilidad es el anillo.
 *
 * La lista es un inventario explícito porque ninguna expresión regular sabe
 * distinguir "cursor que sigue al teclado" de "pestaña activa". Si aparece un
 * tercero, se añade aquí y el test lo obliga a llevar anillo.
 */
const RESALTADOS_DE_TECLADO = [
  { archivo: 'lib/components/select.component.ts', selector: '.og-select__opcion--resaltada' },
  { archivo: 'lib/components/command-bar.component.ts', selector: '.og-cmdk__item--active' },
];

/** Devuelve el cuerpo `{…}` de una regla CSS, contando llaves (no depende del formato). */
function bloqueDeRegla(contenido: string, selector: string): string | null {
  const i = contenido.indexOf(`${selector} {`);
  if (i < 0) return null;
  const abre = contenido.indexOf('{', i);
  let profundidad = 0;
  for (let j = abre; j < contenido.length; j++) {
    if (contenido[j] === '{') profundidad++;
    else if (contenido[j] === '}' && --profundidad === 0) return contenido.slice(abre + 1, j);
  }
  return null;
}

interface Violacion {
  ruta: string;
  linea: number;
  texto: string;
}

/** Busca un patron linea por linea en todos los archivos, saltando los excluidos. */
function buscarViolaciones(patron: RegExp): Violacion[] {
  const violaciones: Violacion[] = [];
  for (const archivo of ARCHIVOS) {
    if (estaExcluido(archivo)) continue;
    archivo.contenido.split('\n').forEach((linea, indice) => {
      if (patron.test(linea)) {
        violaciones.push({ ruta: archivo.ruta, linea: indice + 1, texto: linea.trim() });
      }
    });
  }
  return violaciones;
}

function reportar(violaciones: Violacion[], comoArreglar: string): string {
  const detalle = violaciones.map((v) => `  ${v.ruta}:${v.linea}  ${v.texto}`).join('\n');
  return `${violaciones.length} incumplimiento(s):\n${detalle}\n\nComo arreglar: ${comoArreglar}`;
}

describe('roles de token — cada token en su rol (Tarea 8)', () => {
  it('ningun anillo de foco usa var(--og-gold): el rector §1.4 exige un anillo dorado VISIBLE y --og-gold da ~2:1 sobre papel', () => {
    const violaciones = buscarViolaciones(/outline:\s*[^;]*var\(--og-gold\)/);
    expect(
      violaciones,
      reportar(
        violaciones,
        'cambia var(--og-gold) por var(--og-focus) en la regla outline, conservando el outline-offset que ya tenga esa regla.',
      ),
    ).toEqual([]);
  });

  it('--og-gold no se usa como color de texto ni como borde de linea fina (ese rol es de --og-gold-text)', () => {
    // "color:" pero no "background-color:" ni similares (lookbehind: no precedido de letra/guion).
    const comoColorDeTexto = buscarViolaciones(/(?<![\w-])color:\s*var\(--og-gold\)/);
    const comoBordeFino = buscarViolaciones(/border-color:\s*var\(--og-gold\)/);
    const violaciones = [...comoColorDeTexto, ...comoBordeFino];
    expect(
      violaciones,
      reportar(
        violaciones,
        'cambia var(--og-gold) por var(--og-gold-text). Los background: con --og-gold son el relleno champagne ' +
          'y son correctos en los dos temas: esos NO se tocan.',
      ),
    ).toEqual([]);
  });

  it('--og-tint-accent no se usa crudo como color de texto (ese rol es de --og-tint-accent-text)', () => {
    // Misma arquitectura que --og-gold, y por eso mismo la misma tecnica: el
    // tinte es RELLENO (el hex tal cual del tenant o del tono de proyecto,
    // D-040) y su pareja de tinta es --og-tint-accent-text, que ThemeService
    // deriva en caliente hasta cumplir AA contra el fondo del tema activo.
    // Como esa variable SOLO existe cuando hay un tinte pintado, el respaldo
    // del var() tiene que ser --og-gold-text: cayendo en --og-tint-accent se
    // llega a var(--og-gold) -> #d6b57c, 1.54:1 sobre el papel.
    // El patron se atrapa entero (no solo `color: var(--og-tint-accent)`)
    // porque la forma que de verdad aparecio en el codigo era el respaldo
    // anidado: color: var(--og-tint-accent-text, var(--og-tint-accent)).
    const violaciones = buscarViolaciones(/(?<![\w-])color:\s*[^;]*var\(--og-tint-accent\)/);
    expect(
      violaciones,
      reportar(
        violaciones,
        'usa color: var(--og-tint-accent-text, var(--og-gold-text)). El tinte crudo se queda para ' +
          'rellenos y bordes (fill del anillo liquido, badges): esos NO se tocan.',
      ),
    ).toEqual([]);
  });

  it('el resaltado que sigue al teclado lleva anillo, no solo un lavado de color (WCAG 1.4.11 pide 3:1)', () => {
    const problemas: string[] = [];
    for (const { archivo, selector } of RESALTADOS_DE_TECLADO) {
      const fuente = ARCHIVOS.find((a) => a.ruta.endsWith(archivo));
      if (!fuente) {
        problemas.push(`  ${archivo}  — el archivo del inventario no existe`);
        continue;
      }
      const bloque = bloqueDeRegla(fuente.contenido, selector);
      // Si el selector se renombra, el inventario tiene que enterarse: falla
      // ruidosamente en vez de quedarse sin nada que vigilar.
      if (bloque === null) {
        problemas.push(`  ${archivo}  — no existe la regla ${selector} (¿se renombró?)`);
        continue;
      }
      if (!/(?<![\w-])outline:/.test(bloque)) {
        problemas.push(
          `  ${archivo}  ${selector} — sin outline: ${bloque.trim().replace(/\s+/g, ' ')}`,
        );
      }
    }
    expect(
      problemas,
      `${problemas.length} resaltado(s) de teclado sin indicador visible:\n${problemas.join('\n')}\n\n` +
        'Como arreglar: añade `outline: 2px solid var(--og-focus); outline-offset: -2px;` a la regla. ' +
        '--og-focus ya responde por su contraste en los dos temas (SOBRE_FONDO_AA de contraste.spec.ts). ' +
        'El background del lavado se conserva: no es el problema, es que no puede ser lo único.',
    ).toEqual([]);
  });

  it('nadie usa rgba(var(--og-glass-tint), α) en crudo: ese tinte es casi blanco en los DOS temas y no cambia de signo', () => {
    // Ocho superficies lo hacían (zona de arrastre de Savia, separadores y
    // hover de la tabla densa de Folio, pista del slider, conector del
    // stepper, asa del sheet, borde del skeleton, barra del lab) y todas
    // desaparecían sobre papel. El tinte solo tiene sentido dentro de
    // _tokens.scss, que es donde se definen --og-glass-bg/-strong/-border.
    const violaciones = buscarViolaciones(/rgba\(\s*var\(--og-glass-tint\)/);
    expect(
      violaciones,
      reportar(
        violaciones,
        'si es borde o separador usa var(--og-glass-border); si es un relleno tenue usa ' +
          'var(--og-fill-muted). Los dos cambian de signo con el tema; --og-glass-tint no.',
      ),
    ).toEqual([]);
  });
});
