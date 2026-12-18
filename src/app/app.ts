import { Component, afterNextRender, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Encabezado } from './compartido/encabezado/encabezado';
import { Dialogo } from './compartido/dialogo/dialogo';
import { Pie } from './compartido/pie/pie';
import { AnaliticaService } from './core/servicios/analitica.service';
import { InstalarAppService } from './core/servicios/instalar-app.service';
import { SeoService } from './core/servicios/seo.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, Encabezado, Pie, Dialogo],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  constructor() {
    // Descripción, canonical, Open Graph y Twitter de cada página.
    inject(SeoService).iniciar();
    // Mi presupuesto se puede instalar como app (manifiesto propio).
    inject(InstalarAppService).iniciar();
    // Google Analytics: cuenta todas las visitas (sin aviso de cookies).
    const analitica = inject(AnaliticaService);
    afterNextRender(() => analitica.iniciar());
  }
}
