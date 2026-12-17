import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TurnstileService } from '../../../core/servicios/turnstile.service';
import { RegistroPresupuesto } from './registro-presupuesto';

describe('RegistroPresupuesto', () => {
  function crear() {
    TestBed.configureTestingModule({
      imports: [RegistroPresupuesto],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        // Turnstile de mentiras: entrega el token enseguida.
        {
          provide: TurnstileService,
          useValue: {
            mostrar: async (
              _el: HTMLElement,
              e: { token: (t: string) => void },
            ) => {
              e.token('token-prueba');
              return 'w1';
            },
            reiniciar: () => undefined,
            quitar: () => undefined,
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(RegistroPresupuesto);
    fixture.detectChanges();
    return fixture;
  }

  const llenar = (comp: unknown, extra: Record<string, unknown> = {}) =>
    (comp as { form: { setValue(v: unknown): void } }).form.setValue({
      nombre: 'Laura',
      apellido: 'Gómez',
      tipoDocumento: 'CC',
      documento: '1.020.304.050',
      correo: 'laura@correo.com',
      clave: 'clave-segura',
      repetir: 'clave-segura',
      autoriza: true,
      ...extra,
    });

  it('pide nombre, apellido, documento, correo y contraseña', async () => {
    const fixture = crear();
    await fixture.whenStable();
    fixture.detectChanges();
    const html = fixture.nativeElement as HTMLElement;
    html.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    fixture.detectChanges();
    expect(html.querySelectorAll('.error').length).toBe(7);
  });

  it('manda el registro y avisa que revise el correo', async () => {
    const fixture = crear();
    await fixture.whenStable();
    fixture.detectChanges();
    llenar(fixture.componentInstance);
    const html = fixture.nativeElement as HTMLElement;
    html.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    const pedido = TestBed.inject(HttpTestingController).expectOne(
      '/api/presupuesto/registro',
    );
    expect(pedido.request.body.turnstileToken).toBe('token-prueba');
    expect(pedido.request.body.autorizacion.versionPolitica).toBeTruthy();
    pedido.flush({ ok: true }, { status: 201, statusText: 'Created' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(html.querySelector('.listo')?.textContent).toContain(
      'laura@correo.com',
    );
  });

  it('si ya existe la cuenta, ofrece entrar o recuperar la contraseña', async () => {
    const fixture = crear();
    await fixture.whenStable();
    fixture.detectChanges();
    llenar(fixture.componentInstance);
    const html = fixture.nativeElement as HTMLElement;
    html.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    TestBed.inject(HttpTestingController)
      .expectOne('/api/presupuesto/registro')
      .flush({ error: 'existe' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(html.textContent).toContain('Ya hay una cuenta');
    expect(html.textContent).toContain('recupera tu contraseña');
  });
});
