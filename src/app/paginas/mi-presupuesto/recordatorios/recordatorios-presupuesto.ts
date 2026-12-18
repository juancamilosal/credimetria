import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DialogoService } from '../../../compartido/dialogo/dialogo.service';
import { EntradaMoneda } from '../../../compartido/entrada-moneda/entrada-moneda';
import { PesosExactosPipe } from '../../../compartido/pipes/formato';
import {
  FRECUENCIAS,
  PresupuestoService,
  Recordatorio,
  RecordatorioNuevo,
  TIPOS_RECORDATORIO,
} from '../../../core/servicios/presupuesto.service';
import {
  diasEntre,
  hoyColombia,
  leerMonto,
  siguientePago,
} from '../../../core/utilidades/presupuesto';
import {
  OpcionSelector,
  Selector,
} from '../../../compartido/selector/selector';
import { NavPresupuesto } from '../nav/nav-presupuesto';

const FECHA = new Intl.DateTimeFormat('es-CO', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

const montoTexto = (n: number | null) =>
  n ? new Intl.NumberFormat('es-CO').format(n).replace(/\s/g, '') : '';

/** Opciones de "Avisarme" (días antes del pago). */
export const DIAS_ANTES = [
  { valor: 0, texto: 'El mismo día' },
  { valor: 1, texto: '1 día antes' },
  { valor: 2, texto: '2 días antes' },
  { valor: 3, texto: '3 días antes' },
  { valor: 5, texto: '5 días antes' },
  { valor: 7, texto: '1 semana antes' },
  { valor: 15, texto: '15 días antes' },
];

interface Borrador {
  titulo: string;
  tipo: string;
  monto: string;
  frecuencia: string;
  fechaInicio: string;
  diasAntes: number;
  avisarElDia: boolean;
  notas: string;
}

/**
 * Recordatorios de pago: la persona crea los que quiera (crédito, tarjeta,
 * servicios…) y le llega un correo los días antes que elija (y, si quiere,
 * otro el mismo día). El servidor los revisa cada hora.
 */
@Component({
  selector: 'app-recordatorios-presupuesto',
  imports: [
    FormsModule,
    EntradaMoneda,
    PesosExactosPipe,
    NavPresupuesto,
    Selector,
  ],
  templateUrl: './recordatorios-presupuesto.html',
  styleUrl: './recordatorios-presupuesto.css',
})
export class RecordatoriosPresupuesto implements OnInit {
  private readonly presupuesto = inject(PresupuestoService);
  private readonly dialogo = inject(DialogoService);
  protected readonly hoy = hoyColombia();
  protected readonly tipos = TIPOS_RECORDATORIO;
  protected readonly frecuencias = FRECUENCIAS;
  protected readonly diasAntes = DIAS_ANTES;
  protected readonly opcionesTipo: OpcionSelector[] = TIPOS_RECORDATORIO.map(
    (t) => ({ valor: t.id, texto: t.texto }),
  );
  protected readonly opcionesFrecuencia: OpcionSelector[] = FRECUENCIAS.map(
    (f) => ({ valor: f.id, texto: f.texto }),
  );
  protected readonly opcionesDias: OpcionSelector[] = DIAS_ANTES.map((d) => ({
    valor: String(d.valor),
    texto: d.texto,
  }));

  protected readonly lista = signal<Recordatorio[]>([]);
  protected readonly cargando = signal(true);
  protected readonly errorCarga = signal(false);
  protected readonly guardando = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly mensaje = signal<string | null>(null);
  protected readonly editando = signal<string | null>(null);
  protected readonly intento = signal(false);
  protected readonly b = signal<Borrador>(this.vacio());

  /** Ordenados por el próximo pago; los que ya no tienen pago, al final. */
  protected readonly ordenados = computed(() =>
    this.lista()
      .map((r) => {
        const pago = siguientePago(r.fechaInicio, r.frecuencia, this.hoy);
        return { r, pago, faltan: pago ? diasEntre(this.hoy, pago) : null };
      })
      .sort((x, y) => {
        if (x.r.activo !== y.r.activo) return x.r.activo ? -1 : 1;
        return (x.pago ?? '9999') < (y.pago ?? '9999') ? -1 : 1;
      }),
  );

  protected readonly invalidos = computed(() => {
    const b = this.b();
    return {
      titulo: !b.titulo.trim(),
      fechaInicio: !/^\d{4}-\d{2}-\d{2}$/.test(b.fechaInicio),
    };
  });

  async ngOnInit(): Promise<void> {
    await this.cargar();
  }

  protected async cargar(): Promise<void> {
    this.cargando.set(true);
    this.errorCarga.set(false);
    try {
      this.lista.set(await this.presupuesto.recordatorios());
    } catch {
      this.errorCarga.set(true);
    } finally {
      this.cargando.set(false);
    }
  }

  private vacio(): Borrador {
    return {
      titulo: '',
      tipo: 'credito',
      monto: '',
      frecuencia: 'mensual',
      fechaInicio: '',
      diasAntes: 3,
      avisarElDia: true,
      notas: '',
    };
  }

  protected cambiar<K extends keyof Borrador>(campo: K, valor: Borrador[K]) {
    this.b.update((b) => ({ ...b, [campo]: valor }));
  }

  protected fechaLarga(f: string): string {
    return FECHA.format(new Date(`${f}T00:00:00Z`));
  }

  protected texto(lista: { id: string; texto: string }[], id: string): string {
    return lista.find((x) => x.id === id)?.texto ?? id;
  }

  protected textoDiasAntes(n: number): string {
    return DIAS_ANTES.find((d) => d.valor === n)?.texto ?? `${n} días antes`;
  }

  protected faltanTexto(n: number | null): string {
    if (n === null) return 'Ya pasó';
    if (n === 0) return 'Hoy';
    if (n === 1) return 'Mañana';
    return `En ${n} días`;
  }

  protected editar(r: Recordatorio): void {
    this.editando.set(r.id);
    this.intento.set(false);
    this.error.set(null);
    this.mensaje.set(null);
    this.b.set({
      titulo: r.titulo,
      tipo: r.tipo,
      monto: montoTexto(r.monto),
      frecuencia: r.frecuencia,
      fechaInicio: r.fechaInicio,
      diasAntes: r.diasAntes,
      avisarElDia: r.avisarElDia,
      notas: r.notas ?? '',
    });
    if (typeof window !== 'undefined') {
      document
        .getElementById('formRecordatorio')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  protected cancelar(): void {
    this.editando.set(null);
    this.intento.set(false);
    this.error.set(null);
    this.b.set(this.vacio());
  }

  private datos(b: Borrador, activo = true): RecordatorioNuevo {
    const monto = leerMonto(b.monto);
    return {
      titulo: b.titulo.trim(),
      tipo: b.tipo,
      monto: monto > 0 ? monto : null,
      frecuencia: b.frecuencia,
      fechaInicio: b.fechaInicio,
      diasAntes: Number(b.diasAntes),
      avisarElDia: b.avisarElDia,
      activo,
      notas: b.notas.trim() || null,
    };
  }

  protected async guardar(): Promise<void> {
    this.intento.set(true);
    this.error.set(null);
    this.mensaje.set(null);
    const inv = this.invalidos();
    if (inv.titulo || inv.fechaInicio || this.guardando()) return;
    this.guardando.set(true);
    const id = this.editando() ?? undefined;
    const actual = id ? this.lista().find((r) => r.id === id) : undefined;
    try {
      const r = await this.presupuesto.guardarRecordatorio(
        this.datos(this.b(), actual?.activo ?? true),
        id,
      );
      this.lista.update((l) =>
        id ? l.map((x) => (x.id === id ? r : x)) : [...l, r],
      );
      this.mensaje.set(
        id ? 'Recordatorio actualizado.' : 'Recordatorio creado.',
      );
      this.cancelar();
    } catch {
      this.error.set('No pudimos guardar el recordatorio. Revisa los datos.');
    } finally {
      this.guardando.set(false);
    }
  }

  protected async alternar(r: Recordatorio): Promise<void> {
    try {
      const nuevo = await this.presupuesto.guardarRecordatorio(
        { ...r, activo: !r.activo },
        r.id,
      );
      this.lista.update((l) => l.map((x) => (x.id === r.id ? nuevo : x)));
    } catch {
      this.error.set('No pudimos cambiar el recordatorio.');
    }
  }

  protected async borrar(r: Recordatorio): Promise<void> {
    const si = await this.dialogo.confirmar({
      titulo: `¿Borrar el recordatorio "${r.titulo}"?`,
      mensaje: 'Ya no te llegarán correos para este pago.',
      aceptar: 'Borrar',
      peligro: true,
    });
    if (!si) return;
    try {
      await this.presupuesto.borrarRecordatorio(r.id);
      this.lista.update((l) => l.filter((x) => x.id !== r.id));
      if (this.editando() === r.id) this.cancelar();
    } catch {
      this.error.set('No pudimos borrar el recordatorio.');
    }
  }
}
