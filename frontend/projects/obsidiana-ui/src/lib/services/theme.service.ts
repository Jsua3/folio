import { DOCUMENT } from '@angular/common';
import { Injectable, inject, signal } from '@angular/core';

/** Tonos de firma por proyecto (§3.1): uso ≤ 12%, solo dataviz, badges y detalles. */
export const OG_PROJECT_TONES = {
  atrio: '#b07a5a',
  claro: '#7d93a8',
  pulso: '#8ba888',
  folio: '#b07a5a',
  cauce: '#a8a67c',
} as const;

/**
 * Aplica --og-tint-accent por proyecto o por tenant (§3.1).
 * El champagne sigue siendo el acento primario; el tinte colorea el vidrio contextual.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  private readonly _accent = signal<string | null>(null);
  readonly accent = this._accent.asReadonly();

  /** Tinte arbitrario (p. ej. tenant.tinte_hex de Atrio). */
  applyAccent(hex: string): void {
    if (!/^#[0-9a-fA-F]{6}$/.test(hex)) {
      return; // un tinte inválido jamás rompe la página
    }
    this.document.documentElement.style.setProperty('--og-tint-accent', hex);
    this._accent.set(hex);
  }

  /** Tono de firma de un proyecto de la colección. */
  applyProjectTone(project: keyof typeof OG_PROJECT_TONES): void {
    this.applyAccent(OG_PROJECT_TONES[project]);
  }

  /** Vuelve al champagne por defecto. */
  reset(): void {
    this.document.documentElement.style.removeProperty('--og-tint-accent');
    this._accent.set(null);
  }
}
