import {
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DialogoService } from '../../../compartido/dialogo/dialogo.service';
import { EntradaMoneda } from '../../../compartido/entrada-moneda/entrada-moneda';
import {
  PesosExactosPipe,
  formatoPesosExactos,
} from '../../../compartido/pipes/formato';
import {
  OpcionSelector,
  Selector,
} from '../../../compartido/selector/selector';
import {
  Bolsillo,
  PresupuestoService,
} from '../../../core/servicios/presupuesto.service';
import {
  Cuenta,
  Movimiento,
  TipoBolsillo,
  hoyColombia,
  leerMonto,
  nombreCuenta,
  leerTasa,
  rendimientoDelDia,
} from '../../../core/utilidades/presupuesto';

/** Un bolsillo como se edita en pantalla (los números como texto). */
interface Fila {
  id: string;
  nombre: string;
  saldo: string;
  tasa: string;
  saldoFecha: string | null;
  rentado: number;
  ultimo: number;
  estado: '' | 'guardando' | 'guardado' | 'error';
}

/** Valor de "Sin cuenta" en el selector de cuenta. */
const SIN = 'sin';

const PESOS = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 2 });

/** 1285460.86 → "1.285.460,86"; 9.5 → "9,5". */
const textoNumero = (n: number) => (n ? PESOS.format(n) : '');
const textoTasa = (n: number) => (n ? String(n).replace('.', ',') : '');

const aFila = (b: Bolsillo): Fila => ({
  id: b.id,
  nombre: b.nombre,
  saldo: textoNumero(b.saldo),
  tasa: textoTasa(b.tasaEA),
  saldoFecha: b.saldoFecha,
  rentado: b.rentado ?? 0,
  ultimo: b.ultimoRendimiento ?? 0,
  estado: '',
});

/**
 * Bolsillos: dónde tiene la persona su plata (cuenta de ahorros, CDT, Nequi…),
 * cada uno con su saldo y su tasa E.A. Como en las cuentas que pagan
 * intereses diarios, el servidor liquida cada noche: el interés del día se
 * suma al saldo a la medianoche. Cada cambio se guarda solo, un momento
 * después.
 */
@Component({
  selector: 'app-bolsillos-presupuesto',
  imports: [FormsModule, EntradaMoneda, PesosExactosPipe, Selector],
  templateUrl: './bolsillos-presupuesto.html',
  styleUrl: './bolsillos-presupuesto.css',
})
export class BolsillosPresupuesto implements OnInit {
  private readonly presupuesto = inject(PresupuestoService);
  private readonly dialogo = inject(DialogoService);
  protected readonly hoy = hoyColombia();

  protected readonly filas = signal<Fila[]>([]);
  protected readonly cargando = signal(true);
  protected readonly errorCarga = signal(false);
  protected readonly error = signal<string | null>(null);

  // Bolsillo nuevo
  protected readonly agregando = signal(false);
  /** En celular: si la lista de bolsillos está desplegada. */
  protected readonly verDetalle = signal(false);
  protected readonly nuevoNombre = signal('');
  protected readonly nuevoSaldo = signal('');
  protected readonly nuevaTasa = signal('');
  /** De dónde sale el saldo del bolsillo nuevo ('' = sin elegir). */
  protected readonly nuevaCuenta = signal('');
  protected readonly intento = signal(false);
  protected readonly creando = signal(false);

  private readonly esperas = new Map<string, ReturnType<typeof setTimeout>>();

  /** Las cuentas de la persona, para pasarles plata o traerla de ellas. */
  readonly cuentas = input<Cuenta[]>([]);
  /** El saldo de cada cuenta: lo máximo que se puede traer de ella. */
  readonly saldosCuentas = input<Map<string, number>>(new Map());
  /** Avisa el movimiento que quedó anotado al mover plata. */
  readonly traslado = output<Movimiento>();

