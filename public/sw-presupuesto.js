/*
 * Service worker de la app Mi presupuesto (alcance /mi-presupuesto).
 * No guarda datos de la persona: todo va a la red como siempre. Solo si no
 * hay conexión al abrir una página, muestra un aviso en lugar del error del
 * navegador. Se registra desde InstalarAppService.
 */
const OFFLINE = `<!doctype html><html lang="es-CO"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Sin conexión · Mi presupuesto</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;font:16px/1.5 system-ui,sans-serif;background:#f5f7fa;color:#0f1b2a;padding:24px;text-align:center}
@media (prefers-color-scheme:dark){body{background:#0d131a;color:#e8edf3}}
button{font:inherit;font-weight:700;margin-top:16px;padding:12px 22px;border:0;border-radius:10px;background:#0b4f8c;color:#fff}</style>
</head><body><div><h1 style="font-size:22px">No hay conexión</h1>
<p>Mi presupuesto necesita internet para mostrar tus datos.</p>
<button onclick="location.reload()">Intentar de nuevo</button></div></body></html>`;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (e) => {
  if (e.request.mode !== "navigate") return;
  e.respondWith(
    fetch(e.request).catch(
      () =>
        new Response(OFFLINE, {
          headers: { "Content-Type": "text/html; charset=utf-8" },
        }),
    ),
  );
});
