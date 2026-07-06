import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    loadComponent: () => import('./pages/landing').then((m) => m.LandingPage),
    title: 'Folio',
  },
  {
    // Playground del sistema de diseño — en producción se protege con DEMO_MODE
    path: '_lab',
    loadComponent: () => import('obsidiana-ui').then((m) => m.OgLabPageComponent),
    title: 'Folio · Lab',
  },
  { path: '**', redirectTo: '' },
];
