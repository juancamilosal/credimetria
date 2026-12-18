import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { InstalarAppService } from '../../../core/servicios/instalar-app.service';
import {
  PresupuestoService,
  codigoError,
} from '../../../core/servicios/presupuesto.service';

const MENSAJES: Record<string, string> = {
  datos: 'El correo o la contraseña no coinciden.',
  limite: 'Demasiados intentos. Espera unos minutos y vuelve a intentar.',
  red: 'No hay conexión. Revisa tu internet.',
  servidor: 'Mi presupuesto no está disponible en este momento.',
};

/** Mi presupuesto: qué es y entrar con correo y contraseña. */
@Component({
  selector: 'app-entrar-presupuesto',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './entrar-presupuesto.html',
  styleUrl: './entrar-presupuesto.css',
})
export class EntrarPresupuesto implements OnInit {
  private readonly router = inject(Router);
  private readonly presupuesto = inject(PresupuestoService);
  protected readonly app = inject(InstalarAppService);
  /** Mostrar los pasos para instalar a mano. */
  protected readonly verPasos = signal(false);
  protected readonly form = inject(FormBuilder).nonNullable.group({
    correo: ['', [Validators.required, Validators.email]],
    clave: ['', Validators.required],
  });
  protected readonly intento = signal(false);
  protected readonly enviando = signal(false);
  protected readonly error = signal<string | null>(null);
  /** La cuenta existe pero no ha confirmado el correo. */
  protected readonly pendiente = signal(false);
  protected readonly reenviado = signal(false);

  async ngOnInit(): Promise<void> {
    // Si ya hay sesión, directo al presupuesto.
    if (typeof window === 'undefined') return;
    const cuenta = await this.presupuesto.yo().catch(() => null);
    if (cuenta) void this.router.navigate(['/mi-presupuesto/panel']);
  }

  protected async instalar(): Promise<void> {
    if (!(await this.app.instalar())) this.verPasos.set(false);
  }

  protected invalido(campo: 'correo' | 'clave'): boolean {
    const c = this.form.controls[campo];
    return c.invalid && (c.touched || this.intento());
  }

  protected async entrar(): Promise<void> {
    this.intento.set(true);
    this.error.set(null);
    this.pendiente.set(false);
    if (this.form.invalid || this.enviando()) return;
    this.enviando.set(true);
    const { correo, clave } = this.form.getRawValue();
    try {
      await this.presupuesto.entrar(correo, clave);
      void this.router.navigate(['/mi-presupuesto/panel']);
    } catch (e) {
      const codigo = codigoError(e);
      if (codigo === 'pendiente') this.pendiente.set(true);
      else
        this.error.set(
          MENSAJES[codigo] ?? 'No pudimos entrar. Intenta de nuevo.',
        );
    } finally {
      this.enviando.set(false);
    }
  }

  protected async reenviar(): Promise<void> {
    await this.presupuesto
      .reenviar(this.form.controls.correo.value)
      .catch(() => null);
    this.reenviado.set(true);
  }
}
