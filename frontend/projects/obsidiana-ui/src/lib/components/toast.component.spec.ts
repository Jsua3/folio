import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastService } from './toast.component';

describe('ToastService', () => {
  let servicio: ToastService;

  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});
    servicio = TestBed.inject(ToastService);
  });

  afterEach(() => vi.useRealTimers());

  it('un aviso normal se retira solo al vencer su TTL', () => {
    servicio.show('hola', 'info', 1000);
    expect(servicio.toasts()).toHaveLength(1);
    vi.advanceTimersByTime(1001);
    expect(servicio.toasts()).toHaveLength(0);
  });

  it('ttlMs 0 permanece hasta que lo cierren', () => {
    const id = servicio.show('quedate', 'info', 0);
    vi.advanceTimersByTime(60_000);
    expect(servicio.toasts()).toHaveLength(1);
    servicio.dismiss(id);
    expect(servicio.toasts()).toHaveLength(0);
  });

  it('la acción se ejecuta y el aviso se retira solo', () => {
    const run = vi.fn();
    servicio.show('¿verlo en oscuro?', 'info', 0, { label: 'Ver en oscuro', run });
    servicio.ejecutar(servicio.toasts()[0]);
    expect(run).toHaveBeenCalledOnce();
    expect(servicio.toasts()).toHaveLength(0);
  });

  it('ejecutar() sobre un aviso sin acción cierra sin lanzar', () => {
    servicio.show('solo informativo', 'info', 0);
    expect(() => servicio.ejecutar(servicio.toasts()[0])).not.toThrow();
    expect(servicio.toasts()).toHaveLength(0);
  });
});
