import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';

/**
 * og-upload-drop (§3.3): zona de arrastre que ondula sutilmente con un archivo
 * encima — el vidrio "recibe" el documento (§7.3). La ondulación es transform puro.
 */
@Component({
  selector: 'og-upload-drop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <label
      class="og-drop"
      [class.og-drop--over]="over()"
      (dragover)="onDragOver($event)"
      (dragleave)="over.set(false)"
      (drop)="onDrop($event)"
    >
      <input class="og-drop__input" type="file" [accept]="accept()" multiple (change)="onPick($event)" />
      <span class="og-drop__icon" aria-hidden="true">⇪</span>
      <span class="og-drop__title">{{ title() }}</span>
      <span class="og-drop__hint">{{ hint() }}</span>
    </label>
  `,
  styles: `
    :host { display: block; }
    .og-drop {
      position: relative;
      display: grid;
      justify-items: center;
      gap: 6px;
      padding: 40px 24px;
      border-radius: var(--og-radius);
      /* Borde: --og-glass-border, que cambia de signo. El tinte crudo dejaba
         invisible sobre papel la zona de arrastre — el momento firma de
         Savia. El estado --over ya sube el énfasis con --og-gold-text. */
      border: 1.5px dashed var(--og-glass-border);
      background: var(--og-glass-bg);
      backdrop-filter: blur(var(--og-glass-blur));
      cursor: pointer;
      text-align: center;
      transition: border-color var(--og-t-veil) var(--og-soft), background-color var(--og-t-veil) var(--og-soft);
      will-change: transform;
    }
    .og-drop:hover { background: var(--og-glass-bg-strong); }
    .og-drop--over {
      border-color: var(--og-gold-text);
      background: rgba(214, 181, 124, 0.08);
      animation: og-drop-wave 1.6s var(--og-water-inout) infinite;
    }
    @keyframes og-drop-wave {
      0%, 100% { transform: scale(1, 1); }
      50% { transform: scale(1.012, 0.988); }   /* ondulación ≤ 1.2%, volumen conservado */
    }
    .og-drop__input {
      position: absolute;
      inset: 0;
      opacity: 0;
      cursor: pointer;
    }
    .og-drop__input:focus-visible ~ .og-drop__title { text-decoration: underline; }
    .og-drop__icon { font-size: 1.6rem; color: var(--og-gold-text); }
    .og-drop__title { font-size: 0.95rem; color: var(--og-ink); }
    .og-drop__hint { font-size: 0.78rem; color: var(--og-ink-faint); }
    @media (prefers-reduced-motion: reduce) {
      .og-drop--over { animation: none; }
    }
  `,
})
export class UploadDropComponent {
  readonly title = input('Arrastra tus documentos aquí');
  readonly hint = input('o haz clic para elegirlos');
  readonly accept = input('');
  readonly files = output<File[]>();
  readonly over = signal(false);

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.over.set(true);
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.over.set(false);
    const dropped = Array.from(event.dataTransfer?.files ?? []);
    if (dropped.length) this.files.emit(dropped);
  }

  onPick(event: Event): void {
    const picked = Array.from((event.target as HTMLInputElement).files ?? []);
    if (picked.length) this.files.emit(picked);
  }
}
