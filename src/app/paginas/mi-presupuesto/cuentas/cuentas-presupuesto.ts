import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { DialogoService } from '../../../compartido/dialogo/dialogo.service';
import { EntradaMoneda } from '../../../compartido/entrada-moneda/entrada-moneda';
import { PesosExactosPipe } from '../../../compartido/pipes/formato';
import {
  OpcionSelector,
  Selector,
} from '../../../compartido/selector/selector';
import { PresupuestoService } from '../../../core/servicios/presupuesto.service';
import {
  BANCOS,
  Cuenta,
  CuentaNueva,
  Movimiento,
  TIPOS_CUENTA,
  TipoCuenta,
  leerMonto,
  saldosPorCuenta,
} from '../../../core/utilidades/presupuesto';
import { NavPresupuesto } from '../nav/nav-presupuesto';

/** Valor del selector de banco que deja escribir uno propio. */
const OTRO = '__otro';

const MONTO_CAMPO = new Intl.NumberFormat('es-CO', {
  maximumFractionDigits: 2,
});

interface Borrador {
  nombre: string;
  tipo: TipoCuenta | '';
  banco: string;
  bancoOtro: string;
  numero: string;
  saldoInicial: string;
}

const vacio = (): Borrador => ({
  nombre: '',
  tipo: '',
  banco: '',
  bancoOtro: '',
  numero: '',
  saldoInicial: '',
});

/**
 * Cuentas de la persona (Efectivo, ahorros, Nequi…): con su banco, su número
 * y su saldo. En cada movimiento se elige la cuenta de donde salió o a donde
 * llegó, y aquí se ve cuánto hay en cada una.
 */
@Component({
  selector: 'app-cuentas-presupuesto',
  imports: [
    FormsModule,
    RouterLink,
    EntradaMoneda,
    PesosExactosPipe,
    NavPresupuesto,
    Selector,
  ],
  templateUrl: './cuentas-presupuesto.html',
  styleUrl: './cuentas-presupuesto.css',
})
export class CuentasPresupuesto implements OnInit {
  private readonly presupuesto = inject(PresupuestoService);
  private readonly dialogo = inject(DialogoService);
  protected readonly OTRO = OTRO;

  protected readonly cuentas = signal<Cuenta[]>([]);
  protected readonly movimientos = signal<Movimiento[]>([]);
  protected readonly cargando = signal(true);
  protected readonly errorCarga = signal(false);
  protected readonly guardando = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly mensaje = signal<string | null>(null);
  protected readonly intento = signal(false);
  protected readonly editando = signal<Cuenta | null>(null);
  protected readonly b = signal<Borrador>(vacio());
  /** Ids de las cuentas con el número a la vista. */
  protected readonly numerosVisibles = signal<ReadonlySet<string>>(new Set());

  protected readonly opcionesTipo: OpcionSelector[] = TIPOS_CUENTA.map((t) => ({
    valor: t.valor,
    texto: t.texto,
  }));
  protected readonly opcionesBanco: OpcionSelector[] = [
    ...BANCOS.map((x) => ({ valor: x, texto: x })),
    { valor: OTRO, texto: 'Otro (escríbelo)' },
  ];

  protected readonly esEfectivo = computed(() => this.b().tipo === 'efectivo');

  protected readonly saldos = computed(() =>
    saldosPorCuenta(this.cuentas(), this.movimientos()),
  );

  protected readonly total = computed(() =>
    [...this.saldos().values()].reduce((t, s) => t + s.saldo, 0),
  );

  protected readonly sinCuenta = computed(
    () => this.movimientos().filter((m) => !m.cuenta).length,
  );

  protected readonly tieneEfectivo = computed(() =>
    this.cuentas().some((c) => c.tipo === 'efectivo'),
  );

  protected readonly invalidos = computed(() => {
    const b = this.b();
    return {
      nombre: !b.nombre.trim(),
      tipo: !b.tipo,
      numero: !/^[0-9A-Za-z -]*$/.test(b.numero.trim()),
    };
  });

  async ngOnInit(): Promise<void> {
    await this.cargar();
  }

  protected async cargar(): Promise<void> {
    this.cargando.set(true);
    this.errorCarga.set(false);
    try {
      const [cuentas, movimientos] = await Promise.all([
        this.presupuesto.cuentas(),
        this.presupuesto.movimientos(),
      ]);
      this.cuentas.set(cuentas);
      this.movimientos.set(movimientos);
    } catch {
      this.errorCarga.set(true);
    } finally {
      this.cargando.set(false);
    }
  }

  protected cambiar<K extends keyof Borrador>(k: K, v: Borrador[K]): void {
    this.b.update((b) => ({ ...b, [k]: v }));
    // El nombre se llena solo con el tipo si está vacío ("Efectivo").
    if (k === 'tipo' && v === 'efectivo' && !this.b().nombre.trim())
      this.b.update((b) => ({ ...b, nombre: 'Efectivo' }));
  }

