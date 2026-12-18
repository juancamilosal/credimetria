import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { DialogoService } from '../../../compartido/dialogo/dialogo.service';
import { Partida } from '../../../core/servicios/presupuesto.service';
import { PresupuestoMensual } from './presupuesto-mensual';

const partida = (p: Partial<Partida>): Partida => ({
  id: 'p',
  tipo: 'egreso',
  categoria: 'otro',
  concepto: 'Algo',
  monto: 1,
  dia: null,
  recordar: false,
  diasAntes: 3,
  excluida: false,
  recordatorio: null,
  ...p,
});

describe('PresupuestoMensual', () => {
  async function crear() {
    TestBed.configureTestingModule({
      imports: [PresupuestoMensual],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(PresupuestoMensual);
    fixture.detectChanges();
    http.expectOne('/api/presupuesto/partidas').flush({
      partidas: [
        partida({
          id: 'i1',
          tipo: 'ingreso',
          categoria: 'salario',
          concepto: 'Salario',
          monto: 5_000_000,
          dia: 1,
        }),
        partida({
          id: 'e1',
          categoria: 'arriendo',
          concepto: 'Arriendo',
          monto: 1_500_000,
          dia: 5,
          recordar: true,
          recordatorio: 'r1',
        }),
        partida({ id: 'e2', concepto: 'Mercado', monto: 500_000 }),
      ],
    });
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, http, el: fixture.nativeElement as HTMLElement };
  }

  it('muestra lo que entra, las obligaciones y lo que queda', async () => {
    const { el, http } = await crear();
    const balance = el.querySelector('.balance')!.textContent!;
    expect(balance).toContain('$5.000.000');
    expect(balance).toContain('$2.000.000');
    expect(balance).toContain('$3.000.000');
    expect(balance).toContain('40 %');
    expect(el.querySelectorAll('.partida').length).toBe(3);
    expect(el.textContent).toContain('Correo 3 días antes');
    http.verify();
  });

  it('pide el día para poder recordar el pago', async () => {
    const { fixture, el, http } = await crear();
    const input = (id: string) => el.querySelector<HTMLInputElement>(id)!;
    input('#pmConcepto').value = 'Cuota del carro';
    input('#pmConcepto').dispatchEvent(new Event('input'));
    input('#pmMonto').value = '950.000';
    input('#pmMonto').dispatchEvent(new Event('input'));
    fixture.detectChanges();
    const recordar = el.querySelector<HTMLInputElement>(
      '.recordar input[type=checkbox]',
    )!;
    // Empieza sin marcar: el recordatorio se pide a propósito.
    expect(recordar.checked).toBeFalse();
    recordar.click();
    fixture.detectChanges();
    el.querySelector<HTMLButtonElement>('form button[type=submit]')!.click();
    fixture.detectChanges();
    expect(el.textContent).toContain('Elige el día para poder recordarte');
    http.expectNone('/api/presupuesto/partidas');
  });

  it('al borrar avisa que también se va el recordatorio', async () => {
    const { fixture, el, http } = await crear();
    const dialogo = TestBed.inject(DialogoService);
    const espia = spyOn(dialogo, 'confirmar').and.resolveTo(true);
    const fila = [...el.querySelectorAll('.partida')].find((f) =>
      f.textContent!.includes('Arriendo'),
    )!;
    fila.querySelector<HTMLButtonElement>('.borrar')!.click();
    await fixture.whenStable();
    expect(espia.calls.mostRecent().args[0].mensaje).toContain(
      'su recordatorio de pago',
    );
    http
      .expectOne((r) => r.method === 'DELETE' && r.url.endsWith('/partidas/e1'))
      .flush({ ok: true });
    await new Promise((r) => setTimeout(r));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.querySelectorAll('.partida').length).toBe(2);
  });

  it('"No tener en cuenta" lo saca de las sumas y se guarda', async () => {
    const { fixture, el, http } = await crear();
    const fila = [...el.querySelectorAll('.partida')].find((f) =>
      f.textContent!.includes('Mercado'),
    )!;
    const marca = fila.querySelector<HTMLInputElement>('.p-excluir input')!;
    marca.checked = true;
    marca.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    // Obligaciones: 2.000.000 − 500.000; queda 3.500.000.
    const balance = el.querySelector('.balance')!.textContent!;
    expect(balance).toContain('$1.500.000');
    expect(balance).toContain('$3.500.000');
    expect(fila.classList).toContain('excluida');
    const pedido = http.expectOne(
      (r) => r.method === 'PATCH' && r.url.endsWith('/partidas/e2'),
    );
    expect(pedido.request.body.excluida).toBeTrue();
    expect(pedido.request.body.concepto).toBe('Mercado');
    pedido.flush({
      partida: partida({
        id: 'e2',
        concepto: 'Mercado',
        monto: 500_000,
        excluida: true,
      }),
    });
  });

  it('después de agregar, "Recordarme pagar" queda sin marcar', async () => {
    const { fixture, el, http } = await crear();
    const input = (id: string) => el.querySelector<HTMLInputElement>(id)!;
    input('#pmConcepto').value = 'Gimnasio';
    input('#pmConcepto').dispatchEvent(new Event('input'));
    input('#pmMonto').value = '120.000';
    input('#pmMonto').dispatchEvent(new Event('input'));
    fixture.detectChanges();
    el.querySelector<HTMLButtonElement>('form button[type=submit]')!.click();
    const pedido = http.expectOne(
      (r) => r.method === 'POST' && r.url.endsWith('/partidas'),
    );
    expect(pedido.request.body.recordar).toBeFalse();
    pedido.flush({
      partida: partida({ id: 'e9', concepto: 'Gimnasio', monto: 120_000 }),
    });
    await new Promise((r) => setTimeout(r));
    await fixture.whenStable();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(
      el.querySelector<HTMLInputElement>('.recordar input[type=checkbox]')!
        .checked,
    ).toBeFalse();
  });
});
