import { TestBed } from '@angular/core/testing';
import { Dialogo } from './dialogo';
import { DialogoService } from './dialogo.service';

describe('Dialogo', () => {
  function crear() {
    TestBed.configureTestingModule({ imports: [Dialogo] });
    const fixture = TestBed.createComponent(Dialogo);
    fixture.detectChanges();
    return { fixture, servicio: TestBed.inject(DialogoService) };
  }

  it('muestra la pregunta y responde sí con el botón de confirmar', async () => {
    const { fixture, servicio } = crear();
    const respuesta = servicio.confirmar({
      titulo: '¿Borrar "Arriendo"?',
      mensaje: 'También se borra su recordatorio.',
      aceptar: 'Borrar',
      peligro: true,
    });
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('¿Borrar "Arriendo"?');
    expect(el.textContent).toContain('También se borra su recordatorio.');
    const botones = [...el.querySelectorAll('button')];
    botones.find((b) => b.textContent?.includes('Borrar'))!.click();
    expect(await respuesta).toBeTrue();
    expect(servicio.abierto()).toBeNull();
  });

  it('responde no al cancelar', async () => {
    const { fixture, servicio } = crear();
    const respuesta = servicio.confirmar({ titulo: '¿Seguro?' });
    fixture.detectChanges();
    const botones = [
      ...(fixture.nativeElement as HTMLElement).querySelectorAll('button'),
    ];
    botones.find((b) => b.textContent?.includes('Cancelar'))!.click();
    expect(await respuesta).toBeFalse();
  });

  it('si se abre otra pregunta, la anterior queda cancelada', async () => {
    const { servicio } = crear();
    const primera = servicio.confirmar({ titulo: 'Uno' });
    void servicio.confirmar({ titulo: 'Dos' });
    expect(await primera).toBeFalse();
    expect(servicio.abierto()?.titulo).toBe('Dos');
  });
});
