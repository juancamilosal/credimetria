import { DecimalPipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PesosExactosPipe } from '../../../compartido/pipes/formato';
import {
  Partida,
  PresupuestoService,
} from '../../../core/servicios/presupuesto.service';
import {
  MESES,
  Movimiento,
  gastosPorConcepto,
  hoyColombia,
  pesosCortos,
  topeEje,
  totalesPorMes,
} from '../../../core/utilidades/presupuesto';
import { NavPresupuesto } from '../nav/nav-presupuesto';

const MESES_CORTOS = MESES.map((m) => m.slice(0, 3));

/**
 * Resumen de Mi presupuesto: el mes en cifras, ingresos contra gastos de
 * los últimos 6 meses, en qué se va la plata y cómo va el mes frente al
 * presupuesto mensual.
 */
@Component({
  selector: 'app-resumen-presupuesto',
  imports: [DecimalPipe, PesosExactosPipe, NavPresupuesto, RouterLink],
  templateUrl: './resumen-presupuesto.html',
  styleUrl: './resumen-presupuesto.css',
})
export class ResumenPresupuesto implements OnInit {
  private readonly presupuesto = inject(PresupuestoService);
  private readonly hoy = hoyColombia();
  protected readonly meses = MESES;
  protected readonly mesesCortos = MESES_CORTOS;

  protected readonly movimientos = signal<Movimiento[]>([]);
  protected readonly partidas = signal<Partida[]>([]);
  protected readonly cargando = signal(true);
  protected readonly errorCarga = signal(false);
  protected readonly anio = signal(Number(this.hoy.slice(0, 4)));
  protected readonly mes = signal(Number(this.hoy.slice(5, 7)));
  protected readonly verTabla = signal(false);

  protected readonly esMesActual = computed(
    () =>
      `${this.anio()}-${String(this.mes()).padStart(2, '0')}` >=
      this.hoy.slice(0, 7),
  );

  /** Los 6 meses que terminan en el elegido, del más viejo al elegido. */
  protected readonly seisMeses = computed(() =>
    totalesPorMes(this.movimientos(), this.anio(), this.mes(), 6),
  );

  protected readonly delMes = computed(() => {
    const t = this.seisMeses().at(-1)!;
    const balance = t.ingresos - t.gastos;
    return {
      ...t,
      balance,
      ahorro: t.ingresos > 0 ? (balance / t.ingresos) * 100 : null,
    };
  });

  /** El mes anterior, para decir si se gastó más o menos. */
  protected readonly cambioGastos = computed(() => {
    const lista = this.seisMeses();
    const antes = lista.at(-2)!.gastos;
    const ahora = lista.at(-1)!.gastos;
    if (!(antes > 0)) return null;
    return ((ahora - antes) / antes) * 100;
  });

  protected readonly eje = computed(() => {
    const max = Math.max(
      0,
      ...this.seisMeses().flatMap((t) => [t.ingresos, t.gastos]),
    );
    const tope = topeEje(max);
    return {
      tope,
      marcas: [1, 0.75, 0.5, 0.25, 0].map((f) => ({
        valor: tope * f,
        texto: pesosCortos(tope * f),
        pos: f * 100,
      })),
    };
  });

  protected readonly hayMovimientos = computed(() =>
    this.seisMeses().some((t) => t.ingresos > 0 || t.gastos > 0),
  );

  protected readonly conceptos = computed(() =>
    gastosPorConcepto(this.movimientos(), this.anio(), this.mes(), 7),
  );

  /** Lo presupuestado al mes frente a lo que de verdad pasó. */
  protected readonly frente = computed(() => {
    // Lo marcado "No tener en cuenta" no entra en la comparación.
    const ps = this.partidas().filter((p) => !p.excluida);
    if (!ps.length) return null;
    const plan = (tipo: 'ingreso' | 'egreso') =>
      ps.filter((p) => p.tipo === tipo).reduce((s, p) => s + p.monto, 0);
    const m = this.delMes();
    const fila = (real: number, presupuesto: number) => {
      const tope = Math.max(real, presupuesto) || 1;
      return {
        real,
        presupuesto,
        anchoReal: (real / tope) * 100,
        posPlan: (presupuesto / tope) * 100,
        porcentaje: presupuesto > 0 ? (real / presupuesto) * 100 : null,
      };
    };
    return {
      ingresos: fila(m.ingresos, plan('ingreso')),
      gastos: fila(m.gastos, plan('egreso')),
    };
  });

  async ngOnInit(): Promise<void> {
    await this.cargar();
  }

  protected async cargar(): Promise<void> {
    this.cargando.set(true);
    this.errorCarga.set(false);
    try {
      const [movs, partidas] = await Promise.all([
        this.presupuesto.movimientos(),
        // Sin el presupuesto mensual el resumen igual sirve.
        this.presupuesto.partidas().catch(() => [] as Partida[]),
      ]);
      this.movimientos.set(movs);
      this.partidas.set(partidas);
    } catch {
      this.errorCarga.set(true);
    } finally {
      this.cargando.set(false);
    }
  }

  protected moverMes(paso: number): void {
    const d = new Date(Date.UTC(this.anio(), this.mes() - 1 + paso, 1));
    this.anio.set(d.getUTCFullYear());
    this.mes.set(d.getUTCMonth() + 1);
  }

  protected elegir(anio: number, mes: number): void {
    this.anio.set(anio);
    this.mes.set(mes);
  }

  protected alto(valor: number): number {
    return (valor / this.eje().tope) * 100;
  }

  protected esElegido(anio: number, mes: number): boolean {
    return anio === this.anio() && mes === this.mes();
  }
}
