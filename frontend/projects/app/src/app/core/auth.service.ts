import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Sesion, Usuario } from './modelos';

/**
 * Access token (15 min) SOLO en memoria; el refresh rotativo viaja en cookie
 * HttpOnly gestionada por el backend (§2). Al recargar la página se intenta
 * un refresh silencioso para restaurar la sesión.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  private readonly _token = signal<string | null>(null);
  private readonly _usuario = signal<Usuario | null>(null);
  private readonly _listo = signal(false);

  readonly usuario = this._usuario.asReadonly();
  readonly listo = this._listo.asReadonly();
  readonly autenticado = computed(() => this._token() !== null);
  readonly esAdmin = computed(() => this._usuario()?.rol === 'ADMIN');
  readonly veFacturacion = computed(() => {
    const rol = this._usuario()?.rol;
    return rol === 'ADMIN' || rol === 'CONTADOR';
  });
  readonly mutaPipeline = computed(() => {
    const rol = this._usuario()?.rol;
    return rol === 'ADMIN' || rol === 'VENDEDOR';
  });

  token(): string | null {
    return this._token();
  }

  async login(email: string, password: string): Promise<void> {
    const sesion = await firstValueFrom(
      this.http.post<Sesion>('/api/auth/login', { email, password }),
    );
    this.aplicar(sesion);
  }

  /** Refresh silencioso (cookie). Devuelve true si restauró sesión. */
  async refresh(): Promise<boolean> {
    try {
      const sesion = await firstValueFrom(this.http.post<Sesion>('/api/auth/refresh', {}));
      this.aplicar(sesion);
      return true;
    } catch {
      this._token.set(null);
      this._usuario.set(null);
      return false;
    } finally {
      this._listo.set(true);
    }
  }

  async logout(): Promise<void> {
    try {
      await firstValueFrom(this.http.post('/api/auth/logout', {}));
    } catch {
      // la sesión local se limpia igual
    }
    this._token.set(null);
    this._usuario.set(null);
    this.router.navigateByUrl('/login');
  }

  private aplicar(sesion: Sesion): void {
    this._token.set(sesion.accessToken);
    this._usuario.set(sesion.usuario);
    this._listo.set(true);
  }
}
