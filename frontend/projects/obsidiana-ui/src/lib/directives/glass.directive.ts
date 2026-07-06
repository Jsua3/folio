import { DOCUMENT } from '@angular/common';
import { Directive, ElementRef, OnDestroy, OnInit, booleanAttribute, inject, input } from '@angular/core';

let refractFilterInstalled = false;

/**
 * Superficie Liquid Glass (§3.3): capa de refracción SVG (feTurbulence + feDisplacementMap)
 * con degradación elegante, specular que sigue el cursor vía --mx/--my (luz, no movimiento)
 * y el stack de 4 sombras. Las clases viven en obsidiana.scss.
 */
@Directive({
  selector: '[ogGlass]',
  host: { class: 'og-glass' },
})
export class GlassDirective implements OnInit, OnDestroy {
  /** Vidrio más denso (paneles protagonistas). */
  readonly ogGlassStrong = input(false, { transform: booleanAttribute });
  /** Realza en hover (solo sombra/brillo/saturación — hover nunca mueve). */
  readonly ogGlassHover = input(false, { transform: booleanAttribute });

  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly document = inject(DOCUMENT);
  private readonly onMove = (event: PointerEvent) => {
    const rect = this.el.nativeElement.getBoundingClientRect();
    const mx = ((event.clientX - rect.left) / rect.width) * 100;
    const my = ((event.clientY - rect.top) / rect.height) * 100;
    this.el.nativeElement.style.setProperty('--mx', mx.toFixed(1));
    this.el.nativeElement.style.setProperty('--my', my.toFixed(1));
  };

  ngOnInit(): void {
    const host = this.el.nativeElement;
    if (this.ogGlassStrong()) host.classList.add('og-glass--strong');
    if (this.ogGlassHover()) host.classList.add('og-glass--hoverable');

    this.installRefractFilter();
    const refract = this.document.createElement('div');
    refract.className = 'og-glass__refract';
    const specular = this.document.createElement('div');
    specular.className = 'og-glass__specular';
    host.prepend(specular);
    host.prepend(refract);

    host.addEventListener('pointermove', this.onMove, { passive: true });
  }

  ngOnDestroy(): void {
    this.el.nativeElement.removeEventListener('pointermove', this.onMove);
  }

  /** Filtro de refracción compartido, instalado una sola vez por documento. */
  private installRefractFilter(): void {
    if (refractFilterInstalled || this.document.getElementById('og-refract')) {
      refractFilterInstalled = true;
      return;
    }
    const svg = this.document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', '0');
    svg.setAttribute('height', '0');
    svg.setAttribute('aria-hidden', 'true');
    svg.style.position = 'absolute';
    svg.innerHTML = `
      <defs>
        <filter id="og-refract" x="-10%" y="-10%" width="120%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency="0.9 0.6" numOctaves="2" seed="7" result="noise"/>
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="6" xChannelSelector="R" yChannelSelector="G"/>
        </filter>
      </defs>`;
    this.document.body.appendChild(svg);
    refractFilterInstalled = true;
  }
}
