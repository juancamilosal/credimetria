import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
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
  CATEGORIAS_INGRESO,
  Partida,
  PartidaNueva,
  PresupuestoService,
  TIPOS_RECORDATORIO,
} from '../../../core/servicios/presupuesto.service';
import { hoyColombia, leerMonto } from '../../../core/utilidades/presupuesto';
import { NavPresupuesto } from '../nav/nav-presupuesto';
import { DIAS_ANTES } from '../recordatorios/recordatorios-presupuesto';

type Tipo = 'ingreso' | 'egreso';

interface Borrador {
  tipo: Tipo;
  categoria: string;
  concepto: string;
  monto: string;
  /** '' = sin día fijo */
  dia: string;
  recordar: boolean;
  diasAntes: number;
  excluida: boolean;
}

const montoTexto = (n: number) =>
  new Intl.NumberFormat('es-CO').format(n).replace(/\s/g, '');

const ERRORES: Record<string, string> = {
  dia: 'Para recordarte el pago, elige el día del mes en que pagas.',
  maximo: 'Llegaste al máximo de 100 partidas.',
  monto: 'Escribe un valor mayor que cero.',
};

/**
 * Presupuesto mensual: lo que entra cada mes (salario, ventas…) y las
 * obligaciones que salen (arriendo, cuotas, servicios…), con lo que queda.
 * Cada obligación puede tener su recordatorio de pago por correo.
 */
@Component({
  selector: 'app-presupuesto-mensual',
  imports: [
    DecimalPipe,
    FormsModule,
    NgTemplateOutlet,
    RouterLink,
    EntradaMoneda,
    PesosExactosPipe,
    NavPresupuesto,
    Selector,
  ],
  templateUrl: './presupuesto-mensual.html',
  styleUrl: './presupuesto-mensual.css',
})
export class PresupuestoMensual implements OnInit {
  private readonly presupuesto = inject(PresupuestoService);
  private readonly dialogo = inject(DialogoService);
  protected readonly hoyDia = Number(hoyColombia().slice(8, 10));

  protected readonly opcionesIngreso: OpcionSelector[] = CATEGORIAS_INGRESO.map(
    (c) => ({ valor: c.id, texto: c.texto }),
  );
  protected readonly opcionesEgreso: OpcionSelector[] = TIPOS_RECORDATORIO.map(
    (t) => ({
      valor: t.id,
      // En el presupuesto "Otro pago" se lee mejor como "Otro gasto".
      texto: t.id === 'otro' ? 'Otro gasto' : t.texto,
    }),
  );
  protected readonly opcionesDia: OpcionSelector[] = [
    { valor: '', texto: 'Sin día fijo' },
    ...Array.from({ length: 31 }, (_, i) => ({
      valor: String(i + 1),
      texto: `Día ${i + 1}`,
    })),
  ];
  protected readonly opcionesDias: OpcionSelector[] = DIAS_ANTES.map((d) => ({
    valor: String(d.valor),
    texto: d.texto,
  }));

  protected readonly lista = signal<Partida[]>([]);
  protected readonly cargando = signal(true);
  protected readonly errorCarga = signal(false);
  protected readonly guardando = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly mensaje = signal<string | null>(null);
  protected readonly editando = signal<string | null>(null);
  protected readonly intento = signal(false);
  protected readonly b = signal<Borrador>(this.vacio('egreso'));

  private ordenar(tipo: Tipo): Partida[] {
    return this.lista()
      .filter((p) => p.tipo === tipo)
      .sort((x, y) => (x.dia ?? 99) - (y.dia ?? 99) || y.monto - x.monto);
  }

  protected readonly ingresos = computed(() => this.ordenar('ingreso'));
  protected readonly egresos = computed(() => this.ordenar('egreso'));

  /** Lo marcado "No tener en cuenta" no suma. */
  private suma(lista: Partida[]): number {
    return lista.filter((p) => !p.excluida).reduce((s, p) => s + p.monto, 0);
  }

  protected readonly totales = computed(() => {
    const entra = this.suma(this.ingresos());
    const sale = this.suma(this.egresos());
    const fuera = (lista: Partida[]) =>
      lista.filter((p) => p.excluida).reduce((s, p) => s + p.monto, 0);
    return {
      entra,
      sale,
      queda: entra - sale,
      /** Qué parte de lo que entra se va en obligaciones (0 a 100+). */
      usado: entra > 0 ? (sale / entra) * 100 : sale > 0 ? 100 : 0,
      conRecordatorio: this.egresos().filter((p) => p.recordar).length,
      entraFuera: fuera(this.ingresos()),
      saleFuera: fuera(this.egresos()),
    };
  });

  /** Las obligaciones que faltan por pagar este mes, de la más cercana. */
  protected readonly proximas = computed(() =>
    this.egresos()
      .filter((p) => !p.excluida && p.dia !== null && p.dia >= this.hoyDia)
      .slice(0, 3),
  );

  protected readonly invalidos = computed(() => {
    const b = this.b();
    return {
      concepto: !b.concepto.trim(),
      monto: !(leerMonto(b.monto) > 0),
      dia: b.tipo === 'egreso' && b.recordar && !b.dia,
    };
  });

  async ngOnInit(): Promise<void> {
    await this.cargar();
  }

  protected async cargar(): Promise<void> {
    this.cargando.set(true);
    this.errorCarga.set(false);
    try {
      this.lista.set(await this.presupuesto.partidas());
    } catch {
      this.errorCarga.set(true);
    } finally {
      this.cargando.set(false);
    }
  }

