import { Injectable, NgZone, Signal, inject, signal } from '@angular/core';
import { MotionService } from './motion.service';

export interface ScrollStory {
  /** Progreso 0..1 de la sección pineada, suavizado con lerp. */
  progress: Signal<number>;
  /** Capítulo activo, 0..steps-1. */
  step: Signal<number>;
  destroy(): void;
}

/**
 * Progreso de secciones pineadas para scrollytelling (§3.3): recibe el elemento,
 * entrega signals progress 0..1 y step. Siempre lerp en rAF — nunca el valor crudo.
 */
@Injectable({ providedIn: 'root' })
export class ScrollStoryService {
  private readonly motion = inject(MotionService);
  private readonly zone = inject(NgZone);

  observe(element: HTMLElement, steps: number): ScrollStory {
    const progress = signal(0);
    const step = signal(0);
    let smoothed = 0;
    let rafId = 0;
    let alive = true;

    const raw = (): number => {
      const rect = element.getBoundingClientRect();
      const viewport = window.innerHeight;
      const total = rect.height - viewport;
      if (total <= 0) return 0;
      return Math.min(1, Math.max(0, -rect.top / total));
    };

    this.zone.runOutsideAngular(() => {
      const tick = () => {
        if (!alive) return;
        const target = raw();
        smoothed = this.motion.reducedMotion()
          ? target // física apagada: sin inercia
          : this.motion.lerp(smoothed, target);
        if (Math.abs(smoothed - target) < 0.0005) smoothed = target;
        progress.set(smoothed);
        step.set(Math.min(steps - 1, Math.floor(smoothed * steps)));
        rafId = requestAnimationFrame(tick);
      };
      rafId = requestAnimationFrame(tick);
    });

    return {
      progress: progress.asReadonly(),
      step: step.asReadonly(),
      destroy: () => {
        alive = false;
        cancelAnimationFrame(rafId);
      },
    };
  }
}
