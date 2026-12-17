import { RenderMode, ServerRoute } from '@angular/ssr';

export const serverRoutes: ServerRoute[] = [
  // La administración depende de la sesión del navegador: no se prerenderiza.
  { path: 'admin', renderMode: RenderMode.Client },
  { path: 'admin/**', renderMode: RenderMode.Client },
  // Mi presupuesto depende de la sesión (cookie) y los enlaces de los
  // correos llevan tokens: se arman en el navegador. La presentación
  // (/mi-presupuesto) sí se arma en el servidor.
  { path: 'mi-presupuesto/**', renderMode: RenderMode.Client },
  // Las tasas cambian cada semana: cada visita se arma en el servidor con
  // los datos de Directus del momento, en vez de prerenderizar al compilar.
  {
    path: '**',
    renderMode: RenderMode.Server,
  },
];
