import { Routes } from '@angular/router';
import { authGuard } from './core/auth.guard';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    loadComponent: () => import('./pages/landing').then((m) => m.LandingPage),
    title: 'Folio — CRM + facturación para pymes',
  },
  {
    path: 'login',
    loadComponent: () => import('./pages/login').then((m) => m.LoginPage),
    title: 'Folio · Iniciar sesión',
  },
  {
    path: 'app',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/app/shell').then((m) => m.ShellPage),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      {
        path: 'dashboard',
        loadComponent: () => import('./pages/app/dashboard').then((m) => m.DashboardPage),
        title: 'Folio · Dashboard',
      },
      {
        path: 'clientes',
        loadComponent: () => import('./pages/app/clientes').then((m) => m.ClientesPage),
        title: 'Folio · Clientes',
      },
      {
        path: 'clientes/:id',
        loadComponent: () => import('./pages/app/cliente-detalle').then((m) => m.ClienteDetallePage),
        title: 'Folio · Cliente',
      },
      {
        path: 'pipeline',
        loadComponent: () => import('./pages/app/pipeline').then((m) => m.PipelinePage),
        title: 'Folio · Pipeline',
      },
      {
        path: 'cotizaciones',
        loadComponent: () => import('./pages/app/cotizaciones').then((m) => m.CotizacionesPage),
        title: 'Folio · Cotizaciones',
      },
      {
        path: 'facturas',
        loadComponent: () => import('./pages/app/facturas').then((m) => m.FacturasPage),
        title: 'Folio · Facturas',
      },
    ],
  },
  {
    // Playground del sistema de diseño — en producción se protege con DEMO_MODE
    path: '_lab',
    loadComponent: () => import('obsidiana-ui').then((m) => m.OgLabPageComponent),
    title: 'Folio · Lab',
  },
  { path: '**', redirectTo: '' },
];
