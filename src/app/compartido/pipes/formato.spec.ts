import {
  formatoPesos,
  formatoPesosExactos,
  formatoTasa,
  PuntosPipe,
} from './formato';

describe('formato', () => {
  it('escribe pesos con punto de miles', () => {
    expect(formatoPesos(20_000_000)).toBe('$20.000.000');
    expect(formatoPesos(648_086.8)).toBe('$648.087');
  });

  it('escribe tasas con coma decimal', () => {
    expect(formatoTasa(21.48)).toBe('21,48 %');
    expect(formatoTasa(14.1)).toBe('14,10 %');
    expect(formatoTasa(null)).toBe('—');
  });

  it('escribe la diferencia en puntos', () => {
    expect(new PuntosPipe().transform(21.48 - 14.1)).toBe('+7,38 pts');
  });
});

describe('formatoPesosExactos', () => {
  it('muestra los centavos solo si los hay', () => {
    expect(formatoPesosExactos(1_285_460.86)).toBe('$1.285.460,86');
    expect(formatoPesosExactos(1_285_460.8)).toBe('$1.285.460,80');
    expect(formatoPesosExactos(1_285_461)).toBe('$1.285.461');
    expect(formatoPesosExactos(0.1 + 0.2)).toBe('$0,30');
    expect(formatoPesosExactos(1_000.004)).toBe('$1.000');
    expect(formatoPesosExactos(-45_000)).toBe('−$45.000');
    expect(formatoPesosExactos(-0.5)).toBe('−$0,50');
  });
});
