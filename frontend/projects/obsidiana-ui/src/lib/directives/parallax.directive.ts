import { Directive, ElementRef, NgZone, OnDestroy, OnInit, inject, input, numberAttribute } from '@angular/core';
import { MotionService } from '../services/motion.service';

/**
 * Parallax de scroll (§3.2.4): el desplazamiento objetivo se interpola con lerp
 * (0.08–0.12) dentro de requestAnimationFrame. Nunca el valor crudo del scroll.
 */
@Directive({ selector: '[ogParallax]' })
export class ParallaxDirective implements OnInit, OnDestroy {
  /** Velocidad relativa: 0.2 = flota suave, negativo invierte. */
  readonly ogParallax = input(0.2, { transform: (v: unknown) => numberAttribute(v, 0.2) });

  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly motion = inject(MotionService);
  private readonly zone = inject(NgZone);
  private current = 0;
  private rafId = 0;
  private alive = false;

  ngOnInit(): void {
    if (this.motion.reducedMotion()) return; // scroll instantáneo, sin física
    this.alive = true;
    const host = this.el.nativeElement;
    host.style.willChange = 'transform';

    this.zone.runOutsideAngular(() => {
      const tick = () => {
        if (!this.alive) return;
        const rect = host.getBoundingClientRect();
        const viewport = window.innerHeight;
        const centerDelta = rect.top + rect.height / 2 - viewport / 2;
        const target = -centerDelta * this.ogParallax();
        this.current = this.motion.lerp(this.current, target);
        host.style.transform = `translate3d(0, ${this.current.toFixed(2)}px, 0)`;
        this.rafId = requestAnimationFrame(tick);
      };
      this.rafId = requestAnimationFrame(tick);
    });
  }

  ngOnDestroy(): void {
    this.alive = false;
    cancelAnimationFrame(this.rafId);
  }
}
