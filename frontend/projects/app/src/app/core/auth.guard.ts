import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';

/** Protege /app: si no hay sesión intenta el refresh silencioso antes de mandar al login. */
export const authGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (auth.autenticado()) return true;
  if (await auth.refresh()) return true;
  return router.createUrlTree(['/login']);
};
