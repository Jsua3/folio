import { Injectable, signal } from '@angular/core';

/**
 * Motion Spec v2 centralizado (§3.2): curvas, duraciones y el flag reduced-motion.
 * Toda animación programática de la colección pasa por aquí.
 */
@Injectable({ providedIn: 'root' })
export class MotionService {
  /** Curvas — un solo sobrepaso ≤ 4%, el agua es pesada. */
  readonly waterOut = 'cubic-bezier(0.22, 1.08, 0.36, 1)';
  readonly waterInOut = 'cubic-bezier(0.42, 0.12, 0.28, 1)';
  readonly soft = 'cubic-bezier(0.33, 0, 0.2, 1)';

  /** Duraciones (ms). */
  readonly tReact = 170;
  readonly tMove = 420;
  readonly tSettle = 780;
  readonly tVeil = 560;

  /** Factor de lerp para todo lo scroll-linked (§3.2.4). */
  readonly lerpFactor = 0.1;

  private readonly _reduced = signal(this.query());
  /** true si el usuario pidió reducir movimiento: física apagada, crossfades de 150ms. */
  readonly reducedMotion = this._reduced.asReadonly();

  constructor() {
    if (typeof window !== 'undefined' && window.matchMedia) {
      window
        .matchMedia('(prefers-reduced-motion: reduce)')
        .addEventListener('change', (e) => this._reduced.set(e.matches));
    }
  }

  /** Interpolación lineal amortiguada: nunca asignar el valor crudo del scroll. */
  lerp(current: number, target: number, factor = this.lerpFactor): number {
    return current + (target - current) * factor;
  }

  private query(): boolean {
    return typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false;
  }
}
