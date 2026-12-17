import { Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { EntradaMoneda } from '../../../compartido/entrada-moneda/entrada-moneda';
import { PesosPipe } from '../../../compartido/pipes/formato';
import {
  TASA_PRUEBA,
  movimientosPrueba,
} from '../../../core/datos/presupuesto-prueba';
import {
  CONCEPTOS_SUGERIDOS,
  MESES,
  Movimiento,
  TipoMovimiento,
  hoyColombia,
  rendimientoDelDia,
  resumenMes,
} from '../../../core/utilidades/presupuesto';

const DIA = new Intl.DateTimeFormat('es-CO', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});

/** "1.250.000,50" → 1250000.5 */
export function leerMonto(texto: string): number {
  const n = Number(texto.replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
}

/** "8,25" u "8.25" → 8.25 */
export function leerTasa(texto: string): number | null {
  const n = Number(texto.trim().replace(',', '.'));
  return Number.isFinite(n) && n >= 0 && n <= 100 ? n : null;
}

/**
 * Mi presupuesto: el mes elegido con su saldo, lo que entró, salió y rentó,
 * y los movimientos de cada día con su concepto.
 *
 * VISTA PREVIA (17 dic 2026): arranca con datos de ejemplo y lo que se
 * agrega o borra vive solo en esta pestaña (no se guarda).
 */
@Component({
  selector: 'app-panel-presupuesto',
  imports: [FormsModule, RouterLink, EntradaMoneda, PesosPipe],
  templateUrl: './panel-presupuesto.html',
  styleUrl: './panel-presupuesto.css',
})
export class PanelPresupuesto {
  protected readonly hoy = hoyColombia();
  protected readonly meses = MESES;
  protected readonly sugeridos = CONCEPTOS_SUGERIDOS;

  protected readonly movimientos = signal<Movimiento[]>(
    movimientosPrueba(this.hoy),
  );
  protected readonly tasa = signal(TASA_PRUEBA);
  protected readonly tasaTexto = signal(String(TASA_PRUEBA).replace('.', ','));
  protected readonly anio = signal(Number(this.hoy.slice(0, 4)));
  protected readonly mes = signal(Number(this.hoy.slice(5, 7)));
  protected readonly todosLosDias = signal(false);

  protected readonly anios = computed(() => {
    const actual = Number(this.hoy.slice(0, 4));
    const primero = this.movimientos().reduce(
      (min, m) => Math.min(min, Number(m.fecha.slice(0, 4))),
      actual,
    );
    const lista: number[] = [];
    for (let a = actual; a >= primero; a--) lista.push(a);
    return lista;
  });

  protected readonly resumen = computed(() =>
    resumenMes(
      this.movimientos(),
      this.tasa(),
      this.anio(),
      this.mes(),
      this.hoy,
    ),
  );

  protected readonly dias = computed(() =>
    this.todosLosDias()
      ? this.resumen().dias
      : this.resumen().dias.filter((d) => d.movimientos.length),
  );

  /** Saldo de hoy y lo que renta al día (sin importar el mes que se mira). */
  protected readonly hoyResumen = computed(() => {
    const r = resumenMes(
      this.movimientos(),
      this.tasa(),
      Number(this.hoy.slice(0, 4)),
      Number(this.hoy.slice(5, 7)),
      this.hoy,
    );
    return {
      saldo: r.saldoFinal,
      alDia: rendimientoDelDia(r.saldoFinal, this.tasa()),
    };
  });

  protected readonly esMesActual = computed(
    () =>
      `${this.anio()}-${String(this.mes()).padStart(2, '0')}` >=
      this.hoy.slice(0, 7),
  );

  // Nuevo movimiento
  protected readonly tipo = signal<TipoMovimiento>('retiro');
  protected readonly fecha = signal(this.hoy);
  protected readonly concepto = signal('');
  protected readonly monto = signal('');
  protected readonly intento = signal(false);
  protected readonly montoValido = computed(() => leerMonto(this.monto()) > 0);
  protected readonly conceptoValido = computed(() => !!this.concepto().trim());
  protected readonly fechaValida = computed(
    () => /^\d{4}-\d{2}-\d{2}$/.test(this.fecha()) && this.fecha() <= this.hoy,
  );

  protected nombreDia(fecha: string): string {
    const texto = DIA.format(new Date(`${fecha}T00:00:00Z`));
    return texto.charAt(0).toUpperCase() + texto.slice(1);
  }

  protected moverMes(paso: number): void {
    const d = new Date(Date.UTC(this.anio(), this.mes() - 1 + paso, 1));
    this.anio.set(d.getUTCFullYear());
    this.mes.set(d.getUTCMonth() + 1);
  }

  protected cambiarTasa(texto: string): void {
    this.tasaTexto.set(texto);
    const n = leerTasa(texto);
    if (n !== null) this.tasa.set(n);
  }

  protected agregar(): void {
    this.intento.set(true);
    if (!this.montoValido() || !this.conceptoValido() || !this.fechaValida()) {
      return;
    }
    const nuevo: Movimiento = {
      id: `${Date.now()}`,
      fecha: this.fecha(),
      tipo: this.tipo(),
      concepto: this.concepto().trim().slice(0, 80),
      monto: leerMonto(this.monto()),
    };
    this.movimientos.update((l) => [...l, nuevo]);
    // Se ve el mes del movimiento que se acaba de anotar.
    this.anio.set(Number(nuevo.fecha.slice(0, 4)));
    this.mes.set(Number(nuevo.fecha.slice(5, 7)));
    this.concepto.set('');
    this.monto.set('');
    this.intento.set(false);
  }

  protected borrar(id: string): void {
    this.movimientos.update((l) => l.filter((m) => m.id !== id));
  }
}
