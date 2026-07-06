import { HttpErrorResponse, HttpHandlerFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, from, switchMap, throwError } from 'rxjs';
import { AuthService } from './auth.service';

/** Adjunta el Bearer y, ante un 401 (token vencido), intenta UN refresh y reintenta. */
export function authInterceptor(req: HttpRequest<unknown>, next: HttpHandlerFn) {
  const auth = inject(AuthService);
  const conToken = adjuntar(req, auth.token());

  return next(conToken).pipe(
    catchError((error: HttpErrorResponse) => {
      const esAuth = req.url.includes('/api/auth/');
      if (error.status !== 401 || esAuth) {
        return throwError(() => error);
      }
      return from(auth.refresh()).pipe(
        switchMap((ok) => {
          if (!ok) return throwError(() => error);
          return next(adjuntar(req, auth.token()));
        }),
      );
    }),
  );
}

function adjuntar(req: HttpRequest<unknown>, token: string | null): HttpRequest<unknown> {
  if (!token || req.url.includes('/api/public/')) return req;
  return req.clone({ setHeaders: { Authorization: `Bearer ${token}` } });
}
