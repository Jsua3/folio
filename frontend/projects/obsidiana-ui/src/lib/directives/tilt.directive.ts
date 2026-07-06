import { Directive, ElementRef, NgZone, OnDestroy, OnInit, inject, input, numberAttribute } from '@angular/core';
import { MotionService } from '../services/motion.service';

/**
 * Rotación 3D sutil (§3.3): máximo 6°, activa solo con pointer: fine y sin
 * reduced-motion. El ángulo objetivo se sigue con lerp en rAF (nada teletransporta).
 */
@Directive({ selector: '[ogTilt]' })
export class TiltDirective implements OnInit, OnDestroy {
  /** Ángulo máximo en grados (tope duro: 6). */
  readonly ogTiltMax = input(6, { transform: numberAttribute });

  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly motion = inject(MotionService);
  private readonly zone = inject(NgZone);

  private targetX = 0;
  private targetY = 0;
  private currentX = 0;
  private currentY = 0;
  private rafId = 0;
  private alive = false;

  private readonly onMove = (event: PointerEvent) => {
    const rect = this.el.nativeElement.getBoundingClientRect();
    const max = Math.min(6, this.ogTiltMax());
    this.targetY = (((event.clientX - rect.left) / rect.width) * 2 - 1) * max;
    this.targetX = -(((event.clientY - rect.top) / rect.height) * 2 - 1) * max;
  };

  private readonly onLeave = () => {
    this.targetX = 0;
    this.targetY = 0;
  };

  ngOnInit(): void {
    const finePointer =
      typeof window !== 'undefined' && window.matchMedia?.('(pointer: fine)').matches;
    if (!finePointer || this.motion.reducedMotion()) return;

    this.alive = true;
    const host = this.el.nativeElement;
    host.style.willChange = 'transform';
    host.style.transformStyle = 'preserve-3d';
    host.addEventListener('pointermove', this.onMove, { passive: true });
    host.addEventListener('pointerleave', this.onLeave, { passive: true });

    this.zone.runOutsideAngular(() => {
      const tick = () => {
        if (!this.alive) return;
        this.currentX = this.motion.lerp(this.currentX, this.targetX);
        this.currentY = this.motion.lerp(this.currentY, this.targetY);
        host.style.transform = `perspective(900px) rotateX(${this.currentX.toFixed(2)}deg) rotateY(${this.currentY.toFixed(2)}deg)`;
        this.rafId = requestAnimationFrame(tick);
      };
      this.rafId = requestAnimationFrame(tick);
    });
  }

  ngOnDestroy(): void {
    this.alive = false;
    cancelAnimationFrame(this.rafId);
    this.el.nativeElement.removeEventListener('pointermove', this.onMove);
    this.el.nativeElement.removeEventListener('pointerleave', this.onLeave);
  }
}
