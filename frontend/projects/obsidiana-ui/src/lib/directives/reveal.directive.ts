import { Directive, ElementRef, OnDestroy, OnInit, inject, input, numberAttribute } from '@angular/core';
import { MotionService } from '../services/motion.service';

/**
 * Entrada al viewport (§3.2.7): IntersectionObserver + stagger de 60–80ms entre
 * hermanos, máximo 6 elementos por grupo. El velo (opacidad) es más lento que su
 * transform pareja (§3.2.5). Con reduced-motion: crossfade de 150ms sin desplazamiento.
 */
@Directive({ selector: '[ogReveal]' })
export class RevealDirective implements OnInit, OnDestroy {
  /** Índice dentro del grupo para el escalonado (se satura en 5: grupos de máx 6). */
  readonly ogReveal = input(0, { transform: (v: unknown) => numberAttribute(v, 0) });

  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly motion = inject(MotionService);
  private observer?: IntersectionObserver;

  ngOnInit(): void {
    const host = this.el.nativeElement;
    const reduced = this.motion.reducedMotion();
    host.style.opacity = '0';
    if (!reduced) host.style.transform = 'translateY(14px)';

    this.observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        const delay = reduced ? 0 : Math.min(this.ogReveal(), 5) * 70;
        if (reduced) {
          host.style.transition = 'opacity 150ms linear';
        } else {
          host.style.transition = [
            `transform ${this.motion.tMove}ms ${this.motion.waterOut} ${delay}ms`,
            `opacity ${this.motion.tVeil}ms ${this.motion.soft} ${delay}ms`,
          ].join(', ');
        }
        host.style.opacity = '1';
        host.style.transform = 'translateY(0)';
        this.observer?.disconnect();
      },
      { threshold: 0.15 },
    );
    this.observer.observe(host);
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
  }
}
