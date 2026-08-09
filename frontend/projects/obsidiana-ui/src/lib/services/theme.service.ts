import { DOCUMENT } from '@angular/common';
import { Injectable, computed, inject, signal } from '@angular/core';
import { derivarLegible } from './color';

export type OgTema = 'oscuro' | 'claro' | 'sistema';
export type OgTemaEfectivo = 'oscuro' | 'claro';

const CLAVE_ELECCION = 'og-tema';
const CLAVE_SESION = 'og-tema-sesion';

/** Tonos de firma por proyecto (§3.1): uso ≤ 12%, solo dataviz, badges y detalles. */
export const OG_PROJECT_TONES = {
  atrio: { oscuro: '#b07a5a', claro: '#8a563a' },
  savia: { oscuro: '#7d93a8', claro: '#4a6076' },
  pulso: { oscuro: '#8ba888', claro: '#4c6a49' },
  folio: { oscuro: '#b07a5a', claro: '#8a563a' },
  cauce: { oscuro: '#a8a67c', claro: '#62603a' },
} as const;

/**
 * De dónde viene el tinte activo. La distinción importa: un tono de PROYECTO
 * es dependiente del tema por diseño (lo calibramos nosotros para cada
 * fondo, §3.1); un hex de TENANT es el color de marca de un negocio y no
 * cambia con el tema — lo único que cambia con el tema es la variante de
 * texto derivada. `aplicar()` necesita saber cuál de las dos es para
 * re-resolver correctamente cuando el tema cambia.
 */
type FuenteAcento =
  | { tipo: 'proyecto'; proyecto: keyof typeof OG_PROJECT_TONES }
  | { tipo: 'hex'; hex: string };

function esTema(v: unknown): v is OgTema {
  return v === 'oscuro' || v === 'claro' || v === 'sistema';
}

/**
 * Respaldo de `--og-bg-0` para cuando no hay ventana (SSR) o `getComputedStyle`
 * no resuelve la variable (jsdom). Es una SEGUNDA fuente de verdad frente a
 * `_tokens.scss` por necesidad —aquí hace falta un hex literal, no un `var()`—
 * así que `contraste.spec.ts` lo ata al valor real de los tokens: si alguien
 * recalibra el fondo de un tema y olvida este par, el arnés se pone rojo.
 */
export const OG_FONDO_RESPALDO = { claro: '#e8e4da', oscuro: '#0b0d10' } as const;

