import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { PresupuestoService } from '../servicios/presupuesto.service';

/**
 * Deja pasar a las páginas de Mi presupuesto solo con sesión; si no hay,
 * lleva a /mi-presupuesto (entrar). Si el servidor no responde, también
 * deja pasar y la página muestra el error.
 */
export const conCuentaPresupuesto: CanActivateFn = async () => {
  const presupuesto = inject(PresupuestoService);
  const router = inject(Router);
  if (presupuesto.cuenta()) return true;
  try {
    return (await presupuesto.yo())
      ? true
      : router.createUrlTree(['/mi-presupuesto']);
  } catch {
    return true;
  }
};
