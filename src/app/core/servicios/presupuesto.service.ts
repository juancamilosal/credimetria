import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';

/**
 * Nombre de quien tiene la sesión abierta, para el botón "Hola, …" del
 * encabezado. No da acceso a nada: la sesión de verdad es la cookie HttpOnly.
 */
export const CLAVE_NOMBRE_PRESUPUESTO = 'cm_presupuesto_nombre';
import { firstValueFrom } from 'rxjs';
import {
  Cuenta,
  CuentaNueva,
  Movimiento,
  TipoMovimiento,
} from '../utilidades/presupuesto';
import { VERSION_POLITICA } from './prospectos.service';

export interface CuentaPresupuesto {
  nombre: string;
  apellido: string;
  correo: string;
  tipoDocumento: string;
  documento: string;
  tasaEA: number;
}

/** Dónde tiene la persona su plata, con su saldo y su tasa. */
export interface BolsilloNuevo {
  nombre: string;
  saldo: number;
  tasaEA: number;
}

export interface Bolsillo extends BolsilloNuevo {
  id: string;
  /**
   * Día desde el que falta sumar intereses (AAAA-MM-DD). El servidor liquida
   * cada noche: el interés del día se suma al saldo a la medianoche.
   */
  saldoFecha: string | null;
  /** Intereses que se le han sumado al saldo desde que se creó. */
  rentado: number;
  /** Interés que se sumó en la última liquidación. */
  ultimoRendimiento: number;
}

export interface Recordatorio {
  id: string;
  titulo: string;
  tipo: string;
  monto: number | null;
  frecuencia: string;
  /** AAAA-MM-DD del primer pago. */
  fechaInicio: string;
  diasAntes: number;
  avisarElDia: boolean;
  activo: boolean;
  notas: string | null;
}

export type RecordatorioNuevo = Omit<Recordatorio, 'id'>;

/**
 * Lo que entra o sale cada mes (salario, ventas, arriendo, cuota del
 * carro…). Un egreso con `recordar` tiene su recordatorio de pago mensual.
 */
export interface PartidaNueva {
  tipo: 'ingreso' | 'egreso';
  /** Ingreso: CATEGORIAS_INGRESO. Egreso: TIPOS_RECORDATORIO. */
  categoria: string;
  concepto: string;
  monto: number;
  /** Día del mes en que llega o se paga (1 a 31), o null. */
  dia: number | null;
  recordar: boolean;
  diasAntes: number;
  /** "No tener en cuenta": se guarda pero no suma en el presupuesto. */
  excluida: boolean;
}

export interface Partida extends PartidaNueva {
  id: string;
  /** Id del recordatorio de pago que se creó desde la partida. */
  recordatorio: string | null;
}

export const CATEGORIAS_INGRESO: { id: string; texto: string }[] = [
  { id: 'salario', texto: 'Salario' },
  { id: 'ventas', texto: 'Ventas' },
  { id: 'honorarios', texto: 'Honorarios' },
  { id: 'arriendos', texto: 'Arriendos que recibo' },
  { id: 'pension', texto: 'Pensión' },
  { id: 'inversiones', texto: 'Inversiones' },
  { id: 'otro', texto: 'Otro ingreso' },
];

export interface DatosRegistro {
  nombre: string;
  apellido: string;
  tipoDocumento: string;
  documento: string;
  correo: string;
  clave: string;
  turnstileToken: string;
}

export const TEXTO_AUTORIZACION_PRESUPUESTO =
  'Autorizo a Credimetría a tratar mis datos (nombre, documento, correo, movimientos, bolsillos, presupuesto mensual y recordatorios) para crear y manejar mi cuenta de Mi presupuesto y enviarme por correo los recordatorios que cree, según la política de tratamiento de datos.';

