import {
  Component,
  afterNextRender,
  effect,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  NavigationEnd,
  Router,
  RouterLink,
  RouterLinkActive,
} from '@angular/router';
import { filter } from 'rxjs';
import { PresupuestoService } from '../../core/servicios/presupuesto.service';
import { TemaService } from '../../core/servicios/tema.service';
import { Logo } from '../logo/logo';

@Component({
  selector: 'app-encabezado',
  imports: [RouterLink, RouterLinkActive, Logo],
  templateUrl: './encabezado.html',
  styleUrl: './encabezado.css',
})
export class Encabezado {
  protected readonly menuAbierto = signal(false);
  protected readonly temas = inject(TemaService);
  private readonly presupuesto = inject(PresupuestoService);

  /**
   * "Hola, Laura" si en este navegador hay una sesión de Mi presupuesto;
   * null muestra "Ingresar". Se lee después de hidratar (el servidor no sabe
   * quién entra) y se actualiza al entrar o salir.
   */
  protected readonly nombre = signal<string | null>(null);
  private listo = false;

  /**
   * "Ir al contenido": con `<base href="/">` el enlace "#contenido" llevaría
   * a la portada; se pasa el foco al contenido de la página actual.
   */
  protected saltar(evento: Event): void {
    evento.preventDefault();
    const main = document.getElementById('contenido');
    main?.focus();
    main?.scrollIntoView();
  }

  constructor() {
    afterNextRender(() => {
      this.listo = true;
      this.nombre.set(this.presupuesto.nombreGuardado());
    });
    effect(() => {
      this.presupuesto.cuenta();
      if (this.listo) this.nombre.set(this.presupuesto.nombreGuardado());
    });
    // El menú del celular se cierra al cambiar de página.
    inject(Router)
      .events.pipe(
        filter((e) => e instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.menuAbierto.set(false));
  }

  protected alternarMenu(): void {
    this.menuAbierto.update((abierto) => !abierto);
  }
}
