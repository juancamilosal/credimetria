import { Pipe, PipeTransform } from '@angular/core';

const PESOS = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 });
const DECIMAL = new Intl.NumberFormat('es-CO', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** 20000000 → "$20.000.000". */
export function formatoPesos(valor: number): string {
  return '$' + PESOS.format(Math.round(valor));
}

const CENTAVOS = new Intl.NumberFormat('es-CO', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * Con centavos solo si los hay: 1285460.86 → "$1.285.460,86";
 * 1285461 → "$1.285.461". Para Mi presupuesto, donde la persona escribe
 * valores exactos.
 */
export function formatoPesosExactos(valor: number): string {
  const centavos = Math.round(valor * 100) / 100;
  // El signo va antes del $: −$45.000 (no $-45.000).
  const signo = centavos < 0 ? '−' : '';
  const n = Math.abs(centavos);
  return (
    signo + '$' + (Number.isInteger(n) ? PESOS.format(n) : CENTAVOS.format(n))
  );
}

/** 21.48 → "21,48 %"; sin dato → "—". */
export function formatoTasa(valor: number | null | undefined): string {
  return valor == null ? '—' : DECIMAL.format(valor) + ' %';
}

@Pipe({ name: 'pesos' })
export class PesosPipe implements PipeTransform {
  transform(valor: number): string {
    return formatoPesos(valor);
  }
}

@Pipe({ name: 'tasa' })
export class TasaPipe implements PipeTransform {
  transform(valor: number | null | undefined): string {
    return formatoTasa(valor);
  }
}

/** Diferencia en puntos entre dos tasas: "+7,38 pts". */
@Pipe({ name: 'puntos' })
export class PuntosPipe implements PipeTransform {
  transform(valor: number): string {
    return (valor >= 0 ? '+' : '−') + DECIMAL.format(Math.abs(valor)) + ' pts';
  }
}

@Pipe({ name: 'pesosExactos' })
export class PesosExactosPipe implements PipeTransform {
  transform(valor: number): string {
    return formatoPesosExactos(valor);
  }
}
