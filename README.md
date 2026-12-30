# Credimetría

**Compara con datos, no con promesas.** Página web que compara la tasa que anuncian y la
tasa que de verdad cobran bancos, cooperativas y financieras en Colombia, y
conecta a la persona con un asesor de crédito aliado.

Hecha con Angular 20 (componentes independientes, señales, formularios
reactivos y SSR: cada visita se arma en el servidor con las tasas de
Directus del momento).

## Ramas

- `develop`: aquí se trabaja (los PR van a `develop`).
- `main`: solo producción. Coolify despliega `credimetria-web` y
  `credimetria-robots` desde `main` (desde el 12 nov 2026; antes desde
  `develop`). Para publicar, se lleva `develop` a `main`.

## Pantallas

Siguen el documento "Credimetría · Pantallas a desarrollar en Angular" y el
diseño "Credimetría · Marca y página web", con una paleta más sobria que la
morada y oro del diseño (ver abajo).

| Ruta                                                                                    | Pantalla                   | Qué hace                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| --------------------------------------------------------------------------------------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/`                                                                                     | Inicio                     | "Compara con datos, no con promesas": qué hacemos, las 3 tasas más bajas de cada producto (rotan cada 7 s, con flechas), cómo funciona, entidades y asesoría                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `/ranking`                                                                              | Ranking de tasas           | Tabla que se ordena y se filtra por tipo desde los títulos (como en Excel), con producto, monto y plazo arriba para calcular la cuota de todas                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `/compara-tu-oferta`                                                                    | Compara tu oferta          | Chat guiado (sin IA): la persona escribe lo que le ofrecieron y ve la tasa real, los costos dentro de la cuota y el ahorro; lleva a la asesoría                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `/simulador`                                                                            | Simulador                  | Cuota, total, ahorro y tabla de amortización, comparador de dos entidades y las 3 que menos cobran del producto elegido                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `/creditos-para-reportados`                                                             | Créditos para reportados   | Entidades que prestan a personas reportadas, sin tasas: vigiladas por la Superfinanciera y operadoras de libranza inscritas en el RUNEOL, con su ficha del registro, filtros y asesoría                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `/estados-financieros`                                                                  | Estados financieros        | Fuera del menú, pero enlazada desde el inicio y abierta a Google (en el sitemap desde el 26 nov 2026). Las cifras llegan con la página armada en el servidor (`cargar(true)` con `CARGADOR_FINANCIEROS`; si el CUIF tarda más de 8 s, las pide el navegador): Google no puede pedir `/api/` y sin ellas marcaba la página como "Soft 404". Cuánto gana cada entidad: utilidad de lo que va del año frente al año pasado, rentabilidad, cartera, gráfica de 6 años y análisis automático (todo del CUIF), más el análisis escrito y el PDF de Directus si están publicados. `?entidad=<código>` abre una                                                                                                                                                             |
| `/asesoria`                                                                             | Asesoría                   | Formulario corto de prospecto: crédito, monto opcional, ciudad, nombres, apellidos, celular, correo y autorización; lo guarda en Directus y manda los correos                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `/aliados`                                                                              | Asesores aliados           | Los asesores publicados en Directus (`asesores`), compromisos y "Reportar un asesor"                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `/aliados/reportar`                                                                     | Reportar asesor            | Formulario de reporte contra un asesor (Directus `reportes_asesores`, con Turnstile y correos)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `/aliados/quiero-ser-aliado`                                                            | Quiero ser aliado          | Formulario para asesores que quieren ser aliados (Directus `solicitudes_aliados`, con Turnstile y correos)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `/politica-de-datos`                                                                    | Política                   | Política de tratamiento de datos (Ley 1581 de 2012, Decreto 1074 de 2015 cap. 25, Ley 2300 de 2023), 13 secciones con índice, versión `2026-12-18.1` (vigente desde el 18 dic 2026, agrega Mi presupuesto, sus bolsillos y el presupuesto mensual; informa las cookies de Google Analytics, que se cargan sin preguntar). Responsable: Juan Camilo Salazar Rojas, Cali; correo `gerencia@credimetria.com` (datos en `RESPONSABLE`, `politica-datos.ts`). Conserva los datos hasta 2 años desde la última solicitud. El índice usa `routerLink` con `fragment` (con `<base href="/">` un `href="#…"` llevaba a la portada)                                                                                                                                           |
| `/mi-presupuesto` y subpáginas                                                          | Mi presupuesto             | Cuentas de verdad (17 dic 2026), ver la sección "Mi presupuesto" abajo: entrar, registro con correo de confirmación, olvidé y restablecer la contraseña, movimientos por mes y año, bolsillos, Resumen con gráficas, presupuesto mensual, recordatorios de pago por correo y Mi cuenta (tasa, borrar cuenta). Se dibuja solo en el navegador (`RenderMode.Client`). No está en la barra del menú: se llega por "Ingresar" (ícono de persona junto al modo oscuro; en celular solo el ícono), que con la sesión abierta en ese navegador dice "Hola, <nombre>" y lleva al panel (el nombre se guarda en `localStorage`, `cm_presupuesto_nombre`; no da acceso, la sesión es la cookie), por el recuadro "Organiza tu presupuesto" del inicio y por el enlace del pie |
| `/admin/tasas`                                                                          | Configuración              | Solo administradores de Directus: por banco, la tasa publicada y la que espera aprobación, cada una con su PDF; comparar los PDF, editar, aprobar y cargar PDF o pantallazos nuevos                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `/admin/prospectos`, `/admin/asesores`, `/admin/solicitudes-aliados`, `/admin/reportes` | Administración             | Solo administradores de Directus: crear, ver, editar y borrar prospectos, asesores (con su foto), solicitudes de aliados y reportes, todo desde la página                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `/admin/usuarios`                                                                       | Usuarios de Mi presupuesto | Solo administradores: lista de cuentas de Mi presupuesto (nombre, documento, correo, estado, fechas); se puede cambiar el estado o borrar, nunca se leen contraseñas ni tokens (`leer` en la configuración de la colección)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |

- **Créditos para reportados** (`paginas/reportados/`, datos en
  `core/datos/entidades-reportados.ts`): dos grupos, las vigiladas por la
  Superfinanciera (Koa y, desde el 13 nov 2026, GNB Sudameris: código 12,
  NIT 860050750, especialidades por confirmar con el banco) y las operadoras
  de libranza inscritas en el RUNEOL
  (Vantage, Kala y BIV, esta última "por confirmar" porque el
  registro está a nombre de Patrimonio Autónomo Marsof BIV). Mission está **oculta** (campo `oculta`) desde el 12 nov 2026: publica 34,00 % E.A., por encima de la usura; se vuelve a mostrar quitando ese campo cuando se aclare. **No muestra
  tasas** (decisión del 12 nov 2026): cada tarjeta dice "Presta a personas
  reportadas", su especialidad, la ficha del registro (NIT, número de
  reconocimiento, renovación, sanciones y fecha de consulta) y lleva a
  `/asesoria?origen=reportados&entidad=…`. Filtros por tipo y especialidad,
  alerta contra cobros por adelantado y una parte educativa. Los logos van
  en `public/logos-entidades/` con el campo `logo`; sin logo salen las
  iniciales. Los registros del RUNEOL se renuevan entre enero y marzo:
  volver a consultarlos cada abril.
- **Ranking como en Excel** (`paginas/ranking/` y
  `compartido/tabla-ranking/`): cada título ordena la tabla al tocarlo (↑/↓,
  `aria-sort`) y el embudo del título "Tipo" filtra por tipo de entidad.
  Arriba se elige el producto y se escriben el monto y el plazo, y la cuota
  estimada y el **pago total** (cuota redondeada × meses, con los intereses
  debajo; sin seguros ni cargos) de todas se recalculan al instante. El # siempre es el puesto por
  tasa real. En celular, donde no se ven los títulos, hay listas de "Ordenar
  por" y "Tipo de entidad". Todo queda en la dirección
  (`?producto=…&tipo=…&monto=…&plazo=…&orden=diferencia-desc`, con
  `Location.replaceState`, sin navegar, para que la pantalla no suba) y "Quiero
  esta" lleva el monto a la asesoría. Cada banco es una tarjeta (`border-spacing`
  de 10 px, azul al pasar el mouse). La mejor tasa va en verde suave con la
  pestaña "★ Mejor tasa ★" en la esquina (clase global `.destacado`, la
  misma que lleva la tarjeta #1 del inicio, que además dice cuánto menos se
  paga que con el #2). Las
  cifras de cada fila van en la misma línea (`vertical-align: baseline`) y los logos miden 40 px de alto.
  Si las tasas no vinieron con la página, la tabla y las tarjetas muestran
  un esqueleto (`TasasService.cargando`) mientras llegan de `/api/tasas`;
  en el servidor la página se arma ya con las tasas.
  Los **logos** (ranking, inicio y admin) muestran un esqueleto gris
  mientras cargan (directiva `appEsqueleto` en
  `compartido/esqueleto-imagen/`, estilo `.img-cargando` en `styles.css`):
  solo en el navegador, y se quita al cargar o fallar la imagen.
- **Compara tu oferta** (`paginas/compara-oferta/`): preguntas fijas con
  botones (producto, monto, plazo, qué le dijeron: tasa E.A., tasa mensual o
  solo la cuota). Convierte la tasa mensual a E.A., saca la tasa real de la
  cuota (`tasaDeCuota`, búsqueda binaria), muestra los costos dentro de la
  cuota, el ahorro frente a la mejor entidad y si supera la usura (de
  consumo; no aplica a vivienda). Al abrir muestra solo el saludo ("Hola.
  Cuéntame qué te ofrecieron…") y la primera pregunta ("¿Qué crédito te
  ofrecieron?"); la persona va respondiendo (10 nov 2026: ya no abre con
  un ejemplo resuelto). Nada se guarda ni se envía: si la persona quiere
  asesoría, va a `/asesoria` con `origen=oferta`, así la autorización de
  datos sigue en un solo formulario. El cálculo está en `oferta.ts`.
- **Comparar dos entidades** (`paginas/simulador/comparador/`): en
  `/simulador`, Entidad A y Entidad B del producto elegido con el monto y el
  plazo del simulador; muestra la cuota de cada una y cuánto se ahorra con la
  más barata (Banco de Bogotá contra AV Villas, $20.000.000 a 48 meses →
  $2.090.784). Usa la tasa que cada una cobra en promedio.
- **Asesoría corta** (`paginas/asesoria/`): una sola pantalla con lo mínimo
  para que el asesor contacte a la persona: qué crédito le interesa (cuatro
  tarjetas con ícono: Libranza, Libre inversión, Vehículo y Vivienda; en
  vivienda no se pregunta más: el prospecto dice "vivienda" y el asesor
  precisa hipotecario o leasing, VIS o No VIS; si llegó del ranking o el
  simulador con un producto de vivienda exacto, se guarda ese), monto (opcional, un solo campo con "$"
  y puntos de miles), ciudad (un solo campo con sugerencias de las
  principales ciudades, `datalist`), el bloque "Tus datos de
  contacto" (nombres y apellidos en mayúsculas, que así se ven y se
  guardan también en el servidor; celular de solo números, máximo 10;
  correo y canal) y la autorización. El saludo del correo usa el primer
  nombre normal ("Hola, Ana"). Ingresos, reportes y demás los pregunta el asesor. La
  urgencia solo se guarda si llega en el enlace (inicio o Compara tu oferta).
  El correo es obligatorio: allí llega la confirmación. El formulario se va
  mostrando por partes (10 nov 2026): arranca con "¿Qué crédito te
  interesa?"; al elegir la tarjeta aparecen monto y ciudad; con la ciudad,
  los datos de contacto; con nombres, apellidos, celular y correo, la
  autorización (`paso` en `asesoria.ts`; lo que ya apareció no se esconde).
  El botón **"Quiero que me asesoren"** se ve siempre, pero se habilita
  solo con todo lleno y la autorización marcada (`completo`; 11 nov 2026);
  mientras tanto debajo dice "Llena tus datos y marca la autorización para
  continuar". Cada campo muestra su error al salir de él. El texto de la autorización dice
  "credimetria.com/aliados" (versión de la política `2026-11-12`, la
  definitiva; antes `2026-11-borrador`, y las solicitudes más viejas
  guardan "credimetria.co/aliados" y `2026-10-borrador`). Al enviar, el botón dice "Enviando…"; si el servidor falla, se queda en el formulario con el
  aviso "No pudimos enviar tu solicitud".
- **Solicitudes de asesoría** (`servidor/prospectos.mjs`, `POST
/api/prospectos`): el servidor revisa los datos (nunca confía en el
  navegador), les agrega la IP (`cf-connecting-ip`) y la fecha de recibido,
  los guarda en la colección `prospectos` de Directus (estado `nuevo`;
  luego `contactado` o `descartado`, y notas internas) y responde 201.
  Después manda dos correos: a la persona, con la marca, "un asesor de
  crédito aliado se contactará contigo", lo que pidió, las 5 reglas de
  `/aliados` y el aviso de estafa (logo `public/correo/credimetria.png` adjunto dentro del correo con `cid:`, así Gmail y Outlook lo muestran aunque no descarguen imágenes externas de un remitente nuevo; si el servidor no encuentra el archivo, lo enlaza desde la página);
  y al administrador (`AVISO_PARA`), con todos los datos y respuesta directa
  a la persona. Máximo 5 solicitudes por IP cada 10 minutos (cuentan
  también las que no pasan Turnstile). Si Directus falla
  responde 503 y no manda correos. **Logs de los correos:** al
  arrancar, "Correos: SMTP host:puerto…" (usuario a medias, "clave puesta" o
  "FALTA", y a quién va el aviso); por cada solicitud, "Prospecto guardado"
  y luego "CORREO enviado" (aceptados, rechazados, id y respuesta del
  servidor SMTP), "CORREO falló" (código, comando y respuesta SMTP, nunca
  la clave) o "CORREO no enviado" si falta el destinatario (`AVISO_PARA`).
  Si Turnstile rechaza, el log dice por qué ("Turnstile rechazó una
  solicitud: invalid-input-secret" = la clave secreta no es la del widget).
  Los correos salen a medias (`an***@gmail.com`). Límites de 15 s para
  conectar y 30 s por respuesta, así una conexión colgada también queda en
  el log. Pruebas: `npm run test:servidor`. Usa nodemailer 10 (la 6 tenía fallas al leer direcciones de correo).
- **Anti-bots con Cloudflare Turnstile** (`core/servicios/turnstile.service.ts`):
  el script (`api.js?render=explicit`) se carga una sola vez y solo en el
  navegador; el widget va justo encima de "Quiero que me asesoren" (tema
  automático, en español) y se quita al salir de la página. El botón se
  habilita solo con el formulario válido y el token; el token va en el
  POST como `turnstileToken` y después de cada envío se pide otro
  (`turnstile.reset`). Si el widget falla o el servidor rechaza la
  verificación, dice "No pudimos comprobar que no eres un robot". La clave
  pública está en `src/environments/environment*.ts` (`turnstileSiteKey`).
  El servidor, antes de revisar o guardar nada, la verifica en `siteverify`
  con `TURNSTILE_SECRET_KEY`, el token y la IP; sin token, sin la variable,
  con `success` distinto de `true`, con un dominio que no sea
  credimetria.com, www.credimetria.com o localhost, o si Cloudflare no
  responde en 5 s, responde 400 (`error: "verificacion"`) y no guarda. El
  token no se guarda. En local sirven las claves de prueba de Cloudflare
  (pública `1x00000000000000000000AA`, secreta
  `1x0000000000000000000000000000000AA`, que responde con el dominio
  example.com y solo con ella se acepta). La página y `/api/prospectos`
  están en el mismo dominio, así que no hace falta CORS.
- **La cuota es solo capital e intereses:** el ranking (título "Cuota
  estimada" con "sin seguros ni gastos", la nota de arriba de la tabla y la
  tarjeta de celular), el simulador ("Solo capital e intereses: sin seguros
  ni otros gastos.") y el comparador lo dicen; los seguros de vida (y en
  vivienda de incendio y terremoto), comisiones y demás gastos no van.
- **Simular y tabla de amortización** (`paginas/simulador/calculadora/`):
  el botón "Simular" muestra debajo la tabla mes a mes (cuota, intereses,
  abono a capital y saldo, que cierra en $0) con el total de intereses y el
  total a pagar; luego sigue los cambios de monto, plazo y tasa. Con los
  valores por defecto: $11.108.167 en intereses y $31.108.167 en total. En
  celular se quita la columna de cuota (es fija y está arriba). El cálculo
  es `amortizacion()` en `core/utilidades/credito.ts`.
- **Vivienda en el simulador**: "Vivienda" es una opción del producto y
  debajo se elige **Crédito hipotecario | Leasing habitacional** y **VIS |
  No VIS**, como en el ranking. Al pasar a vivienda, si seguían los de
  ejemplo, el monto pasa a $150.000.000, el plazo a 240 meses (opciones de
  60 a 240) y la tasa a 14,50 %; al volver a consumo, a $20.000.000, 48
  meses y 26,38 %. En vivienda no se avisa la usura de consumo. La
  comparación con quien menos cobra, el comparador de dos entidades y "las
  3 que menos cobran" usan las tasas de vivienda. **Compara tu oferta**
  también acepta los créditos de vivienda (plazos de 60 a 240 meses, sin
  usura de consumo).
- **Libranza siempre es cuota fija** (simulador): con libranza, la casilla
  "Cuota fija" queda marcada y bloqueada, con la nota "La libranza siempre
  es de cuota fija"; al cambiar de producto vuelve a lo que la persona
  había marcado (`soloFija`, `fijaElegida`).
- **Tipo de cuota** (simulador): una sola casilla "Cuota fija", sin marcar.
  Sin marcar, el simulador usa cuota decreciente (abono constante a
  capital); marcada, cuota fija (sistema francés). El botón "?" abre un
  globo (`role="tooltip"`) que lo explica; se abre al pasar el mouse, con el
  teclado o tocándolo en el celular. Con cuota decreciente el resultado
  muestra la primera y la última cuota, y el ahorro frente a la mejor
  entidad se calcula con el mismo sistema ($20.000.000 a 48 meses con
  26,38 %: de $810.703 a $424.876 y $9.653.893 en intereses, frente a
  $11.108.167 con cuota fija). El comparador de dos entidades sigue con
  cuota fija.
- **Montos con puntos al escribir** (`compartido/entrada-moneda/`): la
  directiva `appMoneda` pone los puntos de miles mientras la persona teclea
  (1000000 → 1.000.000) y usa la coma para los centavos, con máximo dos
  (1.000.000,5 → 1.000.000,50 al salir del campo). Un punto tecleado se toma
  como la coma, porque hay teclados de celular que solo traen punto. Está en
  los montos del ranking, el simulador, la asesoría y el chat de Compara tu
  oferta (no en las tasas).
- El simulador y el ranking llevan a `/asesoria` con el producto, el monto,
  la entidad o la urgencia en la dirección, y el formulario llega lleno.
- Con "Cuota fija" marcada, el simulador da $648.087, $604.529 y un ahorro
  de $2.090.784, como pide el documento (hay pruebas que lo revisan). Por
  defecto, con cuota decreciente, da $810.703 la primera cuota y $1.643.800
  de ahorro.
- Si la tasa escrita supera la usura del mes, el simulador lo avisa (la de
  "Máximo de usura" del admin, que llega con las tasas:
  `TasasService.usura`).
- **Máximo de usura** (arriba en `/admin/tasas`): la tasa de usura E.A. del
  mes y el mes, en la colección `usura` de Directus (un solo registro;
  "Lector web" y "Robot" solo la leen). Muestra la E.A. y su M.V. y se
  cambia con **Cambiar usura**. Al guardar, el "hasta" de las tasas que usan
  el tope de usura (publicadas y por aprobar; no vivienda) pasa a la nueva
  en un solo PATCH, y el aviso dice cuántas cambiaron. La usan la página
  (`/api/tasas` la entrega con las tasas), el simulador, Compara tu oferta,
  "Usar tope de usura" y el robot de los PDF. `core/datos/usura.json` queda
  de respaldo si Directus no responde (actualizarlo de vez en cuando).
- **Números con 2 decimales:** los campos de tasas del admin siempre
  muestran 2 decimales (2,10 y no 2,1), y las conversiones E.A. ↔ mensual
  redondean a 2.
- **Las 3 tasas más bajas en el inicio** (10 nov 2026): rotan por producto
  con tasas (libre inversión, libranza, vehículo, hipotecario y leasing VIS
  y No VIS) cada 7 segundos (`ROTAR_CADA_MS`), como un carrusel: sin lista
  de productos, barra ni pausa, solo dos flechas, ‹ a la izquierda de la
  primera tarjeta y › a la derecha de la última (dan la vuelta; en el
  celular, donde las tarjetas van una debajo de otra, no se muestran y el
  producto solo cambia cada 7 s). Las tarjetas entran
  deslizándose desde el lado de la flecha (al pasar solas, desde la
  derecha) y el nombre del producto con un fundido. El título va centrado y más
  grande; debajo de las tarjetas, centrados, de dónde sale el promedio
  (Superfinanciera, corte) y "Ver ranking completo". Se detiene con el cursor o el
  foco encima; con "reducir movimiento" no rota sola ni anima. Tarjeta
  corta: puesto, logo, cobra en promedio, cuota de ejemplo, el ahorro
  frente al #2 (en la primera) y "Quiero esta"; el resto (pago total,
  rango que anuncia, diferencia, página del banco) está en el ranking. En
  vivienda la cuota se calcula con $150.000.000 a 240 meses.
- Sin avisos de "versión de prueba" (10 nov 2026): el pie ya no dice que
  los asesores son de ejemplo (solo avisa si las tasas fueran de ejemplo,
  `corte.ejemplo`), y `/aliados` muestra "Próximamente tus asesores" si no
  hay aliados.
- **Asesores aliados** (12 nov 2026: salen de Directus, colección
  `asesores`, ya no de un archivo del código): cada uno con estado
  (`publicado`, `borrador` o `retirado`; solo los publicados salen y pueden
  recibir solicitudes), orden, nombre, empresa, "Verificado" (solo si mostró
  su vínculo con las entidades), entidades, productos, ciudades, foto (en la
  carpeta "Asesores" de Directus, solo con su autorización; si no hay foto,
  iniciales) y datos privados que nunca salen en la página (cédula,
  celular, correo, fecha de ingreso y notas). El servidor los lee con el
  token del "Lector web" (`servidor/asesores.mjs`, caché de 5 minutos; sin
  filtrar por `estado`, que no es público: el permiso ya entrega solo los
  publicados):
  `GET /api/asesores` (solo los campos públicos) y
  `GET /api/asesores/<id>/foto` (cuadrada de 320 × 320, recortada por Directus
  alrededor del punto focal del archivo; la dirección lleva `?v=` con el
  archivo, así el navegador no se queda con la foto anterior); al armar la página en el servidor se leen
  directo (`CARGADOR_ASESORES`) y pasan al navegador con la página
  (`AliadosService`). Para agregar o quitar un asesor basta con Directus:
  se crea el registro, se sube la foto y se marca `publicado`. La tarjeta
  muestra la foto grande (120 px, en círculo) con un sello verde si está
  verificado ("Verificado por Credimetría"), las entidades, productos y
  ciudades como etiquetas y "Reportar a este asesor". Primera aliada (11 nov
  2026): Alexandra Rojas García, fuerza de ventas, verificada: Banco
  Popular, GNB Sudameris, BBVA, AV Villas, Banco de Bogotá y Banco
  Pichincha; libranza, consumo, tarjeta de crédito, hipotecario y préstamos
  con reportes; 23 ciudades.
- **Reportar un asesor** (`/aliados/reportar`, `paginas/reportar-asesor/`):
  formulario (botón "Enviar reporte" azul, como el de la asesoría) con el asesor (los publicados, o "No está en la lista / no sé
  quién es" con el nombre que escriba), el motivo (cobro por adelantado,
  uso de datos sin permiso, contacto fuera de horario o canal, se hizo pasar
  por el banco o por Credimetría, mal trato o información falsa, otro), qué
  pasó, cuándo, nombre, correo, celular opcional, la autorización de datos
  y Turnstile. "Reportar a este asesor" en cada tarjeta lo abre con el
  asesor ya elegido (`?asesor=<id>`). `POST /api/reportes-asesores`: límite
  de 5 por IP cada 10 minutos, Turnstile antes de nada, revisa los datos,
  guarda en `reportes_asesores` (estado `nuevo`; luego `en_revision`,
  `resuelto` o `descartado`, y notas internas) y manda el aviso a
  `AVISO_PARA` y la confirmación a quien reporta. Las colecciones, las
  relaciones, los permisos y la primera aliada se crearon con
  `servidor/scripts/crear-asesores.mjs` (se puede volver a correr: lo que
  existe no se toca; necesita `DIRECTUS_ADMIN_TOKEN`).
- Menú de arriba: Ranking de tasas, Simulador, Compara tu oferta, Aliados y
  Asesoría gratis (10 nov 2026: se quitó "Cómo funciona", que solo bajaba a
  esa sección del inicio; la sección sigue en el inicio).
- En celular: menú en botón de 44 px, ranking en tarjetas y chips de producto
  que se desplazan de lado. Revisado a 390 px sin desplazamiento horizontal.
  Cada tarjeta del ranking (12 nov 2026) pone un dato por línea, con la
  etiqueta a la izquierda y el valor a la derecha: "Cobra en promedio" en
  grande, "Anuncia", "Más (o menos) de lo que anuncia" con su globo de
  ayuda, y luego cuota (sin seguros), pago total e intereses; abajo, los
  enlaces a la página o el PDF del banco y el botón "Quiero esta tasa" a
  todo el ancho.

## Configuración de tasas (`/admin`)

Pantalla para revisar las tasas que publican las entidades sin entrar a
Directus. No está en el menú: se entra por `/admin`.

- **Entrar** (`/admin/entrar`): correo y contraseña de Directus. Solo pasan
  las cuentas con acceso de administrador (`admin_access` en sus
  políticas). El token de acceso queda en memoria y el de renovación en
  `sessionStorage`: recargar no cierra la sesión, cerrar la pestaña sí.
- **Administración centralizada** (13 nov 2026; `paginas/admin/coleccion/`):
  menú arriba en todas las páginas de la administración (Tasas, Prospectos,
  Asesores, Solicitudes de aliados, Reportes). Las cuatro últimas usan el
  mismo componente `ColeccionAdmin`, configurado en `colecciones.ts` (campos,
  columnas, estados): lista con buscador y filtro por estado (con cuántos
  hay en cada uno) y un panel a la derecha para crear, editar y borrar
  (borrar pide confirmación). Al editar solo se manda lo que cambió. Las
  listas (entidades, productos, ciudades) se escriben separadas por coma.
  Asesores: la foto se sube a la carpeta "Asesores" de Directus desde el
  formulario; el identificador se arma en minúsculas con guiones al crear y
  no cambia. Prospectos y asesores se pueden crear aquí; reportes y
  solicitudes llegan solo de la página. En una solicitud de aliado, "Crear
  asesor con estos datos" abre un asesor nuevo (en borrador) con su
  información. Los datos de autorización (Ley 1581) se ven pero no se
  editan. Usa la misma sesión de administrador de Directus que las tasas.
- **Configuración de tasas** (`/admin/tasas`, con la guarda `soloAdmin`):
  todo en una pantalla. Una tarjeta por banco y producto, con su logo (de
  `entidades.logo`, pedido a Directus con el token en la dirección porque
  los archivos no son públicos) y los enlaces al PDF en el banco, la página
  de tasas y tarifas y la página del producto ("Editar direcciones" o
  "Agregar dirección del PDF"; la dirección debe abrir el PDF, no la página
  índice). Dos columnas:
  - **Publicada hoy**: la tasa que sale en la página, con su PDF (`Abrir`).
    `Abrir` y `Comparar PDF` muestran la copia que guarda el robot con la
    tasa, el título del producto y la vigencia **resaltados en verde**
    (`documentos.archivo_resaltado`); debajo del nombre, "ver el original"
    abre el PDF del banco sin marcas. Si se cambia el archivo, la copia
    resaltada se borra (era del anterior).
  - **Por aprobar**: la tasa nueva con su PDF, lo que cambia frente a la
    publicada (mín. ▲ +1,05 pts) y los botones **Aprobar** (pide al menos
    el desde o el hasta: GNB en libranza solo publica la máxima),
    **Editar** (primero "E.A. desde" y al lado la tasa que publica el
    banco, con el nombre de la unidad: "M.V. desde", "N.M.V. desde" o "E.A.
    desde"; debajo lo mismo para el hasta. Se calculan entre sí al escribir
    cualquiera de las dos, con 2 decimales; al cambiar la unidad manda la
    E.A.; lo guardado se muestra tal cual al abrir; y el PDF de donde sale) y **Comparar
    PDF**, que muestra el PDF actual y el nuevo lado a lado (se bajan con
    el token y se ven como blob dentro de la página; si aún no hay PDF
    actual, el nuevo ocupa todo el ancho). Al lado de los PDF va la misma
    tasa por aprobar con **Aprobar** y **Editar**, para
    revisarla y aprobarla sin cerrar la comparación (al aprobar,
    se cierra sola). **Cargar PDF nuevo**
    sube el PDF con su vigencia (si su huella SHA-256 ya existe para esa
    fuente o para otro banco, avisa; si es el mismo PDF de otro producto del
    banco, como Davivienda con libre inversión y libranza, lo reutiliza sin
    subirlo otra vez; si es el mismo que ya está cargado en esa tarjeta, lo
    vuelve a usar y a leer, para actualizar la tasa) **sin borrar lo que ya
    está escrito**: si hay una tasa
    por aprobar, el archivo se le une y conserva sus valores (la vigencia
    cambia solo si se escribió al cargar); si no, crea la tasa por aprobar
    con los valores de la publicada (o vacía si no hay), y abre el
    formulario para revisarla.
    Si el banco no publica PDF (fuente de tipo página, como Lulo o
    Popular), el botón es **Cargar página o pantallazo** (una imagen o la
    página guardada como PDF); la tasa creada enlaza a la página en el sitio.
    Las tasas de lo que se carga a mano se escriben a mano (se probó leerlas
    al cargar y se quitó el 28 oct 2026).
  - Los bancos con algo por aprobar salen primero, luego los **por cargar**
    y al final los que están al día.
  - **Fuentes manuales** (`como_extraer` = "manual" en `fuentes`: hoy
    Davivienda en todos sus productos, Lulo Bank y Falabella, que el robot
    no puede leer): desde el **día 1 de cada mes** (medianoche de Colombia)
    salen en **"Por cargar"** con el aviso "Por cargar este mes" y la última
    revisión, hasta que alguien **carga su PDF** o toca **"Sigue igual este
    mes"** (si el banco no lo cambió). Las dos cosas guardan
    `ultima_revision` en la fuente (`core/utilidades/mes.ts`).
    Un mismo PDF puede servir a varios productos del banco (Davivienda trae
    libre inversión, libranza y vivienda en uno): al cargarlo en una
    tarjeta, arriba aparece **"¿Usar este PDF también en los otros productos
    de …?"**; con **Sí, en todos** queda unido (sin subirlo otra vez) a una
    tasa por aprobar en cada producto manual del banco, y todos salen de
    "Por cargar". Si no cambió, **Sigue igual en todos (N)** marca de una vez
    todos los del banco que siguen por cargar.
  - La **tasa publicada** se puede corregir si se aprobó por error:
    **Editar** sus valores (si cambia la vigencia, también cambia la de su
    PDF), **Cambiar archivo** sube el PDF correcto en lugar del equivocado
    (borra el anterior; avisa si ya existe en otro registro) y **Eliminar
    tasa y PDF** (con un segundo toque) borra las dos; si había una tasa
    anterior, vuelve a quedar publicada con su PDF como actual.
  - **Rechazar** (al lado de Aprobar, también en Comparar PDF; 6 nov 2026):
    con un segundo toque ("¿Seguro?…") borra la tasa por aprobar con su PDF:
    el registro de `documentos`, el archivo si ningún otro documento lo usa
    y la copia resaltada. Nunca borra el PDF actual ni uno que use otra
    tasa. El robot no la vuelve a crear, porque la fuente conserva la
    huella de ese PDF; vuelve a revisar cuando el banco publique otro.
  - Debajo del nombre del banco y el producto, el **promedio de la
    Superfinanciera** (`tasas_promedio`): la E.A. ponderada de 4 semanas, la
    **fecha de corte**, cuántos créditos tiene detrás y el enlace a la
    consulta: "ver en la Superfinanciera ↗" abre datos.gov.co en su vista
    de exploración, ya filtrada por el banco, el producto y las semanas del
    promedio (`exploraSuper`). "Sin reporte" o "no reporta este producto"
    si no hay.
  - Cada tasa muestra **Vigente desde** (la fecha que dice el banco) y,
    aparte, **Documento cargado** (cuándo se subió su PDF o pantallazo) y
    "Revisado el …" (la última revisión de su fuente: el robot cada día; en
    las manuales, tú). Así se ve que el documento es de este mes aunque la
    vigencia del banco sea más vieja (6 nov 2026).
  - La frase del PDF, las notas y quién aprobó van ocultas en **"Ver más
    detalle"**, para que la tarjeta muestre solo lo principal.
  - **Aprobar** deja la tasa publicada y su PDF como actual; la tasa que
    estaba publicada y el PDF anterior pasan a `anterior`. Nada se borra:
    "Ver anteriores" muestra las anteriores con su PDF (y las rechazadas de
    antes, cuando existía el botón Rechazar).
  - Filtros: todos los bancos, **Por aprobar**, **Por cargar** (con su
    número), producto y un **buscador por nombre de entidad** (filtra
    mientras se escribe, sin importar tildes ni mayúsculas). La cabecera con "Salir" está en `paginas/admin/cabecera/`.
  - `/admin/pdf` (la pestaña que hubo antes) lleva a esta pantalla.
- Estas rutas no se prerenderizan (`RenderMode.Client`) y llevan
  `noindex`. La dirección de Directus está en `core/config/directus.ts`.
- **Directus debe permitir CORS** para el dominio de la página. En las
  variables del servicio (Coolify): `CORS_ENABLED=true` y
  `CORS_ORIGIN=http://localhost:4200,https://<dominio de Credimetría>`.
  Sin eso, el navegador no puede entrar y la pantalla dice que no pudo
  conectar.

