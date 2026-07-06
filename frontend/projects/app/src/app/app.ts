import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ThemeService, ToastComponent } from 'obsidiana-ui';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, ToastComponent],
  template: `
    <router-outlet />
    <og-toast />
  `,
})
export class App {
  constructor() {
    // Tono de firma de Folio (§3.1): cobre, ≤ 12%, solo dataviz/badges/detalles.
    inject(ThemeService).applyProjectTone('folio');
  }
}
