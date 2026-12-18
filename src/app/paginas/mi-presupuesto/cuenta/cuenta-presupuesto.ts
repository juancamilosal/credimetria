import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DialogoService } from '../../../compartido/dialogo/dialogo.service';
import { Router, RouterLink } from '@angular/router';
import {
  PresupuestoService,
  codigoError,
} from '../../../core/servicios/presupuesto.service';
import { TIPOS_DOCUMENTO } from '../../../core/utilidades/presupuesto';
import { NavPresupuesto } from '../nav/nav-presupuesto';

/** Mi cuenta: los datos de la persona y borrar la cuenta (Ley 1581). */
@Component({
  selector: 'app-cuenta-presupuesto',
  imports: [FormsModule, RouterLink, NavPresupuesto],
  template: `
    <div class="wrap pagina">
      <app-nav-presupuesto />

      @if (presupuesto.cuenta(); as c) {
        <section class="caja" aria-labelledby="tituloDatos">
          <h2 id="tituloDatos">Tus datos</h2>
          <dl>
            <div>
              <dt>Nombre</dt>
              <dd>{{ c.nombre }} {{ c.apellido }}</dd>
            </div>
            <div>
              <dt>Documento</dt>
              <dd>{{ tipoDocumento(c.tipoDocumento) }} {{ c.documento }}</dd>
            </div>
            <div>
              <dt>Correo</dt>
              <dd>{{ c.correo }}</dd>
            </div>
          </dl>
          <p class="nota">
            ¿Algún dato está mal? Escríbenos a
            <a href="mailto:gerencia@credimetria.com"
              >gerencia&#64;credimetria.com</a
            >. Para cambiar la contraseña usa
            <a routerLink="/mi-presupuesto/olvide">¿Olvidaste tu contraseña?</a>
          </p>
        </section>

        <section class="caja peligro" aria-labelledby="tituloBorrar">
          <h2 id="tituloBorrar">Borrar mi cuenta</h2>
          <p>
            Se borran tu cuenta, todos tus movimientos y tus recordatorios. No
            se puede deshacer.
          </p>
          <form (ngSubmit)="borrar()" novalidate class="borrar">
            <div class="campo">
              <label for="cuClave">Escribe tu contraseña para confirmar</label>
              <input
                id="cuClave"
                name="clave"
                type="password"
                autocomplete="current-password"
                [ngModel]="clave()"
                (ngModelChange)="clave.set($event)"
              />
            </div>
            @if (error(); as e) {
              <p class="mp-aviso mp-aviso-error" role="alert">{{ e }}</p>
            }
            <button
              class="btn btn-peligro"
              type="submit"
              [disabled]="!clave() || borrando()"
            >
              {{ borrando() ? 'Borrando…' : 'Borrar mi cuenta y mis datos' }}
            </button>
          </form>
        </section>
      }
    </div>
  `,
  styles: `
    .pagina {
      padding-block: 28px 56px;
      display: flex;
      flex-direction: column;
      gap: 20px;
    }
    .caja {
      max-width: 640px;
      background: var(--cm-blanco);
      border: 1px solid var(--cm-linea);
      border-radius: var(--cm-r-bloque);
      padding: 22px;
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .peligro {
      border-color: var(--cm-error);
    }
    h2 {
      font-size: 18px;
      font-weight: 800;
    }
    p {
      margin: 0;
    }
    dl {
      margin: 0;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    dl div {
      display: grid;
      grid-template-columns: 120px 1fr;
      gap: 12px;
    }
    dt {
      color: var(--cm-gris);
    }
    dd {
      margin: 0;
      font-weight: 600;
      overflow-wrap: anywhere;
    }
    .borrar {
      display: flex;
      flex-direction: column;
      gap: 12px;
      align-items: flex-start;
    }
    .borrar .campo {
      width: 100%;
    }
    .btn-peligro {
      background: var(--cm-error);
      color: #ffffff;
    }
  `,
})
export class CuentaPresupuesto {
  protected readonly presupuesto = inject(PresupuestoService);
  private readonly dialogo = inject(DialogoService);
  private readonly router = inject(Router);
  protected readonly clave = signal('');
  protected readonly borrando = signal(false);
  protected readonly error = signal<string | null>(null);

  protected tipoDocumento(id: string): string {
    return TIPOS_DOCUMENTO.find((t) => t.id === id)?.texto ?? id;
  }

  protected async borrar(): Promise<void> {
    if (this.borrando()) return;
    const si = await this.dialogo.confirmar({
      titulo: '¿Borrar tu cuenta?',
      mensaje:
        'Se borran tu cuenta, tus movimientos, bolsillos, presupuesto y recordatorios. No se puede deshacer.',
      aceptar: 'Borrar mi cuenta',
      peligro: true,
    });
    if (!si) return;
    this.borrando.set(true);
    this.error.set(null);
    try {
      await this.presupuesto.borrarCuenta(this.clave());
      void this.router.navigate(['/mi-presupuesto'], {
        queryParams: { borrada: 1 },
      });
    } catch (e) {
      this.error.set(
        codigoError(e) === 'clave'
          ? 'La contraseña no coincide.'
          : 'No pudimos borrar la cuenta. Intenta de nuevo.',
      );
    } finally {
      this.borrando.set(false);
    }
  }
}