### De dónde sale la tasa publicada

Decisión del 25 oct 2026: la tasa que publica cada entidad se toma de su
**PDF oficial de tasas y tarifas vigente**, con la fecha de vigencia del
documento. La página web del producto solo sirve para encontrar el PDF: al
compararlas, las páginas mostraban otras tasas (BBVA, libre inversión:
desde 0,85 % M.V. en datos ocultos de la página contra 1,77 % a 2,12 %
M.V. en el PDF vigente desde el 5 oct 2026). Cada tasa guarda la copia del
PDF en `captura`. Algunas entidades bloquean la descarga automática, así
que el robot debe bajar los PDF con un navegador real.

**El rango siempre lleva desde y hasta** (regla del 25 oct 2026): se
guarda lo que publica la entidad. Si no publica máxima, el "hasta" es la
**tasa de usura del mes** (tope legal; `hasta_origen = usura`) y la
pantalla lo aclara ("Máxima: tope de usura, el banco no la publica").
Si publica por segmentos (Personas, Preferente, Premium…), "desde" es la
más baja y los segmentos van en las notas. Ejemplo: Banco de Bogotá, libre
inversión, desde 1,13 % (Premium e Insigne; Personas desde 1,85 %) hasta
la usura M.V. En la edición, "Usar tope de usura" llena el hasta con la de
"Máximo de usura" (no se ofrece en vivienda).

