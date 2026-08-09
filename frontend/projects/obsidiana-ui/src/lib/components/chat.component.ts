import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

export interface OgChatCite {
  n: number;
  fuente: string;
  pagina?: number;
}

export interface OgChatMessage {
  role: 'user' | 'assistant';
  content: string;
  streaming?: boolean;
  citas?: OgChatCite[];
}

/**
 * og-chat (§3.3): burbujas de vidrio, streaming con caret-gota líquido y
 * tarjetas de cita que emergen escalonadas al terminar la respuesta (§7.3).
 */
@Component({
  selector: 'og-chat',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="og-chat" role="log" aria-live="polite">
      @for (msg of messages(); track $index) {
        <div class="og-chat__row" [class.og-chat__row--user]="msg.role === 'user'">
          <div class="og-chat__bubble" [class.og-chat__bubble--user]="msg.role === 'user'">
            <span class="og-chat__text">{{ msg.content }}</span>
            @if (msg.streaming) {
              <span class="og-chat__caret" aria-hidden="true"></span>
            }
            @if (msg.citas?.length && !msg.streaming) {
              <div class="og-chat__citas">
                @for (cita of msg.citas ?? []; track cita.n; let i = $index) {
                  <button
                    type="button"
                    class="og-chat__cita"
                    [style.animation-delay.ms]="i * 70"
                    (click)="citaClick.emit(cita)"
                  >
                    <span class="og-chat__cita-n">[{{ cita.n }}]</span>
                    {{ cita.fuente }}@if (cita.pagina) { · pág. {{ cita.pagina }} }
                  </button>
                }
              </div>
            }
          </div>
        </div>
      }
    </div>
  `,
  styles: `
    .og-chat { display: grid; gap: 14px; }
    .og-chat__row { display: flex; }
    .og-chat__row--user { justify-content: flex-end; }
    .og-chat__bubble {
      max-width: min(620px, 86%);
      padding: 13px 16px;
      border-radius: 20px 20px 20px 6px;
      background: var(--og-glass-bg);
      border: 1px solid var(--og-glass-border);
      backdrop-filter: blur(var(--og-glass-blur));
      box-shadow: var(--og-shadow-contact), var(--og-inset-top), var(--og-inset-bottom);
      font-size: 0.93rem;
      line-height: 1.55;
      white-space: pre-wrap;
    }
    .og-chat__bubble--user {
      border-radius: 20px 20px 6px 20px;
      background: rgba(214, 181, 124, 0.13);
      border-color: rgba(214, 181, 124, 0.25);
    }
    .og-chat__caret {
      display: inline-block;
      width: 9px;
      height: 15px;
      margin-left: 3px;
      vertical-align: text-bottom;
      border-radius: 50% 50% 50% 50% / 62% 62% 38% 38%;   /* gota */
      background: linear-gradient(180deg, var(--og-gold), var(--og-gold-deep));
      animation: og-caret 1.15s var(--og-water-inout) infinite;
    }
    @keyframes og-caret {
      0%, 100% { opacity: 1; transform: scale(1, 1); }
      50% { opacity: 0.55; transform: scale(0.96, 1.042); } /* respira conservando volumen */
    }
    .og-chat__citas {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-top: 12px;
    }
    .og-chat__cita {
      all: unset;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 6px 12px;
      border-radius: 999px;
      font-size: 0.76rem;
      color: var(--og-ink-dim);
      background: var(--og-glass-bg);
      border: 1px solid var(--og-glass-border);
      animation: og-cita-in var(--og-t-move) var(--og-water-out) both;
      transition: border-color var(--og-t-veil) var(--og-soft), color var(--og-t-veil) var(--og-soft);
    }
    .og-chat__cita:hover { border-color: var(--og-gold-text); color: var(--og-ink); }
    .og-chat__cita:focus-visible { outline: 2px solid var(--og-focus); }
    .og-chat__cita-n { color: var(--og-gold-text); font-weight: 600; }
    @keyframes og-cita-in {
      from { opacity: 0; transform: translateY(8px); }
      to { opacity: 1; transform: translateY(0); }
    }
    @media (prefers-reduced-motion: reduce) {
      .og-chat__caret { animation: none; }
      .og-chat__cita { animation-duration: 150ms; }
    }
  `,
})
export class ChatComponent {
  readonly messages = input<OgChatMessage[]>([]);
  readonly citaClick = output<OgChatCite>();
}
