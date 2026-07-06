import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  ButtonComponent,
  GlassDirective,
  InputComponent,
  RevealDirective,
} from 'obsidiana-ui';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../core/auth.service';
import { DemoInfo } from '../core/modelos';

@Component({
  selector: 'app-login',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonComponent, InputComponent, GlassDirective, RevealDirective, RouterLink],
  template: `
    <main class="login">
      <section class="login__panel" ogGlass ogGlassStrong ogReveal>
        <a routerLink="/" class="login__marca">Folio<em>.</em></a>
        <p class="login__lema">El sistema operativo comercial de tu pyme.</p>

        <form (submit)="entrar($event)">
          <og-input
            label="Email"
            type="email"
            placeholder="tu@empresa.co"
            [(value)]="email"
          />
          <og-input
            label="Contraseña"
            type="password"
            placeholder="••••••••"
            [(value)]="password"
          />
          @if (error()) {
            <p class="login__error" role="alert">{{ error() }}</p>
          }
          <og-button variant="champagne" [disabled]="cargando()" (pressed)="entrar()">
            {{ cargando() ? 'Entrando…' : 'Entrar' }}
          </og-button>
        </form>

        @if (demo()?.demoMode) {
          <div class="login__demo" ogReveal>
            <p class="login__demo-titulo">Modo demo — entra con un clic:</p>
            @for (cred of demo()!.credenciales; track cred.email) {
              <button type="button" class="login__cred" (click)="usar(cred.email, cred.password)">
                <span class="login__cred-rol">{{ cred.rol }}</span>
                <span class="login__cred-mail">{{ cred.email }}</span>
                <span class="login__cred-pass">{{ cred.password }}</span>
              </button>
            }
          </div>
        }
      </section>
    </main>
  `,
  styles: `
    .login {
      min-height: 100vh;
      display: grid;
      place-items: center;
      padding: 24px;
    }
    .login__panel {
      width: min(420px, 100%);
      padding: 40px 36px;
      display: grid;
      gap: 14px;
    }
    .login__marca {
      font-family: var(--og-font-display);
      font-size: 2rem;
      color: var(--og-ink);
      text-decoration: none;

      em { color: var(--og-tint-accent); font-style: italic; }
    }
    .login__lema { margin: 0 0 8px; color: var(--og-ink-dim); font-size: 0.92rem; }
    form { display: grid; gap: 14px; }
    .login__error { margin: 0; color: var(--og-dv-4); font-size: 0.86rem; }
    .login__demo {
      margin-top: 10px;
      border-top: 1px solid var(--og-glass-border);
      padding-top: 14px;
      display: grid;
      gap: 8px;
    }
    .login__demo-titulo {
      margin: 0;
      font-size: 0.78rem;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      color: var(--og-ink-faint);
    }
    .login__cred {
      all: unset;
      cursor: pointer;
      display: grid;
      grid-template-columns: 92px 1fr auto;
      gap: 10px;
      align-items: center;
      padding: 9px 12px;
      border-radius: 12px;
      border: 1px solid var(--og-glass-border);
      background: var(--og-glass-bg);
      font-size: 0.84rem;
      transition: background-color var(--og-t-veil) var(--og-soft),
                  box-shadow var(--og-t-veil) var(--og-soft);

      &:hover { background: var(--og-glass-bg-strong); }
      &:focus-visible { outline: 2px solid var(--og-gold); outline-offset: 2px; }
    }
    .login__cred-rol { color: var(--og-tint-accent); font-weight: 600; font-size: 0.74rem; letter-spacing: 0.08em; }
    .login__cred-mail { color: var(--og-ink); }
    .login__cred-pass { color: var(--og-ink-faint); font-variant-numeric: tabular-nums; }
  `,
})
export class LoginPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly http = inject(HttpClient);

  email = '';
  password = '';
  readonly cargando = signal(false);
  readonly error = signal('');
  readonly demo = signal<DemoInfo | null>(null);

  constructor() {
    firstValueFrom(this.http.get<DemoInfo>('/api/public/demo-info'))
      .then((info) => this.demo.set(info))
      .catch(() => this.demo.set(null));
  }

  usar(email: string, password: string): void {
    this.email = email;
    this.password = password;
    this.entrar();
  }

  async entrar(event?: Event): Promise<void> {
    event?.preventDefault();
    if (this.cargando()) return;
    this.error.set('');
    this.cargando.set(true);
    try {
      await this.auth.login(this.email.trim(), this.password);
      this.router.navigateByUrl('/app');
    } catch (e: unknown) {
      const detalle = (e as { error?: { detail?: string } })?.error?.detail;
      this.error.set(detalle ?? 'No pudimos iniciar sesión. Verifica tus credenciales.');
    } finally {
      this.cargando.set(false);
    }
  }
}