### Colecciones en Directus

`api.credimetria.com` (Directus 11):

- `entidades`: código (llave), nombre, razón social, NIT (único) y dígito de
  verificación, código SFC, tipo, sitio web, logo y activa.
- `fuentes`: entidad, producto, tipo (página o PDF), dirección, página
  índice de tasas y tarifas, cómo extraer, patrón, estado, última revisión,
  huella y notas.
- `tasas_promedio`: lo que cobra cada entidad en promedio según la
  Superfinanciera (formato 88, datos.gov.co conjunto `qzsc-9esp`): una
  fila por entidad y producto con la tasa E.A. (promedio ponderado por
  monto de 4 semanas), la fecha de corte, cuándo se actualizó, si está al
  día o sin reporte, el CSV de respaldo (`respaldo`) y el enlace de la
  consulta (`consulta_url`). La sobrescribe el robot del promedio cada
  semana (sin historial, sin aprobación). Con ella se calcula la cuota, el
  ahorro y el orden del ranking; el rango del PDF va al lado. Las entidades
  se unen por `entidades.codigo_sfc` (tipo-código, ej. BBVA 1-13).
- `documentos`: los PDF de tasas de cada fuente, con archivo, estado
  (nuevo, actual, anterior), vigencia, origen (manual o robot), huella
  SHA-256, notas, y quién y cuándo lo cargó.
