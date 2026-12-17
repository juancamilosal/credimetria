import {
  Movimiento,
  finDeMes,
  hoyColombia,
  rendimientoDelDia,
  resumenMes,
  tasaDiaria,
  siguientePago,
  diasEntre,
} from './presupuesto';

const mov = (
  fecha: string,
  tipo: Movimiento['tipo'],
  monto: number,
  concepto = 'x',
): Movimiento => ({ id: fecha + monto, fecha, tipo, concepto, monto });

describe('presupuesto', () => {
  it('la tasa diaria compuesta 365 veces da la E.A.', () => {
    const r = tasaDiaria(10);
    expect(Math.pow(1 + r, 365) - 1).toBeCloseTo(0.1, 10);
    expect(tasaDiaria(0)).toBe(0);
    expect(tasaDiaria(NaN)).toBe(0);
  });

  it('hoy en Colombia es 5 horas antes que UTC', () => {
    expect(hoyColombia(new Date('2026-12-17T03:00:00Z'))).toBe('2026-12-16');
    expect(hoyColombia(new Date('2026-12-17T06:00:00Z'))).toBe('2026-12-17');
  });

  it('fin de mes con años bisiestos', () => {
    expect(finDeMes(2028, 2)).toBe('2028-02-29');
    expect(finDeMes(2026, 12)).toBe('2026-12-31');
  });

  it('sin tasa, el saldo es la suma de los movimientos', () => {
    const r = resumenMes(
      [
        mov('2026-11-20', 'ingreso', 1_000_000),
        mov('2026-12-01', 'ingreso', 3_000_000),
        mov('2026-12-05', 'retiro', 800_000),
      ],
      0,
      2026,
      12,
      '2026-12-17',
    );
    expect(r.saldoInicial).toBe(1_000_000);
    expect(r.ingresos).toBe(3_000_000);
    expect(r.retiros).toBe(800_000);
    expect(r.rendimientos).toBe(0);
    expect(r.saldoFinal).toBe(3_200_000);
    expect(r.dias.length).toBe(17);
    expect(r.dias[0].fecha).toBe('2026-12-17');
    expect(r.dias.at(-1)!.fecha).toBe('2026-12-01');
  });

  it('renta cada día sobre el saldo y lo suma (interés compuesto)', () => {
    const r = resumenMes(
      [mov('2026-01-01', 'ingreso', 1_000_000)],
      10,
      2026,
      12,
      '2026-12-31',
    );
    // Todo el año: 365 días de interés = 10 % E.A.
    expect(r.saldoFinal).toBeCloseTo(1_100_000, 2);
    const rendimientos = r.saldoFinal - r.saldoInicial;
    expect(r.rendimientos).toBeCloseTo(rendimientos, 6);
  });

  it('el saldo en rojo no renta', () => {
    const r = resumenMes(
      [mov('2026-12-01', 'retiro', 100_000)],
      12,
      2026,
      12,
      '2026-12-10',
    );
    expect(r.rendimientos).toBe(0);
    expect(r.saldoFinal).toBe(-100_000);
  });

  it('un mes sin movimientos antes no tiene días', () => {
    const r = resumenMes(
      [mov('2027-01-05', 'ingreso', 100)],
      8,
      2026,
      12,
      '2027-01-10',
    );
    expect(r.dias.length).toBe(0);
    expect(r.saldoFinal).toBe(0);
  });

  it('lo que renta hoy un saldo', () => {
    expect(rendimientoDelDia(10_000_000, 8.25)).toBeCloseTo(2172.1, 1);
    expect(rendimientoDelDia(-5, 8.25)).toBe(0);
  });
});

describe('siguientePago', () => {
  it('cuenta igual que el servidor', () => {
    expect(siguientePago('2026-12-20', 'mensual', '2026-12-17')).toBe(
      '2026-12-20',
    );
    expect(siguientePago('2026-01-31', 'mensual', '2026-02-10')).toBe(
      '2026-02-28',
    );
    expect(siguientePago('2026-01-31', 'mensual', '2026-03-01')).toBe(
      '2026-03-31',
    );
    expect(siguientePago('2026-12-01', 'semanal', '2026-12-17')).toBe(
      '2026-12-22',
    );
    expect(siguientePago('2026-12-01', 'quincenal', '2026-12-17')).toBe(
      '2026-12-31',
    );
    expect(siguientePago('2025-03-10', 'anual', '2026-12-17')).toBe(
      '2027-03-10',
    );
    expect(siguientePago('2026-12-01', 'una_vez', '2026-12-17')).toBeNull();
    expect(diasEntre('2026-12-17', '2026-12-20')).toBe(3);
  });
});
