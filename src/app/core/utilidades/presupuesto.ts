/**
 * Cuentas del presupuesto personal (/mi-presupuesto): movimientos por día y
 * lo que renta el dinero cada día con la tasa E.A. que pone la persona.
 *
 * El interés se calcula día por día sobre el saldo con que cierra el día
 * (después de los movimientos) y se suma al saldo, como las cuentas que
 * pagan intereses diarios: tasa diaria = (1 + E.A.)^(1/365) − 1.
 */

/** Un traslado mueve plata entre dos cuentas: no es ingreso ni gasto. */
export type TipoAnotable = 'ingreso' | 'retiro' | 'traslado';

/**
 * Los traslados con un bolsillo: `a_bolsillo` sale de una cuenta hacia un
 * bolsillo y `de_bolsillo` llega desde un bolsillo. Se hacen desde los
 * bolsillos, no se editan y al borrarlos el bolsillo vuelve a como estaba.
 */
export type TipoBolsillo = 'a_bolsillo' | 'de_bolsillo';

export type TipoMovimiento = TipoAnotable | TipoBolsillo;

export const esDeBolsillo = (m: { tipo: TipoMovimiento }): boolean =>
  m.tipo === 'a_bolsillo' || m.tipo === 'de_bolsillo';

export interface Movimiento {
  id: string;
  /** AAAA-MM-DD */
  fecha: string;
  tipo: TipoMovimiento;
  concepto: string;
  monto: number;
  /** Fecha y hora en que se anotó (ISO). Solo sirve para ordenar. */
  creado?: string | null;
  /** La cuenta de donde salió o a donde llegó; null = sin cuenta. */
  cuenta?: string | null;
  /** En un traslado, la cuenta a donde llega. */
  cuentaDestino?: string | null;
  /** En un traslado con un bolsillo, el bolsillo (null si se borró). */
  bolsillo?: string | null;
}

/**
 * Lo que suma (+1), resta (−1) o no cambia (0) el saldo total. Lo que llega
 * de un bolsillo suma y lo que va a un bolsillo resta: los bolsillos van
 * aparte de los movimientos.
 */
export const signoMovimiento = (m: Movimiento): number =>
  m.tipo === 'ingreso' || m.tipo === 'de_bolsillo'
    ? 1
    : m.tipo === 'retiro' || m.tipo === 'a_bolsillo'
      ? -1
      : 0;

export type TipoCuenta =
  'efectivo' | 'ahorros' | 'corriente' | 'billetera' | 'otra';

export const TIPOS_CUENTA: { valor: TipoCuenta; texto: string }[] = [
  { valor: 'efectivo', texto: 'Efectivo' },
  { valor: 'ahorros', texto: 'Cuenta de ahorros' },
  { valor: 'corriente', texto: 'Cuenta corriente' },
  { valor: 'billetera', texto: 'Billetera digital' },
  { valor: 'otra', texto: 'Otra' },
];

/** Bancos y billeteras más usados en Colombia (más "Otro"). */
export const BANCOS = [
  'Bancolombia',
  'Davivienda',
  'Banco de Bogotá',
  'BBVA',
  'Banco de Occidente',
  'Banco Popular',
  'Banco AV Villas',
  'Banco Caja Social',
  'Scotiabank Colpatria',
  'Itaú',
  'Banco Agrario',
  'Banco Falabella',
  'Banco Pichincha',
  'Banco GNB Sudameris',
  'Banco W',
  'Bancamía',
  'Banco Finandina',
  'Lulo Bank',
  'Nu',
  'Nequi',
  'Daviplata',
  'RappiPay',
  'Dale!',
  'Movii',
  'Ualá',
];

export interface Cuenta {
  id: string;
  nombre: string;
  tipo: TipoCuenta;
  banco: string;
  numero: string;
  /** Saldo con que empezó a anotar en esta cuenta. */
  saldoInicial: number;
}

export type CuentaNueva = Omit<Cuenta, 'id'>;

/** "Nómina · Bancolombia" o "Efectivo". */
export function nombreCuenta(c: Cuenta): string {
  const repetido = c.nombre.toLowerCase().includes(c.banco.toLowerCase());
  return c.banco && c.tipo !== 'efectivo' && !repetido
    ? `${c.nombre} · ${c.banco}`
    : c.nombre;
}

export interface SaldoCuenta {
  /** Saldo inicial + lo que entró − lo que salió (todos los meses). */
  saldo: number;
  entro: number;
  salio: number;
  movimientos: number;
}

