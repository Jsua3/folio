import { Pipe, PipeTransform } from '@angular/core';

const COP = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0,
});

const FECHA = new Intl.DateTimeFormat('es-CO', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'America/Bogota',
});

/** `$ 1.234.500` — COP sin decimales (§1.3). */
export function formatearCop(valor: number): string {
  return COP.format(valor);
}

/** `dd/MM/yyyy` en America/Bogota (§1.3). */
export function formatearFecha(iso: string | null): string {
  if (!iso) return '—';
  return FECHA.format(new Date(iso));
}

@Pipe({ name: 'cop' })
export class CopPipe implements PipeTransform {
  transform(valor: number | null | undefined): string {
    return valor == null ? '—' : formatearCop(valor);
  }
}

@Pipe({ name: 'fechaCo' })
export class FechaCoPipe implements PipeTransform {
  transform(iso: string | null | undefined): string {
    return formatearFecha(iso ?? null);
  }
}

/** "hace 3 días" para timeline. */
export function haceDias(iso: string): string {
  const dias = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (dias <= 0) return 'hoy';
  if (dias === 1) return 'ayer';
  if (dias < 30) return `hace ${dias} días`;
  const meses = Math.floor(dias / 30);
  return meses === 1 ? 'hace 1 mes' : `hace ${meses} meses`;
}
