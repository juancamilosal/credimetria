import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { CuentasPresupuesto } from './cuentas-presupuesto';
import { PresupuestoService } from '../../../core/servicios/presupuesto.service';

describe('CuentasPresupuesto', () => {
  async function crear() {
    TestBed.configureTestingModule({
      imports: [CuentasPresupuesto],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    TestBed.inject(PresupuestoService).cuenta.set({
      nombre: 'Laura',
      apellido: 'Gómez',
      correo: 'laura@correo.com',
      tipoDocumento: 'CC',
      documento: '1020304050',
      tasaEA: 0,
    });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(CuentasPresupuesto);
    fixture.detectChanges();
    http.expectOne('/api/presupuesto/cuentas').flush({
      cuentas: [
        {
          id: 'c1',
          nombre: 'Nómina',
          tipo: 'ahorros',
          banco: 'Bancolombia',
          numero: '123-456789-01',
          saldoInicial: 1_000_000,
        },
      ],
    });
    http.expectOne('/api/presupuesto/movimientos').flush({
      movimientos: [
        {
          id: 'm1',
          fecha: '2026-12-01',
          tipo: 'ingreso',
          concepto: 'Salario',
          monto: 500_000,
          cuenta: 'c1',
        },
        {
          id: 'm2',
          fecha: '2026-12-02',
          tipo: 'retiro',
          concepto: 'Mercado',
          monto: 120_000.5,
          cuenta: 'c1',
        },
        {
          id: 'm3',
          fecha: '2026-12-02',
          tipo: 'retiro',
          concepto: 'Taxi',
          monto: 10_000,
          cuenta: null,
        },
      ],
    });
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, http, html: fixture.nativeElement as HTMLElement };
  }

  it('muestra cada cuenta con su saldo y el número oculto', async () => {
    const { fixture, html } = await crear();
    const tarjeta = html.querySelector('.cuenta')!;
    expect(tarjeta.textContent).toContain('Nómina');
    expect(tarjeta.textContent).toContain('Cuenta de ahorros · Bancolombia');
    expect(tarjeta.querySelector('.c-saldo')!.textContent).toContain(
      '$1.379.999,50',
    );
    expect(tarjeta.querySelector('.c-numero')!.textContent).toContain(
      '•••• 8901',
    );
    expect(tarjeta.textContent).not.toContain('123-456789-01');
    [...tarjeta.querySelectorAll<HTMLButtonElement>('button')]
      .find((b) => b.textContent!.includes('Ver número'))!
      .click();
    fixture.detectChanges();
    expect(tarjeta.textContent).toContain('123-456789-01');
    expect(html.querySelector('.total-valor')!.textContent).toContain(
      '$1.379.999,50',
    );
    expect(html.querySelector('.total-nota')!.textContent).toContain(
      '1 movimiento',
    );
  });

  it('crea una cuenta nueva con banco y número', async () => {
    const { fixture, http, html } = await crear();
    const elegir = (id: string, texto: string) => {
      html.querySelector<HTMLButtonElement>(`#${id}`)!.click();
      fixture.detectChanges();
      [...html.querySelectorAll<HTMLElement>('[role=option]')]
        .find((o) => o.textContent!.trim() === texto)!
        .click();
      fixture.detectChanges();
    };
    const escribir = (id: string, valor: string) => {
      const c = html.querySelector<HTMLInputElement>(`#${id}`)!;
      c.value = valor;
      c.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    };
    elegir('cuTipo', 'Billetera digital');
    escribir('cuNombre', 'Nequi personal');
    elegir('cuBanco', 'Nequi');
    escribir('cuNumero', '3001234567');
    escribir('cuSaldo', '250.000');
    await fixture.whenStable();
    html
      .querySelector<HTMLButtonElement>('#formCuenta button[type=submit]')!
      .click();
    const pedido = http.expectOne('/api/presupuesto/cuentas');
    expect(pedido.request.method).toBe('POST');
    expect(pedido.request.body).toEqual({
      nombre: 'Nequi personal',
      tipo: 'billetera',
      banco: 'Nequi',
      numero: '3001234567',
      saldoInicial: 250_000,
    });
    pedido.flush({ cuenta: { id: 'c2', ...pedido.request.body } });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(html.querySelectorAll('.cuenta').length).toBe(2);
  });

  it('sin tipo no se guarda', async () => {
    const { fixture, http, html } = await crear();
    html
      .querySelector<HTMLButtonElement>('#formCuenta button[type=submit]')!
      .click();
    fixture.detectChanges();
    http.expectNone('/api/presupuesto/cuentas');
    expect(html.textContent).toContain('Elige el tipo de cuenta.');
  });
});
