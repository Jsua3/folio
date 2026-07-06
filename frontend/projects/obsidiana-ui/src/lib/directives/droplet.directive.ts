import { Directive, ElementRef, OnDestroy, OnInit, inject } from '@angular/core';
import { MotionService } from '../services/motion.service';

/**
 * Press/settle según Motion Spec v2 (§3.2.1): al presionar, squash con conservación
 * de volumen scale(0.97, 0.96) en --og-t-react; al soltar, UN solo asentamiento
 * con --og-water-out en --og-t-settle. El movimiento responde a intención, no a hover.
 */
@Directive({ selector: '[ogDroplet]' })
export class DropletDirective implements OnInit, OnDestroy {
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly motion = inject(MotionService);

  private readonly press = () => {
    if (this.motion.reducedMotion()) return;
    const style = this.el.nativeElement.style;
    style.transition = `transform ${this.motion.tReact}ms ${this.motion.soft}`;
    style.transform = 'scale(0.97, 0.96)';
  };

  private readonly release = () => {
    if (this.motion.reducedMotion()) return;
    const style = this.el.nativeElement.style;
    style.transition = `transform ${this.motion.tSettle}ms ${this.motion.waterOut}`;
    style.transform = 'scale(1, 1)';
  };

  ngOnInit(): void {
    const host = this.el.nativeElement;
    host.style.willChange = 'transform';
    host.addEventListener('pointerdown', this.press, { passive: true });
    host.addEventListener('pointerup', this.release, { passive: true });
    host.addEventListener('pointerleave', this.release, { passive: true });
    host.addEventListener('pointercancel', this.release, { passive: true });
  }

  ngOnDestroy(): void {
    const host = this.el.nativeElement;
    host.removeEventListener('pointerdown', this.press);
    host.removeEventListener('pointerup', this.release);
    host.removeEventListener('pointerleave', this.release);
    host.removeEventListener('pointercancel', this.release);
  }
}
