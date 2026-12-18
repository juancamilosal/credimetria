import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { hoyColombia } from '../../../core/utilidades/presupuesto';
import { ResumenPresupuesto } from './resumen-presupuesto';

describe('ResumenPresupuesto', () => {
  const mes = hoyColombia().slice(0, 7);

  async function crear(partidas: unknown[]) {
    TestBed.configureTestingModule({
      imports: [ResumenPresupuesto],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(ResumenPresupuesto);
    fixture.detectChanges();
    http.expectOne('/api/presupuesto/movimientos').flush({
      movimientos: [
        {
          id: '1',
          fecha: `${mes}-01`,
          tipo: 'ingreso',
          concepto: 'Salario',
          monto: 4_000_000,
        },
        {
          id: '2',
          fecha: `${mes}-01`,
          tipo: 'retiro',
          concepto: 'Arriendo',
          monto: 1_500_000,
        },
        {
          id: '3',
          fecha: `${mes}-01`,
          tipo: 'retiro',
          concepto: 'Mercado',
          monto: 500_000,
        },
      ],
    });
    http.expectOne('/api/presupuesto/partidas').flush({ partidas });
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('muestra las cifras del mes, la gráfica y en qué se va la plata', async () => {
    const { el } = await crear([]);
    const kpis = el.querySelector('.kpis')!.textContent!;
    expect(kpis).toContain('$4.000.000');
    expect(kpis).toContain('$2.000.000');
    expect(kpis).toContain('50 %');
    expect(el.querySelectorAll('.grupo').length).toBe(6);
    const conceptos = el.querySelector('.conceptos')!.textContent!;
    expect(conceptos).toContain('Arriendo');
    expect(conceptos).toContain('75 %');
    expect(el.textContent).toContain('Armar mi presupuesto');
  });

  it('pasa a tabla y compara con el presupuesto mensual', async () => {
    const { fixture, el } = await crear([
      {
        id: 'p',
        tipo: 'egreso',
        categoria: 'otro',
        concepto: 'Todo',
        monto: 1_600_000,
        dia: null,
        recordar: false,
        diasAntes: 3,
        excluida: false,
        recordatorio: null,
      },
    ]);
    el.querySelector<HTMLButtonElement>('.ver-tabla')!.click();
    fixture.detectChanges();
    expect(el.querySelectorAll('.tabla tbody tr').length).toBe(6);
    expect(el.querySelector('.frente')!.textContent).toContain(
      '$400.000 más de lo presupuestado',
    );
  });
});
