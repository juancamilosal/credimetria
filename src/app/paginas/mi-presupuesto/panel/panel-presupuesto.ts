import {
  Component,
  OnInit,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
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
  TipoAnotable,
  esDeBolsillo,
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

/** En Desde/Hacia del traslado, los bolsillos van con este prefijo. */
const BOLSILLO = 'bolsillo:';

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
  private readonly bolsillos = viewChild(BolsillosPresupuesto);
  /** Los bolsillos (los carga su componente), para los traslados. */
  protected readonly listaBolsillos = computed(
    () => this.bolsillos()?.lista() ?? [],
  );
  /** Hay traslados con dos cuentas, o con una cuenta y un bolsillo. */
  protected readonly puedeTrasladar = computed(
    () =>
      this.cuentas().length >= 2 ||
      (this.cuentas().length >= 1 && this.listaBolsillos().length >= 1),
  );
  protected readonly esDeBolsillo = esDeBolsillo;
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
  /** En un traslado, la cuenta a donde llega. */
  protected readonly cuentaDestino = signal(SIN);
  /**
   * Desde y Hacia del traslado: las cuentas y los bolsillos (estos con el
   * prefijo BOLSILLO). Al editar un traslado entre cuentas, solo cuentas.
   */
  protected readonly opcionesCuentaTraslado = computed<OpcionSelector[]>(() => [
    ...this.cuentas().map((c) => ({ valor: c.id, texto: nombreCuenta(c) })),
    ...(this.editando()
      ? []
      : this.listaBolsillos().map((b) => ({
          valor: BOLSILLO + b.id,
          texto: `Bolsillo · ${b.nombre}`,
        }))),
  ]);
  protected readonly trasladoValido = computed(
    () =>
      this.cuentaElegida() !== SIN &&
      this.cuentaDestino() !== SIN &&
      this.cuentaElegida() !== this.cuentaDestino() &&
      // Entre dos bolsillos no: uno de los dos lados es una cuenta.
      !(
        this.cuentaElegida().startsWith(BOLSILLO) &&
        this.cuentaDestino().startsWith(BOLSILLO)
      ),
  );

  /** Las tarjetas de arriba: cada cuenta con su saldo. */
  protected readonly tarjetasCuenta = computed(() => {
    const saldos = saldosPorCuenta(this.cuentas(), this.movimientos());
    return this.cuentas().map((c) => ({
      id: c.id,
      nombre: c.nombre,
      sub: c.tipo === 'efectivo' ? 'Efectivo' : c.banco || 'Cuenta',
      saldo: saldos.get(c.id)?.saldo ?? 0,
    }));
  });
  /** El saldo de cada cuenta (para los bolsillos: lo que pueden traer). */
  protected readonly saldoDeCuentas = computed(
    () =>
      new Map(
        [...saldosPorCuenta(this.cuentas(), this.movimientos())].map(
          ([id, s]) => [id, s.saldo],
        ),
      ),
  );

  /**
   * Lo máximo que se puede trasladar desde lo elegido en "Desde": el saldo
   * de la cuenta (sin contar el traslado que se edita) o el del bolsillo.
   * null si no hay nada elegido.
   */
  protected readonly disponible = computed<number | null>(() => {
    if (this.tipo() !== 'traslado') return null;
    const de = this.cuentaElegida();
    if (de === SIN) return null;
    if (de.startsWith(BOLSILLO)) {
      const id = de.slice(BOLSILLO.length);
      return this.listaBolsillos().find((b) => b.id === id)?.saldo ?? 0;
    }
    const editado = this.editando();
    const movs = editado
      ? this.movimientos().filter((m) => m.id !== editado.id)
      : this.movimientos();
    return Math.max(
      0,
      saldosPorCuenta(this.cuentas(), movs).get(de)?.saldo ?? 0,
    );
  });
  /** El valor pasa de lo disponible. */
  protected readonly pasaDisponible = computed(() => {
    const d = this.disponible();
    return d !== null && leerMonto(this.monto()) > d;
  });

  /** Pone en el valor todo lo disponible. */
  protected pasarTodo(): void {
    const d = this.disponible();
    if (d) this.monto.set(MONTO_CAMPO.format(d));
  }

  /** Lo que hay en los bolsillos, con los intereses al día. */
  protected readonly totalBolsillos = computed(
    () => this.bolsillos()?.saldoTotal() ?? 0,
  );
  /** "3 cuentas + 2 bolsillos", debajo de "Todas". */
  protected readonly subTodas = computed(() => {
    const plural = (n: number, palabra: string) =>
      `${n} ${palabra}${n === 1 ? '' : 's'}`;
    const c = plural(this.cuentas().length, 'cuenta');
    const b = this.listaBolsillos().length;
    return b ? `${c} + ${plural(b, 'bolsillo')}` : c;
  });
  /** "Todas": lo de las cuentas más lo de los bolsillos. */
  protected readonly totalTodo = computed(
    () => this.totalCuentas() + this.totalBolsillos(),
  );

  protected readonly totalCuentas = computed(() =>
    this.tarjetasCuenta().reduce((t, c) => t + c.saldo, 0),
  );
  protected readonly sinCuenta = computed(
    () => this.movimientos().filter((m) => this.asignable(m)).length,
  );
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

  /**
   * Sin cuenta y se le puede poner una al editarlo (los traslados y lo que
   * va o viene de un bolsillo no cuentan).
   */
  private asignable(m: Movimiento): boolean {
    return !m.cuenta && m.tipo !== 'traslado' && !esDeBolsillo(m);
  }

  /** Lo que llega de un bolsillo trae plata a las cuentas. */
  protected trasladoBolsillo(m: Movimiento): void {
    this.movimientos.update((l) => [...l, m]);
  }

  /** Tocar la tarjeta que ya está elegida vuelve a "Todas". */
  protected elegirFiltro(id: string): void {
    this.filtroCuenta.update((f) => (f === id ? '' : id));
  }

  /**
   * El signo del valor en la lista: + ingreso, − gasto. Un traslado no
   * lleva signo, salvo cuando se ve una cuenta: − si sale de ella y + si
   * llega a ella.
   */
  protected signo(m: Movimiento): string {
    if (m.tipo === 'ingreso' || m.tipo === 'de_bolsillo') return '+';
    if (m.tipo === 'retiro' || m.tipo === 'a_bolsillo') return '−';
    const f = this.filtroCuenta();
    if (f && f === m.cuentaDestino) return '+';
    if (f && f === m.cuenta) return '−';
    return '';
  }

  /** "Nómina · Bancolombia", "Sin cuenta" o "Nómina → Nequi". */
  protected textoCuenta(m: Movimiento): string {
    const n = (id?: string | null) =>
      (id && this.nombres().get(id)) || 'Cuenta borrada';
    if (m.tipo === 'traslado') return `${n(m.cuenta)} → ${n(m.cuentaDestino)}`;
    const cuenta = (m.cuenta && this.nombres().get(m.cuenta)) || 'Sin cuenta';
    const b = m.bolsillo
      ? this.listaBolsillos().find((x) => x.id === m.bolsillo)
      : undefined;
    const bolsillo = b ? `Bolsillo ${b.nombre}` : 'Bolsillo';
    if (m.tipo === 'de_bolsillo') return `${bolsillo} → ${cuenta}`;
    if (m.tipo === 'a_bolsillo') return `${cuenta} → ${bolsillo}`;
    return cuenta;
  }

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
            f === SIN
              ? this.asignable(m)
              : m.cuenta === f || m.cuentaDestino === f,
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
  protected readonly tipo = signal<TipoAnotable>('retiro');
  protected readonly fecha = signal(this.hoy);
  /** El concepto elegido de la lista, u OTRO para escribirlo. */
  protected readonly conceptoElegido = signal('');
  protected readonly conceptoOtro = signal('');
  protected readonly OTRO = OTRO;
  protected readonly opcionesConcepto = computed<OpcionSelector[]>(() => {
    const t = this.tipo();
    if (t === 'traslado') return [];
    return [
      ...CONCEPTOS_SUGERIDOS[t].map((c) => ({ valor: c, texto: c })),
      { valor: OTRO, texto: 'Otro (escríbelo)' },
    ];
  });
  /** En un traslado el concepto es la nota (o "Traslado" si no hay). */
  protected readonly concepto = computed(() =>
    this.tipo() === 'traslado'
      ? this.conceptoOtro().trim() || 'Traslado'
      : this.conceptoElegido() === OTRO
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

  /** Cambia entre ingreso, retiro y traslado; los conceptos son otros. */
  protected cambiarTipo(t: TipoAnotable): void {
    if (t === this.tipo()) return;
    const antes = this.tipo();
    this.tipo.set(t);
    if (t === 'traslado' || antes === 'traslado') {
      this.conceptoElegido.set('');
      this.conceptoOtro.set('');
    } else if (this.conceptoElegido() !== OTRO) this.conceptoElegido.set('');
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
    const traslado = this.tipo() === 'traslado';
    if (traslado && !this.trasladoValido()) return;
    // No se traslada más de lo que hay en la cuenta o el bolsillo.
    if (traslado && this.pasaDisponible()) return;
    if (this.guardando()) return;
    if (traslado && !this.editando()) {
      const de = this.cuentaElegida();
      const a = this.cuentaDestino();
      if (de.startsWith(BOLSILLO) || a.startsWith(BOLSILLO)) {
        await this.trasladarConBolsillo(de, a);
        return;
      }
    }
    this.guardando.set(true);
    const datos = {
      fecha: this.fecha(),
      tipo: this.tipo(),
      concepto: this.concepto().trim().slice(0, 80),
      monto: leerMonto(this.monto()),
      cuenta: this.cuentaElegida() === SIN ? null : this.cuentaElegida(),
      cuentaDestino: traslado ? this.cuentaDestino() : null,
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
    } catch (e) {
      const err = (e as { error?: { error?: string; saldo?: number } })?.error;
      this.errorGuardar.set(
        err?.error === 'saldoCuenta'
          ? `La cuenta tiene ${formatoPesosExactos(err.saldo ?? 0)}. Es lo máximo que puedes pasar.`
          : editado
            ? 'No pudimos guardar los cambios. Intenta de nuevo.'
            : 'No pudimos guardar el movimiento. Intenta de nuevo.',
      );
    } finally {
      this.guardando.set(false);
    }
  }

  /** Un traslado de una cuenta a un bolsillo, o de un bolsillo a una cuenta. */
  private async trasladarConBolsillo(de: string, a: string): Promise<void> {
    const sale = de.startsWith(BOLSILLO);
    const idBolsillo = (sale ? de : a).slice(BOLSILLO.length);
    const monto = leerMonto(this.monto());
    this.guardando.set(true);
    try {
      const nota = this.conceptoOtro().trim().slice(0, 80);
      const r = await this.presupuesto.trasladoBolsillo(idBolsillo, {
        direccion: sale ? 'de_bolsillo' : 'a_bolsillo',
        monto,
        cuenta: sale ? a : de,
        fecha: this.fecha(),
        ...(nota ? { nota } : {}),
      });
      this.bolsillos()?.actualizar(r.bolsillo);
      this.movimientos.update((l) => [...l, r.movimiento]);
      this.anio.set(Number(r.movimiento.fecha.slice(0, 4)));
      this.mes.set(Number(r.movimiento.fecha.slice(5, 7)));
      this.vaciarFormulario();
      if (this.hojaAbierta()) this.cerrarHoja();
    } catch (e) {
      const err = (e as { error?: { error?: string; saldo?: number } })?.error;
      this.errorGuardar.set(
        err?.error === 'saldo'
          ? `El bolsillo tiene ${formatoPesosExactos(err.saldo ?? 0)}. Es lo máximo que puedes pasar.`
          : err?.error === 'saldoCuenta'
            ? `La cuenta tiene ${formatoPesosExactos(err.saldo ?? 0)}. Es lo máximo que puedes pasar.`
            : 'No pudimos hacer el traslado. Intenta de nuevo.',
      );
    } finally {
      this.guardando.set(false);
    }
  }

  /** Pone el movimiento en el formulario para cambiarlo. */
  protected editar(m: Movimiento): void {
    if (m.tipo === 'a_bolsillo' || m.tipo === 'de_bolsillo') {
      void this.dialogo.confirmar({
        titulo: 'Este traslado se hizo desde los bolsillos',
        mensaje:
          'No se puede editar. Si te equivocaste, bórralo (el bolsillo vuelve a como estaba) y hazlo otra vez con "⇄ Mover" en el bolsillo.',
        aceptar: 'Entendido',
        cancelar: null,
      });
      return;
    }
    this.editando.set(m);
    this.tipo.set(m.tipo);
    this.monto.set(MONTO_CAMPO.format(m.monto));
    const existe = (id?: string | null) =>
      id && this.cuentas().some((c) => c.id === id) ? id : SIN;
    this.cuentaDestino.set(existe(m.cuentaDestino));
    if (m.tipo === 'traslado') {
      this.conceptoElegido.set('');
      this.conceptoOtro.set(m.concepto === 'Traslado' ? '' : m.concepto);
    } else if (CONCEPTOS_SUGERIDOS[m.tipo].includes(m.concepto)) {
      this.conceptoElegido.set(m.concepto);
      this.conceptoOtro.set('');
    } else {
      this.conceptoElegido.set(OTRO);
      this.conceptoOtro.set(m.concepto);
    }
    this.fecha.set(m.fecha);
    this.cuentaElegida.set(existe(m.cuenta));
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
      this.cuentaDestino.set(SIN);
      if (this.tipo() === 'traslado') this.tipo.set('retiro');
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
      mensaje: `${m.tipo === 'ingreso' ? 'Ingreso' : m.tipo === 'retiro' ? 'Gasto' : 'Traslado'} de ${formatoPesosExactos(m.monto)} del ${m.fecha.split('-').reverse().join('/')}. ${esDeBolsillo(m) && m.bolsillo ? 'El saldo del bolsillo vuelve a como estaba. ' : ''}No se puede deshacer.`,
      aceptar: 'Borrar',
      peligro: true,
    });
    if (!si) return;
    try {
      const bolsillo = await this.presupuesto.borrarMovimiento(m.id);
      this.movimientos.update((l) => l.filter((x) => x.id !== m.id));
      if (bolsillo) this.bolsillos()?.actualizar(bolsillo);
      if (this.editando()?.id === m.id) this.cancelarEdicion();
    } catch {
      this.errorGuardar.set('No pudimos borrar el movimiento.');
    }
  }
}
