import { soloAdmin } from './core/guardas/solo-admin';
import { conCuentaPresupuesto } from './core/guardas/con-cuenta-presupuesto';
import { inject } from '@angular/core';
import { Router, Routes } from '@angular/router';
import { PAGINAS_TASAS } from './core/datos/paginas-tasas';
import {
  ASESORES,
  PROSPECTOS,
  REPORTES,
  SOLICITUDES,
  USUARIOS,
} from './paginas/admin/coleccion/colecciones';

export const routes: Routes = [
  {
    path: '',
    title: 'Compara tasas de crédito en Colombia · Credimetría',
    data: {
      descripcion:
        'Compara las tasas de crédito de bancos, cooperativas y financieras en Colombia: la que anuncian y la que de verdad cobran según la Superfinanciera. Asesoría gratis.',
    },
    loadComponent: () =>
      import('./paginas/inicio/inicio').then((m) => m.Inicio),
  },
  {
    path: 'ranking',
    title: 'Tasas de interés de crédito por banco en Colombia · Credimetría',
    data: {
      descripcion:
        'Tasas de interés de crédito en Colombia, banco por banco: libre inversión, libranza, vehículo, vivienda VIS y no VIS y leasing. Lo que anuncia cada banco y lo que de verdad cobra.',
    },
    loadComponent: () =>
      import('./paginas/ranking/ranking').then((m) => m.Ranking),
  },
  {
    path: 'simulador',
    title:
      'Simulador de crédito: calcula tu cuota y la tasa real · Credimetría',
    data: {
      descripcion:
        '¿Te ofrecieron un crédito? Mira la tasa real y los costos escondidos. O calcula tu cuota, la tabla de pagos y compara entidades con lo que de verdad cobran.',
    },
    loadComponent: () =>
      import('./paginas/simulador/simulador-pagina').then(
        (m) => m.SimuladorPagina,
      ),
  },
  // Una página por tipo de crédito, para Google (26 nov 2026).
  ...PAGINAS_TASAS.map((p) => ({
    path: `tasas/${p.slug}`,
    title: p.titulo,
    data: { descripcion: p.descripcion, producto: p.producto },
    loadComponent: () =>
      import('./paginas/tasas-producto/tasas-producto').then(
        (m) => m.TasasProducto,
      ),
  })),
  { path: 'tasas', redirectTo: 'ranking' },
  // Compara tu oferta quedó dentro del simulador (12 nov 2026).
  {
    path: 'compara-tu-oferta',
    redirectTo: () =>
      inject(Router).createUrlTree(['/simulador'], {
        queryParams: { modo: 'oferta' },
      }),
  },
  // Dirección anterior de la página (12 nov 2026).
  { path: 'si-tienes-reportes', redirectTo: 'creditos-para-reportados' },
  {
    path: 'creditos-para-reportados',
    title: 'Créditos para reportados en Colombia: quién presta · Credimetría',
    data: {
      descripcion:
        'Créditos para reportados en centrales de riesgo: entidades que prestan a personas reportadas, con su registro oficial verificado: vigiladas por la Superfinanciera y operadoras de libranza inscritas en el RUNEOL.',
    },
    loadComponent: () =>
      import('./paginas/reportados/reportados').then((m) => m.Reportados),
  },
  // Abierta a Google el 26 nov 2026 (en el sitemap; enlazada desde el inicio).
  {
    path: 'estados-financieros',
    title: '¿Cuánto ganan los bancos en Colombia? · Credimetría',
    data: {
      descripcion:
        'Cuánto ganan los bancos, financieras y cooperativas en Colombia: utilidades de cada entidad por año y en lo que va del año, según la Superintendencia Financiera.',
    },
    loadComponent: () =>
      import('./paginas/estados-financieros/estados-financieros').then(
        (m) => m.EstadosFinancieros,
      ),
  },
  {
    path: 'asesoria',
    title: 'Asesoría de crédito gratis en Colombia · Credimetría',
    data: {
      descripcion:
        'Pide asesoría gratis: un asesor de crédito aliado y verificado te ayuda a conseguir la mejor tasa. Sin cobros por adelantado.',
    },
    loadComponent: () =>
      import('./paginas/asesoria/asesoria').then((m) => m.Asesoria),
  },
  {
    path: 'aliados',
    title: 'Asesores de crédito verificados · Credimetría',
    data: {
      descripcion:
        'Conoce a los asesores de crédito aliados de Credimetría: verificados, con las entidades, productos y ciudades en que trabajan, y sus reglas.',
    },
    loadComponent: () =>
      import('./paginas/aliados/aliados').then((m) => m.Aliados),
  },
  {
    path: 'aliados/quiero-ser-aliado',
    title: 'Quiero ser aliado · Credimetría',
    data: {
      descripcion:
        '¿Eres asesor de crédito? Únete a Credimetría y recibe solicitudes de personas que ya compararon tasas. Verificamos tu vínculo con las entidades.',
    },
    loadComponent: () =>
      import('./paginas/quiero-ser-aliado/quiero-ser-aliado').then(
        (m) => m.QuieroSerAliado,
      ),
  },
  {
    path: 'aliados/reportar',
    title: 'Reportar un asesor · Credimetría',
    data: {
      descripcion:
        '¿Un asesor te pidió dinero por adelantado o no respetó las reglas? Repórtalo a Credimetría: revisamos cada reporte y retiramos de la lista a quien incumpla.',
    },
    loadComponent: () =>
      import('./paginas/reportar-asesor/reportar-asesor').then(
        (m) => m.ReportarAsesor,
      ),
  },
  {
    path: 'politica-de-datos',
    title: 'Política de tratamiento de datos · Credimetría',
    data: {
      descripcion:
        'Política de tratamiento de datos personales de Credimetría según la Ley 1581 de 2012: qué datos recogemos, para qué, con quién los compartimos y tus derechos.',
    },
    loadComponent: () =>
      import('./paginas/politica-datos/politica-datos').then(
        (m) => m.PoliticaDatos,
      ),
  },
  // Mi presupuesto (17 dic 2026): cuentas, movimientos y recordatorios de
  // pago. Solo la presentación se puede indexar.
  {
    path: 'mi-presupuesto',
    title: 'Mi presupuesto: organiza tu dinero y tus pagos · Credimetría',
    data: {
      descripcion:
        'Organiza tu presupuesto por mes y año, anota tus movimientos con su concepto, mira cuánto te renta tu dinero cada día y recibe recordatorios de pago por correo. Gratis.',
    },
    loadComponent: () =>
      import('./paginas/mi-presupuesto/entrar/entrar-presupuesto').then(
        (m) => m.EntrarPresupuesto,
      ),
  },
  {
    path: 'mi-presupuesto/registro',
    title: 'Crea tu cuenta · Mi presupuesto · Credimetría',
    data: { noIndexar: true },
    loadComponent: () =>
      import('./paginas/mi-presupuesto/registro/registro-presupuesto').then(
        (m) => m.RegistroPresupuesto,
      ),
  },
  {
    path: 'mi-presupuesto/confirmar',
    title: 'Confirmar cuenta · Mi presupuesto · Credimetría',
    data: { noIndexar: true },
    loadComponent: () =>
      import('./paginas/mi-presupuesto/confirmar/confirmar-presupuesto').then(
        (m) => m.ConfirmarPresupuesto,
      ),
  },
  {
    path: 'mi-presupuesto/olvide',
    title: 'Recuperar contraseña · Mi presupuesto · Credimetría',
    data: { noIndexar: true },
    loadComponent: () =>
      import('./paginas/mi-presupuesto/olvide/olvide-presupuesto').then(
        (m) => m.OlvidePresupuesto,
      ),
  },
  {
    path: 'mi-presupuesto/restablecer',
    title: 'Contraseña nueva · Mi presupuesto · Credimetría',
    data: { noIndexar: true },
    loadComponent: () =>
      import('./paginas/mi-presupuesto/restablecer/restablecer-presupuesto').then(
        (m) => m.RestablecerPresupuesto,
      ),
  },
  {
    path: 'mi-presupuesto/panel',
    title: 'Mi presupuesto · Credimetría',
    data: { noIndexar: true },
    canActivate: [conCuentaPresupuesto],
    loadComponent: () =>
      import('./paginas/mi-presupuesto/panel/panel-presupuesto').then(
        (m) => m.PanelPresupuesto,
      ),
  },
  {
    path: 'mi-presupuesto/cuentas',
    title: 'Cuentas · Mi presupuesto · Credimetría',
    data: { noIndexar: true },
    canActivate: [conCuentaPresupuesto],
    loadComponent: () =>
      import('./paginas/mi-presupuesto/cuentas/cuentas-presupuesto').then(
        (m) => m.CuentasPresupuesto,
      ),
  },
  {
    path: 'mi-presupuesto/resumen',
    title: 'Resumen · Mi presupuesto · Credimetría',
    data: { noIndexar: true },
    canActivate: [conCuentaPresupuesto],
    loadComponent: () =>
      import('./paginas/mi-presupuesto/resumen/resumen-presupuesto').then(
        (m) => m.ResumenPresupuesto,
      ),
  },
  {
    path: 'mi-presupuesto/mensual',
    title: 'Presupuesto mensual · Mi presupuesto · Credimetría',
    data: { noIndexar: true },
    canActivate: [conCuentaPresupuesto],
    loadComponent: () =>
      import('./paginas/mi-presupuesto/mensual/presupuesto-mensual').then(
        (m) => m.PresupuestoMensual,
      ),
  },
  {
    path: 'mi-presupuesto/recordatorios',
    title: 'Recordatorios de pago · Mi presupuesto · Credimetría',
    data: { noIndexar: true },
    canActivate: [conCuentaPresupuesto],
    loadComponent: () =>
      import('./paginas/mi-presupuesto/recordatorios/recordatorios-presupuesto').then(
        (m) => m.RecordatoriosPresupuesto,
      ),
  },
  {
    path: 'mi-presupuesto/cuenta',
    title: 'Mi cuenta · Mi presupuesto · Credimetría',
    data: { noIndexar: true },
    canActivate: [conCuentaPresupuesto],
    loadComponent: () =>
      import('./paginas/mi-presupuesto/cuenta/cuenta-presupuesto').then(
        (m) => m.CuentaPresupuesto,
      ),
  },
  {
    path: 'admin/entrar',
    title: 'Administración · Credimetría',
    data: { noIndexar: true },
    loadComponent: () =>
      import('./paginas/admin/entrar/entrar').then((m) => m.Entrar),
  },
  {
    path: 'admin/tasas',
    title: 'Configuración de tasas · Credimetría',
    data: { noIndexar: true },
    canActivate: [soloAdmin],
    loadComponent: () =>
      import('./paginas/admin/tasas/tasas-admin').then((m) => m.TasasAdmin),
  },
  {
    path: 'admin/prospectos',
    title: 'Prospectos · Administración · Credimetría',
    data: { noIndexar: true, coleccion: PROSPECTOS },
    canActivate: [soloAdmin],
    loadComponent: () =>
      import('./paginas/admin/coleccion/coleccion-admin').then(
        (m) => m.ColeccionAdmin,
      ),
  },
  {
    path: 'admin/asesores',
    title: 'Asesores aliados · Administración · Credimetría',
    data: { noIndexar: true, coleccion: ASESORES },
    canActivate: [soloAdmin],
    loadComponent: () =>
      import('./paginas/admin/coleccion/coleccion-admin').then(
        (m) => m.ColeccionAdmin,
      ),
  },
  {
    path: 'admin/solicitudes-aliados',
    title: 'Solicitudes de aliados · Administración · Credimetría',
    data: { noIndexar: true, coleccion: SOLICITUDES },
    canActivate: [soloAdmin],
    loadComponent: () =>
      import('./paginas/admin/coleccion/coleccion-admin').then(
        (m) => m.ColeccionAdmin,
      ),
  },
  {
    path: 'admin/reportes',
    title: 'Reportes de asesores · Administración · Credimetría',
    data: { noIndexar: true, coleccion: REPORTES },
    canActivate: [soloAdmin],
    loadComponent: () =>
      import('./paginas/admin/coleccion/coleccion-admin').then(
        (m) => m.ColeccionAdmin,
      ),
  },
  {
    path: 'admin/usuarios',
    title: 'Usuarios · Administración · Credimetría',
    data: { noIndexar: true, coleccion: USUARIOS },
    canActivate: [soloAdmin],
    loadComponent: () =>
      import('./paginas/admin/coleccion/coleccion-admin').then(
        (m) => m.ColeccionAdmin,
      ),
  },
  { path: 'admin/pdf', redirectTo: 'admin/tasas' },
  { path: 'admin', redirectTo: 'admin/tasas' },
  {
    // Cualquier otra dirección: "Página no encontrada" con estado 404.
    path: '**',
    title: 'Página no encontrada · Credimetría',
    data: { noIndexar: true },
    loadComponent: () =>
      import('./paginas/no-encontrada/no-encontrada').then(
        (m) => m.NoEncontrada,
      ),
  },
];
