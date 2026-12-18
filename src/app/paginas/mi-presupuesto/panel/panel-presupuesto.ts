import {
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { EntradaMoneda } from '../../../compartido/entrada-moneda/entrada-moneda';
import { PesosPipe } from '../../../compartido/pipes/formato';
import { PresupuestoService } from '../../../core/servicios/presupuesto.service';
import {
  CONCEPTOS_SUGERIDOS,
  MESES,
  Movimiento,
  TipoMovimiento,
  hoyColombia,
  rendimientoDelDia,
  resumenMes,
} from '../../../core/utilidades/presupuesto';
import {
  OpcionSelector,
  Selector,
} from '../../../compartido/selector/selector';
import { NavPresupuesto } from '../nav/nav-presupuesto';

const DIA = new Intl.DateTimeFormat('es-CO', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});

/** Valor del selector de concepto que deja escribir uno propio. */
const OTRO = '__otro';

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
 * Todo se guarda en la cuenta (Directus, por /api/presupuesto).
 */
@Component({
  selector: 'app-panel-presupuesto',
  imports: [FormsModule, EntradaMoneda, PesosPipe, NavPresupuesto, Selector],
  templateUrl: './panel-presupuesto.html',
  styleUrl: './panel-presupuesto.css',
})
export class PanelPresupuesto implements OnInit {
  private readonly presupuesto = inject(PresupuestoService);
  private readonly destruir = inject(DestroyRef);
  protected readonly hoy = hoyColombia();
  protected readonly meses = MESES;

  protected readonly movimientos = signal<Movimiento[]>([]);
  protected readonly tasa = signal(0);
  protected readonly tasaTexto = signal('');
  protected readonly cargando = signal(true);
  protected readonly errorCarga = signal(false);
  protected readonly guardando = signal(false);
  protected readonly errorGuardar = signal<string | null>(null);
  protected readonly tasaGuardada = signal(false);
  private temporizadorTasa: ReturnType<typeof setTimeout> | undefined;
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
  /** El concepto elegido de la lista, u OTRO para escribirlo. */
  protected readonly conceptoElegido = signal('');
  protected readonly conceptoOtro = signal('');
  protected readonly OTRO = OTRO;
  protected readonly opcionesConcepto = computed<OpcionSelector[]>(() => [
    ...CONCEPTOS_SUGERIDOS[this.tipo()].map((c) => ({ valor: c, texto: c })),
    { valor: OTRO, texto: 'Otro (escríbelo)' },
  ]);
  protected readonly concepto = computed(() =>
    this.conceptoElegido() === OTRO
      ? this.conceptoOtro()
      : this.conceptoElegido(),
  );
  protected readonly monto = signal('');
  protected readonly intento = signal(false);
  protected readonly montoValido = computed(() => leerMonto(this.monto()) > 0);
  protected readonly conceptoValido = computed(() => !!this.concepto().trim());
  protected readonly fechaValida = computed(
    () => /^\d{4}-\d{2}-\d{2}$/.test(this.fecha()) && this.fecha() <= this.hoy,
  );

  /** Cambia entre ingreso y retiro; la lista de conceptos es otra. */
  protected cambiarTipo(t: TipoMovimiento): void {
    if (t === this.tipo()) return;
    this.tipo.set(t);
    if (this.conceptoElegido() !== OTRO) this.conceptoElegido.set('');
  }

  protected nombreDia(fecha: string): string {
    const texto = DIA.format(new Date(`${fecha}T00:00:00Z`));
    return texto.charAt(0).toUpperCase() + texto.slice(1);
  }

  protected moverMes(paso: number): void {
    const d = new Date(Date.UTC(this.anio(), this.mes() - 1 + paso, 1));
    this.anio.set(d.getUTCFullYear());
    this.mes.set(d.getUTCMonth() + 1);
  }

  async ngOnInit(): Promise<void> {
    this.destruir.onDestroy(() => clearTimeout(this.temporizadorTasa));
    await this.cargar();
  }

  protected async cargar(): Promise<void> {
    this.cargando.set(true);
    this.errorCarga.set(false);
    try {
      const [cuenta, movimientos] = await Promise.all([
        this.presupuesto.cuenta() ?? this.presupuesto.yo(),
        this.presupuesto.movimientos(),
      ]);
      this.movimientos.set(movimientos);
      const tasa = cuenta?.tasaEA ?? 0;
      this.tasa.set(tasa);
      this.tasaTexto.set(tasa ? String(tasa).replace('.', ',') : '');
    } catch {
      this.errorCarga.set(true);
    } finally {
      this.cargando.set(false);
    }
  }

  /** Cambia la tasa al escribir y la guarda un momento después. */
  protected cambiarTasa(texto: string): void {
    this.tasaTexto.set(texto);
    this.tasaGuardada.set(false);
    const n = texto.trim() === '' ? 0 : leerTasa(texto);
    if (n === null) return;
    this.tasa.set(n);
    clearTimeout(this.temporizadorTasa);
    this.temporizadorTasa = setTimeout(async () => {
      try {
        await this.presupuesto.cambiarTasa(n);
        this.tasaGuardada.set(true);
      } catch {
        this.errorGuardar.set('No pudimos guardar la tasa.');
      }
    }, 800);
  }

  protected async agregar(): Promise<void> {
    this.intento.set(true);
    this.errorGuardar.set(null);
    if (!this.montoValido() || !this.conceptoValido() || !this.fechaValida()) {
      return;
    }
    if (this.guardando()) return;
    this.guardando.set(true);
    try {
      const nuevo = await this.presupuesto.crearMovimiento({
        fecha: this.fecha(),
        tipo: this.tipo(),
        concepto: this.concepto().trim().slice(0, 80),
        monto: leerMonto(this.monto()),
      });
      this.movimientos.update((l) => [...l, nuevo]);
      // Se ve el mes del movimiento que se acaba de anotar.
      this.anio.set(Number(nuevo.fecha.slice(0, 4)));
      this.mes.set(Number(nuevo.fecha.slice(5, 7)));
      this.conceptoElegido.set('');
      this.conceptoOtro.set('');
      this.monto.set('');
      this.intento.set(false);
    } catch {
      this.errorGuardar.set(
        'No pudimos guardar el movimiento. Intenta de nuevo.',
      );
    } finally {
      this.guardando.set(false);
    }
  }

  protected async borrar(m: Movimiento): Promise<void> {
    if (!confirm(`¿Borrar "${m.concepto}"?`)) return;
    try {
      await this.presupuesto.borrarMovimiento(m.id);
      this.movimientos.update((l) => l.filter((x) => x.id !== m.id));
    } catch {
      this.errorGuardar.set('No pudimos borrar el movimiento.');
    }
  }
}