  protected tipoTexto(t: TipoCuenta): string {
    return TIPOS_CUENTA.find((x) => x.valor === t)?.texto ?? t;
  }

  /** "•••• 8901" (o el número completo si se pidió verlo). */
  protected numeroVisible(c: Cuenta): string {
    if (this.numerosVisibles().has(c.id)) return c.numero;
    const limpio = c.numero.replace(/[\s-]/g, '');
    return `•••• ${limpio.slice(-4)}`;
  }

  protected alternarNumero(c: Cuenta): void {
    this.numerosVisibles.update((s) => {
      const n = new Set(s);
      if (n.has(c.id)) n.delete(c.id);
      else n.add(c.id);
      return n;
    });
  }

  protected async copiar(c: Cuenta): Promise<void> {
    try {
      await navigator.clipboard.writeText(c.numero);
      this.mensaje.set(`Número de ${c.nombre} copiado.`);
    } catch {
      this.mensaje.set('No se pudo copiar el número.');
    }
  }

  protected editar(c: Cuenta): void {
    const conocido = BANCOS.includes(c.banco);
    this.editando.set(c);
    this.b.set({
      nombre: c.nombre,
      tipo: c.tipo,
      banco: c.banco ? (conocido ? c.banco : OTRO) : '',
      bancoOtro: conocido ? '' : c.banco,
      numero: c.numero,
      saldoInicial: c.saldoInicial ? MONTO_CAMPO.format(c.saldoInicial) : '',
    });
    this.intento.set(false);
    this.error.set(null);
    this.mensaje.set(null);
    setTimeout(() => {
      const f = document.getElementById('formCuenta');
      f?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
      document.getElementById('cuNombre')?.focus({ preventScroll: true });
    });
  }

  protected cancelar(): void {
    this.editando.set(null);
    this.b.set(vacio());
    this.intento.set(false);
    this.error.set(null);
  }

  private datos(): CuentaNueva {
    const b = this.b();
    const efectivo = b.tipo === 'efectivo';
    return {
      nombre: b.nombre.trim().slice(0, 60),
      tipo: b.tipo as TipoCuenta,
      banco: efectivo
        ? ''
        : (b.banco === OTRO ? b.bancoOtro : b.banco).trim().slice(0, 60),
      numero: efectivo ? '' : b.numero.trim().slice(0, 30),
      saldoInicial: leerMonto(b.saldoInicial),
    };
  }

  protected async guardar(): Promise<void> {
    this.intento.set(true);
    this.error.set(null);
    this.mensaje.set(null);
    const inv = this.invalidos();
    if (inv.nombre || inv.tipo || inv.numero || this.guardando()) return;
    this.guardando.set(true);
    const editada = this.editando();
    try {
      const c = await this.presupuesto.guardarCuenta(this.datos(), editada?.id);
      this.cuentas.update((l) =>
        editada ? l.map((x) => (x.id === c.id ? c : x)) : [...l, c],
      );
      this.mensaje.set(
        editada ? `Guardamos ${c.nombre}.` : `Agregamos ${c.nombre}.`,
      );
      this.cancelar();
    } catch {
      this.error.set('No pudimos guardar la cuenta. Intenta de nuevo.');
    } finally {
      this.guardando.set(false);
    }
  }

  /** Atajo: crea la cuenta "Efectivo" de una vez. */
  protected async agregarEfectivo(): Promise<void> {
    if (this.guardando()) return;
    this.guardando.set(true);
    this.error.set(null);
    try {
      const c = await this.presupuesto.guardarCuenta({
        nombre: 'Efectivo',
        tipo: 'efectivo',
        banco: '',
        numero: '',
        saldoInicial: 0,
      });
      this.cuentas.update((l) => [...l, c]);
      this.mensaje.set('Agregamos Efectivo.');
    } catch {
      this.error.set('No pudimos agregar Efectivo. Intenta de nuevo.');
    } finally {
      this.guardando.set(false);
    }
  }

  protected async borrar(c: Cuenta): Promise<void> {
    const n = this.saldos().get(c.id)?.movimientos ?? 0;
    const si = await this.dialogo.confirmar({
      titulo: `¿Borrar ${c.nombre}?`,
      mensaje: n
        ? `Sus ${n} movimiento${n === 1 ? '' : 's'} no se borran: quedan "Sin cuenta".`
        : 'No tiene movimientos.',
      aceptar: 'Borrar',
      peligro: true,
    });
    if (!si) return;
    try {
      await this.presupuesto.borrarCuentaDinero(c.id);
      this.cuentas.update((l) => l.filter((x) => x.id !== c.id));
      this.movimientos.update((l) =>
        l.map((m) => (m.cuenta === c.id ? { ...m, cuenta: null } : m)),
      );
      if (this.editando()?.id === c.id) this.cancelar();
      this.mensaje.set(`Borramos ${c.nombre}.`);
    } catch {
      this.error.set('No pudimos borrar la cuenta.');
    }
  }
}
