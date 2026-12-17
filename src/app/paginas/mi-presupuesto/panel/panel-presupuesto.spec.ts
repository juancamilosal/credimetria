import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PanelPresupuesto, leerMonto, leerTasa } from './panel-presupuesto';

describe('PanelPresupuesto', () => {
  it('lee montos con puntos de miles y coma', () => {
    expect(leerMonto('1.250.000,50')).toBe(1_250_000.5);
    expect(leerMonto('')).toBe(0);
    expect(leerMonto('abc')).toBe(0);
  });

  it('lee la tasa con coma o punto', () => {
    expect(leerTasa('8,25')).toBe(8.25);
    expect(leerTasa('8.25')).toBe(8.25);
    expect(leerTasa('-1')).toBeNull();
    expect(leerTasa('x')).toBeNull();
  });

  function crear() {
    TestBed.configureTestingModule({
      imports: [PanelPresupuesto],
      providers: [provideRouter([])],
    });
    const fixture = TestBed.createComponent(PanelPresupuesto);
    fixture.detectChanges();
    return fixture;
  }

  it('muestra el mes actual con los movimientos de ejemplo por día', () => {
    const html = crear().nativeElement as HTMLElement;
    expect(html.querySelectorAll('.resumen .dato').length).toBe(5);
    expect(html.querySelectorAll('.dia').length).toBeGreaterThan(0);
    expect(html.textContent).toContain('Salario');
  });

  it('anota un movimiento y lo borra', async () => {
    const fixture = crear();
    const html = fixture.nativeElement as HTMLElement;
    // ngModel dentro de un <form> se registra en la siguiente vuelta.
    await fixture.whenStable();
    const antes = html.querySelectorAll('.mov').length;

    const escribir = (id: string, valor: string) => {
      const campo = html.querySelector<HTMLInputElement>(`#${id}`)!;
      campo.value = valor;
      campo.dispatchEvent(new Event('input'));
    };
    escribir('ppMonto', '50000');
    escribir('ppConcepto', 'Prueba de concepto');
    fixture.detectChanges();
    await fixture.whenStable();
    html
      .querySelector<HTMLButtonElement>('.nuevo button[type=submit]')!
      .click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(html.querySelectorAll('.mov').length).toBe(antes + 1);
    expect(html.textContent).toContain('Prueba de concepto');

    html
      .querySelector<HTMLButtonElement>(
        '[aria-label="Borrar Prueba de concepto"]',
      )!
      .click();
    fixture.detectChanges();
    expect(html.textContent).not.toContain('Prueba de concepto');
  });
});