/** El saldo de cada cuenta con sus movimientos (por id de cuenta). */
export function saldosPorCuenta(
  cuentas: readonly Cuenta[],
  movimientos: readonly Movimiento[],
): Map<string, SaldoCuenta> {
  const r = new Map<string, SaldoCuenta>(
    cuentas.map((c) => [
      c.id,
      { saldo: c.saldoInicial, entro: 0, salio: 0, movimientos: 0 },
    ]),
  );
  for (const m of movimientos) {
    if (m.tipo === 'traslado') {
      // Sale de una cuenta y llega a la otra.
      const de = m.cuenta ? r.get(m.cuenta) : undefined;
      const a = m.cuentaDestino ? r.get(m.cuentaDestino) : undefined;
      if (de) {
        de.saldo -= m.monto;
        de.movimientos++;
      }
      if (a) {
        a.saldo += m.monto;
        a.movimientos++;
      }
      continue;
    }
    const s = m.cuenta ? r.get(m.cuenta) : undefined;
    if (!s) continue;
    s.movimientos++;
    if (signoMovimiento(m) > 0) {
      s.entro += m.monto;
      s.saldo += m.monto;
    } else {
      s.salio += m.monto;
      s.saldo -= m.monto;
    }
  }
  for (const s of r.values()) {
    s.saldo = Math.round(s.saldo * 100) / 100;
    s.entro = Math.round(s.entro * 100) / 100;
    s.salio = Math.round(s.salio * 100) / 100;
  }
  return r;
}

export interface DiaPresupuesto {
  fecha: string;
  movimientos: Movimiento[];
  /** Interés que ganó el dinero ese día. */
  rendimiento: number;
  /** Saldo al cerrar el día, con el interés. */
  saldo: number;
}

export interface ResumenMes {
  anio: number;
  /** 1 a 12 */
  mes: number;
  saldoInicial: number;
  ingresos: number;
  retiros: number;
  rendimientos: number;
  saldoFinal: number;
  /** Los días del mes hasta hoy (o hasta fin de mes), del más reciente al más viejo. */
  dias: DiaPresupuesto[];
}

const MS_DIA = 86_400_000;

/**
 * Los movimientos de un día, del último que se anotó al primero (por la hora
 * en que se guardó; sin hora, por el orden en que llegaron).
 */
export function masRecientePrimero(lista: readonly Movimiento[]): Movimiento[] {
  return lista
    .map((m, i) => ({ m, i }))
    .sort(
      (a, b) => (b.m.creado ?? '').localeCompare(a.m.creado ?? '') || b.i - a.i,
    )
    .map((x) => x.m);
}

/** Tasa diaria equivalente a una E.A. en porcentaje (8,25 → 0,000217…). */
export function tasaDiaria(tasaEA: number): number {
  if (!(tasaEA > 0)) return 0;
  return Math.pow(1 + tasaEA / 100, 1 / 365) - 1;
}

/** Hoy en Colombia (UTC−5) como AAAA-MM-DD. */
export function hoyColombia(ahora: Date = new Date()): string {
  return new Date(ahora.getTime() - 5 * 3600_000).toISOString().slice(0, 10);
}

const aMs = (fecha: string) => Date.parse(`${fecha}T00:00:00Z`);
const aFecha = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Último día del mes (1 a 12) como AAAA-MM-DD. */
export function finDeMes(anio: number, mes: number): string {
  return aFecha(Date.UTC(anio, mes, 0));
}

const inicioDeMes = (anio: number, mes: number) =>
  aFecha(Date.UTC(anio, mes - 1, 1));

/**
 * Resumen de un mes: saldo con que empieza (todo lo anterior más sus
 * intereses), lo que entró, salió y rentó, y cada día hasta `hoy`.
 */
