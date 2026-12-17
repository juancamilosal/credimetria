import { Component, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Verificacion } from '../../../compartido/verificacion/verificacion';
import {
  PresupuestoService,
  codigoError,
} from '../../../core/servicios/presupuesto.service';

/** "¿Olvidaste tu contraseña?": manda el enlace para poner una nueva. */
@Component({
  selector: 'app-olvide-presupuesto',
  imports: [FormsModule, RouterLink, Verificacion],
  template: `
    <div class="wrap pagina">
      <div class="caja">
        @if (enviado()) {
          <div class="listo" role="status">
            <h1>Revisa tu correo</h1>
            <p>
              Si hay una cuenta con <strong>{{ correo() }}</strong
              >, te llegó un enlace para poner una contraseña nueva. Vence en 2
              horas.
            </p>
            <p class="nota">
              ¿No te llegó? Revisa en correo no deseado o promociones.
            </p>
            <a class="btn btn-borde" routerLink="/mi-presupuesto"
              >Ir a entrar</a
            >
          </div>
        } @else {
          <form (ngSubmit)="enviar()" novalidate>
            <div class="intro">
              <h1>¿Olvidaste tu contraseña?</h1>
              <p class="muted">
                Escribe el correo de tu cuenta y te mandamos un enlace para
                poner una nueva.
              </p>
            </div>
            <div class="campo">
              <label for="olCorreo">Correo</label>
              <input
                id="olCorreo"
                name="correo"
                type="email"
                autocomplete="email"
                placeholder="tu@correo.com"
                [ngModel]="correo()"
                (ngModelChange)="correo.set($event)"
                [attr.aria-invalid]="intento() && !correoValido()"
              />
              @if (intento() && !correoValido()) {
                <span class="error">Escribe un correo válido.</span>
              }
            </div>
            <app-verificacion [(token)]="token" [(fallo)]="falloWidget" />
            @if (error(); as e) {
              <p class="mp-aviso mp-aviso-error" role="alert">{{ e }}</p>
            }
            <button
              class="btn btn-principal"
              type="submit"
              [disabled]="enviando() || !token()"
            >
              Mandarme el enlace
            </button>
            <p class="entrar">
              <a routerLink="/mi-presupuesto">Volver a entrar</a>
            </p>
          </form>
        }
      </div>
    </div>
  `,
  styleUrl: '../registro/registro-presupuesto.css',
})
export class OlvidePresupuesto {
  private readonly presupuesto = inject(PresupuestoService);
  private readonly verificacion = viewChild(Verificacion);
  protected readonly correo = signal('');
  protected readonly token = signal<string | null>(null);
  protected readonly falloWidget = signal(false);
  protected readonly intento = signal(false);
  protected readonly enviando = signal(false);
  protected readonly enviado = signal(false);
  protected readonly error = signal<string | null>(null);

  protected correoValido(): boolean {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.correo().trim());
  }

  protected async enviar(): Promise<void> {
    this.intento.set(true);
    this.error.set(null);
    const token = this.token();
    if (!this.correoValido() || !token || this.enviando()) return;
    this.enviando.set(true);
    try {
      await this.presupuesto.olvide(this.correo().trim(), token);
      this.enviado.set(true);
    } catch (e) {
      this.error.set(
        codigoError(e) === 'limite'
          ? 'Demasiados intentos. Espera unos minutos.'
          : 'No pudimos mandar el enlace. Intenta de nuevo.',
      );
      this.verificacion()?.reiniciar();
    } finally {
      this.enviando.set(false);
    }
  }
}
