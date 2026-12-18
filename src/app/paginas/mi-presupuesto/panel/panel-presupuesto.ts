import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { DialogoService } from '../../../compartido/dialogo/dialogo.service';
import { EntradaMoneda } from '../../../compartido/entrada-moneda/entrada-moneda';
import {
  PesosExactosPipe,
  formatoPesosExactos,
} from '../../../compartido/pipes/formato';
import { PresupuestoService } from '../../../core/servicios/presupuesto.service';
import {
  CONCEPTOS_SUGERIDOS,
  Cuenta,
  MESES,
  Movimiento,
  nombreCuenta,
  saldosPorCuenta,
  TipoMovimiento,
  hoyColombia,
  leerMonto,
  leerTasa,
  resumenMes,
} from '../../../core/utilidades/presupuesto';
import {
  OpcionSelector,
  Selector,
} from '../../../compartido/selector/selector';
import { BolsillosPresupuesto } from '../bolsillos/bolsillos-presupuesto';
import { NavPresupuesto } from '../nav/nav-presupuesto';

const DIA = new Intl.DateTimeFormat('es-CO', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});

/** El valor para el campo de monto: 1285460.86 → "1.285.460,86". */
const MONTO_CAMPO = new Intl.NumberFormat('es-CO', {
  maximumFractionDigits: 2,
});

/** Valor del selector de concepto que deja escribir uno propio. */
const OTRO = '__otro';

/** Valor de "Sin cuenta" en los selectores de cuenta. */
const SIN = 'sin';

export { leerMonto, leerTasa };

/**
 * Mi presupuesto: el mes elegido con su saldo, lo que entró, salió y rentó,
 * y los movimientos de cada día con su concepto.
 * Todo se guarda en la cuenta (Directus, por /api/presupuesto).
 */
@Component({
  selector: 'app-panel-presupuesto',
  imports: [
    FormsModule,
    RouterLink,
    EntradaMoneda,
    PesosExactosPipe,
    NavPresupuesto,
    Selector,
    BolsillosPresupuesto,
  ],
  templateUrl: './panel-presupuesto.html',
  styleUrl: './panel-presupuesto.css',
})
export class PanelPresupuesto implements OnInit {
  private readonly presupuesto = inject(PresupuestoService);
  private readonly dialogo = inject(DialogoService);
  private readonly ruta = inject(ActivatedRoute);
  protected readonly SIN = SIN;
  protected readonly hoy = hoyColombia();
  protected readonly meses = MESES;

  protected readonly movimientos = signal<Movimiento[]>([]);
  protected readonly cargando = signal(true);
  protected readonly errorCarga = signal(false);
  protected readonly guardando = signal(false);
  protected readonly errorGuardar = signal<string | null>(null);
  protected readonly anio = signal(Number(this.hoy.slice(0, 4)));
  protected readonly mes = signal(Number(this.hoy.slice(5, 7)));
  protected readonly todosLosDias = signal(false);
  /** En celular: si la hoja para anotar un movimiento está abierta. */
  protected readonly hojaAbierta = signal(false);
  /** Las cuentas de la persona (Efectivo, ahorros…). */
  protected readonly cuentas = signal<Cuenta[]>([]);
  /** La cuenta elegida en el formulario (SIN = sin cuenta). */
  protected readonly cuentaElegida = signal(SIN);
  /** Ver solo los movimientos de una cuenta: '' = todas, SIN o su id. */
  protected readonly filtroCuenta = signal('');

  protected readonly opcionesCuenta = computed<OpcionSelector[]>(() => [
    { valor: SIN, texto: 'Sin cuenta' },
    ...this.cuentas().map((c) => ({ valor: c.id, texto: nombreCuenta(c) })),
  ]);
  protected readonly opcionesFiltro = computed<OpcionSelector[]>(() => [
    { valor: '', texto: 'Todas las cuentas' },
    ...this.opcionesCuenta(),
  ]);

  /** Nombre corto de la cuenta de un movimiento ("Nómina · Bancolombia"). */
  protected readonly nombres = computed(
    () => new Map(this.cuentas().map((c) => [c.id, nombreCuenta(c)])),
  );

  /** La cuenta filtrada con su saldo (si el filtro es una cuenta). */
  protected readonly cuentaFiltrada = computed(() => {
    const id = this.filtroCuenta();
    const c = this.cuentas().find((x) => x.id === id);
    if (!c) return null;
    const s = saldosPorCuenta([c], this.movimientos()).get(c.id)!;
    return { nombre: nombreCuenta(c), saldo: s.saldo };
  });

