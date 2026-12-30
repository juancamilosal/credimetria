import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { DialogoService } from '../../../compartido/dialogo/dialogo.service';
import { PresupuestoService } from '../../../core/servicios/presupuesto.service';
import { hoyColombia } from '../../../core/utilidades/presupuesto';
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

  const hoy = hoyColombia();
  const mes = hoy.slice(0, 7);

  async function crear(cuentas: unknown[] = []) {
    TestBed.configureTestingModule({
      imports: [PanelPresupuesto],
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
      tasaEA: 8.25,
    });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(PanelPresupuesto);
    fixture.detectChanges();
    http.expectOne('/api/presupuesto/cuentas').flush({ cuentas });
    http.expectOne('/api/presupuesto/movimientos').flush({
      movimientos: [
        {
          id: 'm1',
          fecha: `${mes}-01`,
          tipo: 'ingreso',
          concepto: 'Salario',
          monto: 4_200_000,
        },
      ],
    });
    await fixture.whenStable();
    fixture.detectChanges();
    http.expectOne('/api/presupuesto/bolsillos').flush({
      bolsillos: [
        {
          id: 'b1',
          nombre: 'Cuenta de ahorros',
          saldo: 1_000_000,
          tasaEA: 9.5,
          saldoFecha: hoy,
          rentado: 4_950,
          ultimoRendimiento: 247.5,
        },
        {
          id: 'b2',
          nombre: 'CDT',
          saldo: 5_000_000,
          tasaEA: 11,
          saldoFecha: hoy,
          rentado: 0,
          ultimoRendimiento: 0,
        },
      ],
    });
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, http, html: fixture.nativeElement as HTMLElement };
  }

  it('muestra los movimientos guardados de la cuenta', async () => {
    const { html } = await crear();
    expect(html.textContent).toContain('Hola, Laura');
    expect(html.querySelectorAll('.resumen .dato').length).toBe(4);
    expect(html.textContent).toContain('Salario');
    // Los movimientos ya no calculan rendimiento.
    expect(html.textContent).not.toContain('de rendimiento');
  });

  it('anota un movimiento en el servidor', async () => {
    const { fixture, http, html } = await crear();
    const escribir = (id: string, valor: string) => {
      const campo = html.querySelector<HTMLInputElement>(`#${id}`)!;
      campo.value = valor;
      campo.dispatchEvent(new Event('input'));
    };
    const elegir = (texto: string) => {
      html.querySelector<HTMLButtonElement>('#ppConcepto')!.click();
      fixture.detectChanges();
      const opcion = [
        ...html.querySelectorAll<HTMLElement>('[role=option]'),
      ].find((o) => o.textContent!.trim() === texto)!;
      opcion.click();
      fixture.detectChanges();
    };
    escribir('ppMonto', '50000');
    elegir('Mercado');
    fixture.detectChanges();
    await fixture.whenStable();
    html
      .querySelector<HTMLButtonElement>('.nuevo button[type=submit]')!
      .click();
    const pedido = http.expectOne('/api/presupuesto/movimientos');
    expect(pedido.request.method).toBe('POST');
    expect(pedido.request.body).toEqual({
      fecha: hoy,
      tipo: 'retiro',
      concepto: 'Mercado',
      monto: 50_000,
      cuenta: null,
      cuentaDestino: null,
    });
    pedido.flush({ movimiento: { id: 'm2', ...pedido.request.body } });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(html.querySelectorAll('.mov').length).toBe(2);
  });

  it('edita un movimiento: lo pone en el formulario y lo guarda', async () => {
    const { fixture, http, html } = await crear();
    html.querySelector<HTMLButtonElement>('.mov-texto')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(html.querySelector('#tituloNuevo')!.textContent).toContain(
      'Editar movimiento',
    );
    expect(html.querySelector('.mov')!.classList).toContain('editando');
    const campo = html.querySelector<HTMLInputElement>('#ppMonto')!;
    expect(campo.value).toContain('4.200.000');
    campo.value = '4.350.000,5';
    campo.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    html
      .querySelector<HTMLButtonElement>('.nuevo button[type=submit]')!
      .click();
    const pedido = http.expectOne('/api/presupuesto/movimientos/m1');
    expect(pedido.request.method).toBe('PATCH');
    expect(pedido.request.body).toEqual({
      fecha: `${mes}-01`,
      tipo: 'ingreso',
      concepto: 'Salario',
      monto: 4_350_000.5,
      cuenta: null,
      cuentaDestino: null,
    });
    pedido.flush({ movimiento: { id: 'm1', ...pedido.request.body } });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(html.querySelectorAll('.mov').length).toBe(1);
    expect(html.querySelector('.mov-monto')!.textContent).toContain(
      '4.350.000,50',
    );
    expect(html.querySelector('#tituloNuevo')!.textContent).toContain(
      'Anotar movimiento',
    );
  });

  it('cuentas: se elige la cuenta, se ve en el movimiento y se filtra', async () => {
    const cuentas = [
      {
        id: 'c1',
        nombre: 'Nómina',
        tipo: 'ahorros',
        banco: 'Bancolombia',
        numero: '12345678901',
        saldoInicial: 100_000,
      },
      {
        id: 'c2',
        nombre: 'Efectivo',
        tipo: 'efectivo',
        banco: '',
        numero: '',
        saldoInicial: 0,
      },
    ];
    const { fixture, http, html } = await crear(cuentas);
    // El movimiento que ya había queda "Sin cuenta".
    expect(html.querySelector('.mov-cuenta')!.textContent).toContain(
      'Sin cuenta',
    );
    expect(html.querySelector('label[for=ppCuenta]')!.textContent).toContain(
      '¿De dónde salió?',
    );

    // Anotar con la cuenta Nómina.
    const campo = html.querySelector<HTMLInputElement>('#ppMonto')!;
    campo.value = '30000';
    campo.dispatchEvent(new Event('input'));
    html.querySelector<HTMLButtonElement>('#ppConcepto')!.click();
    fixture.detectChanges();
    html.querySelector<HTMLElement>('[role=option]')!.click();
    fixture.detectChanges();
    html.querySelector<HTMLButtonElement>('#ppCuenta')!.click();
    fixture.detectChanges();
    [...html.querySelectorAll<HTMLElement>('[role=option]')]
      .find((o) => o.textContent!.includes('Nómina · Bancolombia'))!
      .click();
    fixture.detectChanges();
    await fixture.whenStable();
    html
      .querySelector<HTMLButtonElement>('.nuevo button[type=submit]')!
      .click();
    const pedido = http.expectOne('/api/presupuesto/movimientos');
    expect(pedido.request.body.cuenta).toBe('c1');
    pedido.flush({
      movimiento: { id: 'm9', ...pedido.request.body, fecha: `${mes}-01` },
    });
    await fixture.whenStable();
    fixture.detectChanges();
    const textos = [...html.querySelectorAll('.mov-cuenta')].map((x) =>
      x.textContent!.trim(),
    );
    expect(textos).toContain('Nómina · Bancolombia');

    // Las tarjetas muestran el saldo de cada cuenta (Nómina 100.000 − 30.000).
    const tarjetas = [...html.querySelectorAll<HTMLButtonElement>('.tc')];
    expect(
      tarjetas.map((t) => t.querySelector('.tc-nombre')!.textContent!.trim()),
    ).toEqual(['Todas', 'Nómina', 'Efectivo', 'Sin cuenta']);
    expect(tarjetas[1].querySelector('.tc-saldo')!.textContent).toContain(
      '$70.000',
    );
    // Tocar Nómina: solo su movimiento, sin el saldo del día.
    tarjetas[1].click();
    fixture.detectChanges();
    expect(tarjetas[1].getAttribute('aria-pressed')).toBe('true');
    expect(html.querySelectorAll('.mov').length).toBe(1);
    expect(html.querySelector('.dia-saldo')).toBeNull();
    // Tocarla otra vez vuelve a todas.
    tarjetas[1].click();
    fixture.detectChanges();
    expect(html.querySelectorAll('.mov').length).toBe(2);
  });

  it('traslado entre cuentas: no cuenta como ingreso ni gasto', async () => {
    const cuentas = [
      {
        id: 'c1',
        nombre: 'Nómina',
        tipo: 'ahorros',
        banco: 'Bancolombia',
        numero: '',
        saldoInicial: 100_000,
      },
      {
        id: 'c2',
        nombre: 'Nequi',
        tipo: 'billetera',
        banco: 'Nequi',
        numero: '',
        saldoInicial: 0,
      },
    ];
    const { fixture, http, html } = await crear(cuentas);
    const resumen = () =>
      [...html.querySelectorAll('.resumen .cifra')].map((x) =>
        x.textContent!.trim(),
      );
    const antes = resumen();
    [...html.querySelectorAll<HTMLButtonElement>('.tipo')]
      .find((b) => b.textContent!.includes('Traslado'))!
      .click();
    fixture.detectChanges();
    expect(html.querySelector('#ppConcepto')).toBeNull();
    const campo = html.querySelector<HTMLInputElement>('#ppMonto')!;
    campo.value = '40000';
    campo.dispatchEvent(new Event('input'));
    // Sin cuentas no se guarda.
    html
      .querySelector<HTMLButtonElement>('.nuevo button[type=submit]')!
      .click();
    fixture.detectChanges();
    http.expectNone('/api/presupuesto/movimientos');
    expect(html.textContent).toContain('Elige dos distintas');
    const elegir = (id: string, texto: string) => {
      html.querySelector<HTMLButtonElement>(`#${id}`)!.click();
      fixture.detectChanges();
      [...html.querySelectorAll<HTMLElement>('[role=option]')]
        .find((o) => o.textContent!.includes(texto))!
        .click();
      fixture.detectChanges();
    };
    elegir('ppCuenta', 'Nómina');
    elegir('ppCuentaDestino', 'Nequi');
    await fixture.whenStable();
    html
      .querySelector<HTMLButtonElement>('.nuevo button[type=submit]')!
      .click();
    const pedido = http.expectOne('/api/presupuesto/movimientos');
    expect(pedido.request.body).toEqual({
      fecha: hoy,
      tipo: 'traslado',
      concepto: 'Traslado',
      monto: 40_000,
      cuenta: 'c1',
      cuentaDestino: 'c2',
    });
    pedido.flush({
      movimiento: { id: 't1', ...pedido.request.body, fecha: `${mes}-01` },
    });
    await fixture.whenStable();
    fixture.detectChanges();
    // El resumen del mes no cambia; las cuentas sí.
    expect(resumen()).toEqual(antes);
    const saldos = [...html.querySelectorAll('.tc .tc-saldo')].map((x) =>
      x.textContent!.trim(),
    );
    expect(saldos).toContain('$60.000');
    expect(saldos).toContain('$40.000');
    expect(html.textContent).toContain('Nómina · Bancolombia → Nequi');
    // Viendo Nequi el traslado llega (+); viendo Nómina sale (−).
    const tarjeta = (n: string) =>
      [...html.querySelectorAll<HTMLButtonElement>('.tc')].find(
        (t) => t.querySelector('.tc-nombre')!.textContent!.trim() === n,
      )!;
    tarjeta('Nequi').click();
    fixture.detectChanges();
    expect(html.querySelector('.mov-monto')!.textContent).toContain('+$40.000');
    tarjeta('Nómina').click();
    fixture.detectChanges();
    expect(html.querySelector('.mov-monto')!.textContent).toContain('−$40.000');
  });

  it('cancelar la edición deja el formulario vacío', async () => {
    const { fixture, html } = await crear();
    html.querySelector<HTMLButtonElement>('.mov-texto')!.click();
    fixture.detectChanges();
    const cancelar = [
      ...html.querySelectorAll<HTMLButtonElement>('.nuevo button'),
    ].find((b) => b.textContent!.trim() === 'Cancelar')!;
    cancelar.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(html.querySelector('#tituloNuevo')!.textContent).toContain(
      'Anotar movimiento',
    );
    expect(html.querySelector<HTMLInputElement>('#ppMonto')!.value).toBe('');
    expect(html.querySelector('.mov.editando')).toBeNull();
  });

  it('celular: "+ Anotar" abre la hoja y al anotar se cierra', async () => {
    const { fixture, http, html } = await crear();
    const hoja = () => html.querySelector('form.nuevo')!;
    expect(hoja().classList).not.toContain('abierta');
    html.querySelector<HTMLButtonElement>('.anotar-flotante')!.click();
    fixture.detectChanges();
    expect(hoja().classList).toContain('abierta');
    expect(html.querySelector('.fondo-hoja')).not.toBeNull();

    // La × la cierra sin guardar.
    html.querySelector<HTMLButtonElement>('.cerrar-hoja')!.click();
    fixture.detectChanges();
    expect(hoja().classList).not.toContain('abierta');
    expect(html.querySelector('.fondo-hoja')).toBeNull();

    html.querySelector<HTMLButtonElement>('.anotar-flotante')!.click();
    fixture.detectChanges();
    const campo = html.querySelector<HTMLInputElement>('#ppMonto')!;
    campo.value = '20000';
    campo.dispatchEvent(new Event('input'));
    html.querySelector<HTMLButtonElement>('#ppConcepto')!.click();
    fixture.detectChanges();
    html.querySelector<HTMLElement>('[role=option]')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    html
      .querySelector<HTMLButtonElement>('.nuevo button[type=submit]')!
      .click();
    const pedido = http.expectOne('/api/presupuesto/movimientos');
    pedido.flush({ movimiento: { id: 'm3', ...pedido.request.body } });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(hoja().classList).not.toContain('abierta');
  });

  it('celular: los bolsillos se pliegan y se despliegan', async () => {
    const { fixture, html } = await crear();
    const detalle = () => html.querySelector('#detalleBolsillos')!;
    const boton = html.querySelector<HTMLButtonElement>('.ver-detalle')!;
    expect(boton.textContent).toContain('Ver mis bolsillos (2)');
    expect(boton.getAttribute('aria-expanded')).toBe('false');
    expect(detalle().classList).not.toContain('abierto');
    boton.click();
    fixture.detectChanges();
    expect(boton.getAttribute('aria-expanded')).toBe('true');
    expect(detalle().classList).toContain('abierto');
    expect(boton.textContent).toContain('Ocultar mis bolsillos');
  });

  it('con "Otro" se escribe el concepto que uno quiera', async () => {
    const { fixture, http, html } = await crear();
    const monto = html.querySelector<HTMLInputElement>('#ppMonto')!;
    monto.value = '20000';
    monto.dispatchEvent(new Event('input'));
    html.querySelector<HTMLButtonElement>('#ppConcepto')!.click();
    fixture.detectChanges();
    const opciones = [...html.querySelectorAll<HTMLElement>('[role=option]')];
    expect(opciones.at(-1)!.textContent!.trim()).toBe('Otro (escríbelo)');
    opciones.at(-1)!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    const otro = html.querySelector<HTMLInputElement>('#ppConceptoOtro')!;
    otro.value = 'Gimnasio';
    otro.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    await fixture.whenStable();
    html
      .querySelector<HTMLButtonElement>('.nuevo button[type=submit]')!
      .click();
    const pedido = http.expectOne('/api/presupuesto/movimientos');
    expect(pedido.request.body.concepto).toBe('Gimnasio');
    pedido.flush({ movimiento: { id: 'm3', ...pedido.request.body } });
  });

  it('sin concepto no se guarda y lo pide', async () => {
    const { fixture, http, html } = await crear();
    const monto = html.querySelector<HTMLInputElement>('#ppMonto')!;
    monto.value = '20000';
    monto.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    html
      .querySelector<HTMLButtonElement>('.nuevo button[type=submit]')!
      .click();
    fixture.detectChanges();
    http.expectNone('/api/presupuesto/movimientos');
    expect(html.textContent).toContain('Elige el concepto.');
  });

  it('bolsillos: suma los saldos y lo que renta cada uno con su tasa', async () => {
    const { html } = await crear();
    const total = html.querySelector('.total')!.textContent!;
    expect(total).toContain('6.000.000');
    const filas = html.querySelectorAll('.bolsillo');
    expect(filas.length).toBe(2);
    expect(
      filas[0].querySelector<HTMLInputElement>('input[id^=bNombre]')!.value,
    ).toBe('Cuenta de ahorros');
    expect(
      filas[1].querySelector<HTMLInputElement>('input[id^=bSaldo]')!.value,
    ).toBe('5.000.000');
    expect(
      filas[1].querySelector<HTMLInputElement>('input[id^=bTasa]')!.value,
    ).toBe('11');
  });

  it('bolsillos: mueve plata a una cuenta y al borrar el movimiento vuelve', async () => {
    const cuentas = [
      {
        id: 'c1',
        nombre: 'Nómina',
        tipo: 'ahorros',
        banco: 'Bancolombia',
        numero: '123',
        saldoInicial: 100_000,
      },
    ];
    const { fixture, http, html } = await crear(cuentas);
    const fila = () => html.querySelectorAll('.bolsillo')[1];
    fila().querySelector<HTMLButtonElement>('.b-mover-abrir')!.click();
    fixture.detectChanges();
    // "Todo el saldo" pone los 5 millones del CDT.
    fila().querySelector<HTMLButtonElement>('.todo')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fila()
      .querySelector<HTMLButtonElement>('.b-mover button[type=submit]')!
      .click();
    const pedido = http.expectOne('/api/presupuesto/bolsillos/b2/traslado');
    expect(pedido.request.body).toEqual({
      direccion: 'de_bolsillo',
      monto: 5_000_000,
      cuenta: 'c1',
    });
    pedido.flush({
      bolsillo: {
        id: 'b2',
        nombre: 'CDT',
        saldo: 0,
        tasaEA: 11,
        saldoFecha: hoy,
        rentado: 0,
        ultimoRendimiento: 0,
      },
      movimiento: {
        id: 'm9',
        fecha: hoy,
        tipo: 'de_bolsillo',
        concepto: 'Desde el bolsillo CDT',
        monto: 5_000_000,
        cuenta: 'c1',
        bolsillo: 'b2',
      },
    });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fila().textContent).toContain('Pasaste $5.000.000 a Nómina');
    expect(html.querySelector('.total')!.textContent).toContain('1.000.000');
    // La cuenta sube y el movimiento se ve como traslado desde el bolsillo.
    expect(html.querySelector('.cuentas-tarjetas')!.textContent).toContain(
      '5.100.000',
    );
    const mov = [...html.querySelectorAll('.mov')].find((m) =>
      m.textContent!.includes('Desde el bolsillo CDT'),
    )!;
    expect(mov.textContent).toContain('Bolsillo CDT → Nómina · Bancolombia');
    expect(mov.querySelector('.mov-monto')!.textContent).toContain(
      '+$5.000.000',
    );
    expect(mov.querySelector('.mov-icono')!.textContent).toContain('⇄');

    // Se borra y el bolsillo vuelve a tener su saldo.
    const confirmar = spyOn(
      TestBed.inject(DialogoService),
      'confirmar',
    ).and.resolveTo(true);
    mov.querySelector<HTMLButtonElement>('.borrar')!.click();
    await fixture.whenStable();
    expect(confirmar.calls.mostRecent().args[0].mensaje).toContain(
      'El saldo del bolsillo vuelve a como estaba',
    );
    http.expectOne('/api/presupuesto/movimientos/m9').flush({
      ok: true,
      bolsillo: {
        id: 'b2',
        nombre: 'CDT',
        saldo: 5_000_000,
        tasaEA: 11,
        saldoFecha: hoy,
        rentado: 0,
        ultimoRendimiento: 0,
      },
    });
    await fixture.whenStable();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(html.querySelector('.total')!.textContent).toContain('6.000.000');
    await fixture.whenStable();
    fixture.detectChanges();
    expect(
      fila().querySelector<HTMLInputElement>('input[id^=bSaldo]')!.value,
    ).toBe('5.000.000');
  });

  it('traslado: de una cuenta a un bolsillo desde Anotar movimiento', async () => {
    const cuentas = [
      {
        id: 'c1',
        nombre: 'Nómina',
        tipo: 'ahorros',
        banco: 'Bancolombia',
        numero: '',
        saldoInicial: 100_000,
      },
    ];
    const { fixture, http, html } = await crear(cuentas);
    // Con una cuenta y bolsillos ya se puede trasladar.
    [...html.querySelectorAll<HTMLButtonElement>('.tipo')]
      .find((b) => b.textContent!.includes('Traslado'))!
      .click();
    fixture.detectChanges();
    const campo = html.querySelector<HTMLInputElement>('#ppMonto')!;
    campo.value = '30000';
    campo.dispatchEvent(new Event('input'));
    const elegir = (id: string, texto: string) => {
      html.querySelector<HTMLButtonElement>(`#${id}`)!.click();
      fixture.detectChanges();
      [...html.querySelectorAll<HTMLElement>('[role=option]')]
        .find((o) => o.textContent!.includes(texto))!
        .click();
      fixture.detectChanges();
    };
    elegir('ppCuenta', 'Nómina');
    elegir('ppCuentaDestino', 'Bolsillo · CDT');
    await fixture.whenStable();
    html
      .querySelector<HTMLButtonElement>('.nuevo button[type=submit]')!
      .click();
    const pedido = http.expectOne('/api/presupuesto/bolsillos/b2/traslado');
    expect(pedido.request.body).toEqual({
      direccion: 'a_bolsillo',
      monto: 30_000,
      cuenta: 'c1',
      fecha: hoy,
    });
    pedido.flush({
      bolsillo: {
        id: 'b2',
        nombre: 'CDT',
        saldo: 5_030_000,
        tasaEA: 11,
        saldoFecha: hoy,
        rentado: 0,
        ultimoRendimiento: 0,
      },
      movimiento: {
        id: 'm7',
        fecha: hoy,
        tipo: 'a_bolsillo',
        concepto: 'Al bolsillo CDT',
        monto: 30_000,
        cuenta: 'c1',
        bolsillo: 'b2',
      },
    });
    await fixture.whenStable();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(html.querySelector('.total')!.textContent).toContain('6.030.000');
    expect(html.querySelector('.cuentas-tarjetas')!.textContent).toContain(
      '$70.000',
    );
    const mov = [...html.querySelectorAll('.mov')].find((m) =>
      m.textContent!.includes('Al bolsillo CDT'),
    )!;
    expect(mov.textContent).toContain('Nómina · Bancolombia → Bolsillo CDT');
    expect(mov.querySelector('.mov-monto')!.textContent).toContain('−$30.000');
  });

  it('bolsillo nuevo: el saldo sale de la cuenta elegida', async () => {
    const cuentas = [
      {
        id: 'c1',
        nombre: 'Nómina',
        tipo: 'ahorros',
        banco: 'Bancolombia',
        numero: '',
        saldoInicial: 100_000,
      },
    ];
    const { fixture, http, html } = await crear(cuentas);
    html.querySelector<HTMLButtonElement>('.agregar')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    const escribir = (id: string, v: string) => {
      const i = html.querySelector<HTMLInputElement>(`#${id}`)!;
      i.value = v;
      i.dispatchEvent(new Event('input'));
    };
    escribir('bnNombre', 'Cajita');
    escribir('bnSaldo', '50000');
    fixture.detectChanges();
    await fixture.whenStable();
    // Con saldo hay que elegir de dónde sale.
    html
      .querySelector<HTMLButtonElement>('.nuevo-bolsillo button[type=submit]')!
      .click();
    fixture.detectChanges();
    http.expectNone('/api/presupuesto/bolsillos');
    expect(html.textContent).toContain('Elige de dónde sale la plata.');
    html.querySelector<HTMLButtonElement>('#bnCuenta')!.click();
    fixture.detectChanges();
    [...html.querySelectorAll<HTMLElement>('[role=option]')]
      .find((o) => o.textContent!.includes('Nómina'))!
      .click();
    fixture.detectChanges();
    await fixture.whenStable();
    html
      .querySelector<HTMLButtonElement>('.nuevo-bolsillo button[type=submit]')!
      .click();
    const pedido = http.expectOne('/api/presupuesto/bolsillos');
    expect(pedido.request.body).toEqual({
      nombre: 'Cajita',
      saldo: 50_000,
      tasaEA: 0,
      cuenta: 'c1',
    });
    pedido.flush({
      bolsillo: {
        id: 'b3',
        nombre: 'Cajita',
        saldo: 50_000,
        tasaEA: 0,
        saldoFecha: hoy,
        rentado: 0,
        ultimoRendimiento: 0,
      },
      movimiento: {
        id: 'm8',
        fecha: hoy,
        tipo: 'a_bolsillo',
        concepto: 'Al bolsillo Cajita',
        monto: 50_000,
        cuenta: 'c1',
        bolsillo: 'b3',
      },
    });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(html.querySelectorAll('.bolsillo').length).toBe(3);
    expect(html.querySelector('.cuentas-tarjetas')!.textContent).toContain(
      '$50.000',
    );
    expect(html.textContent).toContain('Al bolsillo Cajita');
  });

  it('la tarjeta Todas suma las cuentas y los bolsillos', async () => {
    const cuentas = [
      {
        id: 'c1',
        nombre: 'Nómina',
        tipo: 'ahorros',
        banco: 'Bancolombia',
        numero: '',
        saldoInicial: 100_000,
      },
    ];
    const { fixture, html } = await crear(cuentas);
    await fixture.whenStable();
    fixture.detectChanges();
    const todas = html.querySelector('.tc')!;
    expect(todas.textContent).toContain('1 cuenta + 2 bolsillos');
    expect(todas.querySelector('.tc-saldo')!.textContent).toContain(
      '$6.100.000',
    );
    expect(
      [...todas.querySelectorAll('.tc-desglose')].map((x) =>
        x.textContent!.trim(),
      ),
    ).toEqual(['Cuentas $100.000', 'Bolsillos $6.000.000']);
  });

  it('traslado: no pasa más de lo que tiene la cuenta', async () => {
    const cuentas = [
      {
        id: 'c1',
        nombre: 'Nómina',
        tipo: 'ahorros',
        banco: 'Bancolombia',
        numero: '',
        saldoInicial: 100_000,
      },
      {
        id: 'c2',
        nombre: 'Nequi',
        tipo: 'billetera',
        banco: 'Nequi',
        numero: '',
        saldoInicial: 0,
      },
    ];
    const { fixture, http, html } = await crear(cuentas);
    [...html.querySelectorAll<HTMLButtonElement>('.tipo')]
      .find((b) => b.textContent!.includes('Traslado'))!
      .click();
    fixture.detectChanges();
    const elegir = (id: string, texto: string) => {
      html.querySelector<HTMLButtonElement>(`#${id}`)!.click();
      fixture.detectChanges();
      [...html.querySelectorAll<HTMLElement>('[role=option]')]
        .find((o) => o.textContent!.includes(texto))!
        .click();
      fixture.detectChanges();
    };
    // Nequi está en $0: no tiene plata para trasladar.
    elegir('ppCuenta', 'Nequi');
    expect(html.textContent).toContain('No tiene plata para trasladar.');
    elegir('ppCuenta', 'Nómina');
    elegir('ppCuentaDestino', 'Nequi');
    expect(html.querySelector('.disponible')!.textContent).toContain(
      'Disponible: $100.000',
    );
    const campo = html.querySelector<HTMLInputElement>('#ppMonto')!;
    campo.value = '150000';
    campo.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    await fixture.whenStable();
    html
      .querySelector<HTMLButtonElement>('.nuevo button[type=submit]')!
      .click();
    fixture.detectChanges();
    http.expectNone('/api/presupuesto/movimientos');
    expect(html.textContent).toContain(
      'Lo máximo que puedes pasar es $100.000.',
    );
    // "Pasar todo" pone el saldo y ya se puede.
    html.querySelector<HTMLButtonElement>('.disponible button')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(campo.value).toBe('100.000');
    html
      .querySelector<HTMLButtonElement>('.nuevo button[type=submit]')!
      .click();
    const pedido = http.expectOne('/api/presupuesto/movimientos');
    expect(pedido.request.body.monto).toBe(100_000);
  });

  it('bolsillos: no trae de una cuenta más de lo que tiene', async () => {
    const cuentas = [
      {
        id: 'c1',
        nombre: 'Nómina',
        tipo: 'ahorros',
        banco: 'Bancolombia',
        numero: '',
        saldoInicial: 100_000,
      },
    ];
    const { fixture, http, html } = await crear(cuentas);
    const fila = html.querySelectorAll('.bolsillo')[0];
    fila.querySelector<HTMLButtonElement>('.b-mover-abrir')!.click();
    fixture.detectChanges();
    fila.querySelectorAll<HTMLButtonElement>('.direccion')[1].click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fila.textContent).toContain('Todo lo de la cuenta ($100.000)');
    const monto = fila.querySelector<HTMLInputElement>('input[id^=bmMonto]')!;
    monto.value = '100001';
    monto.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    await fixture.whenStable();
    fila
      .querySelector<HTMLButtonElement>('.b-mover button[type=submit]')!
      .click();
    fixture.detectChanges();
    http.expectNone('/api/presupuesto/bolsillos/b1/traslado');
    expect(fila.textContent).toContain(
      'Nómina · Bancolombia tiene $100.000. Es lo máximo que puedes pasar.',
    );
  });

  it('bolsillos: no deja sacar más de lo que tiene', async () => {
    const { fixture, http, html } = await crear();
    const fila = html.querySelectorAll('.bolsillo')[0];
    fila.querySelector<HTMLButtonElement>('.b-mover-abrir')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    const monto = fila.querySelector<HTMLInputElement>('input[id^=bmMonto]')!;
    monto.value = '2000000';
    monto.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    await fixture.whenStable();
    fila
      .querySelector<HTMLButtonElement>('.b-mover button[type=submit]')!
      .click();
    fixture.detectChanges();
    http.expectNone('/api/presupuesto/bolsillos/b1/traslado');
    expect(fila.textContent).toContain('El bolsillo tiene $1.000.000.');
  });

  it('bolsillos: muestra lo que se sumó anoche y lo que se suma esta noche', async () => {
    const { html } = await crear();
    const total = html.querySelector('.total')!.textContent!;
    expect(total).toContain('Anoche se sumaron +$247,50');
    expect(total).toContain('Esta noche se suman');
    const filas = html.querySelectorAll('.bolsillo');
    expect(filas[0].textContent).toContain('Anoche se sumaron +$247,50');
    expect(filas[0].textContent).toContain('en total +$4.950');
    expect(filas[1].textContent).toContain(
      'El interés de hoy se suma esta noche',
    );
  });

  it('un bolsillo cambiado se guarda solo', async () => {
    jasmine.clock().install();
    try {
      const { fixture, http, html } = await crear();
      const tasa =
        html.querySelectorAll<HTMLInputElement>('input[id^=bTasa]')[0];
      tasa.value = '10';
      tasa.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      jasmine.clock().tick(900);
      const pedido = http.expectOne('/api/presupuesto/bolsillos/b1');
      expect(pedido.request.method).toBe('PATCH');
      expect(pedido.request.body).toEqual({
        nombre: 'Cuenta de ahorros',
        saldo: 1_000_000,
        tasaEA: 10,
      });
      // El servidor ya había sumado la liquidación de la noche.
      pedido.flush({
        bolsillo: {
          id: 'b1',
          ...pedido.request.body,
          saldo: 1_000_260.12,
          saldoFecha: hoy,
          rentado: 5_210.12,
          ultimoRendimiento: 260.12,
        },
      });
      await fixture.whenStable();
      fixture.detectChanges();
      await fixture.whenStable();
      expect(
        html.querySelectorAll<HTMLInputElement>('input[id^=bSaldo]')[0].value,
      ).toBe('1.000.260,12');
    } finally {
      jasmine.clock().uninstall();
    }
  });
});
