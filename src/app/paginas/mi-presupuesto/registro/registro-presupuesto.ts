import { Component, inject, signal, viewChild } from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Verificacion } from '../../../compartido/verificacion/verificacion';
import {
  PresupuestoService,
  TEXTO_AUTORIZACION_PRESUPUESTO,
  codigoError,
} from '../../../core/servicios/presupuesto.service';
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

const MENSAJES: Record<string, string> = {
  existe: 'Ya hay una cuenta con ese correo o ese documento.',
  verificacion: 'No pudimos verificar que no eres un robot. Intenta de nuevo.',
  limite: 'Demasiados intentos. Espera unos minutos y vuelve a intentar.',
  red: 'No hay conexión. Revisa tu internet.',
  servidor: 'Mi presupuesto no está disponible en este momento.',
};

/**
 * Registro de Mi presupuesto: nombre, apellido, tipo y número de documento,
 * correo y contraseña, con Turnstile. El servidor manda el correo con el
 * enlace para confirmar la cuenta.
 */
@Component({
  selector: 'app-registro-presupuesto',
  imports: [ReactiveFormsModule, RouterLink, Verificacion],
  templateUrl: './registro-presupuesto.html',
  styleUrl: './registro-presupuesto.css',
})
export class RegistroPresupuesto {
  private readonly presupuesto = inject(PresupuestoService);
  private readonly verificacion = viewChild(Verificacion);
  protected readonly tipos = TIPOS_DOCUMENTO;
  protected readonly textoAutorizacion = TEXTO_AUTORIZACION_PRESUPUESTO;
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
  protected readonly enviando = signal(false);
  protected readonly enviado = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly existe = signal(false);
  protected readonly token = signal<string | null>(null);
  protected readonly falloWidget = signal(false);

  protected invalido(campo: Campo): boolean {
    const c = this.form.controls[campo];
    const mal =
      c.invalid || (campo === 'repetir' && !!this.form.errors?.['iguales']);
    return mal && (c.touched || this.intento());
  }

  protected async registrar(): Promise<void> {
    this.intento.set(true);
    this.error.set(null);
    this.existe.set(false);
    const token = this.token();
    if (this.form.invalid || !token || this.enviando()) return;
    this.enviando.set(true);
    const v = this.form.getRawValue();
    try {
      await this.presupuesto.registrar({
        nombre: v.nombre,
        apellido: v.apellido,
        tipoDocumento: v.tipoDocumento,
        documento: v.documento,
        correo: v.correo,
        clave: v.clave,
        turnstileToken: token,
      });
      this.enviado.set(v.correo.trim());
    } catch (e) {
      const codigo = codigoError(e);
      this.existe.set(codigo === 'existe');
      this.error.set(
        MENSAJES[codigo] ?? 'No pudimos crear la cuenta. Revisa los datos.',
      );
      this.verificacion()?.reiniciar();
    } finally {
      this.enviando.set(false);
    }
  }
}