  // Mover plata entre un bolsillo y una cuenta
  /** El bolsillo con el formulario de mover abierto. */
  protected readonly moverId = signal<string | null>(null);
  /** de_bolsillo: del bolsillo a la cuenta; a_bolsillo: al revés. */
  protected readonly moverDireccion = signal<TipoBolsillo>('de_bolsillo');
  protected readonly moverCuenta = signal(SIN);
  protected readonly moverMonto = signal('');
  protected readonly moverIntento = signal(false);
  protected readonly moviendo = signal(false);
  protected readonly moverError = signal<string | null>(null);
  /** El último traslado hecho, para avisarlo en su bolsillo. */
  protected readonly movido = signal<{ id: string; texto: string } | null>(
    null,
  );
  protected readonly SIN = SIN;

  /** Los bolsillos con su saldo, para el traslado de Movimientos. */
  readonly lista = computed(() =>
    this.filas().map((f) => ({
      id: f.id,
      nombre: f.nombre,
      saldo: leerMonto(f.saldo),
    })),
  );
  protected readonly opcionesCuenta = computed<OpcionSelector[]>(() => [
    ...this.cuentas().map((c) => ({ valor: c.id, texto: nombreCuenta(c) })),
    { valor: SIN, texto: 'Sin cuenta' },
  ]);

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      for (const t of this.esperas.values()) clearTimeout(t);
    });
  }

  /** Cada bolsillo con sus números ya leídos. */
  protected readonly calculadas = computed(() =>
    this.filas().map((f) => {
      const saldo = leerMonto(f.saldo);
      const tasa = leerTasa(f.tasa) ?? 0;
      return {
        fila: f,
        saldo,
        tasa,
        /** Lo que se suma esta noche. */
        alDia: rendimientoDelDia(saldo, tasa),
        /** Lo que se sumó anoche (solo si ya se liquidó hoy). */
        anoche: f.saldoFecha === this.hoy ? f.ultimo : 0,
      };
    }),
  );

  protected readonly total = computed(() => {
    const c = this.calculadas();
    const saldo = c.reduce((s, b) => s + b.saldo, 0);
    const alDia = c.reduce((s, b) => s + b.alDia, 0);
    const rentado = c.reduce((s, b) => s + b.fila.rentado, 0);
    const anoche = c.reduce((s, b) => s + b.anoche, 0);
    return { saldo, alDia, alMes: alDia * 30, rentado, anoche };
  });

  /** Lo que hay en todos los bolsillos (para la tarjeta "Todas"). */
  readonly saldoTotal = computed(() => this.total().saldo);

  /** Con saldo, hay que decir de qué cuenta sale. */
  protected readonly faltaCuenta = computed(
    () => leerMonto(this.nuevoSaldo()) > 0 && !this.nuevaCuenta(),
  );

  /** El saldo del bolsillo nuevo pasa de lo que tiene la cuenta. */
  protected readonly nuevoPasaCuenta = computed(() => {
    const s = this.saldoDe(this.nuevaCuenta());
    return s !== null && leerMonto(this.nuevoSaldo()) > s;
  });

  protected readonly nuevoValido = computed(
    () =>
      !!this.nuevoNombre().trim() &&
      leerTasa(this.nuevaTasa() || '0') !== null &&
      !this.faltaCuenta() &&
      !this.nuevoPasaCuenta(),
  );

  async ngOnInit(): Promise<void> {
    await this.cargar();
  }

  protected async cargar(): Promise<void> {
    this.cargando.set(true);
    this.errorCarga.set(false);
    try {
      const lista = await this.presupuesto.bolsillos();
      this.filas.set(lista.map(aFila));
      if (!lista.length) this.agregando.set(true);
    } catch {
      this.errorCarga.set(true);
    } finally {
      this.cargando.set(false);
    }
  }

  /** Cambia un campo y lo guarda 800 ms después de la última tecla. */
  protected cambiar(
    id: string,
    campo: 'nombre' | 'saldo' | 'tasa',
    valor: string,
  ): void {
    this.filas.update((l) =>
      l.map((f) => (f.id === id ? { ...f, [campo]: valor, estado: '' } : f)),
    );
    if (this.movido()?.id === id) this.movido.set(null);
    clearTimeout(this.esperas.get(id));
    this.esperas.set(
      id,
      setTimeout(() => this.guardar(id), 800),
    );
  }

  private async guardar(id: string): Promise<void> {
    const f = this.filas().find((x) => x.id === id);
    if (!f) return;
    const tasa = f.tasa.trim() ? leerTasa(f.tasa) : 0;
    if (!f.nombre.trim() || tasa === null) return;
    this.marcar(id, 'guardando');
    const espera = this.esperas.get(id);
    try {
      const b = await this.presupuesto.guardarBolsillo(
        { nombre: f.nombre.trim(), saldo: leerMonto(f.saldo), tasaEA: tasa },
        id,
      );
      // Si mientras tanto no siguió escribiendo y el servidor sumó la
      // liquidación de la noche, se muestra el saldo nuevo.
      const escribiendo = this.esperas.get(id) !== espera;
      this.filas.update((l) =>
        l.map((x) =>
          x.id === id
            ? {
                ...x,
                saldo:
                  !escribiendo && b.saldo !== leerMonto(x.saldo)
                    ? textoNumero(b.saldo)
                    : x.saldo,
                saldoFecha: b.saldoFecha,
                rentado: b.rentado,
                ultimo: b.ultimoRendimiento,
                estado: 'guardado',
              }
            : x,
        ),
      );
    } catch {
      this.marcar(id, 'error');
    }
  }

  private marcar(id: string, estado: Fila['estado']): void {
    this.filas.update((l) =>
      l.map((x) => (x.id === id ? { ...x, estado } : x)),
    );
  }

  protected async crear(): Promise<void> {
    this.intento.set(true);
    this.error.set(null);
    if (!this.nuevoValido() || this.creando()) return;
    this.creando.set(true);
    try {
      const cuenta = this.nuevaCuenta();
      const { bolsillo: b, movimiento } = await this.presupuesto.crearBolsillo(
        {
          nombre: this.nuevoNombre().trim().slice(0, 60),
          saldo: leerMonto(this.nuevoSaldo()),
          tasaEA: leerTasa(this.nuevaTasa() || '0') ?? 0,
        },
        !cuenta || cuenta === SIN ? null : cuenta,
      );
      this.filas.update((l) => [...l, aFila(b)]);
      // La plata salió de la cuenta: queda en Movimientos.
      if (movimiento) this.traslado.emit(movimiento);
      this.nuevoNombre.set('');
      this.nuevoSaldo.set('');
      this.nuevaTasa.set('');
      this.nuevaCuenta.set('');
      this.intento.set(false);
      this.agregando.set(false);
      // En celular la lista queda desplegada para ver el bolsillo nuevo.
      this.verDetalle.set(true);
    } catch (e) {
      const err = (e as { error?: { error?: string; saldo?: number } })?.error;
      this.error.set(
        err?.error === 'maximo'
          ? 'Llegaste al máximo de 30 bolsillos.'
          : err?.error === 'saldoCuenta'
            ? `La cuenta tiene ${formatoPesosExactos(err.saldo ?? 0)}. Es lo máximo que puedes pasar.`
            : 'No pudimos crear el bolsillo. Intenta de nuevo.',
      );
    } finally {
      this.creando.set(false);
    }
  }

  /** Pone un bolsillo como lo devolvió el servidor (después de un traslado). */
  actualizar(b: Bolsillo): void {
    this.filas.update((l) =>
      l.map((x) =>
        x.id === b.id
          ? {
              ...x,
              saldo: textoNumero(b.saldo),
              saldoFecha: b.saldoFecha,
              rentado: b.rentado,
              ultimo: b.ultimoRendimiento,
              estado: '',
            }
          : x,
      ),
    );
  }

  /** Abre (o cierra) el formulario para mover plata de ese bolsillo. */
  protected abrirMover(id: string): void {
    if (this.moverId() === id) {
      this.moverId.set(null);
      return;
    }
    this.moverId.set(id);
    this.moverDireccion.set('de_bolsillo');
    this.moverCuenta.set(this.cuentas()[0]?.id ?? SIN);
    this.moverMonto.set('');
    this.moverIntento.set(false);
    this.moverError.set(null);
    setTimeout(() => document.getElementById(`bmMonto-${id}`)?.focus());
  }

  /** Lo que tiene una cuenta (null = sin cuenta: no se revisa). */
  protected saldoDe(id: string): number | null {
    if (!id || id === SIN) return null;
    return Math.max(0, this.saldosCuentas().get(id) ?? 0);
  }

  private nombreDe(id: string): string {
    const c = this.cuentas().find((x) => x.id === id);
    return c ? nombreCuenta(c) : 'La cuenta';
  }

  /** Pone en el valor todo lo que tiene la cuenta elegida. */
  protected todoLaCuenta(): void {
    const s = this.saldoDe(this.moverCuenta());
    if (s) this.moverMonto.set(textoNumero(s));
  }

  /** Pone todo el saldo del bolsillo en el valor. */
  protected todoElSaldo(f: Fila): void {
    this.moverMonto.set(f.saldo);
  }

  protected async mover(f: Fila): Promise<void> {
    this.moverIntento.set(true);
    this.moverError.set(null);
    const monto = leerMonto(this.moverMonto());
    const direccion = this.moverDireccion();
    if (!(monto > 0) || this.moviendo()) return;
    if (direccion === 'de_bolsillo' && monto > leerMonto(f.saldo)) {
      this.moverError.set(
        `El bolsillo tiene ${formatoPesosExactos(leerMonto(f.saldo))}. Es lo máximo que puedes pasar.`,
      );
      return;
    }
    const enCuenta = this.saldoDe(this.moverCuenta());
    if (direccion === 'a_bolsillo' && enCuenta !== null && monto > enCuenta) {
      this.moverError.set(
        enCuenta > 0
          ? `${this.nombreDe(this.moverCuenta())} tiene ${formatoPesosExactos(enCuenta)}. Es lo máximo que puedes pasar.`
          : `${this.nombreDe(this.moverCuenta())} no tiene plata para trasladar.`,
      );
      return;
    }
    this.moviendo.set(true);
    try {
      // Si había un cambio sin guardar, se guarda primero.
      if (this.esperas.has(f.id)) {
        clearTimeout(this.esperas.get(f.id));
        this.esperas.delete(f.id);
        await this.guardar(f.id);
      }
      const cuenta = this.moverCuenta() === SIN ? null : this.moverCuenta();
      const r = await this.presupuesto.trasladoBolsillo(f.id, {
        direccion,
        monto,
        cuenta,
      });
      this.actualizar(r.bolsillo);
      this.traslado.emit(r.movimiento);
      const c = cuenta && this.cuentas().find((x) => x.id === cuenta);
      const donde = c ? nombreCuenta(c) : 'sin cuenta';
      this.movido.set({
        id: f.id,
        texto:
          direccion === 'de_bolsillo'
            ? `Pasaste ${formatoPesosExactos(monto)} a ${donde}.`
            : `Trajiste ${formatoPesosExactos(monto)} de ${donde}.`,
      });
      this.moverId.set(null);
    } catch (e) {
      const err = (e as { error?: { error?: string; saldo?: number } })?.error;
      this.moverError.set(
        err?.error === 'saldo'
          ? `El bolsillo tiene ${formatoPesosExactos(err.saldo ?? 0)}. Es lo máximo que puedes pasar.`
          : err?.error === 'saldoCuenta'
            ? `La cuenta tiene ${formatoPesosExactos(err.saldo ?? 0)}. Es lo máximo que puedes pasar.`
            : 'No pudimos mover la plata. Intenta de nuevo.',
      );
    } finally {
      this.moviendo.set(false);
    }
  }

  protected async borrar(f: Fila): Promise<void> {
    const si = await this.dialogo.confirmar({
      titulo: `¿Borrar el bolsillo "${f.nombre}"?`,
      mensaje: 'Se quita con su saldo y su tasa. Tus movimientos no cambian.',
      aceptar: 'Borrar',
      peligro: true,
    });
    if (!si) return;
    this.error.set(null);
    try {
      clearTimeout(this.esperas.get(f.id));
      await this.presupuesto.borrarBolsillo(f.id);
      this.filas.update((l) => l.filter((x) => x.id !== f.id));
    } catch {
      this.error.set('No pudimos borrar el bolsillo.');
    }
  }
}
