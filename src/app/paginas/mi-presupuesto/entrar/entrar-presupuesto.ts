import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

/**
 * Mi presupuesto: qué es y entrar con correo y contraseña.
 *
 * VISTA PREVIA (17 dic 2026): todavía no hay cuentas. Cualquier correo y
 * contraseña lleva al presupuesto de ejemplo.
 */
@Component({
  selector: 'app-entrar-presupuesto',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './entrar-presupuesto.html',
  styleUrl: './entrar-presupuesto.css',
})
export class EntrarPresupuesto {
  private readonly router = inject(Router);
  protected readonly form = inject(FormBuilder).nonNullable.group({
    correo: ['', [Validators.required, Validators.email]],
    clave: ['', Validators.required],
  });
  protected readonly intento = signal(false);

  protected invalido(campo: 'correo' | 'clave'): boolean {
    const c = this.form.controls[campo];
    return c.invalid && (c.touched || this.intento());
  }

  protected entrar(): void {
    this.intento.set(true);
    if (this.form.invalid) return;
    void this.router.navigate(['/mi-presupuesto/panel']);
  }
}
