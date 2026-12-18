import {
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DialogoService } from '../../../compartido/dialogo/dialogo.service';
import { EntradaMoneda } from '../../../compartido/entrada-moneda/entrada-moneda';
import { PesosExactosPipe } from '../../../compartido/pipes/formato';
import {
  Bolsillo,
  PresupuestoService,
} from '../../../core/servicios/presupuesto.service';
import {
  hoyColombia,
  leerMonto,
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
  imports: [FormsModule, EntradaMoneda, PesosExactosPipe],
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
  protected readonly intento = signal(false);
  protected readonly creando = signal(false);

  private readonly esperas = new Map<string, ReturnType<typeof setTimeout>>();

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

  protected readonly nuevoValido = computed(
    () =>
      !!this.nuevoNombre().trim() && leerTasa(this.nuevaTasa() || '0') !== null,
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
      const b = await this.presupuesto.guardarBolsillo({
        nombre: this.nuevoNombre().trim().slice(0, 60),
        saldo: leerMonto(this.nuevoSaldo()),
        tasaEA: leerTasa(this.nuevaTasa() || '0') ?? 0,
      });
      this.filas.update((l) => [...l, aFila(b)]);
      this.nuevoNombre.set('');
      this.nuevoSaldo.set('');
      this.nuevaTasa.set('');
      this.intento.set(false);
      this.agregando.set(false);
      // En celular la lista queda desplegada para ver el bolsillo nuevo.
      this.verDetalle.set(true);
    } catch (e) {
      this.error.set(
        (e as { error?: { error?: string } })?.error?.error === 'maximo'
          ? 'Llegaste al máximo de 30 bolsillos.'
          : 'No pudimos crear el bolsillo. Intenta de nuevo.',
      );
    } finally {
      this.creando.set(false);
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