  private vacio(tipo: Tipo): Borrador {
    return {
      tipo,
      categoria: tipo === 'ingreso' ? 'salario' : 'credito',
      concepto: '',
      monto: '',
      dia: '',
      // Sin marcar: el recordatorio se pide a propósito.
      recordar: false,
      diasAntes: 3,
      excluida: false,
    };
  }

  protected cambiar<K extends keyof Borrador>(campo: K, valor: Borrador[K]) {
    this.b.update((b) => ({ ...b, [campo]: valor }));
  }

  protected cambiarTipo(tipo: Tipo): void {
    const b = this.b();
    if (b.tipo === tipo) return;
    this.b.set({
      ...this.vacio(tipo),
      concepto: b.concepto,
      monto: b.monto,
      dia: b.dia,
    });
  }

  protected categoria(p: Partida): string {
    const lista =
      p.tipo === 'ingreso' ? this.opcionesIngreso : this.opcionesEgreso;
    return lista.find((o) => o.valor === p.categoria)?.texto ?? p.categoria;
  }

  protected textoDiasAntes(n: number): string {
    return (
      DIAS_ANTES.find((d) => d.valor === n)?.texto ?? `${n} días antes`
    ).toLowerCase();
  }

  /** Ancho de la barra de una partida dentro de su lista. */
  protected parte(p: Partida): number {
    if (p.excluida) return 0;
    const t = this.totales();
    const total = p.tipo === 'ingreso' ? t.entra : t.sale;
    return total > 0 ? (p.monto / total) * 100 : 0;
  }

  protected editar(p: Partida): void {
    this.editando.set(p.id);
    this.intento.set(false);
    this.error.set(null);
    this.mensaje.set(null);
    this.b.set({
      tipo: p.tipo,
      categoria: p.categoria,
      concepto: p.concepto,
      monto: montoTexto(p.monto),
      dia: p.dia ? String(p.dia) : '',
      recordar: p.recordar,
      diasAntes: p.diasAntes,
      excluida: p.excluida,
    });
    if (typeof window !== 'undefined') {
      document
        .getElementById('formPartida')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  protected nueva(tipo: Tipo): void {
    this.cancelar();
    this.b.set(this.vacio(tipo));
    if (typeof window !== 'undefined') {
      document
        .getElementById('formPartida')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setTimeout(() => document.getElementById('pmConcepto')?.focus(), 300);
    }
  }

  protected cancelar(): void {
    const tipo = this.b().tipo;
    this.editando.set(null);
    this.intento.set(false);
    this.error.set(null);
    this.b.set(this.vacio(tipo));
  }

  private datos(b: Borrador): PartidaNueva {
    const recordar = b.tipo === 'egreso' && b.recordar;
    return {
      tipo: b.tipo,
      categoria: b.categoria,
      concepto: b.concepto.trim(),
      monto: leerMonto(b.monto),
      dia: b.dia ? Number(b.dia) : null,
      recordar,
      diasAntes: Number(b.diasAntes),
      excluida: b.excluida,
    };
  }

  /** "No tener en cuenta": se marca y se guarda enseguida. */
  protected async alternarExcluida(p: Partida, excluida: boolean) {
    this.error.set(null);
    const cambiar = (valor: boolean) =>
      this.lista.update((l) =>
        l.map((x) => (x.id === p.id ? { ...x, excluida: valor } : x)),
      );
    cambiar(excluida);
    if (this.editando() === p.id) this.cambiar('excluida', excluida);
    try {
      const { id: _id, recordatorio: _r, ...datos } = p;
      const nueva = await this.presupuesto.guardarPartida(
        { ...datos, excluida },
        p.id,
      );
      this.lista.update((l) => l.map((x) => (x.id === p.id ? nueva : x)));
    } catch {
      cambiar(!excluida);
      this.error.set('No pudimos guardar el cambio. Intenta de nuevo.');
    }
  }

  protected async guardar(): Promise<void> {
    this.intento.set(true);
    this.error.set(null);
    this.mensaje.set(null);
    const inv = this.invalidos();
    if (inv.concepto || inv.monto || inv.dia || this.guardando()) return;
    this.guardando.set(true);
    const id = this.editando() ?? undefined;
    const b = this.b();
    try {
      const p = await this.presupuesto.guardarPartida(this.datos(b), id);
      this.lista.update((l) =>
        id ? l.map((x) => (x.id === id ? p : x)) : [...l, p],
      );
      const o = p.tipo === 'ingreso' ? 'o' : 'a';
      const que = p.tipo === 'ingreso' ? 'Ingreso' : 'Obligación';
      this.mensaje.set(
        `${que} ${id ? 'actualizad' : 'agregad'}${o}.` +
          (p.recordar
            ? ` Te avisaremos por correo ${this.textoDiasAntes(p.diasAntes)} del pago.`
            : ''),
      );
      this.cancelar();
    } catch (e) {
      const codigo =
        (e as { error?: { error?: string } })?.error?.error ?? 'desconocido';
      this.error.set(
        ERRORES[codigo] ?? 'No pudimos guardar. Revisa los datos.',
      );
    } finally {
      this.guardando.set(false);
    }
  }

  protected async borrar(p: Partida): Promise<void> {
    const si = await this.dialogo.confirmar({
      titulo: `¿Borrar "${p.concepto}"?`,
      mensaje:
        `Sale de tu presupuesto mensual (${formatoPesosExactos(p.monto)}).` +
        (p.recordar ? ' También se borra su recordatorio de pago.' : ''),
      aceptar: 'Borrar',
      peligro: true,
    });
    if (!si) return;
    try {
      await this.presupuesto.borrarPartida(p.id);
      this.lista.update((l) => l.filter((x) => x.id !== p.id));
      if (this.editando() === p.id) this.cancelar();
    } catch {
      this.error.set('No pudimos borrar la partida.');
    }
  }
}