/**
 * Tema (claro/oscuro) y tinte contextual (§3.1, spec §3.4).
 *
 * El primer render lo resuelve un script inline en index.html ANTES del
 * bootstrap; este servicio lee ese estado del DOM en vez de re-derivarlo,
 * para no poder discrepar de él.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);

  private readonly _tema = signal<OgTema | null>(this.leerEleccion());
  private readonly _sistemaEsClaro = signal(this.consultarSistema());
  private readonly _accent = signal<string | null>(null);
  private fuente: FuenteAcento | null = null;

  /** La elección del usuario. `null` = nunca eligió; manda el default de superficie. */
  readonly tema = this._tema.asReadonly();
  readonly accent = this._accent.asReadonly();

  /** Lo que se está viendo ahora mismo. */
  readonly temaEfectivo = computed<OgTemaEfectivo>(() => {
    const elegido = this._tema();
    if (elegido === 'claro' || elegido === 'oscuro') return elegido;
    if (elegido === 'sistema') return this._sistemaEsClaro() ? 'claro' : 'oscuro';
    return this.document.documentElement.getAttribute('data-og-tema') === 'claro'
      ? 'claro'
      : 'oscuro';
  });

  constructor() {
    // Estampar el tema al construir, no solo al cambiarlo. `_tema` se
    // inicializa desde localStorage, pero `aplicar()` —lo único que escribe
    // `data-og-tema`— solo se llamaba desde `setTema()` y desde el listener de
    // abajo: tras recargar con `claro` guardado, el servicio decía 'claro' y la
    // página se pintaba oscura. Era una desincronía permanente entre servicio y
    // DOM, no un parpadeo. Es idempotente: si el script inline de index.html ya
    // resolvió el primer render, esto reescribe exactamente lo mismo.
    this.aplicar();

    // `sistema` se re-evalúa en vivo: si el SO cambia, la app acompaña.
    // jsdom (entorno de test) no implementa matchMedia: sin esta guarda el
    // constructor lanzaría en cada test, como ya documenta MotionService.
    // `document.defaultView` tipa como `Window | null`, nunca `undefined`.
    const vista = this.document.defaultView;
    if (vista?.matchMedia) {
      vista
        .matchMedia('(prefers-color-scheme: light)')
        .addEventListener('change', (e) => {
          this._sistemaEsClaro.set(e.matches);
          if (this._tema() === 'sistema') this.aplicar();
        });
    }
  }

  setTema(tema: OgTema): void {
    this._tema.set(tema);
    try {
      this.document.defaultView?.localStorage.setItem(CLAVE_ELECCION, tema);
      // Una elección explícita hace irrelevante el default de superficie de la pestaña.
      this.document.defaultView?.sessionStorage.removeItem(CLAVE_SESION);
    } catch {
      /* almacenamiento bloqueado: el tema vale para esta sesión y no se recuerda */
    }
    this.aplicar();
  }

  /** Tinte arbitrario (p. ej. tenant.tinte_hex de Atrio): fijo, no cambia con el tema. */
  applyAccent(hex: string): void {
    if (!/^#[0-9a-fA-F]{6}$/.test(hex)) {
      return; // un tinte inválido jamás rompe la página
    }
    this.fuente = { tipo: 'hex', hex };
    this.pintarAccent(hex);
  }

  /** Tono de firma de un proyecto: depende del tema, se re-resuelve al cambiarlo. */
  applyProjectTone(project: keyof typeof OG_PROJECT_TONES): void {
    this.fuente = { tipo: 'proyecto', proyecto: project };
    this.pintarAccent(OG_PROJECT_TONES[project][this.temaEfectivo()]);
  }

  reset(): void {
    this.fuente = null;
    const raiz = this.document.documentElement;
    raiz.style.removeProperty('--og-tint-accent');
    raiz.style.removeProperty('--og-tint-accent-text');
    this._accent.set(null);
  }

  // ---------------------------------------------------------------- internos

  private pintarAccent(hex: string): void {
    const raiz = this.document.documentElement;
    raiz.style.setProperty('--og-tint-accent', hex);
    raiz.style.setProperty('--og-tint-accent-text', derivarLegible(hex, this.fondoActual()));
    this._accent.set(hex);
  }

  private aplicar(): void {
    const raiz = this.document.documentElement;
    if (this.temaEfectivo() === 'claro') raiz.setAttribute('data-og-tema', 'claro');
    else raiz.removeAttribute('data-og-tema');
    if (!this.fuente) return;
    // Re-resolver desde la FUENTE, no repintar el último resultado: un tono
    // de proyecto tiene un hex distinto por tema; un hex de tenant es el
    // mismo, solo cambia la variante de texto derivada (ver `pintarAccent`).
    const hex =
      this.fuente.tipo === 'proyecto'
        ? OG_PROJECT_TONES[this.fuente.proyecto][this.temaEfectivo()]
        : this.fuente.hex;
    this.pintarAccent(hex);
  }

  private leerEleccion(): OgTema | null {
    try {
      const v = this.document.defaultView?.localStorage.getItem(CLAVE_ELECCION);
      return esTema(v) ? v : null;
    } catch {
      return null;
    }
  }

  private consultarSistema(): boolean {
    const vista = this.document.defaultView;
    return vista?.matchMedia
      ? vista.matchMedia('(prefers-color-scheme: light)').matches
      : false;
  }

  private fondoActual(): string {
    const vista = this.document.defaultView;
    const valor = vista
      ?.getComputedStyle(this.document.documentElement)
      .getPropertyValue('--og-bg-0')
      .trim();
    return /^#[0-9a-fA-F]{6}$/.test(valor ?? '')
      ? (valor as string)
      : OG_FONDO_RESPALDO[this.temaEfectivo()];
  }
}
