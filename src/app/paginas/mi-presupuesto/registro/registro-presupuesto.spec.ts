import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RegistroPresupuesto } from './registro-presupuesto';

describe('RegistroPresupuesto', () => {
  function crear() {
    TestBed.configureTestingModule({
      imports: [RegistroPresupuesto],
      providers: [provideRouter([])],
    });
    const fixture = TestBed.createComponent(RegistroPresupuesto);
    fixture.detectChanges();
    return fixture;
  }

  it('pide nombre, apellido, documento, correo y contraseña', () => {
    const fixture = crear();
    const html = fixture.nativeElement as HTMLElement;
    html.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    fixture.detectChanges();
    expect(html.querySelectorAll('.error').length).toBe(7);
    expect(html.querySelector('.listo')).toBeNull();
  });

  it('con todo bien, avisa que revise el correo', () => {
    const fixture = crear();
    const comp = fixture.componentInstance as unknown as {
      form: { setValue(v: unknown): void };
    };
    comp.form.setValue({
      nombre: 'Laura',
      apellido: 'Gómez',
      tipoDocumento: 'CC',
      documento: '1.020.304.050',
      correo: 'laura@correo.com',
      clave: 'clave-segura',
      repetir: 'clave-segura',
      autoriza: true,
    });
    const html = fixture.nativeElement as HTMLElement;
    html.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    fixture.detectChanges();
    expect(html.querySelector('.listo')?.textContent).toContain(
      'laura@correo.com',
    );
  });

  it('avisa si las contraseñas no son iguales', () => {
    const fixture = crear();
    const comp = fixture.componentInstance as unknown as {
      form: { patchValue(v: unknown): void };
    };
    comp.form.patchValue({ clave: 'clave-segura', repetir: 'otra-clave' });
    const html = fixture.nativeElement as HTMLElement;
    html.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    fixture.detectChanges();
    expect(html.textContent).toContain('Las contraseñas no son iguales');
  });
});