- `tasas_publicadas`: historial (no se sobrescribe) con fuente, entidad,
  producto, el PDF de donde salió (`documento`), valor desde y hasta,
  unidad (M.V., N.M.V., E.A.), E.A. desde y hasta, tipo de tasa, sistema de
  amortización, frase del PDF, vigencia, estado (por revisar, publicada,
  rechazada, anterior), quién y cuándo la revisó, y notas. `captura` queda
  de casos anteriores a `documento`.
- `estados_financieros` (en desarrollo): una ficha por entidad (`entidad`
  única) con el estado financiero más reciente: `periodo` (p. ej. "Junio
  2026"), `pdf` (carpeta "Estados financieros"), `estado` (borrador,
  publicado, archivado) y el grupo "Análisis": `titular` (máx. 120),
  `puntos` (lista de fortaleza o alerta + texto, máx. 160) y `para_ti` (máx.
  200). Cuando sale uno nuevo se reemplaza, no se acumulan. El "Lector web"
  solo lee las publicadas. El mismo script le da al "Lector web" lectura de
  `entidades.codigo_sfc`, que la página necesita para cruzar con el CUIF. Se crea con
  `DIRECTUS_ADMIN_TOKEN=… node servidor/scripts/crear-estados-financieros.mjs`.
  Las cifras no van aquí: `servidor/financieros.mjs` las lee del CUIF de la
  Superfinanciera (datos.gov.co `mxk5-ce6w`, cuentas 590000 utilidad, 300000
  patrimonio, 100000 activos y 140000 cartera; moneda total) y las guarda 12
  horas. Salen **todos los bancos** (tipo 1, 30), **compañías de
  financiamiento** (tipo 4, 18: Nu, Nequi, Tuya, Addi…) y **cooperativas
  financieras** (tipo 32, 4) que reportan, las oficiales que prestan a personas
  (ICETEX, FNA y Caja Promotora de Vivienda Militar: `OFICIALES_INCLUIDAS`) más las
  demás entidades de Directus con `codigo_sfc` (p. ej. Koa). Se cruzan por
  `entidades.codigo_sfc`: si el banco está en Directus usa su código, nombre
  y logo; si no, el código es `sfc-<tipo>-<código>` (p. ej. `sfc-1-65`), el
  nombre sale de `NOMBRES_SFC` y el logo de `LOGOS_SFC` (archivos en
  `public/logos-entidades/`, p. ej. Itaú) o, si no hay, iniciales. Solo las entidades de
  Directus pueden tener análisis escrito y PDF. Cada entidad trae su ficha técnica de
  "Entidades vigiladas por la Superfinanciera" (datos.gov.co `sr9n-792w`):
  razón social, NIT, presidente o representante legal (avisa si la
  Superfinanciera registra su renuncia), sede y sitio web, limpios
  (`fichaTecnica`). La página muestra la lista; al elegir un banco
  (`?entidad=`) se oculta la lista y sale solo ese banco con "← Volver", su
  ficha, sus cifras, la gráfica de barras y "Compara con otros bancos": líneas
  por año (utilidad, rentabilidad o cartera) con los 2 que más ganan por
  defecto, hasta 3 más que se agregan o quitan.
- Análisis de los estados financieros (15 nov 2026): los 29 bancos con PDF
  (Lulo Bank no publica) están en `servidor/scripts/datos/analisis-2026.json`
  (periodo, titular, puntos, "para ti", y para revisar las cifras con su
  página y notas), hechos con el informe periódico trimestral más reciente
  (sep. 2026; jun. 2026 en GNB, Agrario, Ban100, Bancoomeva, Finandina y
  J.P. Morgan). Los informes salen del portal de Información Relevante de la
  Superfinanciera. `DIRECTUS_ADMIN_TOKEN=… node servidor/scripts/cargar-analisis.mjs`
  (`--sin-guardar`, `--pdfs <carpeta>` con `<código>.pdf`, `--actualizar`)
  los crea en `estados_financieros` como **borrador**; lo publicado no se pisa.
- Ficha técnica guardada en `entidades` (15 nov 2026): campos
  `representante_legal`, `cargo_representante`, `ciudad`, `direccion` y
  `ficha_actualizada`, que llena
  `DIRECTUS_ADMIN_TOKEN=… node servidor/scripts/sincronizar-fichas.mjs`
  (`--sin-guardar` para solo verlo; se puede correr cada mes) desde la
  Superfinanciera. La razón social, el NIT y el sitio web solo se llenan si
  están vacíos. El script crea **inactivos** los bancos que reportan y no
  estaban (Itaú, Citibank, Bancamía, Banco W, Coopcentral, Santander, Mundo
  Mujer, Mibanco, J.P. Morgan, BTG Pactual, Banco Contactar), con su logo:
  así no salen en el ranking de tasas ni el robot les calcula promedios. La
  página usa primero la ficha de Directus (se puede corregir a mano) y lo que
  falte lo toma de la Superfinanciera; lee entidades activas e inactivas con
  `codigo_sfc`. Rutas `/api/financieros` y
  `/api/estados-financieros/<entidad>/pdf`.

## Mi presupuesto

Presupuesto personal con cuenta (17 dic 2026). El navegador nunca habla con
Directus: todo pasa por `/api/presupuesto/*` en `servidor/presupuesto.mjs`
(pruebas en `servidor/pruebas/presupuesto.test.mjs`).

