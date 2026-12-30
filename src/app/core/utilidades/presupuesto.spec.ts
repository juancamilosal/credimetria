import {
  Movimiento,
  finDeMes,
  masRecientePrimero,
  nombreCuenta,
  saldosPorCuenta,
  hoyColombia,
  rendimientoDelDia,
  resumenMes,
  tasaDiaria,
  siguientePago,
  diasEntre,
  totalesPorMes,
  gastosPorConcepto,
  topeEje,
  pesosCortos,
} from './presupuesto';

const mov = (
  fecha: string,
  tipo: Movimiento['tipo'],
  monto: number,
  concepto = 'x',
): Movimiento => ({ id: fecha + monto, fecha, tipo, concepto, monto });

describe('presupuesto', () => {
  it('un traslado no cambia el saldo del mes ni cuenta como ingreso o gasto', () => {
    const r = resumenMes(
      [
        {
          id: '1',
          fecha: '2026-12-01',
          tipo: 'ingreso',
          concepto: 'x',
          monto: 1000,
        },
        {
          id: '2',
          fecha: '2026-12-02',
          tipo: 'traslado',
          concepto: 'Traslado',
          monto: 400,
          cuenta: 'a',
          cuentaDestino: 'b',
        },
      ],
      0,
      2026,
      12,
      '2026-12-03',
    );
    expect(r.ingresos).toBe(1000);
    expect(r.retiros).toBe(0);
    expect(r.saldoFinal).toBe(1000);
  });

  it('saldo de cada cuenta: inicial + ingresos − salidas', () => {
    const cuentas = [
      {
        id: 'c1',
        nombre: 'Nómina',
        tipo: 'ahorros' as const,
        banco: 'Bancolombia',
        numero: '',
        saldoInicial: 1000.5,
      },
      {
        id: 'c2',
        nombre: 'Efectivo',
        tipo: 'efectivo' as const,
        banco: '',
        numero: '',
        saldoInicial: 0,
      },
    ];
    const m = (
      tipo: 'ingreso' | 'retiro',
      monto: number,
      cuenta: string | null,
    ): Movimiento => ({
      id: String(Math.random()),
      fecha: '2026-12-01',
      tipo,
      concepto: 'x',
      monto,
      cuenta,
    });
    const s = saldosPorCuenta(cuentas, [
      m('ingreso', 500, 'c1'),
      m('retiro', 200.25, 'c1'),
      m('retiro', 50, 'c2'),
      m('ingreso', 999, null),
      m('ingreso', 1, 'borrada'),
      {
        ...m('retiro', 300, 'c1'),
        tipo: 'traslado',
        cuentaDestino: 'c2',
      },
    ]);
    // El traslado de 300 sale de c1 y llega a c2, sin contar como gasto.
    expect(s.get('c1')).toEqual({
      saldo: 1000.25,
      entro: 500,
      salio: 200.25,
      movimientos: 3,
    });
    expect(s.get('c2')!.saldo).toBe(250);
    expect(nombreCuenta(cuentas[0])).toBe('Nómina · Bancolombia');
    expect(nombreCuenta(cuentas[1])).toBe('Efectivo');
    // Si el nombre ya dice el banco, no se repite.
    expect(
      nombreCuenta({ ...cuentas[0], nombre: 'Nequi', banco: 'Nequi' }),
    ).toBe('Nequi');
  });

  it('los movimientos de un día van del último anotado al primero', () => {
    const m = (id: string, creado?: string): Movimiento => ({
      id,
      fecha: '2026-12-18',
      tipo: 'retiro',
      concepto: id,
      monto: 1,
      creado,
    });
    const lista = [
      m('Mercado', '2026-12-18T13:23:27.371Z'),
      m('Transporte', '2026-12-18T14:06:17.334Z'),
      m('Arriendo', '2026-12-18T13:49:48.281Z'),
    ];
    expect(masRecientePrimero(lista).map((x) => x.id)).toEqual([
      'Transporte',
      'Arriendo',
      'Mercado',
    ]);
    // Sin hora, el último que llegó va primero.
    expect(masRecientePrimero([m('a'), m('b')]).map((x) => x.id)).toEqual([
      'b',
      'a',
    ]);
    const r = resumenMes(lista, 0, 2026, 12, '2026-12-18');
    expect(r.dias[0].movimientos.map((x) => x.id)).toEqual([
      'Transporte',
      'Arriendo',
      'Mercado',
    ]);
  });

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

  describe('Resumen', () => {
    const m = (
      id: string,
      fecha: string,
      tipo: 'ingreso' | 'retiro',
      concepto: string,
      monto: number,
    ): Movimiento => ({ id, fecha, tipo, concepto, monto });
    const movs = [
      m('1', '2026-12-01', 'ingreso', 'Salario', 4_000_000),
      m('2', '2026-12-03', 'retiro', 'Arriendo', 1_200_000),
      m('3', '2026-12-05', 'retiro', 'mercado', 300_000),
      m('4', '2026-12-09', 'retiro', 'Mercado ', 200_000),
      m('5', '2026-11-02', 'retiro', 'Arriendo', 1_200_000),
      m('6', '2026-01-02', 'ingreso', 'Prima', 999),
    ];

    it('suma ingresos y gastos de los últimos meses, cruzando el año', () => {
      const t = totalesPorMes(movs, 2027, 1, 3);
      expect(t.map((x) => `${x.anio}-${x.mes}`)).toEqual([
        '2026-11',
        '2026-12',
        '2027-1',
      ]);
      expect(t[0]).toEqual(
        jasmine.objectContaining({ ingresos: 0, gastos: 1_200_000 }),
      );
      expect(t[1]).toEqual(
        jasmine.objectContaining({ ingresos: 4_000_000, gastos: 1_700_000 }),
      );
      expect(t[2].gastos).toBe(0);
    });

    it('agrupa los gastos por concepto sin importar mayúsculas', () => {
      const g = gastosPorConcepto(movs, 2026, 12);
      expect(g.map((x) => x.concepto)).toEqual(['Arriendo', 'mercado']);
      expect(g[1].monto).toBe(500_000);
      expect(Math.round(g[0].porcentaje)).toBe(71);
    });

    it('junta en "Otros" lo que pasa del máximo', () => {
      const muchos = [1, 2, 3, 4].map((i) =>
        m(`x${i}`, '2026-12-10', 'retiro', `C${i}`, i * 100),
      );
      const g = gastosPorConcepto(muchos, 2026, 12, 3);
      expect(g.map((x) => x.concepto)).toEqual(['C4', 'C3', 'Otros']);
      expect(g[2].monto).toBe(300);
    });

    it('redondea el eje y escribe cifras cortas', () => {
      expect(topeEje(5_630_000)).toBe(10_000_000);
      expect(topeEje(2_100_000)).toBe(2_500_000);
      expect(topeEje(0)).toBe(1);
      expect(pesosCortos(7_500_000)).toBe('7,5 M');
      expect(pesosCortos(850_000)).toBe('850 mil');
    });
  });
  it('lo que va o viene de un bolsillo mueve la cuenta y el saldo, no el Resumen', () => {
    const movs: Movimiento[] = [
      {
        id: '1',
        fecha: '2026-03-02',
        tipo: 'ingreso',
        concepto: 'Salario',
        monto: 1000,
        cuenta: 'c1',
      },
      {
        id: '2',
        fecha: '2026-03-03',
        tipo: 'a_bolsillo',
        concepto: 'Al bolsillo CDT',
        monto: 300,
        cuenta: 'c1',
        bolsillo: 'b1',
      },
      {
        id: '3',
        fecha: '2026-03-04',
        tipo: 'de_bolsillo',
        concepto: 'Desde el bolsillo CDT',
        monto: 50,
        cuenta: null,
        bolsillo: 'b1',
      },
    ];
    const r = resumenMes(movs, 0, 2026, 3, '2026-03-31');
    expect(r.ingresos).toBe(1050);
    expect(r.retiros).toBe(300);
    expect(r.saldoFinal).toBe(750);
    const c = saldosPorCuenta(
      [
        {
          id: 'c1',
          nombre: 'Nómina',
          tipo: 'ahorros',
          banco: '',
          numero: '',
          saldoInicial: 0,
        },
      ],
      movs,
    );
    expect(c.get('c1')!.saldo).toBe(700);
    const t = totalesPorMes(movs, 2026, 3, 1)[0];
    expect(t.ingresos).toBe(1000);
    expect(t.gastos).toBe(0);
  });
});