export function resumenMes(
  movimientos: readonly Movimiento[],
  tasaEA: number,
  anio: number,
  mes: number,
  hoy: string = hoyColombia(),
): ResumenMes {
  const r = tasaDiaria(tasaEA);
  const desde = inicioDeMes(anio, mes);
  const hasta = [finDeMes(anio, mes), hoy].sort()[0];

  const porDia = new Map<string, Movimiento[]>();
  for (const m of movimientos) {
    const lista = porDia.get(m.fecha) ?? [];
    lista.push(m);
    porDia.set(m.fecha, lista);
  }
  const fechas = [...porDia.keys()].sort();

  const resumen: ResumenMes = {
    anio,
    mes,
    saldoInicial: 0,
    ingresos: 0,
    retiros: 0,
    rendimientos: 0,
    saldoFinal: 0,
    dias: [],
  };
  if (!fechas.length || fechas[0] > hasta) return resumen;

  let saldo = 0;
  const primero = Math.min(aMs(fechas[0]), aMs(desde));
  for (let ms = primero; ms <= aMs(hasta); ms += MS_DIA) {
    const fecha = aFecha(ms);
    if (fecha === desde) resumen.saldoInicial = saldo;
    const delDia = porDia.get(fecha) ?? [];
    for (const m of delDia) saldo += signoMovimiento(m) * m.monto;
    // Si el saldo queda en rojo, ese día no renta.
    const rendimiento = saldo > 0 ? saldo * r : 0;
    saldo += rendimiento;
    if (fecha >= desde) {
      // Lo que entra o sale de los bolsillos también cuenta aquí (es plata
      // que entra o sale de las cuentas), pero no en el Resumen, que es de
      // ingresos y gastos.
      for (const m of delDia) {
        const signo = signoMovimiento(m);
        if (signo > 0) resumen.ingresos += m.monto;
        else if (signo < 0) resumen.retiros += m.monto;
      }
      resumen.rendimientos += rendimiento;
      resumen.dias.push({
        fecha,
        movimientos: masRecientePrimero(delDia),
        rendimiento,
        saldo,
      });
    }
  }
  resumen.saldoFinal = saldo;
  resumen.dias.reverse();
  return resumen;
}

/** Lo que rentaría hoy un saldo con la tasa dada. */
export function rendimientoDelDia(saldo: number, tasaEA: number): number {
  return saldo > 0 ? saldo * tasaDiaria(tasaEA) : 0;
}

/**
 * Lo que ha rentado un saldo desde `desde` hasta `hoy` (AAAA-MM-DD), con
 * interés diario compuesto: saldo × ((1 + tasa diaria)^días − 1).
 */
export function rentadoDesde(
  saldo: number,
  tasaEA: number,
  desde: string,
  hoy: string,
): number {
  if (!(saldo > 0) || !(tasaEA > 0) || !desde || desde >= hoy) return 0;
  const dias = Math.round((aMs(hoy) - aMs(desde)) / MS_DIA);
  return saldo * (Math.pow(1 + tasaDiaria(tasaEA), dias) - 1);
}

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

export const MESES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

/** Conceptos que se sugieren al escribir un movimiento. */
export const CONCEPTOS_SUGERIDOS = {
  ingreso: ['Salario', 'Prima', 'Honorarios', 'Venta', 'Regalo', 'Reembolso'],
  retiro: [
    'Arriendo',
    'Mercado',
    'Servicios públicos',
    'Transporte',
    'Cuota del crédito',
    'Tarjeta de crédito',
    'Salud',
    'Educación',
    'Celular e internet',
    'Restaurante',
    'Ahorro programado',
  ],
} satisfies Record<'ingreso' | 'retiro', string[]>;

export const TIPOS_DOCUMENTO = [
  { id: 'CC', texto: 'Cédula de ciudadanía' },
  { id: 'CE', texto: 'Cédula de extranjería' },
  { id: 'PPT', texto: 'Permiso por Protección Temporal (PPT)' },
  { id: 'PA', texto: 'Pasaporte' },
];

const PASO_RECORDATORIO: Record<string, [number, number]> = {
  semanal: [7, 0],
  quincenal: [15, 0],
  mensual: [0, 1],
  bimestral: [0, 2],
  trimestral: [0, 3],
  semestral: [0, 6],
  anual: [0, 12],
};

function sumarMeses(fecha: string, n: number): string {
  const [a, m, d] = fecha.split('-').map(Number);
  const fin = new Date(Date.UTC(a, m - 1 + n + 1, 0)).getUTCDate();
  return aFecha(Date.UTC(a, m - 1 + n, Math.min(d, fin)));
}

/**
 * La primera fecha de pago en `desde` o después (la misma cuenta que hace
 * el servidor en servidor/presupuesto.mjs). Una sola vez: la fecha, o null
 * si ya pasó.
 */
