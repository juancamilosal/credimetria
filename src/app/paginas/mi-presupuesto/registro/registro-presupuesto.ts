import { Component, inject, signal } from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TIPOS_DOCUMENTO } from '../../../core/utilidades/presupuesto';

const documento = (c: AbstractControl<string>): ValidationErrors | null =>
  /^[A-Za-z0-9]{5,15}$/.test(c.value.replace(/[\s.-]/g, ''))
    ? null
    : { documento: true };
const correo = (c: AbstractControl<string>): ValidationErrors | null =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.value.trim()) ? null : { correo: true };
const iguales = (g: AbstractControl): ValidationErrors | null =>
  g.get('clave')?.value === g.get('repetir')?.value ? null : { iguales: true };

type Campo =
  | 'nombre'
  | 'apellido'
  | 'tipoDocumento'
  | 'documento'
  | 'correo'
  | 'clave'
  | 'repetir'
  | 'autoriza';

/**
 * Registro de Mi presupuesto: nombre, apellido, tipo y número de documento,
 * correo y contraseña. Al registrarse llega un correo para confirmar la
 * cuenta.
 *
 * VISTA PREVIA (17 dic 2026): no guarda nada ni manda el correo; solo
 * muestra lo que vería la persona.
 */
@Component({
  selector: 'app-registro-presupuesto',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './registro-presupuesto.html',
  styleUrl: './registro-presupuesto.css',
})
export class RegistroPresupuesto {
  protected readonly tipos = TIPOS_DOCUMENTO;
  protected readonly form = inject(FormBuilder).nonNullable.group(
    {
      nombre: ['', [Validators.required, Validators.maxLength(60)]],
      apellido: ['', [Validators.required, Validators.maxLength(60)]],
      tipoDocumento: ['CC', Validators.required],
      documento: ['', documento],
      correo: ['', correo],
      clave: ['', [Validators.required, Validators.minLength(8)]],
      repetir: ['', Validators.required],
      autoriza: [false, Validators.requiredTrue],
    },
    { validators: iguales },
  );
  protected readonly intento = signal(false);
  protected readonly enviado = signal<string | null>(null);

  protected invalido(campo: Campo): boolean {
    const c = this.form.controls[campo];
    const mal =
      c.invalid || (campo === 'repetir' && !!this.form.errors?.['iguales']);
    return mal && (c.touched || this.intento());
  }

  protected registrar(): void {
    this.intento.set(true);
    if (this.form.invalid) return;
    this.enviado.set(this.form.controls.correo.value.trim());
  }
}
