import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import {
  Injectable,
  PLATFORM_ID,
  afterNextRender,
  inject,
  signal,
} from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';

/** El evento de Chrome/Edge para instalar (no está en los tipos de TS). */
interface EventoInstalar extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const MANIFIESTO_SITIO = 'site.webmanifest';
const MANIFIESTO_APP = 'presupuesto.webmanifest';
export const ALCANCE_APP = '/mi-presupuesto';

/**
 * Mi presupuesto como app instalable: en /mi-presupuesto/** la página usa
 * su propio manifiesto (abre en el login de Mi presupuesto) y registra el
 * service worker. Guarda el aviso de instalación del navegador para el
 * botón "Instalar" y sabe si la página ya corre como app.
 */
@Injectable({ providedIn: 'root' })
export class InstalarAppService {
  private readonly documento = inject(DOCUMENT);
  private readonly navegador = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly router = inject(Router);
  private evento: EventoInstalar | null = null;
  private registrado = false;
  private url = '';

  /** El navegador deja instalar con un botón (Chrome, Edge, Samsung…). */
  readonly disponible = signal(false);
  /** Se acaba de instalar. */
  readonly instalada = signal(false);
  /** La página está abierta como app instalada. */
  readonly enApp = signal(false);
  /** iPhone o iPad: se instala desde Compartir › Agregar a inicio. */
  readonly ios = signal(false);

  /** Se llama desde el constructor de App (necesita el contexto de inyección). */
  iniciar(): void {
    this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe((e) => this.alNavegar(e.urlAfterRedirects));

    if (!this.navegador) return;
    const w = window as Window & { navigator: { standalone?: boolean } };
    // Después del primer dibujo, para que coincida con lo que armó el servidor.
    afterNextRender(() => {
      this.enApp.set(
        w.matchMedia?.('(display-mode: standalone)').matches ||
          w.navigator.standalone === true,
      );
      this.ios.set(/iphone|ipad|ipod/i.test(navigator.userAgent));
      if (this.url) this.alNavegar(this.url);
    });
    w.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      this.evento = e as EventoInstalar;
      this.disponible.set(true);
    });
    w.addEventListener('appinstalled', () => {
      this.evento = null;
      this.disponible.set(false);
      this.instalada.set(true);
    });
  }

  /** Abre la ventana del navegador para instalar. true si aceptó. */
  async instalar(): Promise<boolean> {
    const e = this.evento;
    if (!e) return false;
    await e.prompt();
    const { outcome } = await e.userChoice;
    this.evento = null;
    this.disponible.set(false);
    if (outcome === 'accepted') this.instalada.set(true);
    return outcome === 'accepted';
  }

  private alNavegar(url: string): void {
    this.url = url;
    const enPresupuesto =
      url === ALCANCE_APP ||
      url.startsWith(`${ALCANCE_APP}/`) ||
      url.startsWith(`${ALCANCE_APP}?`);
    const link = this.documento.querySelector<HTMLLinkElement>(
      'link[rel="manifest"]',
    );
    const href = enPresupuesto ? MANIFIESTO_APP : MANIFIESTO_SITIO;
    if (link && link.getAttribute('href') !== href)
      link.setAttribute('href', href);
    this.documento.documentElement.classList.toggle(
      'modo-app',
      enPresupuesto && this.enApp(),
    );
    if (enPresupuesto && this.navegador && !this.registrado) {
      this.registrado = true;
      navigator.serviceWorker
        ?.register('/sw-presupuesto.js', { scope: ALCANCE_APP })
        .catch(() => {
          // Sin service worker la página funciona igual.
        });
    }
  }
}