export function siguientePago(
  inicio: string,
  frecuencia: string,
  desde: string,
): string | null {
  if (inicio >= desde) return inicio;
  const paso = PASO_RECORDATORIO[frecuencia];
  if (!paso) return null;
  const [dias, meses] = paso;
  if (dias) {
    const saltos = Math.ceil((aMs(desde) - aMs(inicio)) / (dias * MS_DIA));
    return aFecha(aMs(inicio) + saltos * dias * MS_DIA);
  }
  const [a0, m0] = inicio.split('-').map(Number);
  const [a1, m1] = desde.split('-').map(Number);
  let n = Math.max(0, Math.floor(((a1 - a0) * 12 + (m1 - m0)) / meses));
  let f = sumarMeses(inicio, n * meses);
  while (f < desde) f = sumarMeses(inicio, ++n * meses);
  return f;
}

/** Días entre dos fechas AAAA-MM-DD (b − a). */
export const diasEntre = (a: string, b: string): number =>
  Math.round((aMs(b) - aMs(a)) / MS_DIA);

/** Lo que entró y salió en un mes, sin intereses (para el Resumen). */
export interface TotalesMes {
  anio: number;
  mes: number;
  ingresos: number;
  gastos: number;
}

/** Un concepto de gasto con su total y su parte de los gastos del mes. */
export interface GastoConcepto {
  concepto: string;
  monto: number;
  /** 0 a 100 */
  porcentaje: number;
}

const claveMes = (anio: number, mes: number) =>
  `${anio}-${String(mes).padStart(2, '0')}`;

/** Ingresos y retiros de los `n` meses que terminan en `anio`-`mes`, del más viejo al elegido. */
export function totalesPorMes(
  movimientos: readonly Movimiento[],
  anio: number,
  mes: number,
  n = 6,
): TotalesMes[] {
  const lista: TotalesMes[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(anio, mes - 1 - i, 1));
    lista.push({
      anio: d.getUTCFullYear(),
      mes: d.getUTCMonth() + 1,
      ingresos: 0,
      gastos: 0,
    });
  }
  const porClave = new Map(lista.map((t) => [claveMes(t.anio, t.mes), t]));
  for (const m of movimientos) {
    const t = porClave.get(m.fecha.slice(0, 7));
    if (!t) continue;
    if (m.tipo === 'ingreso') t.ingresos += m.monto;
    else if (m.tipo === 'retiro') t.gastos += m.monto;
  }
  return lista;
}

/**
 * Los retiros del mes agrupados por concepto (sin importar mayúsculas), del
 * más grande al más chico. Después de `maximo` conceptos, el resto va junto
 * en "Otros".
 */
export function gastosPorConcepto(
  movimientos: readonly Movimiento[],
  anio: number,
  mes: number,
  maximo = 6,
): GastoConcepto[] {
  const clave = claveMes(anio, mes);
  const grupos = new Map<string, { concepto: string; monto: number }>();
  let total = 0;
  for (const m of movimientos) {
    if (m.tipo !== 'retiro' || !m.fecha.startsWith(clave)) continue;
    const nombre = m.concepto.trim() || 'Sin concepto';
    const k = nombre.toLocaleLowerCase('es-CO');
    const g = grupos.get(k) ?? { concepto: nombre, monto: 0 };
    g.monto += m.monto;
    grupos.set(k, g);
    total += m.monto;
  }
  const orden = [...grupos.values()].sort((a, b) => b.monto - a.monto);
  const visibles =
    orden.length > maximo ? orden.slice(0, maximo - 1) : orden.slice();
  if (orden.length > maximo) {
    visibles.push({
      concepto: 'Otros',
      monto: orden.slice(maximo - 1).reduce((s, g) => s + g.monto, 0),
    });
  }
  return visibles.map((g) => ({
    ...g,
    porcentaje: total > 0 ? (g.monto / total) * 100 : 0,
  }));
}

/** Un tope "bonito" para el eje: 1, 2, 2,5 o 5 por una potencia de 10. */
export function topeEje(valor: number): number {
  if (!(valor > 0)) return 1;
  const potencia = Math.pow(10, Math.floor(Math.log10(valor)));
  for (const f of [1, 2, 2.5, 5, 10]) {
    if (valor <= f * potencia) return f * potencia;
  }
  return 10 * potencia;
}

/** 1.250.000 → "1,3 M"; 850.000 → "850 mil" (para los ejes). */
export function pesosCortos(valor: number): string {
  const f = (n: number) =>
    new Intl.NumberFormat('es-CO', { maximumFractionDigits: 1 }).format(n);
  if (valor >= 1e6) return `${f(valor / 1e6)} M`;
  if (valor >= 1e3) return `${f(valor / 1e3)} mil`;
  return f(valor);
}
