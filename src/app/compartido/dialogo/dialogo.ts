import {
  Component,
  ElementRef,
  effect,
  inject,
  untracked,
  viewChild,
} from '@angular/core';
import { DialogoService } from './dialogo.service';

/**
 * La ventana de `DialogoService`. Usa `<dialog>` del navegador con
 * `showModal()`: deja el resto de la página inerte, mantiene el foco adentro
 * y se cierra con Escape (eso cuenta como "Cancelar").
 */
@Component({
  selector: 'app-dialogo',
  template: `
    <dialog
      #ventana
      class="dialogo"
      [class.peligro]="d()?.peligro"
      aria-labelledby="dialogoTitulo"
      [attr.aria-describedby]="d()?.mensaje ? 'dialogoMensaje' : null"
      (cancel)="$event.preventDefault(); responder(false)"
      (click)="fuera($event)"
    >
      @if (d(); as p) {
        <div class="dialogo-caja">
          <span class="dialogo-icono" aria-hidden="true">
            @if (p.peligro) {
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
              >
                <path d="M4 7h16M10 11v6M14 11v6" />
                <path d="M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12" />
                <path d="M9 7V4h6v3" />
              </svg>
            } @else {
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
              >
                <circle cx="12" cy="12" r="9" />
                <path d="M12 8v5M12 16.5v.5" />
              </svg>
            }
          </span>
          <h2 id="dialogoTitulo">{{ p.titulo }}</h2>
          @if (p.mensaje) {
            <p id="dialogoMensaje">{{ p.mensaje }}</p>
          }
          <div class="dialogo-botones">
            @if (p.cancelar !== null) {
              <button
                type="button"
                class="btn btn-borde"
                autofocus
                (click)="responder(false)"
              >
                {{ p.cancelar ?? 'Cancelar' }}
              </button>
            }
            <button
              type="button"
              class="btn"
              [class.btn-principal]="!p.peligro"
              [class.btn-peligro]="p.peligro"
              (click)="responder(true)"
            >
              {{ p.aceptar ?? 'Aceptar' }}
            </button>
          </div>
        </div>
      }
    </dialog>
  `,
  styleUrl: './dialogo.css',
})
export class Dialogo {
  private readonly servicio = inject(DialogoService);
  protected readonly d = this.servicio.abierto;
  private readonly ventana =
    viewChild.required<ElementRef<HTMLDialogElement>>('ventana');

  constructor() {
    effect(() => {
      const abierto = !!this.d();
      untracked(() => {
        const v = this.ventana().nativeElement;
        if (abierto && !v.open) v.showModal?.();
        if (!abierto && v.open) v.close();
      });
    });
  }

  protected responder(si: boolean): void {
    this.d()?.responder(si);
  }

  /** Un toque en el fondo oscuro (fuera de la caja) cancela. */
  protected fuera(e: MouseEvent): void {
    if (e.target === this.ventana().nativeElement) this.responder(false);
  }
}
