import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  PresupuestoService,
  codigoError,
} from '../../../core/servicios/presupuesto.service';

/** /mi-presupuesto/confirmar?token=…: el enlace del correo de registro. */
@Component({
  selector: 'app-confirmar-presupuesto',
  imports: [RouterLink],
  template: `
    <div class="wrap pagina">
      <div class="caja">
        <div class="listo" role="status">
          @switch (estado()) {
            @case ('confirmando') {
              <h1>Confirmando tu cuenta…</h1>
            }
            @case ('listo') {
              <h1>¡Listo! Tu cuenta quedó confirmada</h1>
              <p>Ya puedes organizar tu presupuesto y crear recordatorios.</p>
              <a class="btn btn-principal" routerLink="/mi-presupuesto/panel"
                >Ir a mi presupuesto</a
              >
            }
            @default {
              <h1>Este enlace ya no sirve</h1>
              <p>
                Puede que ya lo hayas usado o que haya vencido (dura 48 horas).
                Intenta entrar; si tu cuenta no está confirmada, te ofrecemos
                mandarte el enlace otra vez.
              </p>
              <a class="btn btn-principal" routerLink="/mi-presupuesto"
                >Ir a entrar</a
              >
            }
          }
        </div>
      </div>
    </div>
  `,
  styleUrl: '../registro/registro-presupuesto.css',
})
export class ConfirmarPresupuesto implements OnInit {
  private readonly ruta = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly presupuesto = inject(PresupuestoService);
  protected readonly estado = signal<'confirmando' | 'listo' | 'error'>(
    'confirmando',
  );

  async ngOnInit(): Promise<void> {
    const token = this.ruta.snapshot.queryParamMap.get('token') ?? '';
    // El token no se queda en la barra de direcciones ni en el historial.
    void this.router.navigate([], { replaceUrl: true, queryParams: {} });
    if (!token) return this.estado.set('error');
    try {
      await this.presupuesto.confirmar(token);
      this.estado.set('listo');
    } catch (e) {
      console.warn('No se pudo confirmar:', codigoError(e));
      this.estado.set('error');
    }
  }
}