- **Cuenta:** registro con nombre, apellido, tipo y número de documento,
  correo, contraseña y autorización de datos (Turnstile). Llega un correo
  "Confirma tu cuenta" con un enlace de 48 horas; sin confirmar no se puede
  entrar y a los 7 días la cuenta se borra. Contraseñas con scrypt; los
  tokens de los correos se guardan solo como SHA-256. Sesión en la cookie
  firmada `cm_presupuesto` (HttpOnly, SameSite=Lax, 30 días);
  restablecer la contraseña cierra las demás sesiones (`sesion_version`).
  Límites por IP y por correo, y solo JSON del mismo origen.
- **Movimientos:** ingresos y retiros con concepto y fecha, por mes y año
  (en "Anotar movimiento" el tipo elegido, Ingreso o Retiro, va en azul; el
  concepto se elige de una lista según el tipo o con "Otro (escríbelo)" se
  escribe uno propio). Son el presupuesto del mes (empezaste con, entró,
  salió, tienes) y ya no calculan rendimiento. Hasta 20.000 movimientos por
  cuenta.
- **Bolsillos** (18 dic 2026; `mi-presupuesto/bolsillos/`, arriba en el
  panel): dónde tiene la persona su plata (cuenta de ahorros, CDT, cajita de
  Nu…), cada uno con nombre, saldo y tasa E.A.; se editan en la misma fila y
  se guardan solos 800 ms después. Son aparte de los movimientos: los
  movimientos no les suman ni restan. Hasta 30 por cuenta. Rutas
  `GET/POST /bolsillos` y `PATCH/DELETE /bolsillos/:id`.
- **Liquidación diaria de los bolsillos** (18 dic 2026), como las cuentas que
  pagan intereses cada día: el interés del día (tasa diaria = (1 + E.A.)^(1/365)
  − 1, redondeado a centavos) se suma al saldo a la medianoche de Colombia y
  desde ahí también renta; durante el día el saldo no cambia.
  `liquidarBolsillo` en `servidor/presupuesto.mjs` suma uno por uno los días
  pendientes desde `saldo_fecha` y guarda `rentado` (todo lo sumado) y
  `ultimo_rendimiento` (lo de anoche). La revisión de cada hora liquida todos
  los bolsillos (`liquidarBolsillos`) y `GET /bolsillos` liquida los de la
  persona si faltaba; el guardado es condicional (`saldo_fecha` igual al de
  antes) para que un mismo día nunca se sume dos veces. Al cambiar un
  bolsillo primero se liquida con la tasa que tenía; si la pantalla manda el
  saldo de antes de la liquidación no se pierde el interés, y si la persona
  escribe otro saldo ese queda. En pantalla: "Esta noche se suman", "Anoche
  se sumaron" y el total sumado por bolsillo.
- **Resumen** (18 dic 2026; `mi-presupuesto/resumen/`, pestaña Resumen):
  el mes elegido con lo que entró, lo que se gastó (y si fue más o menos que
  el mes anterior), el balance y qué parte se ahorró; gráfica de barras de
  ingresos vs. gastos de los últimos 6 meses (tocar un mes lo elige; al
  pasar el mouse sale el detalle; "Ver como tabla"), "¿En qué se te va la
  plata?" con los gastos del mes por concepto (los 6 más grandes y "Otros"),
  y "Tu presupuesto vs. lo real" frente al presupuesto mensual. Las cuentas
  están en `totalesPorMes`, `gastosPorConcepto`, `topeEje` y `pesosCortos`
  (`core/utilidades/presupuesto.ts`). Colores de las gráficas en
  `--cm-graf-ingreso` (azul) y `--cm-graf-gasto` (naranja) de `styles.css`,
  con su versión oscura; la pareja se revisó para daltonismo (azul y naranja
  en lugar de verde y rojo).
- **Presupuesto mensual** (18 dic 2026; `mi-presupuesto/mensual/`, pestaña
  Mensual): lo que entra cada mes (salario, ventas, honorarios, arriendos,
  pensión, inversiones, otro) y las obligaciones (los mismos tipos de los
  recordatorios), cada una con concepto, valor y día del mes. Arriba, lo que
  entra, las obligaciones, lo que queda libre, qué parte se llevan las
  obligaciones y lo que falta pagar este mes. Una obligación con "Recordarme
  pagar por correo" (empieza sin marcar) tiene un recordatorio mensual que el servidor crea y
  mantiene igual (`sincronizarRecordatorio`; necesita el día): si se cambia
  la obligación, cambia el recordatorio, y si se borra, se borra también.
  Cada ingreso u obligación tiene la casilla "No tener en cuenta" (campo
  `excluida`): se guarda enseguida, la fila se ve apagada con el valor
  tachado y no suma en lo que entra, las obligaciones, lo que queda, lo que
  falta pagar ni en "Tu presupuesto vs. lo real" del Resumen, hasta que se
  desmarque. Su recordatorio de pago, si tiene, sigue igual.
  Hasta 100 por cuenta. Rutas `GET/POST /partidas` y
  `PATCH/DELETE /partidas/:id`.
- **Ventana para confirmar** (`compartido/dialogo/`): borrar un movimiento,
  un bolsillo, un recordatorio, una partida o la cuenta pregunta con una
  ventana propia (`DialogoService.confirmar`, `<app-dialogo />` en
  `app.html`, `<dialog>` del navegador con fondo borroso) en lugar del
  `confirm()` del navegador. Escape o tocar afuera cancela.
- **Recordatorios de pago:** tipo (cuota de crédito, tarjeta, servicios,
  arriendo, impuestos, seguro, suscripción, educación, otro), valor
  opcional, próximo pago, frecuencia (una vez, semanal, quincenal, mensual,
  bimestral, trimestral, semestral, anual), cuántos días antes avisar (0 a 30) y otro correo el mismo día. Hasta 100 por cuenta. El servidor revisa
  cada hora (y al minuto de arrancar) y manda los correos entre 7 a. m. y
  9 p. m. hora de Colombia; `avisado_para` y `avisado_dia_para` evitan
  repetir el aviso del mismo pago.
- **App instalable (PWA)** (18 dic 2026): en el ingreso (`/mi-presupuesto`),
  debajo de la caja para entrar, está "Instala la app". En Chrome, Edge o
  Samsung Internet sale el botón "Instalar Mi presupuesto" (el aviso
  `beforeinstallprompt` se guarda en `core/servicios/instalar-app.service.ts`);
  en iPhone explica Compartir › Agregar a inicio, y en los demás "¿Cómo la
  instalo?". La app usa `public/presupuesto.webmanifest` (id y alcance
  `/mi-presupuesto`, abre en `/mi-presupuesto?app=1`, ícono con fondo para
  Android en `icono-maskable-*.png` y accesos directos a Movimientos, Resumen,
  Mensual y Recordatorios); el servicio cambia el `<link rel="manifest">`
  solo en las páginas de Mi presupuesto (el resto del sitio sigue con
  `site.webmanifest`) y registra `public/sw-presupuesto.js`, que no guarda
  datos: solo muestra "No hay conexión" si no hay internet. Abierta como app
  se ve solo el ingreso (sin el texto de presentación) y sin el menú ni el pie
  del sitio (clase `modo-app` en `<html>`). El servidor manda esos dos
  archivos con `Cache-Control: no-cache` (`src/server.ts`).
- **Centavos:** en Mi presupuesto los valores se muestran con centavos
  cuando los tienen (`formatoPesosExactos` y el pipe `pesosExactos` en
  `compartido/pipes/formato.ts`: $1.285.460,86, y $1.285.461 si no hay
  centavos); el servidor los guarda con 2 decimales. El resto del sitio sigue
  redondeando al peso (`pesos`).
- **Celular:** las cifras nunca se parten en dos líneas ni se salen de su
  recuadro. Las tarjetas del resumen del mes, los KPI del Resumen y el total
  de los bolsillos achican la letra con el ancho de la tarjeta
  (`container-type: inline-size` y `font-size` en `cqi`), y por debajo de
  360 px van una por fila. En cada movimiento, si el concepto y el valor no
  caben juntos, el valor baja a su propia línea (`.mov-texto`); en los
  bolsillos el saldo y la tasa van a lo ancho, y en "Tu presupuesto vs. lo
  real" el detalle baja debajo del valor.
