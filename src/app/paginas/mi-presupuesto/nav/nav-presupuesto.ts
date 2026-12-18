import { Component, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { PresupuestoService } from '../../../core/servicios/presupuesto.service';

/** Encabezado de Mi presupuesto: saludo, pestañas y "Salir". */
@Component({
  selector: 'app-nav-presupuesto',
  imports: [RouterLink, RouterLinkActive],
  template: `
    <header class="encabezado">
      <div>
        <h1>Mi presupuesto</h1>
        @if (presupuesto.cuenta(); as c) {
          <p class="muted">Hola, {{ c.nombre }}.</p>
        }
      </div>
      <button class="btn btn-borde salir" type="button" (click)="salir()">
        Salir
      </button>
    </header>
    <nav class="pestanas" aria-label="Mi presupuesto">
      <a
        routerLink="/mi-presupuesto/panel"
        routerLinkActive="activa"
        ariaCurrentWhenActive="page"
        >Movimientos</a
      >
      <a
        routerLink="/mi-presupuesto/cuentas"
        routerLinkActive="activa"
        ariaCurrentWhenActive="page"
        >Cuentas</a
      >
      <a
        routerLink="/mi-presupuesto/resumen"
        routerLinkActive="activa"
        ariaCurrentWhenActive="page"
        >Resumen</a
      >
      <a
        routerLink="/mi-presupuesto/mensual"
        routerLinkActive="activa"
        ariaCurrentWhenActive="page"
        >Mensual</a
      >
      <a
        routerLink="/mi-presupuesto/recordatorios"
        routerLinkActive="activa"
        ariaCurrentWhenActive="page"
        >Recordatorios</a
      >
      <a
        routerLink="/mi-presupuesto/cuenta"
        routerLinkActive="activa"
        ariaCurrentWhenActive="page"
        >Mi cuenta</a
      >
    </nav>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .encabezado {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 16px;
    }
    h1 {
      font-size: clamp(26px, 4vw, 34px);
      font-weight: 800;
    }
    p {
      margin: 0;
    }
    .salir {
      min-height: 40px;
      padding: 8px 16px;
    }
    .pestanas {
      display: flex;
      gap: 4px;
      border-bottom: 1px solid var(--cm-linea);
      overflow-x: auto;
      overflow-y: hidden;
      scrollbar-width: none;
    }
    .pestanas::-webkit-scrollbar {
      display: none;
    }
    .pestanas a {
      padding: 10px 14px;
      font-weight: 700;
      color: var(--cm-gris);
      text-decoration: none;
      border-bottom: 3px solid transparent;
      margin-bottom: -1px;
      white-space: nowrap;
    }
    .pestanas a.activa {
      color: var(--cm-enlace);
      border-bottom-color: var(--cm-marca-600);
    }
    @media (max-width: 480px) {
      .pestanas {
        gap: 0;
      }
      .pestanas a {
        padding: 10px 8px;
        font-size: 15px;
      }
    }
  `,
})
export class NavPresupuesto {
  protected readonly presupuesto = inject(PresupuestoService);
  private readonly router = inject(Router);

  protected async salir(): Promise<void> {
    await this.presupuesto.salir();
    void this.router.navigate(['/mi-presupuesto']);
  }
}
