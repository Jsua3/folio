import { ChangeDetectionStrategy, Component, computed, input, model, numberAttribute, signal } from '@angular/core';

/**
 * og-slider: range nativo vestido de vidrio; el thumb se estira hasta 1.12
 * mientras se arrastra (§3.2.1) y se asienta con --og-water-out al soltar.
 */
@Component({
  selector: 'og-slider',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="og-slider" [class.og-slider--dragging]="dragging()">
      @if (label()) {
        <div class="og-slider__head">
          <span class="og-slider__label">{{ label() }}</span>
          <span class="og-slider__value">{{ value() }}</span>
        </div>
      }
      <input
        class="og-slider__range"
        type="range"
        [min]="min()"
        [max]="max()"
        [step]="step()"
        [value]="value()"
        [style.--fill.%]="fillPct()"
        (input)="value.set(numberFrom($event))"
        (pointerdown)="dragging.set(true)"
        (pointerup)="dragging.set(false)"
        (pointercancel)="dragging.set(false)"
        [attr.aria-label]="label() || 'slider'"
      />
    </div>
  `,
  styles: `
    :host { display: block; }
    .og-slider__head { display: flex; justify-content: space-between; margin-bottom: 8px; }
    .og-slider__label { color: var(--og-ink-dim); font-size: 0.85rem; }
    .og-slider__value { color: var(--og-gold-text); font-variant-numeric: tabular-nums; font-size: 0.85rem; }
    .og-slider__range {
      appearance: none;
      width: 100%;
      height: 8px;
      border-radius: 999px;
      /* El tramo relleno es champagne (el mismo en los dos temas) y el que
         falta es --og-fill-muted, que sí cambia de signo: con el tinte crudo
         la pista sin rellenar desaparecía sobre papel.

         Y la parada del gradiente es var(--fill) a secas: --fill YA viene con
         unidad, porque el binding es [style.--fill.%] y escribe "64%". El
         calc(var(--fill) * 1%) que había aquí resolvía a calc(64% * 1%)
         —porcentaje por porcentaje, inválido—, así que el navegador tiraba la
         declaración background ENTERA y la pista se quedaba sin gradiente: el
         slider nunca mostró cuánto llevaba relleno. Defecto preexistente,
         encontrado en la verificación visual de esta revisión. */
      background:
        linear-gradient(90deg, var(--og-gold) var(--fill), var(--og-fill-muted) var(--fill));
      border: 1px solid var(--og-glass-border);
      box-shadow: var(--og-inset-bottom);
      cursor: pointer;
    }
    .og-slider__range:focus-visible { outline: 2px solid var(--og-focus); outline-offset: 4px; }
    .og-slider__range::-webkit-slider-thumb {
      appearance: none;
      width: 22px;
      height: 22px;
      border-radius: 50%;
      background: var(--og-knob);
      border: 1px solid var(--og-glass-border);
      box-shadow: var(--og-shadow-contact), var(--og-inset-top);
      transition: transform var(--og-t-settle) var(--og-water-out);
      will-change: transform;
    }
    .og-slider--dragging .og-slider__range::-webkit-slider-thumb {
      transition: transform var(--og-t-react) var(--og-soft);
      transform: scale(1.12, 0.893);   /* conservación de volumen, tope 1.12 */
    }
    .og-slider__range::-moz-range-thumb {
      width: 22px;
      height: 22px;
      border-radius: 50%;
      background: var(--og-knob);
      border: 1px solid var(--og-glass-border);
      transition: transform var(--og-t-settle) var(--og-water-out);
    }
    .og-slider--dragging .og-slider__range::-moz-range-thumb {
      transform: scale(1.12, 0.893);
    }
  `,
})
export class SliderComponent {
  readonly label = input('');
  readonly min = input(0, { transform: numberAttribute });
  readonly max = input(100, { transform: numberAttribute });
  readonly step = input(1, { transform: numberAttribute });
  readonly value = model(0);
  readonly dragging = signal(false);

  readonly fillPct = computed(() => {
    const span = this.max() - this.min();
    return span <= 0 ? 0 : ((this.value() - this.min()) / span) * 100;
  });

  numberFrom(event: Event): number {
    return Number((event.target as HTMLInputElement).value);
  }
}