- **Cuentas** (`/mi-presupuesto/cuentas`, pestaña "Cuentas"): la persona
  crea sus cuentas (Efectivo, ahorros, corriente, billetera digital u otra)
  con banco (lista de bancos y billeteras de Colombia u "Otro"), número
  completo (en pantalla se ve •••• 8901 con "Ver número" y "Copiar") y el
  saldo con que empieza. El saldo de cada cuenta = saldo inicial + ingresos −
  salidas de sus movimientos (`saldosPorCuenta`). Al anotar o editar un
  movimiento se elige "¿A dónde llegó?" o "¿De dónde salió?" (o "Sin
  cuenta"); cada movimiento muestra su cuenta debajo del concepto y la lista
  se filtra por cuenta (también con `?cuenta=<id>` o `?cuenta=sin`). Los
  movimientos anteriores quedan "Sin cuenta" y se les asigna una al
  editarlos. Al borrar una cuenta sus movimientos no se borran: quedan sin
  cuenta. Rutas `GET/POST /api/presupuesto/cuentas` y
  `PATCH/DELETE /api/presupuesto/cuentas/:id`; colección
  `cuentas_presupuesto` y campo `movimientos_presupuesto.cuenta` (SET NULL),
  creados por `servidor/scripts/crear-presupuesto.mjs`.
- **Tarjetas de cuentas en Movimientos:** arriba de Movimientos hay una
  tarjeta por cuenta con su saldo, más "Todas" (total de las cuentas) y "Sin
  cuenta" (cuántos movimientos faltan por asignar). Tocar una tarjeta filtra
  los movimientos de esa cuenta; tocarla otra vez vuelve a "Todas". En
  celular las tarjetas se deslizan de lado.
- **Botones del tipo de movimiento:** "Ingreso", "Retiro o gasto" y
  "Traslado" llevan el ícono arriba (+, −, ⇄) y el texto debajo, en una sola
  línea y alineados; en columnas angostas la letra se achica un poco
  (`5cqi`).
- **Traslados entre cuentas:** con dos cuentas o más aparece "⇄ Traslado"
  (Desde, Hacia y una nota opcional; por defecto el concepto es "Traslado").
  Se guarda como movimiento `tipo: 'traslado'` con `cuenta` (de dónde sale) y
  `cuenta_destino` (a dónde llega, SET NULL). No es ingreso ni gasto: no
  cambia el saldo total, el resumen ni el presupuesto, solo resta en una
  cuenta y suma en la otra. En la lista se ve con ⇄ y "Origen → Destino";
  filtrando por cuenta se ve con − en la de origen y + en la de destino. El
  servidor pide las dos cuentas, que sean distintas y de la persona.
- **Mover plata entre bolsillos y cuentas** (30 dic 2026): cada bolsillo
  tiene "⇄ Mover plata" con "Pasar a una cuenta" o "Traer de una cuenta", la
  cuenta (o "Sin cuenta") y el valor, con "Todo el saldo" para vaciarlo.
  `POST /api/presupuesto/bolsillos/:id/traslado` (`direccion`:
  `de_bolsillo` o `a_bolsillo`, `monto`, `cuenta`) primero suma los
  intereses pendientes, no deja sacar más del saldo (error `saldo`), cambia
  el saldo del bolsillo y anota un movimiento `tipo: 'de_bolsillo'` (+) o
  `'a_bolsillo'` (−) con el campo `bolsillo` (m2o a `bolsillos_presupuesto`,
  SET NULL) y el concepto "Desde el bolsillo X" o "Al bolsillo X". Esos
  movimientos cambian el saldo de la cuenta, "Tienes" y Entró/Salió del mes,
  pero no el Resumen ni el presupuesto (no son ingreso ni gasto). En la lista
  se ven con ⇄ en azul y "Bolsillo → Cuenta". No se editan (sale un aviso) y
  al borrarlos el bolsillo vuelve a como estaba (si todavía existe).
- **Bolsillo nuevo con plata de una cuenta** (30 dic 2026): al agregar un
  bolsillo con saldo se elige "¿De qué cuenta sale?" (una cuenta o "Sin
  cuenta"; es obligatorio si el saldo no es 0). `POST /bolsillos` con
  `cuenta` crea el bolsillo y anota el movimiento `a_bolsillo` ("Al bolsillo
  X"); si no se puede anotar, el bolsillo no queda. Sin `cuenta` funciona
  como antes.
- **Bolsillos en "⇄ Traslado":** en Desde y Hacia aparecen las cuentas y los
  bolsillos ("Bolsillo · CDT"); uno de los dos lados tiene que ser una
  cuenta. Con una cuenta y un bolsillo ya sale el botón Traslado. Si hay un
  bolsillo, el formulario usa `POST /bolsillos/:id/traslado`, que ahora
  también recibe `fecha` (por defecto hoy) y `nota` (va de concepto). Al
  editar un traslado entre cuentas solo se ven cuentas. En la lista se ve
  "Nómina → Bolsillo CDT".
- **No se traslada más de lo que hay** (30 dic 2026): lo máximo que sale de
  una cuenta en un traslado (a otra cuenta o a un bolsillo, también al crear
  un bolsillo con saldo) es su saldo; si está en $0 o en negativo no se
  puede pasar nada. El servidor lo revisa (`saldoCuenta()` en
  `servidor/presupuesto.mjs`, error `saldoCuenta` con el `saldo`; al editar
  un traslado no se cuenta él mismo) y la pantalla muestra "Disponible" con
  "Pasar todo" (o "Todo lo de la cuenta" en "⇄ Mover plata"). De un bolsillo
  sale como mucho su saldo, como antes. Los gastos siguen pudiendo dejar
  una cuenta en negativo.
- **"Todas" suma los bolsillos** (30 dic 2026): la tarjeta "Todas" de
  Movimientos muestra lo de las cuentas más lo de los bolsillos (con los
  intereses al día), dice cuántas cuentas y bolsillos hay ("3 cuentas + 2
  bolsillos") y debajo el desglose: "Cuentas $…" y "Bolsillos $…". El
  resumen del mes (Empezaste con, Entró, Salió, Tienes) sigue siendo solo
  de las cuentas.
- **Orden y edición de movimientos:** los días van del más reciente al más
  viejo y, dentro de cada día, el último movimiento anotado va primero. La
  hora se toma de `date_created` de Directus (la API la devuelve como
  `creado`); en pantalla solo se ve la fecha (`masRecientePrimero` en
  `core/utilidades/presupuesto.ts`). Tocar un movimiento lo pone en el
  formulario ("Editar movimiento", "Guardar cambios" y "Cancelar"; en
  celular abre la hoja) y se guarda con `PATCH /api/presupuesto/movimientos/:id`,
  que conserva la hora en que se anotó.
- **Movimientos en celular** (≤ 700 px; en computador no cambia): lo
  primero son el mes, una línea con "Tienes $X" y los días con sus
  movimientos (retiros en rojo, ingresos en verde y el saldo del día en azul,
  alineado con los valores). Para anotar hay un botón fijo "+ Anotar" abajo a la derecha
  que abre el formulario como una hoja desde abajo (se cierra con la ×,
  tocando afuera, con Escape o al anotar). Después van las tarjetas del mes
  y al final los bolsillos: el total siempre se ve y la lista se despliega
  con "Ver mis bolsillos (n)". El orden se hace con `order` en CSS, sin
  duplicar el HTML.
- **Listas:** las de concepto, tipo, "Se repite" y "Avisarme" usan
  `compartido/selector/` (`app-selector`) en lugar del select del navegador:
  mismo estilo en claro y oscuro, y se maneja con el teclado (flechas, Inicio,
  Fin, Enter, Escape y la primera letra).
- **Mi cuenta:** datos y borrar la cuenta con todo (pide la
  contraseña; en Directus se borra en cascada).
- **Directus:** colecciones `usuarios_presupuesto`,
  `movimientos_presupuesto`, `recordatorios_presupuesto`,
  `bolsillos_presupuesto` (nombre, saldo, tasa_ea, saldo_fecha, rentado,
  ultimo_rendimiento) y
  `partidas_presupuesto` (tipo, categoria, concepto, monto, dia,
  recordatorio, excluida), la política
  "Servidor presupuesto" y el usuario `servidor-presupuesto@credimetria.com`.
  Se crean con `DIRECTUS_ADMIN_TOKEN=… node servidor/scripts/crear-presupuesto.mjs --token-en <archivo>`
  (el token del usuario queda en el archivo, nunca en pantalla). Se puede
  correr otra vez: solo crea lo que falta, también campos nuevos en colecciones que ya existen (así se agregaron los bolsillos, las partidas y los campos de la liquidación diaria);
  `--token-en` solo hace falta la primera vez. El campo `tasa_ea` de
  `usuarios_presupuesto` quedó de antes y ya no se usa.
- **Variables del servidor:** `PRESUPUESTO_TOKEN` (token de ese usuario) y
  `SESION_SECRETO` (32 caracteres o más). Sin ellas las rutas responden 503
  y el log dice "Mi presupuesto: APAGADO". Usa los mismos `SMTP_*`.
- La política de datos pasó a la versión `2026-12-17.1` (vigente desde el
  17 dic 2026) con la sección de Mi presupuesto, y a la `2026-12-18.1`
  (vigente desde el 18 dic 2026) con los bolsillos y el presupuesto mensual.

## Robots

En `robots/` (ver `robots/README.md`): dónde busca cada robot y qué guarda.
`robots/promedio-sfc.mjs` actualiza `tasas_promedio` desde la
Superfinanciera (`--sin-guardar` para solo verlo). `robots/pdf-bancos.mjs`
revisa el PDF de cada banco con reglas por banco y producto
(`robots/reglas.mjs`; libre inversión y libranza, que muchas veces salen del
mismo PDF): si cambió, lo guarda y deja la tasa leída por aprobar en
`/admin/tasas`. La libranza va junta, sin separar por tipo de cliente, como
la reporta la Superfinanciera. Ambos
mandan correo si algo falla o si hay algo que aprobar. Corren en Coolify con
`robots/Dockerfile` (pasos en `robots/README.md`). Pruebas: `cd robots &&
npm test`.

## Estructura

```
src/app/
  compartido/     encabezado, pie, logo, chips, globo de ayuda, tabla del ranking y pipes
                  (pesos: $20.000.000, tasa: 21,48 %, puntos: +7,38 pts)
  core/
    modelos/      tasa, prospecto y aliado
    datos/        productos, usura de respaldo (usura.json; la de verdad
                  está en Directus), aliados de ejemplo y tasas
                  solo para las pruebas
    servicios/    TasasService, AliadosService, ProspectosService
    utilidades/   cálculos de crédito (tasa mensual, cuota, ahorro, tasa
                  efectiva de una tasa mensual y tasa de una cuota)
  paginas/        inicio, ranking, simulador, compara-oferta, asesoria,
                  aliados y
                  politica-datos
```

Los colores, fuentes, radios y espacios están como variables `--cm-*` en
`src/styles.css`. La página arranca en modo claro; el botón de luna o sol
del encabezado cambia a oscuro (`TemaService`, guardado en el navegador y
aplicado antes de pintar desde `index.html` para que no parpadee). Ningún componente escribe
colores a mano. La paleta es sobria a propósito:

- **Base blanca y gris neutro**, con el encabezado y las cabeceras en blanco.
- **Azul profundo (`--cm-marca-*`)** como único color de marca: logo, botones
  principales, enlaces y el bloque oscuro de asesoría, la única zona de color
  fuerte de la página.
- **Verde (`--cm-ahorro-*`)** solo para el ahorro, la mejor tasa y
  "Verificado".
- **Ámbar (`--cm-aviso-*`)** solo para avisos: datos de ejemplo, diferencia
  entre la tasa anunciada y la cobrada.
- Fuentes: Plus Jakarta Sans para el texto e IBM Plex Mono para las cifras.

## Logo

La marca es una C de medidor con dos barras (azul `#0f3252` y verde
`#187d55`) y el nombre en dos colores: "Credi" azul y "metría" verde, en
Plus Jakarta Sans 800. En la página la dibuja `compartido/logo/` en SVG (los
trazos están en `logo/trazos.ts`) con `--cm-logo-azul` y `--cm-logo-verde`,
que en modo oscuro pasan a blanco y verde claro; sale en el encabezado y en el
pie. `public/favicon.svg` y `favicon.ico` son el ícono solo. Las versiones para
otros usos (horizontal, dos colores, con lema, vertical, analítica, fondo
oscuro e ícono en PNG transparente y SVG) están en `src/assets/marca/`.

**Google y buscadores** (12 nov 2026): `public/icono-48.png`,
`icono-192.png`, `icono-512.png` y `apple-touch-icon.png` (180 px) son el
ícono sobre fondo blanco, en tamaños múltiplos de 48 como pide Google para el
ícono de los resultados; `site.webmanifest` los declara. `src/index.html`
trae las etiquetas `og:` (al compartir el enlace) y un JSON-LD con
`WebSite` (nombre "Credimetría" y nombre alternativo "Credimetria"; no poner el dominio como alternativo, porque Google lo muestra en vez del nombre) y `Organization` (logo `icono-512.png`).
`public/robots.txt` deja rastrear todo menos `/admin` y `/api/`, y apunta a
`public/sitemap.xml` (las 10 páginas públicas, con `/estados-financieros`). Si se agrega una página,
agregarla al sitemap.

**Una página por tipo de crédito** (26 nov 2026): `/tasas/<slug>` (`core/datos/paginas-tasas.ts`, página `paginas/tasas-producto`): crédito de libre inversión, libranza, vehículo, hipotecario VIS y No VIS y leasing habitacional VIS y No VIS. Cada una trae la tabla del ranking de ese producto, un resumen del corte (la que menos cobra, el promedio, la diferencia de cuota y la usura en consumo), "Lo que debes saber", preguntas frecuentes (también como JSON-LD `FAQPage`, id `ld-preguntas`) y enlaces a las otras. Están en el sitemap; `/tasas` lleva al ranking, y el ranking enlaza la página del producto elegido.

**Títulos para buscadores** (26 nov 2026): cada `title` de `app.routes.ts`
lleva lo que la gente busca en Google (p. ej. "Tasas de interés de crédito por
banco en Colombia", "Créditos para reportados en Colombia: quién presta") y
no el lema; el lema "Compara con datos, no con promesas" sigue en la página.
El sitio se registra en Google Search Console (propiedad de prefijo de URL
`https://credimetria.com`) y allí se envía `sitemap.xml`.

**Cada página para Google y redes** (`core/servicios/seo.service.ts`): cada
ruta de `app.routes.ts` trae su `data.descripcion`; en cada navegación (también
al armar la página en el servidor) se pone su `meta description`, el
`link rel="canonical"` a `https://credimetria.com/<ruta>` (sin parámetros),
`og:title`, `og:description`, `og:url`, `og:image` y los de Twitter
(`summary_large_image`). La imagen para compartir es `public/compartir.png`
(1200 × 630: logo, "Compara con datos, no con promesas" y la franja azul y
verde). Las direcciones que no existen (por ejemplo `/glosario`) muestran
"Página no encontrada" (`paginas/no-encontrada/`) con estado 404,
`noindex` y enlaces al inicio y al ranking; antes redirigían a la portada.

**Portada:** en el título "Compara con datos, no con promesas", "no con
promesas" va en el verde del logo (`--cm-logo-verde`). El enlace oculto "Ir
al contenido" pasa el foco a `<main>` sin cambiar de página.

**Después de publicar una versión nueva** (`core/utilidades/version-nueva.ts`):
los archivos de cada página cambian de nombre, y una pestaña que ya estaba
abierta pide los viejos (404, "Failed to fetch dynamically imported
module") y no navegaba hasta refrescar. Ahora el router
(`withNavigationErrorHandler`) recarga la página en la dirección a la que
iba, máximo una vez por minuto para no quedar en bucle si el error es otro.

**Google Analytics** (13 nov 2026; `core/servicios/analitica.service.ts`):
la etiqueta de Google `GTM-NLJW2HG2` (`environment.etiquetaGoogle`; propiedad
"Credimetría", flujo web `credimetria.com`, `G-XPLJWHLFV4`) se carga en
todas las visitas a credimetria.com, sin preguntar: el aviso de cookies que
hubo ese mismo día se quitó por decisión del dueño, para contar todas las
visitas (con el aviso, quien rechazaba no se contaba). La política de datos
(versión `2026-11-13.2`) lo informa y explica cómo bloquearlo. Publicidad
siempre negada. Las vistas de página las cuenta la medición mejorada
(cambios del historial); los formularios mandan eventos sin datos
personales: `generate_lead` (asesoría, con el producto), `reporte_asesor`
(motivo), `solicitud_aliado` (tipo), `oferta_revisada` y `clic_quiero_esta`.
En local y en pruebas no se carga (`HOSTS_ANALITICA`).

**Menú del celular animado** (13 nov 2026; `compartido/encabezado/`): el
menú se despliega hacia abajo (alto y opacidad), los enlaces entran uno tras
otro con un pequeño deslizamiento y las tres rayas del botón se vuelven una X
(y al revés). Cerrado queda oculto también para el teclado y los lectores
de pantalla (`visibility: hidden`). Con "reducir movimiento" en el celular,
abre y cierra sin animación.

**Explicación del inicio** (13 nov 2026, por comentarios de usuarios: "no se
sabe qué hace"): debajo del título, "Credimetría compara gratis las tasas de
crédito de los bancos y financieras de Colombia: lo que anuncian y lo que de
verdad cobran, según la Superintendencia Financiera. Si quieres, un asesor
aliado te ayuda a conseguir la mejor." Y "Así funciona Credimetría" (3
pasos: compara las tasas, calcula tu cuota, pide asesoría gratis, cada uno
con su enlace) pasó de abajo a justo después de "Las 3 tasas más bajas".

**"¿Cuánto ganan los bancos?" en el inicio** (15 nov 2026, en desarrollo:
solo en `develop`): después de "Así funciona", los 3 bancos que más ganaron
en lo que va del año según el CUIF (sin financieras ni cooperativas), con
logo, nombre, utilidad, cambio frente al año pasado y rentabilidad. Cada
tarjeta abre `/estados-financieros?entidad=<código>` y "Ver todos los
bancos" la página. Componente `compartido/ganancias-bancos`; las cifras
llegan por `FinancierosService` (una sola vez, desde el navegador, la misma
que usa `/estados-financieros`). Si no llegan, la sección no aparece.

**Sección para reportados en el inicio** (13 nov 2026): después de "¿Te
ofrecieron un crédito?", una tarjeta con la foto
`hombre-reportado-facturas` (original en `src/assets/`, 640 y 1280 px en
`public/imagenes/`, `FOTOS.hombreReportado`), el título "¿Estás reportado?
Igual puedes conseguir crédito", tres puntos (estudio sin costo, solo
entidades verificadas, nadie cobra por adelantado) y el botón a
`/creditos-para-reportados`. En celular la foto va arriba.

**"Mejor tasa"** (13 nov 2026): la lleva el #1 del ranking y de "Las 3
tasas más bajas" siempre que reporte a la Superfinanciera, aunque no
publique su tasa (lo que cobra es lo que manda el orden). Antes se exigía
también la tasa publicada, y en vehículo nadie la llevaba porque el #1,
Bancolombia, no publica la de vehículo (su fuente y la de Caja Social están
en `solo_promedio`: no publican esa tasa).

**Pie de página:** "Fuente: Superintendencia Financiera ↗" abre en otra
pestaña los datos de la Superfinanciera en datos.gov.co (`FUENTE_PROMEDIO`);
antes llevaba al ranking y, estando en el ranking, solo subía la página.

**Aviso de independencia** (`core/datos/avisos.ts`): debajo del muro
"Comparamos tasas de" y en el pie de todas las páginas, "Las marcas y logos
pertenecen a sus dueños. Credimetría es independiente y no tiene relación
comercial con estas entidades." Los "Quiero esta" del inicio y del ranking
aclaran "Te contacta un asesor aliado de Credimetría, no la entidad." (nota
junto a la fuente, `title` del enlace y texto bajo el botón de cada tarjeta
del celular).

## Fotos

Las fotos de la marca (generadas con Gemini) tienen los originales en
`src/assets/`, con nombres que dicen qué muestran. La página usa versiones en
WebP de 640 y 1280 px en `public/imagenes/` (de 13 a 100 KB cada una),
mostradas con el componente `app-foto` y descritas en `core/datos/fotos.ts`.

| Foto                           | Dónde                               |
| ------------------------------ | ----------------------------------- |
| `mujer-portatil-graficas`      | Portada del inicio                  |
| `hombre-revisa-papeles-cocina` | Tarjeta de libre inversión (inicio) |
| `docente-celular-salon`        | Tarjeta de libranza (inicio)        |
| `joven-carro-nuevo`            | Tarjeta de vehículo (inicio)        |
| `familia-vivienda-nueva`       | Tarjeta de vivienda (inicio)        |
| `pareja-pensionados-tablet`    | Bloque de asesoría gratis (inicio)  |
| `mujer-revisa-oferta-credito`  | Cabecera del simulador              |

Para agregar una foto: el original en `src/assets/`, las dos versiones WebP
en `public/imagenes/` y su entrada en `FOTOS`.

## Datos de ejemplo y pendientes

- **Diferencia explicada**: el "+3,57 pts" lleva debajo "más (o menos) de
  lo que anuncia" y un globo "?" (`compartido/ayuda/`, el mismo de "Cuota
  fija" en el simulador) que lo explica con un ejemplo (`AYUDA_DIFERENCIA`
  en `core/datos/tasas.ts`): en el inicio, en el título de la tabla del
  ranking y en las tarjetas del celular.
- **Enlace de cada tasa** (29 oct 2026): la web siempre lleva a la
  **página del banco** donde publica sus tasas, no al PDF suelto:
  `fuentes.url_indice` (la página que enlaza el PDF) o, si la tasa salió de
  una página (`tasas_publicadas.enlace` con `enlace_es_pagina`, o una
  fuente `pagina`), esa página. Solo si no hay ninguna, el PDF. El enlace
  dice "Página ↗" en la tabla y "Tasas en la página del banco ↗" en el
  celular (`enlaceDe` en `servidor/tasas.mjs`, `enPagina` en
  `TasaEntidad`). La página de cada banco se corrige en el admin con
  "Editar direcciones" (campo "Página de tasas y tarifas").
- **PDF o pantallazo debajo de "Página"** (3 nov 2026): debajo de "Página ↗"
  va "PDF ↗" (en el celular "PDF de las tasas ↗") con el documento
  guardado de la tasa publicada: la copia con las cifras resaltadas en
  verde o, si no hay, el original. Si la tasa salió de la página del banco
  dice "Pantallazo ↗". Si no hay página, el único enlace "PDF ↗" va a ese
  documento. Lo entrega `/api/documentos/<id>` (`documentoTasa` en
  `servidor/tasas.mjs`), solo para documentos de tasas publicadas; el
  Lector web lee `documentos` (archivo, archivo resaltado y vigencia), el
  campo `documento` de las publicadas y baja imágenes y PDF.
- **Fuente del promedio a la vista**: el inicio y el ranking enlazan el
  conjunto de la Superfinanciera en datos.gov.co (`FUENTE_PROMEDIO` en
  `core/datos/tasas.ts`) de donde sale "Cobra en promedio". Las tarjetas del
  inicio muestran también "Pagarías en total" y los intereses, y quedan
  quietas al pasar el mouse (sin animación).
- **Bancos con logo**: en el ranking (tabla y tarjetas del celular) y en el
  inicio se muestra solo el logo, porque ya trae el nombre; el nombre queda
  para lectores de pantalla (`visualmente-oculto`). Si una entidad no tiene
  logo, se muestra el nombre. Por eso conviene subir logos que digan el
  nombre del banco.
  En "Comparamos tasas de" (inicio) cada entidad sale con su logo en una
  cuadrícula de recuadros blancos del mismo tamaño
  (`TasasService.entidadesConLogo`).
  Todos los logos van en una caja de ancho y alto fijos con `object-fit:
contain`, así los cortos (como Lulo) se ven del mismo tamaño que los
  alargados.
- **Las tasas vienen de Directus** (desde el 25 oct 2026, 5 bancos de
  prueba en libre inversión: AV Villas, Bancolombia, BBVA, Banco de Bogotá y
  Davivienda). `TasasService.cargar()` corre al arrancar
  (`provideAppInitializer`) y une la tasa publicada del PDF (rango, vigencia,
  enlace al PDF, logo) con el promedio de la Superfinanciera; la cuota y el
  orden usan el promedio. Los productos sin tasas muestran "Pronto". Los
  datos de ejemplo quedan solo para las pruebas (`core/datos/tasas-prueba.ts`,
  con `TASAS_DE_PRUEBA`). **Los aliados siguen siendo de ejemplo.**
- **Directus no es público.** Las tasas pasan por el servidor de la página
  (`servidor/tasas.mjs`): `/api/tasas` (JSON solo con lo que se muestra) y
  `/api/logos/<entidad>`, con el token del usuario **"Lector web"** de
  Directus (política de solo lectura: tasas publicadas, promedios,
  entidades activas, dirección del PDF y de la página de tasas —`url_indice`— y logos). Guarda la respuesta 10
  minutos; pasado ese tiempo responde al instante con la que tenía y la
  renueva por detrás, y cada consulta a Directus se rinde a los 15 s (a
  ratos tarda 20 s o responde 522): si falla, sigue con la última. Al armar la página en
  el servidor, las tasas van dentro de ella (`TransferState`): el navegador
  no las vuelve a pedir y nunca ve Directus ni el token.
- **Bancos que solo publican la máxima** (GNB Sudameris en libranza: "se
  publica la tasa más alta"): la tasa se guarda sin desde y la columna
  Anuncia dice "hasta 24,60 % · solo publica la máxima". La diferencia queda
  en "—" y no lleva "★ Mejor tasa ★".
- **Productos:** libre inversión, libranza, vehículo y vivienda (hipotecario
  y leasing, VIS y No VIS). **Compra de cartera se descartó** (30 oct
  2026): la Superfinanciera no la reporta por separado; la de libranza
  sigue contando dentro de libranza.
- **Vivienda** (`vivienda-vis`, `vivienda-no-vis`, `leasing-vis`,
  `leasing-no-vis`; `VIVIENDA` y `esVivienda` en `core/datos/tasas.ts`):
  crédito hipotecario y leasing habitacional, VIS y No VIS, solo en pesos.
  No les aplica la usura de consumo: si la entidad no publica el "hasta", no
  se muestra (el tope legal de vivienda no se publica como un número y no se
  inventa). Mientras se aprueban sus tasas publicadas, `/api/tasas` agrega a
  las entidades con promedio **y fuente de ese producto** con `anunciaPendiente`: la columna Anuncia dice
  "Por cargar". Una entidad con promedio pero sin fuente (p. ej. Banco
  Unión, que no publica tasas de vivienda) no sale. En el ranking, vivienda es **una sola opción** del selector
  y debajo hay dos filtros aparte: **Crédito hipotecario | Leasing
  habitacional** y **VIS | No VIS** (el producto y la dirección siguen
  siendo `vivienda-vis`, `leasing-no-vis`…). La cuota de vivienda se calcula con
  $150.000.000 a 240 meses (consumo: $20.000.000 a 48 meses). **Plazos** (siempre en meses): libre inversión y vehículo van de 12 a **72 meses**, libranza de 12 a **144 meses** (12 años; antes 120) y vivienda de 60 a **240 meses**, en el ranking y en Compara tu oferta (`plazosDe` y `textoPlazo` en `core/datos/tasas.ts`). El Fondo Nacional
  del Ahorro es tipo "Fondo". Una tasa de vivienda publicada sin promedio
  de la Superfinanciera (p. ej. Bancolombia o AV Villas en leasing, que lo
  ofrecen pero no lo reportan) sale igual, con **"Sin reporte"** en "Cobra
  en promedio" (`sinReporte`), sin diferencia ni "Mejor tasa", y **al final**
  del ranking; su cuota se calcula con la tasa que publica.
- **Bancos que no publican su tasa** en un producto (fuente con
  `como_extraer` = "Solo promedio", hoy Banco Popular, Banco de Occidente y Banco Unión
  en libranza: no publican la tasa): `/api/tasas` los agrega solo con el promedio de la
  Superfinanciera. En el ranking dicen "No publica su tasa" en vez del rango,
  la diferencia queda en "—" y nunca llevan "★ Mejor tasa ★". El robot de los
  PDF no revisa esas fuentes. El Lector web necesita poder leer `entidad`,
  `producto`, `como_extraer` y `estado` de `fuentes`; si no puede, la página
  sigue sin esos bancos.
- **`/api/estado`** (diagnóstico, sin datos sensibles): commit desplegado
  (`SOURCE_COMMIT` de Coolify), hace cuánto leyó Directus, cuántas tasas hay
  por producto y si pudo leer los bancos "solo promedio" (con el error de
  Directus si no).
- **Variables del servidor** (Coolify): `DIRECTUS_TOKEN` (token del "Lector
  web", obligatorio) y `DIRECTUS_URL` (opcional). Sin el token, la página
  sale sin tasas. Para los correos de asesoría: `SMTP_HOST`, `SMTP_PUERTO`
  (465 por defecto), `SMTP_USUARIO`, `SMTP_CLAVE`, `AVISO_PARA` (a quién le
  llega cada solicitud), `CORREO_DE` (remitente, p. ej. `Credimetría
<hola@credimetria.co>`; si no, el usuario SMTP) y `SITIO_URL` (enlaces y
  logo; por defecto `https://credimetria.com`). Sin
  `SMTP_HOST` la solicitud se guarda igual y los correos solo salen en el
  log. **`TURNSTILE_SECRET_KEY`** (clave secreta de Cloudflare Turnstile) es
  obligatoria: sin ella `/api/prospectos` rechaza todas las solicitudes.
- **Prospectos en Directus:** la política "Lector web" solo puede _crear_
  en `prospectos` (no leer, editar ni borrar), así el token de la página no
  sirve para sacar los datos. Se ven y se marcan desde el panel de
  Directus con el usuario administrador.
- **Quiero ser aliado** (`/aliados/quiero-ser-aliado`,
  `paginas/quiero-ser-aliado/`; el enlace de la tarjeta "¿Eres asesor de
  crédito?" en `/aliados`): nombre, cédula (no se publica), celular,
  correo, ciudad, si es independiente, fuerza de ventas, empleado de la
  entidad o empresa asesora, empresa, años de experiencia, entidades (las
  del ranking como opciones marcables, más otras escritas), productos,
  ciudades donde atiende, cómo demuestra su vínculo (carta, certificado,
  contrato u otro; el documento se pide después por correo), mensaje,
  aceptar las 5 reglas (`core/datos/reglas-aliados.ts`) y la autorización
  de datos, con Turnstile. `POST /api/solicitudes-aliados` (límite por IP,
  Turnstile primero) guarda en la colección `solicitudes_aliados` (estado
  `nueva`; luego `en_revision`, `aprobada` o `rechazada`, y notas) y manda
  a `AVISO_PARA` toda la información del asesor y al asesor una
  confirmación con el mismo diseño del correo al cliente (logo adjunto, "Lo
  que nos contaste", "Qué sigue": revisamos, nos ponemos en contacto contigo
  y te publicamos, y las 5 reglas dichas al asesor, `REGLAS_ASESOR`); si
  responde, la respuesta llega a `AVISO_PARA`. El correo al cliente ya no
  menciona reportes@credimetria.co: enlaza a `/aliados/reportar`. Colección y permiso creados con
  `servidor/scripts/crear-solicitudes-aliados.mjs`. El widget de Turnstile
  de este formulario es el componente `compartido/verificacion/`. En este formulario y en el de
  reporte, el nombre y el correo van a todo el ancho para que se vean
  completos.
- **Asesores y reportes en Directus:** el "Lector web" solo puede _leer_
  los asesores publicados y solo sus campos públicos (id, nombre, empresa,
  verificado, entidades, productos, ciudades, foto y orden), y solo puede
  _crear_ reportes en `reportes_asesores` y solicitudes en
  `solicitudes_aliados`, no leerlos.
- La política de tratamiento de datos (versión `2026-11-12`) y la primera
  aliada real en `/aliados` ya están publicadas.
- **Para abrir vivienda u otra línea:** si un mismo PDF trae varios
  productos (Banco de Bogotá, AV Villas), cambiar en `fuentes` el campo
  `producto` por una lista `productos`, para subir el PDF una vez y sacar
  de él una tasa por producto. Vivienda necesita además `modalidad` (pesos
  o UVR); VIS / No VIS y plazos en las notas; la usura de consumo no aplica.
- Sin diseñar: formulario "Quiero ser aliado" (por ahora es un correo).

## Comandos

```bash
npm install
npm start                      # http://localhost:4200 (sin SSR) + API de tasas
npm run build                  # compila (sin prerenderizar: las tasas cambian)
npm run serve:ssr:credimetria  # sirve la compilación con SSR
npm test                       # pruebas con Karma
npm run test:servidor          # pruebas de servidor/ (node --test)
```

El `.env` lo lee `servidor/env.mjs`, que aguanta los archivos que guardan
algunos editores de Windows (con BOM, en UTF-16 o con `\r\n`). Si falta el
archivo o el token, la terminal de `npm start` lo dice.

```
npx prettier --write "src/**/*.{ts,html,css}"
```

`npm start` levanta la API de tasas (`servidor/dev-api.mjs`, puerto 4300)
y el servidor de Angular, que le reenvía `/api` (`proxy.conf.json`). El
token va en un archivo `.env` (copia `.env.example`; no se sube al
repositorio).

`npm start` (configuración `development`) corre **sin SSR**, solo en el
navegador. Con SSR en desarrollo, la primera carga en Windows a veces
respondía "Cannot GET /" porque el servidor de Vite aún no tenía listas las
rutas. El SSR se prueba con `npm run build` y
`npm run serve:ssr:credimetria` (http://localhost:4000).

En producción, el servidor solo arma páginas para los dominios permitidos
(`allowedHosts` en `src/server.ts`: localhost, credimetria.com,
credimetria.co y \*.valkiriacode.com, con sus subdominios); otros se
agregan con la variable `NG_ALLOWED_HOSTS` (separados por comas). Confía en
los encabezados `x-forwarded-*` de Coolify (`trustProxyHeaders`); sin eso,
Angular entrega la página vacía. Directus está en `https://api.credimetria.com`. `DIRECTUS_URL` cambia, en el servidor, de qué Directus se
leen las tasas.