export const TIPOS_RECORDATORIO: { id: string; texto: string }[] = [
  { id: 'credito', texto: 'Cuota de crédito' },
  { id: 'tarjeta', texto: 'Tarjeta de crédito' },
  { id: 'servicios', texto: 'Servicios públicos' },
  { id: 'arriendo', texto: 'Arriendo o administración' },
  { id: 'impuestos', texto: 'Impuestos' },
  { id: 'seguro', texto: 'Seguro' },
  { id: 'suscripcion', texto: 'Suscripción' },
  { id: 'educacion', texto: 'Educación' },
  { id: 'otro', texto: 'Otro pago' },
];

export const FRECUENCIAS: { id: string; texto: string }[] = [
  { id: 'una_vez', texto: 'Una sola vez' },
  { id: 'semanal', texto: 'Cada semana' },
  { id: 'quincenal', texto: 'Cada 15 días' },
  { id: 'mensual', texto: 'Cada mes' },
  { id: 'bimestral', texto: 'Cada 2 meses' },
  { id: 'trimestral', texto: 'Cada 3 meses' },
  { id: 'semestral', texto: 'Cada 6 meses' },
  { id: 'anual', texto: 'Cada año' },
];

/** El código de error que manda el servidor ("datos", "pendiente"…). */
export function codigoError(e: unknown): string {
  if (e instanceof HttpErrorResponse) {
    if (e.status === 0) return 'red';
    if (e.status === 429) return 'limite';
    if (e.status === 503) return 'servidor';
    return typeof e.error?.error === 'string'
      ? e.error.error
      : `http-${e.status}`;
  }
  return 'desconocido';
}

/**
 * Mi presupuesto: habla con /api/presupuesto/* (la sesión va en una cookie
 * HttpOnly que pone el servidor). Guarda la cuenta abierta en `cuenta`.
 */
@Injectable({ providedIn: 'root' })
export class PresupuestoService {
  private readonly http = inject(HttpClient);
  private readonly api = '/api/presupuesto';
  readonly cuenta = signal<CuentaPresupuesto | null>(null);

  /** Guarda la cuenta abierta y el nombre que muestra el encabezado. */
  private ponerCuenta(c: CuentaPresupuesto | null): void {
    this.cuenta.set(c);
    try {
      if (c) localStorage.setItem(CLAVE_NOMBRE_PRESUPUESTO, c.nombre);
      else localStorage.removeItem(CLAVE_NOMBRE_PRESUPUESTO);
    } catch {
      // Sin localStorage el encabezado solo dice "Ingresar".
    }
  }

  /** El nombre guardado en este navegador, o null (solo en el navegador). */
  nombreGuardado(): string | null {
    try {
      return localStorage.getItem(CLAVE_NOMBRE_PRESUPUESTO);
    } catch {
      return null;
    }
  }

  private post<T>(ruta: string, cuerpo: unknown = {}): Promise<T> {
    return firstValueFrom(this.http.post<T>(this.api + ruta, cuerpo));
  }

  async registrar(d: DatosRegistro): Promise<{ reenviado?: boolean }> {
    return this.post('/registro', {
      ...d,
      autorizacion: {
        texto: TEXTO_AUTORIZACION_PRESUPUESTO,
        versionPolitica: VERSION_POLITICA,
      },
    });
  }

  async confirmar(token: string): Promise<void> {
    const r = await this.post<{ cuenta: CuentaPresupuesto }>('/confirmar', {
      token,
    });
    this.ponerCuenta(r.cuenta);
  }

  reenviar(correo: string): Promise<unknown> {
    return this.post('/reenviar', { correo });
  }

  async entrar(correo: string, clave: string): Promise<void> {
    const r = await this.post<{ cuenta: CuentaPresupuesto }>('/entrar', {
      correo,
      clave,
    });
    this.ponerCuenta(r.cuenta);
  }

  async salir(): Promise<void> {
    await this.post('/salir').catch(() => null);
    this.ponerCuenta(null);
  }

  olvide(correo: string, turnstileToken: string): Promise<unknown> {
    return this.post('/olvide', { correo, turnstileToken });
  }

