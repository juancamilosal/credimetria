import {
  Component,
  ElementRef,
  computed,
  inject,
  input,
  model,
  signal,
  viewChild,
} from '@angular/core';

export interface OpcionSelector {
  valor: string;
  texto: string;
}

let contador = 0;

/**
 * Lista desplegable con el estilo de la página (la del navegador sale con
 * los colores del sistema y no se ve igual en cada celular). Funciona con el
 * teclado como un select: flechas, Inicio, Fin, Enter, Espacio, Escape y la
 * primera letra de la opción.
 */
@Component({
  selector: 'app-selector',
  host: {
    class: 'selector',
    '(document:pointerdown)': 'fuera($event)',
  },
  template: `
    <button
      #boton
      type="button"
      class="selector-boton"
      role="combobox"
      aria-haspopup="listbox"
      [id]="idCampo()"
      [attr.aria-expanded]="abierto()"
      [attr.aria-controls]="idLista"
      [attr.aria-activedescendant]="
        abierto() && activa() >= 0 ? idLista + '-' + activa() : null
      "
      [attr.aria-invalid]="invalido() || null"
      [class.vacio]="!elegida()"
      (click)="alternar()"
      (keydown)="tecla($event)"
    >
      <span class="selector-texto">{{ elegida()?.texto ?? marcador() }}</span>
      <svg
        class="selector-flecha"
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2.2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M6 9l6 6 6-6" />
      </svg>
    </button>
    @if (abierto()) {
      <ul
        class="selector-lista"
        role="listbox"
        tabindex="-1"
        [id]="idLista"
        [attr.aria-labelledby]="idCampo()"
      >
        @for (o of opciones(); track o.valor; let i = $index) {
          <li
            role="option"
            [id]="idLista + '-' + i"
            [attr.aria-selected]="o.valor === valor()"
            [class.activa]="i === activa()"
            [class.elegida]="o.valor === valor()"
            (pointerenter)="activa.set(i)"
            (click)="elegir(i)"
          >
            <span>{{ o.texto }}</span>
            @if (o.valor === valor()) {
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2.6"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path d="M5 12l5 5 9-10" />
              </svg>
            }
          </li>
        }
      </ul>
    }
  `,
  styleUrl: './selector.css',
})
export class Selector {
  readonly opciones = input.required<OpcionSelector[]>();
  readonly valor = model<string>('');
  /** El id del botón, para el `for` de la etiqueta. */
  readonly idCampo = input.required<string>();
  readonly marcador = input('Elige una opción');
  readonly invalido = input(false);

  protected readonly idLista = `selector-${++contador}`;
  protected readonly abierto = signal(false);
  protected readonly activa = signal(-1);
  protected readonly elegida = computed(() =>
    this.opciones().find((o) => o.valor === this.valor()),
  );

  private readonly anfitrion = inject(ElementRef<HTMLElement>);
  private readonly boton =
    viewChild.required<ElementRef<HTMLButtonElement>>('boton');

  protected alternar(): void {
    if (this.abierto()) this.cerrar();
    else this.abrir();
  }

  private abrir(): void {
    const i = this.opciones().findIndex((o) => o.valor === this.valor());
    this.activa.set(i >= 0 ? i : 0);
    this.abierto.set(true);
    setTimeout(() => this.verActiva());
  }

  private cerrar(): void {
    this.abierto.set(false);
  }

  protected elegir(i: number): void {
    const o = this.opciones()[i];
    if (o) this.valor.set(o.valor);
    this.cerrar();
    this.boton().nativeElement.focus();
  }

  protected fuera(e: Event): void {
    if (
      this.abierto() &&
      !this.anfitrion.nativeElement.contains(e.target as Node)
    ) {
      this.cerrar();
    }
  }

  protected tecla(e: KeyboardEvent): void {
    const n = this.opciones().length;
    if (!n) return;
    const mover = (i: number) => {
      e.preventDefault();
      if (!this.abierto()) {
        this.abrir();
        return;
      }
      this.activa.set(Math.max(0, Math.min(n - 1, i)));
      this.verActiva();
    };
    switch (e.key) {
      case 'ArrowDown':
        return mover(this.activa() + 1);
      case 'ArrowUp':
        return mover(this.activa() - 1);
      case 'Home':
        return mover(0);
      case 'End':
        return mover(n - 1);
      case 'Enter':
      case ' ':
        e.preventDefault();
        if (this.abierto()) this.elegir(this.activa());
        else this.abrir();
        return;
      case 'Escape':
      case 'Tab':
        if (this.abierto()) {
          if (e.key === 'Escape') e.preventDefault();
          this.cerrar();
        }
        return;
    }
    // La primera letra lleva a la opción que empieza así.
    if (e.key.length === 1 && /\S/.test(e.key)) {
      const letra = e.key.toLocaleLowerCase('es');
      const desde = this.abierto() ? this.activa() + 1 : 0;
      const lista = this.opciones();
      for (let k = 0; k < n; k++) {
        const i = (desde + k) % n;
        if (lista[i].texto.toLocaleLowerCase('es').startsWith(letra)) {
          if (this.abierto()) {
            this.activa.set(i);
            this.verActiva();
          } else {
            this.valor.set(lista[i].valor);
          }
          break;
        }
      }
    }
  }

  private verActiva(): void {
    const el = this.anfitrion.nativeElement.querySelector(
      `#${this.idLista}-${this.activa()}`,
    ) as HTMLElement | null;
    el?.scrollIntoView?.({ block: 'nearest' });
  }
}
