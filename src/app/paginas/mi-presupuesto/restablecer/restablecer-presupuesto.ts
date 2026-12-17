import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  PresupuestoService,
  codigoError,
} from '../../../core/servicios/presupuesto.service';

/** /mi-presupuesto/restablecer?token=…: poner una contraseña nueva. */
@Component({
  selector: 'app-restablecer-presupuesto',
  imports: [FormsModule, RouterLink],
  template: `
    <div class="wrap pagina">
      <div class="caja">
        @if (listo()) {
          <div class="listo" role="status">
            <h1>Contraseña cambiada</h1>
            <p>Ya puedes seguir con tu presupuesto.</p>
            <a class="btn btn-principal" routerLink="/mi-presupuesto/panel"
              >Ir a mi presupuesto</a
            >
          </div>
        } @else {
          <form (ngSubmit)="guardar()" novalidate>
            <div class="intro">
              <h1>Pon una contraseña nueva</h1>
            </div>
            <div class="campo">
              <label for="reClave">Contraseña nueva</label>
              <input
                id="reClave"
                name="clave"
                type="password"
                autocomplete="new-password"
                [ngModel]="clave()"
                (ngModelChange)="clave.set($event)"
                [attr.aria-invalid]="intento() && clave().length < 8"
              />
              <span class="nota">Mínimo 8 caracteres.</span>
            </div>
            <div class="campo">
              <label for="reRepetir">Repite la contraseña</label>
              <input
                id="reRepetir"
                name="repetir"
                type="password"
                autocomplete="new-password"
                [ngModel]="repetir()"
                (ngModelChange)="repetir.set($event)"
                [attr.aria-invalid]="intento() && repetir() !== clave()"
              />
              @if (intento() && repetir() !== clave()) {
                <span class="error">Las contraseñas no son iguales.</span>
              }
            </div>
            @if (error(); as e) {
              <p class="mp-aviso mp-aviso-error" role="alert">
                {{ e }}
                @if (vencido()) {
                  <a routerLink="/mi-presupuesto/olvide">Pide otro enlace</a>.
                }
              </p>
            }
            <button
              class="btn btn-principal"
              type="submit"
              [disabled]="enviando()"
            >
              Guardar contraseña
            </button>
          </form>
        }
      </div>
    </div>
  `,
  styleUrl: '../registro/registro-presupuesto.css',
})
export class RestablecerPresupuesto implements OnInit {
  private readonly ruta = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly presupuesto = inject(PresupuestoService);
  private token = '';
  protected readonly clave = signal('');
  protected readonly repetir = signal('');
  protected readonly intento = signal(false);
  protected readonly enviando = signal(false);
  protected readonly listo = signal(false);
  protected readonly vencido = signal(false);
  protected readonly error = signal<string | null>(null);

  ngOnInit(): void {
    this.token = this.ruta.snapshot.queryParamMap.get('token') ?? '';
    void this.router.navigate([], { replaceUrl: true, queryParams: {} });
  }

  protected async guardar(): Promise<void> {
    this.intento.set(true);
    this.error.set(null);
    this.vencido.set(false);
    if (this.clave().length < 8) {
      this.error.set('Usa al menos 8 caracteres.');
      return;
    }
    if (this.clave() !== this.repetir() || this.enviando()) return;
    this.enviando.set(true);
    try {
      await this.presupuesto.restablecer(this.token, this.clave());
      await this.presupuesto.yo().catch(() => null);
      this.listo.set(true);
    } catch (e) {
      const enlace = codigoError(e) === 'enlace';
      this.vencido.set(enlace);
      this.error.set(
        enlace
          ? 'El enlace venció o ya se usó.'
          : 'No pudimos cambiar la contraseña. Intenta de nuevo.',
      );
    } finally {
      this.enviando.set(false);
    }
  }
}
