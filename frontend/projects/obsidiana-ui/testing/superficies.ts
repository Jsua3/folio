/**
 * Lectura de `_tokens.scss` y composición de superficies reales (spec §3.4).
 *
 * Vive fuera de todo `*.spec.ts` a propósito. `contraste.spec.ts` exportaba
 * estos ayudantes, pero eran una trampa: resolvía la ruta de `_tokens.scss`
 * con `import.meta.url`, y en cuanto OTRO spec importaba algo de él el
 * bundler reescribía ese `import.meta.url` a la raíz del workspace — el
 * `readFileSync` fallaba y **el arnés de contraste entero moría al cargar**,
 * en silencio salvo por un `ENOENT`. Un arnés que se apaga cuando lo
 * reutilizas no protege nada.
 *
 * La ruta se resuelve desde `process.cwd()`, que es la raíz del workspace
 * Angular tanto aquí (`fundacion/obsidiana-ui`) como dentro de cada proyecto
 * (`<Proyecto>/frontend`): en los dos casos la librería cuelga de
 * `projects/obsidiana-ui`. Eso deja el arnés listo para viajar (§13.3.4).
 *
 * POR QUÉ VIVE EN `testing/` Y NO EN `src/` — no lo muevas de vuelta.
 * `src/` de la librería tiene que ser seguro para navegador, porque los cinco
 * proyectos lo compilan DESDE FUENTE dentro de su app: su
 * `projects/app/tsconfig.app.json` hace
 * `include: ["src/**\/*.ts", "../obsidiana-ui/src/**\/*.ts"]` con
 * `"types": []`, y sólo excluye `*.spec.ts`. Este archivo no es un spec, así
 * que estando en `src/` entraba en esa compilación y sus `node:fs`/`node:path`
 * y su `process` rompían `npm run build` de las cinco apps con
 * `TS2307`/`TS2591` — lo hicieron durante todo `fundacion-v1.3` (D-076).
 * Ningún gate de la fundación podía verlo: `ng build obsidiana-ui` sólo
 * compila lo alcanzable desde `public-api.ts` (esto no se exporta) y la app
 * `lab` incluye únicamente su propio `src/`, nunca el de la librería.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export type Tema = 'oscuro' | 'claro';

/** Lee un fuente de la librería por su ruta relativa a `src/`. */
export function leerFuente(rutaRelativa: string): string {
  return readFileSync(join(process.cwd(), 'projects/obsidiana-ui/src', rutaRelativa), 'utf8');
}

/**
 * Devuelve el cuerpo `{…}` de una regla CSS contando llaves, o `null` si el
 * selector no existe. Que devuelva `null` en vez de lanzar es deliberado:
 * quien llama tiene que fallar RUIDOSAMENTE cuando un selector desaparece,
 * en vez de quedarse vigilando el vacío.
 */
export function bloqueDeRegla(fuente: string, selector: string): string | null {
  const i = fuente.indexOf(`${selector} {`);
  if (i < 0) return null;
  const abre = fuente.indexOf('{', i);
  let profundidad = 0;
  for (let j = abre; j < fuente.length; j++) {
    if (fuente[j] === '{') profundidad++;
    else if (fuente[j] === '}' && --profundidad === 0) return fuente.slice(abre + 1, j);
  }
  return null;
}

/** Un color con canal alfa, ya numérico. */
export type Capa = readonly [number, number, number, number];

const CSS = readFileSync(
  join(process.cwd(), 'projects/obsidiana-ui/src/styles/_tokens.scss'),
  'utf8',
)
  // Los comentarios se quitan ANTES de parsear: una frase en prosa que
  // mencione `--og-algo: valor;` se leería como declaración.
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/^[ \t]*\/\/.*$/gm, '');

function extraerBloque(selector: string): Map<string, string> {
  const i = CSS.indexOf(selector);
  if (i < 0) throw new Error(`No existe el bloque ${selector} en _tokens.scss`);
  let profundidad = 0;
  let inicio = -1;
  let fin = -1;
  for (let j = CSS.indexOf('{', i); j < CSS.length; j++) {
    if (CSS[j] === '{') {
      if (profundidad === 0) inicio = j + 1;
      profundidad++;
    } else if (CSS[j] === '}') {
      if (--profundidad === 0) {
        fin = j;
        break;
      }
    }
  }
  if (inicio < 0 || fin < 0) throw new Error(`Bloque ${selector} sin cerrar`);
  const tokens = new Map<string, string>();
  for (const m of CSS.slice(inicio, fin).matchAll(/(--og-[\w-]+)\s*:\s*([^;]+);/g)) {
    tokens.set(m[1], m[2].trim());
  }
  return tokens;
}

