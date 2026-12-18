import { DOCUMENT } from '@angular/common';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { InstalarAppService } from './instalar-app.service';

@Component({ template: '' })
class Vacia {}

describe('InstalarAppService', () => {
  function crear() {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: '', component: Vacia },
          { path: 'mi-presupuesto', component: Vacia },
          { path: 'mi-presupuesto/panel', component: Vacia },
        ]),
      ],
    });
    const documento = TestBed.inject(DOCUMENT);
    const link = documento.createElement('link');
    link.rel = 'manifest';
    link.href = 'site.webmanifest';
    documento.head.appendChild(link);
    const servicio = TestBed.runInInjectionContext(() => {
      const s = TestBed.inject(InstalarAppService);
      s.iniciar();
      return s;
    });
    return { servicio, link, router: TestBed.inject(Router) };
  }

  afterEach(() =>
    document.querySelectorAll('link[rel=manifest]').forEach((l) => l.remove()),
  );

  it('en Mi presupuesto usa el manifiesto de la app y fuera el del sitio', async () => {
    const { link, router } = crear();
    spyOn(navigator.serviceWorker, 'register').and.resolveTo(
      {} as ServiceWorkerRegistration,
    );
    await router.navigateByUrl('/mi-presupuesto');
    expect(link.getAttribute('href')).toBe('presupuesto.webmanifest');
    expect(navigator.serviceWorker.register).toHaveBeenCalledWith(
      '/sw-presupuesto.js',
      { scope: '/mi-presupuesto' },
    );
    await router.navigateByUrl('/mi-presupuesto/panel');
    expect(link.getAttribute('href')).toBe('presupuesto.webmanifest');
    await router.navigateByUrl('/');
    expect(link.getAttribute('href')).toBe('site.webmanifest');
  });

  it('guarda el aviso del navegador y lo abre al instalar', async () => {
    const { servicio } = crear();
    const evento = Object.assign(
      new Event('beforeinstallprompt', { cancelable: true }),
      {
        prompt: jasmine.createSpy('prompt').and.resolveTo(),
        userChoice: Promise.resolve({ outcome: 'accepted' as const }),
      },
    );
    window.dispatchEvent(evento);
    expect(servicio.disponible()).toBeTrue();
    expect(evento.defaultPrevented).toBeTrue();
    expect(await servicio.instalar()).toBeTrue();
    expect(evento.prompt).toHaveBeenCalled();
    expect(servicio.disponible()).toBeFalse();
    expect(servicio.instalada()).toBeTrue();
  });
});