  restablecer(token: string, clave: string): Promise<unknown> {
    return this.post('/restablecer', { token, clave });
  }

  /** La cuenta abierta, o null si no hay sesión. */
  async yo(): Promise<CuentaPresupuesto | null> {
    try {
      const r = await firstValueFrom(
        this.http.get<{ cuenta: CuentaPresupuesto }>(`${this.api}/yo`),
      );
      this.ponerCuenta(r.cuenta);
      return r.cuenta;
    } catch (e) {
      if (e instanceof HttpErrorResponse && e.status === 401) {
        this.ponerCuenta(null);
        return null;
      }
      throw e;
    }
  }

  async cambiarTasa(tasaEA: number): Promise<void> {
    await firstValueFrom(this.http.patch(`${this.api}/yo`, { tasaEA }));
    this.cuenta.update((c) => (c ? { ...c, tasaEA } : c));
  }

  async borrarCuenta(clave: string): Promise<void> {
    await this.post('/borrar-cuenta', { clave });
    this.ponerCuenta(null);
  }

  async movimientos(): Promise<Movimiento[]> {
    const r = await firstValueFrom(
      this.http.get<{ movimientos: Movimiento[] }>(`${this.api}/movimientos`),
    );
    return r.movimientos;
  }

  async crearMovimiento(m: {
    fecha: string;
    tipo: TipoMovimiento;
    concepto: string;
    monto: number;
    cuenta?: string | null;
    cuentaDestino?: string | null;
  }): Promise<Movimiento> {
    const r = await this.post<{ movimiento: Movimiento }>('/movimientos', m);
    return r.movimiento;
  }

  async cambiarMovimiento(
    id: string,
    m: {
      fecha: string;
      tipo: TipoMovimiento;
      concepto: string;
      monto: number;
      cuenta?: string | null;
      cuentaDestino?: string | null;
    },
  ): Promise<Movimiento> {
    const r = await firstValueFrom(
      this.http.patch<{ movimiento: Movimiento }>(
        `${this.api}/movimientos/${encodeURIComponent(id)}`,
        m,
      ),
    );
    return r.movimiento;
  }

  /**
   * Borra el movimiento. Si era un traslado con un bolsillo, devuelve el
   * bolsillo como quedó (vuelve a como estaba antes del traslado).
   */
  async borrarMovimiento(id: string): Promise<Bolsillo | null> {
    const r = await firstValueFrom(
      this.http.delete<{ bolsillo?: Bolsillo | null }>(
        `${this.api}/movimientos/${encodeURIComponent(id)}`,
      ),
    );
    return r?.bolsillo ?? null;
  }

  async cuentas(): Promise<Cuenta[]> {
    const r = await firstValueFrom(
      this.http.get<{ cuentas: Cuenta[] }>(`${this.api}/cuentas`),
    );
    return r.cuentas;
  }

  /** Crea la cuenta, o la cambia si viene `id`. */
  async guardarCuenta(c: CuentaNueva, id?: string): Promise<Cuenta> {
    const r = await firstValueFrom(
      id
        ? this.http.patch<{ cuenta: Cuenta }>(
            `${this.api}/cuentas/${encodeURIComponent(id)}`,
            c,
          )
        : this.http.post<{ cuenta: Cuenta }>(`${this.api}/cuentas`, c),
    );
    return r.cuenta;
  }

  async borrarCuentaDinero(id: string): Promise<void> {
    await firstValueFrom(
      this.http.delete(`${this.api}/cuentas/${encodeURIComponent(id)}`),
    );
  }

  async bolsillos(): Promise<Bolsillo[]> {
    const r = await firstValueFrom(
      this.http.get<{ bolsillos: Bolsillo[] }>(`${this.api}/bolsillos`),
    );
    return r.bolsillos;
  }

