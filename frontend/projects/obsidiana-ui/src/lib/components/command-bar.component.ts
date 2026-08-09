import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  computed,
  effect,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

export interface OgCommand {
  id: string;
  label: string;
  hint?: string;
  keywords?: string;
}

/**
 * og-command-bar (§3.3, §5.4): paleta ⌘K global. Filtra acciones; con Enter emite
 * run. Si la app lo permite (Pulso), el texto libre se emite como consulta NL.
 */
@Component({
  selector: 'og-command-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (open()) {
      <div class="og-cmdk" role="dialog" aria-modal="true" aria-label="Barra de comandos">
        <div class="og-cmdk__backdrop" (click)="close()"></div>
        <div class="og-cmdk__panel">
          <input
            #box
            class="og-cmdk__input"
            type="text"
            [placeholder]="placeholder()"
            [value]="query()"
            (input)="onQuery($any($event.target).value)"
            (keydown)="onKey($event)"
            aria-label="Buscar comando"
          />
          <ul class="og-cmdk__list" role="listbox">
            @for (cmd of filtered(); track cmd.id; let i = $index) {
              <li
                class="og-cmdk__item"
                role="option"
                [attr.aria-selected]="i === cursor()"
                [class.og-cmdk__item--active]="i === cursor()"
                (pointerenter)="cursor.set(i)"
                (click)="runAt(i)"
              >
                <span>{{ cmd.label }}</span>
                @if (cmd.hint) {
                  <span class="og-cmdk__hint">{{ cmd.hint }}</span>
                }
              </li>
            } @empty {
              @if (allowFreeText()) {
                <li class="og-cmdk__item og-cmdk__item--active" (click)="submitFree()">
                  <span>Preguntar: “{{ query() }}”</span>
                  <span class="og-cmdk__hint">↵</span>
                </li>
              } @else {
                <li class="og-cmdk__empty">Sin resultados para “{{ query() }}”</li>
              }
            }
          </ul>
          <div class="og-cmdk__foot">↑↓ navegar · ↵ ejecutar · esc cerrar</div>
        </div>
      </div>
    }
  `,
  styles: `
    .og-cmdk {
      position: fixed;
      inset: 0;
      z-index: 100;
    }
    .og-cmdk__backdrop {
      position: absolute;
      inset: 0;
      background: var(--og-veil);
      backdrop-filter: blur(var(--og-veil-blur));
      animation: og-cmdk-veil var(--og-t-veil) var(--og-soft) both;
    }
    .og-cmdk__panel {
      position: relative;
      width: min(620px, calc(100vw - 32px));
      margin: 14vh auto 0;
      border-radius: 20px;
      overflow: hidden;
      /* Panel que TAPA contenido vivo, igual que og-modal y og-sheet:
         --og-surface-solid, no vidrio fuerte apilado. Aquí importa doble
         porque encima va el lavado champagne de la fila activa, que en el
         bloque @empty está SIEMPRE puesto. Ver contraste-vidrio.spec.ts. */
      background: var(--og-surface-solid);
      border: 1px solid var(--og-glass-border);
      backdrop-filter: blur(var(--og-glass-blur)) saturate(var(--og-glass-saturate));
      box-shadow:
        var(--og-shadow-ambient), var(--og-shadow-contact), var(--og-inset-top),
        var(--og-inset-bottom);
      animation: og-cmdk-enter var(--og-t-move) var(--og-water-out) both;
    }
    .og-cmdk__input {
      width: 100%;
      padding: 16px 20px;
      border: none;
      border-bottom: 1px solid var(--og-glass-border);
      background: transparent;
      color: var(--og-ink);
      font: inherit;
      font-size: 1.02rem;
    }
    .og-cmdk__input:focus {
      outline: none;
    }
    .og-cmdk__input::placeholder {
      color: var(--og-ink-faint);
    }
    .og-cmdk__list {
      list-style: none;
      margin: 0;
      padding: 8px;
      max-height: 320px;
      overflow: auto;
    }
    .og-cmdk__item {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      padding: 11px 14px;
      border-radius: 12px;
      cursor: pointer;
      font-size: 0.92rem;
      color: var(--og-ink);
      transition: background-color 120ms var(--og-soft);
    }
    /*
     * El cursor de la ⌘K se mueve con las flechas mientras el foco real se
     * queda en el campo de texto: esta fila ES el indicador de foco, y un
     * lavado al 12% da 1,21:1 — WCAG 1.4.11 pide 3:1. Defecto de la Fase 0,
     * vivo en los cinco proyectos; lo encontro el arnes nuevo de
     * roles-de-token.spec.ts al escribir el mismo arreglo para og-select.
     * De paso, el champagne deja de estar escrito a mano en rgba().
     */
    .og-cmdk__item--active {
      background: color-mix(in srgb, var(--og-gold) 12%, transparent);
      outline: 2px solid var(--og-focus);
      outline-offset: -2px;
    }
    .og-cmdk__hint {
      font-size: 0.75rem;
      color: var(--og-ink-faint);
    }
    .og-cmdk__empty {
      padding: 20px 14px;
      color: var(--og-ink-faint);
      font-size: 0.9rem;
    }
    .og-cmdk__foot {
      padding: 8px 16px;
      border-top: 1px solid var(--og-glass-border);
      font-size: 0.72rem;
      color: var(--og-ink-faint);
    }
    @keyframes og-cmdk-enter {
      from {
        transform: translateY(-8px) scale(0.98);
        opacity: 0;
      }
      to {
        transform: translateY(0) scale(1);
        opacity: 1;
      }
    }
    @keyframes og-cmdk-veil {
      from {
        opacity: 0;
      }
      to {
        opacity: 1;
      }
    }
  `,
})
export class CommandBarComponent implements OnInit, OnDestroy {
  readonly commands = input<OgCommand[]>([]);
  readonly placeholder = input('Escribe un comando…');
  /** Pulso: el texto libre se convierte en pregunta NL. */
  readonly allowFreeText = input(false);
  readonly run = output<OgCommand>();
  readonly freeText = output<string>();

  readonly open = signal(false);
  readonly query = signal('');
  readonly cursor = signal(0);
  private readonly box = viewChild<ElementRef<HTMLInputElement>>('box');

  readonly filtered = computed(() => {
    const q = this.query().trim().toLowerCase();
    if (!q) return this.commands();
    return this.commands().filter((c) =>
      (c.label + ' ' + (c.keywords ?? '')).toLowerCase().includes(q),
    );
  });

  private readonly onGlobalKey = (event: KeyboardEvent) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      this.toggle();
    } else if (event.key === 'Escape' && this.open()) {
      this.close();
    }
  };

  constructor() {
    effect(() => {
      if (this.open()) setTimeout(() => this.box()?.nativeElement.focus(), 30);
    });
  }

  ngOnInit(): void {
    window.addEventListener('keydown', this.onGlobalKey);
  }

  ngOnDestroy(): void {
    window.removeEventListener('keydown', this.onGlobalKey);
  }

  toggle(): void {
    this.open.update((v) => !v);
    this.query.set('');
    this.cursor.set(0);
  }

  close(): void {
    this.open.set(false);
  }

  onQuery(value: string): void {
    this.query.set(value);
    this.cursor.set(0);
  }

  onKey(event: KeyboardEvent): void {
    const total = this.filtered().length;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      this.cursor.update((c) => Math.min(c + 1, Math.max(0, total - 1)));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      this.cursor.update((c) => Math.max(c - 1, 0));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (total > 0) this.runAt(this.cursor());
      else if (this.allowFreeText()) this.submitFree();
    }
  }

  runAt(index: number): void {
    const cmd = this.filtered()[index];
    if (!cmd) return;
    this.close();
    this.run.emit(cmd);
  }

  submitFree(): void {
    const text = this.query().trim();
    if (!text) return;
    this.close();
    this.freeText.emit(text);
  }
}
