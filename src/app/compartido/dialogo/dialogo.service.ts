import { Injectable, signal } from '@angular/core';

export interface PreguntaDialogo {
  titulo: string;
  mensaje?: string;
  /** Texto del botón que confirma. Por defecto "Aceptar". */
  aceptar?: string;
  /** Texto del botón que cancela. Por defecto "Cancelar"; null = sin él (aviso). */
  cancelar?: string | null;
  /** Acciones que borran algo: el botón va en rojo y lleva ícono. */
  peligro?: boolean;
}

interface Abierto extends PreguntaDialogo {
  responder: (si: boolean) => void;
}

/**
 * Ventana para confirmar (en lugar del `confirm()` del navegador, que no se
 * puede diseñar). `<app-dialogo />` está en `app.html`.
 *
 *   if (!(await dialogo.confirmar({ titulo: '¿Borrar?', peligro: true }))) return;
 */
@Injectable({ providedIn: 'root' })
export class DialogoService {
  readonly abierto = signal<Abierto | null>(null);

  confirmar(pregunta: PreguntaDialogo): Promise<boolean> {
    // Si había otra abierta, se toma como cancelada.
    this.abierto()?.responder(false);
    return new Promise((ok) => {
      this.abierto.set({
        ...pregunta,
        responder: (si) => {
          this.abierto.set(null);
          ok(si);
        },
      });
    });
  }
}