  /** El movimiento que se está editando en el formulario, si hay uno. */
  protected readonly editando = signal<Movimiento | null>(null);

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
      0, // Los movimientos no rentan: el rendimiento va en los bolsillos.
      this.anio(),
      this.mes(),
      this.hoy,
    ),
  );

  protected readonly dias = computed(() => {
    const f = this.filtroCuenta();
    const dias = f
      ? this.resumen().dias.map((d) => ({
          ...d,
          movimientos: d.movimientos.filter((m) =>
            f === SIN ? !m.cuenta : m.cuenta === f,
          ),
        }))
      : this.resumen().dias;
    return this.todosLosDias()
      ? dias
      : dias.filter((d) => d.movimientos.length);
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
    await this.cargar();
  }

  protected async cargar(): Promise<void> {
    this.cargando.set(true);
    this.errorCarga.set(false);
    try {
      const [movimientos, cuentas] = await Promise.all([
        this.presupuesto.movimientos(),
        // Si las cuentas no cargan, los movimientos se ven igual.
        this.presupuesto.cuentas().catch(() => [] as Cuenta[]),
      ]);
      this.movimientos.set(movimientos);
      this.cuentas.set(cuentas);
      const f = this.ruta.snapshot.queryParamMap.get('cuenta');
      if (f && (f === SIN || cuentas.some((c) => c.id === f)))
        this.filtroCuenta.set(f);
    } catch {
      this.errorCarga.set(true);
    } finally {
      this.cargando.set(false);
    }
  }

  protected async agregar(): Promise<void> {
    this.intento.set(true);
    this.errorGuardar.set(null);
    if (!this.montoValido() || !this.conceptoValido() || !this.fechaValida()) {
      return;
    }
    if (this.guardando()) return;
    this.guardando.set(true);
    const datos = {
      fecha: this.fecha(),
      tipo: this.tipo(),
      concepto: this.concepto().trim().slice(0, 80),
      monto: leerMonto(this.monto()),
      cuenta: this.cuentaElegida() === SIN ? null : this.cuentaElegida(),
    };
    const editado = this.editando();
    try {
      const guardado = editado
        ? await this.presupuesto.cambiarMovimiento(editado.id, datos)
        : await this.presupuesto.crearMovimiento(datos);
      this.movimientos.update((l) =>
        editado
          ? l.map((m) =>
              m.id === editado.id
                ? { ...guardado, creado: guardado.creado ?? m.creado }
                : m,
            )
          : [...l, guardado],
      );
      // Se ve el mes del movimiento que se acaba de guardar.
      this.anio.set(Number(guardado.fecha.slice(0, 4)));
      this.mes.set(Number(guardado.fecha.slice(5, 7)));
      this.vaciarFormulario();
      if (this.hojaAbierta()) this.cerrarHoja();
    } catch {
      this.errorGuardar.set(
        editado
          ? 'No pudimos guardar los cambios. Intenta de nuevo.'
          : 'No pudimos guardar el movimiento. Intenta de nuevo.',
      );
    } finally {
      this.guardando.set(false);
    }
  }

  /** Pone el movimiento en el formulario para cambiarlo. */
  protected editar(m: Movimiento): void {
    this.editando.set(m);
    this.tipo.set(m.tipo);
    this.monto.set(MONTO_CAMPO.format(m.monto));
    if (CONCEPTOS_SUGERIDOS[m.tipo].includes(m.concepto)) {
      this.conceptoElegido.set(m.concepto);
      this.conceptoOtro.set('');
    } else {
      this.conceptoElegido.set(OTRO);
      this.conceptoOtro.set(m.concepto);
    }
    this.fecha.set(m.fecha);
    this.cuentaElegida.set(
      m.cuenta && this.cuentas().some((c) => c.id === m.cuenta)
        ? m.cuenta
        : SIN,
    );
    this.intento.set(false);
    this.errorGuardar.set(null);
    this.abrirHoja();
  }

  /** Deja de editar sin guardar y el formulario vuelve a "Anotar". */
  protected cancelarEdicion(): void {
    if (!this.editando()) return;
    this.vaciarFormulario();
    this.cerrarHoja();
  }

  private vaciarFormulario(): void {
    // Al anotar varios seguidos se queda la misma cuenta; al terminar de
    // editar, el formulario vuelve a como estaba.
    if (this.editando()) {
      this.editando.set(null);
      this.fecha.set(this.hoy);
      this.cuentaElegida.set(SIN);
    }
    this.conceptoElegido.set('');
    this.conceptoOtro.set('');
    this.monto.set('');
    this.intento.set(false);
    this.errorGuardar.set(null);
  }

  /** Celular: abre la hoja para anotar y pone el cursor en el valor. */
  protected abrirHoja(): void {
    this.hojaAbierta.set(true);
    setTimeout(() => document.getElementById('ppMonto')?.focus());
  }

  protected cerrarHoja(): void {
    // Cerrar la hoja mientras se edita es cancelar la edición.
    if (this.editando()) this.vaciarFormulario();
    if (!this.hojaAbierta()) return;
    this.hojaAbierta.set(false);
    setTimeout(() =>
      document.querySelector<HTMLElement>('.anotar-flotante')?.focus(),
    );
  }

  protected async borrar(m: Movimiento): Promise<void> {
    const si = await this.dialogo.confirmar({
      titulo: `¿Borrar "${m.concepto}"?`,
      mensaje: `${m.tipo === 'ingreso' ? 'Ingreso' : 'Gasto'} de ${formatoPesosExactos(m.monto)} del ${m.fecha.split('-').reverse().join('/')}. No se puede deshacer.`,
      aceptar: 'Borrar',
      peligro: true,
    });
    if (!si) return;
    try {
      await this.presupuesto.borrarMovimiento(m.id);
      this.movimientos.update((l) => l.filter((x) => x.id !== m.id));
      if (this.editando()?.id === m.id) this.cancelarEdicion();
    } catch {
      this.errorGuardar.set('No pudimos borrar el movimiento.');
    }
  }
}
