import { Movimiento, hoyColombia } from '../utilidades/presupuesto';

/**
 * Datos de ejemplo para la vista previa de /mi-presupuesto: tres meses (el
 * actual y los dos anteriores) con salario, arriendo, mercado y demás. Solo
 * se usan mientras la sección no guarda nada.
 */
export const TASA_PRUEBA = 8.25;

const PLANTILLA: [number, Movimiento['tipo'], string, number][] = [
  [1, 'ingreso', 'Salario', 4_200_000],
  [2, 'retiro', 'Arriendo', 1_350_000],
  [3, 'retiro', 'Servicios públicos', 286_400],
  [5, 'retiro', 'Mercado', 412_300],
  [8, 'retiro', 'Transporte', 120_000],
  [10, 'retiro', 'Cuota del crédito', 618_900],
  [12, 'retiro', 'Celular e internet', 139_900],
  [15, 'ingreso', 'Honorarios', 850_000],
  [16, 'retiro', 'Restaurante', 96_500],
  [19, 'retiro', 'Mercado', 268_750],
  [22, 'retiro', 'Salud', 74_000],
  [26, 'retiro', 'Tarjeta de crédito', 540_000],
];

export function movimientosPrueba(hoy: string = hoyColombia()): Movimiento[] {
  const [anio, mes, dia] = hoy.split('-').map(Number);
  const lista: Movimiento[] = [];
  for (let atras = 2; atras >= 0; atras--) {
    const base = new Date(Date.UTC(anio, mes - 1 - atras, 1));
    const a = base.getUTCFullYear();
    const m = base.getUTCMonth() + 1;
    for (const [d, tipo, concepto, monto] of PLANTILLA) {
      if (atras === 0 && d > dia) continue;
      const fecha = `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      lista.push({ id: `${fecha}-${concepto}`, fecha, tipo, concepto, monto });
    }
  }
  // Ahorros con que se abrió la cuenta.
  const primero = lista[0].fecha;
  lista.unshift({
    id: 'inicial',
    fecha: primero,
    tipo: 'ingreso',
    concepto: 'Saldo inicial',
    monto: 6_500_000,
  });
  return lista;
}