export function tokensDeTema(tema: Tema): Map<string, string> {
  const base = extraerBloque(':root');
  if (tema === 'oscuro') return base;
  // El tema claro hereda de :root y sólo redefine lo dependiente del tema.
  return new Map([...base, ...extraerBloque("[data-og-tema='claro']")]);
}

export function extraerBloqueClaro(): Map<string, string> {
  return extraerBloque("[data-og-tema='claro']");
}

export function resolverToken(
  nombre: string,
  tokens: Map<string, string>,
  vistos = new Set<string>(),
): string {
  if (vistos.has(nombre)) throw new Error(`Ciclo de var() en ${nombre}`);
  vistos.add(nombre);
  const valor = tokens.get(nombre);
  if (!valor) throw new Error(`Token ${nombre} no definido`);
  const ref = valor.match(/^var\((--og-[\w-]+)(?:\s*,[^)]*)?\)$/);
  return ref ? resolverToken(ref[1], tokens, vistos) : valor;
}

function hexACanales(hex: string): [number, number, number] {
  const m = hex.trim().match(/^#([0-9a-fA-F]{6})$/);
  if (!m) throw new Error(`No es un hex sólido de 6 dígitos: "${hex}"`);
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function canalesAHex(c: readonly number[]): string {
  return `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
}

/**
 * Compone `capa` sobre `fondoHex` con `source-over` en sRGB — el mismo
 * modelo que usa el navegador para pintar un `background` translúcido sobre
 * lo que ya hay debajo.
 */
export function componer(capa: Capa, fondoHex: string): string {
  const fondo = hexACanales(fondoHex);
  const [r, g, b, a] = capa;
  return canalesAHex([r, g, b].map((c, i) => a * c + (1 - a) * fondo[i]));
}

/**
 * Convierte un token de superficie a rgba numérico. Expande
 * `var(--og-glass-tint)`, que es la única indirección que aparece dentro de
 * un `rgba()` en los tokens.
 */
export function capaDeToken(nombre: string, tokens: Map<string, string>): Capa {
  let valor = resolverToken(nombre, tokens);
  const tinte = tokens.get('--og-glass-tint');
  if (tinte) valor = valor.replace(/var\(--og-glass-tint\)/g, tinte);
  return capaDeLiteral(valor, nombre);
}

/** Acepta `rgb(...)`, `rgba(...)` o un hex sólido. */
export function capaDeLiteral(valor: string, contexto = valor): Capa {
  const rgba = valor.match(
    /rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:[,/]\s*([\d.]+%?)\s*)?\)/,
  );
  if (rgba) {
    const alfa = rgba[4] === undefined ? 1 : parseAlfa(rgba[4]);
    return [+rgba[1], +rgba[2], +rgba[3], alfa];
  }
  if (/^#[0-9a-fA-F]{6}$/.test(valor.trim())) {
    const [r, g, b] = hexACanales(valor);
    return [r, g, b, 1];
  }
  throw new Error(`No sé componer "${valor}" (${contexto})`);
}

function parseAlfa(bruto: string): number {
  return bruto.endsWith('%') ? parseFloat(bruto) / 100 : parseFloat(bruto);
}

/**
 * Un lavado `color-mix(in srgb, X p%, transparent)` es exactamente `X` con
 * alfa `p%` — la forma en que el sistema pinta los resaltados champagne.
 */
export function lavado(colorHex: string, porcentaje: number): Capa {
  const [r, g, b] = hexACanales(colorHex);
  return [r, g, b, porcentaje / 100];
}

/**
 * Una pila se describe de la MÁS EXTERNA (el fondo del que se parte, opaco)
 * a la MÁS INTERNA. El primer elemento tiene que ser opaco.
 */
export function componerPila(capas: readonly (string | Capa)[], tokens: Map<string, string>): string {
  let acumulado: string | null = null;
  for (const capa of capas) {
    const resuelta: Capa =
      typeof capa !== 'string'
        ? capa
        : // Un hex literal es una base ya compuesta; lo demás es un token.
          /^#[0-9a-fA-F]{6}$/.test(capa.trim())
          ? capaDeLiteral(capa)
          : capaDeToken(capa, tokens);
    if (acumulado === null) {
      if (resuelta[3] !== 1) {
        throw new Error('La primera capa de una pila debe ser opaca');
      }
      acumulado = canalesAHex(resuelta.slice(0, 3));
      continue;
    }
    acumulado = componer(resuelta, acumulado);
  }
  if (acumulado === null) throw new Error('Pila vacía');
  return acumulado;
}