  /** Crea el bolsillo, o lo cambia si viene `id`. */
  async guardarBolsillo(b: BolsilloNuevo, id?: string): Promise<Bolsillo> {
    const r = await firstValueFrom(
      id
        ? this.http.patch<{ bolsillo: Bolsillo }>(
            `${this.api}/bolsillos/${encodeURIComponent(id)}`,
            b,
          )
        : this.http.post<{ bolsillo: Bolsillo }>(`${this.api}/bolsillos`, b),
    );
    return r.bolsillo;
  }

  /**
   * Pasa plata entre un bolsillo y una cuenta (null = sin cuenta):
   * `de_bolsillo` saca del bolsillo y `a_bolsillo` lo lleva al bolsillo.
   */
  async trasladoBolsillo(
    id: string,
    t: {
      direccion: 'a_bolsillo' | 'de_bolsillo';
      monto: number;
      cuenta: string | null;
      /** AAAA-MM-DD; si no viene, hoy. */
      fecha?: string;
      nota?: string;
    },
  ): Promise<{ bolsillo: Bolsillo; movimiento: Movimiento }> {
    return firstValueFrom(
      this.http.post<{ bolsillo: Bolsillo; movimiento: Movimiento }>(
        `${this.api}/bolsillos/${encodeURIComponent(id)}/traslado`,
        t,
      ),
    );
  }

  /**
   * Crea un bolsillo cuyo saldo sale de una cuenta (null = sin cuenta): el
   * servidor anota el traslado y lo devuelve (null si el saldo es 0).
   */
  async crearBolsillo(
    b: BolsilloNuevo,
    cuenta: string | null,
  ): Promise<{ bolsillo: Bolsillo; movimiento: Movimiento | null }> {
    const r = await firstValueFrom(
      this.http.post<{ bolsillo: Bolsillo; movimiento?: Movimiento | null }>(
        `${this.api}/bolsillos`,
        { ...b, cuenta },
      ),
    );
    return { bolsillo: r.bolsillo, movimiento: r.movimiento ?? null };
  }

  async borrarBolsillo(id: string): Promise<void> {
    await firstValueFrom(
      this.http.delete(`${this.api}/bolsillos/${encodeURIComponent(id)}`),
    );
  }

  async recordatorios(): Promise<Recordatorio[]> {
    const r = await firstValueFrom(
      this.http.get<{ recordatorios: Recordatorio[] }>(
        `${this.api}/recordatorios`,
      ),
    );
    return r.recordatorios;
  }

  async guardarRecordatorio(
    datos: RecordatorioNuevo,
    id?: string,
  ): Promise<Recordatorio> {
    const r = await firstValueFrom(
      id
        ? this.http.patch<{ recordatorio: Recordatorio }>(
            `${this.api}/recordatorios/${encodeURIComponent(id)}`,
            datos,
          )
        : this.http.post<{ recordatorio: Recordatorio }>(
            `${this.api}/recordatorios`,
            datos,
          ),
    );
    return r.recordatorio;
  }

  async borrarRecordatorio(id: string): Promise<void> {
    await firstValueFrom(
      this.http.delete(`${this.api}/recordatorios/${encodeURIComponent(id)}`),
    );
  }

  async partidas(): Promise<Partida[]> {
    const r = await firstValueFrom(
      this.http.get<{ partidas: Partida[] }>(`${this.api}/partidas`),
    );
    return r.partidas;
  }

  /** Crea la partida, o la cambia si viene `id`. */
  async guardarPartida(d: PartidaNueva, id?: string): Promise<Partida> {
    const r = await firstValueFrom(
      id
        ? this.http.patch<{ partida: Partida }>(
            `${this.api}/partidas/${encodeURIComponent(id)}`,
            d,
          )
        : this.http.post<{ partida: Partida }>(`${this.api}/partidas`, d),
    );
    return r.partida;
  }

  /** Borra la partida y su recordatorio, si tiene. */
  async borrarPartida(id: string): Promise<void> {
    await firstValueFrom(
      this.http.delete(`${this.api}/partidas/${encodeURIComponent(id)}`),
    );
  }
}
