// Mi presupuesto: cuentas de personas, sus movimientos y sus recordatorios
// de pago, en Directus (colecciones `usuarios_presupuesto`,
// `movimientos_presupuesto` y `recordatorios_presupuesto`; ver
// servidor/scripts/crear-presupuesto.mjs).
//
// El navegador nunca ve Directus: todo pasa por /api/presupuesto/* con una
// cookie de sesión firmada (HttpOnly). Las contraseñas se guardan con scrypt
// y los enlaces de confirmar y restablecer solo como huella SHA-256.
//
// Variables: PRESUPUESTO_TOKEN (token del usuario "Servidor presupuesto" de
// Directus, que solo puede tocar esas 3 colecciones), SESION_SECRETO (para
// firmar la cookie; mínimo 32 caracteres), las de correo (ver
// prospectos.mjs), TURNSTILE_SECRET_KEY y SITIO_URL. Sin PRESUPUESTO_TOKEN o
// SESION_SECRETO las rutas responden 503 y no se revisan recordatorios.

import express from "express";
import {
  createHash,
  createHmac,
  randomBytes,
  scrypt,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";
import {
  CID_LOGO,
  logoCorreo,
  mandarCorreo,
  verificarTurnstile,
} from "./prospectos.mjs";

const scryptAsync = promisify(scrypt);
const DIRECTUS = process.env.DIRECTUS_URL ?? "https://api.credimetria.com";
const SITIO = (process.env.SITIO_URL ?? "https://credimetria.com").replace(
  /\/$/,
  "",
);

export const COOKIE = "cm_presupuesto";
const DURACION_SESION_MS = 30 * 24 * 3600_000;
const VIGENCIA_ENLACE_MS = 48 * 3600_000;
const VIGENCIA_RESTABLECER_MS = 2 * 3600_000;

export const TIPOS_DOCUMENTO = ["CC", "CE", "PPT", "PA"];
export const TIPOS_RECORDATORIO = {
  credito: "Cuota de crédito",
  tarjeta: "Tarjeta de crédito",
  servicios: "Servicios públicos",
  arriendo: "Arriendo o administración",
  impuestos: "Impuestos",
  seguro: "Seguro",
  suscripcion: "Suscripción",
  educacion: "Educación",
  otro: "Otro pago",
};
export const FRECUENCIAS = {
  una_vez: "Una sola vez",
  semanal: "Cada semana",
  quincenal: "Cada 15 días",
  mensual: "Cada mes",
  bimestral: "Cada 2 meses",
  trimestral: "Cada 3 meses",
  semestral: "Cada 6 meses",
  anual: "Cada año",
};
/** Máximos por cuenta, para que nadie llene la base. */
const MAX_MOVIMIENTOS = 20_000;
const MAX_RECORDATORIOS = 100;
const MAX_BOLSILLOS = 30;
const MAX_CUENTAS = 30;
const MAX_PARTIDAS = 100;

// ---------------------------------------------------------------- utilidades

const texto = (v, max) =>
  typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "";
const esFecha = (v) =>
  typeof v === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(v) &&
  !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) &&
  new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;
const correoValido = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
export const normalizarCorreo = (v) => texto(v, 120).toLowerCase();
export const normalizarDocumento = (v) =>
  texto(v, 30)
    .replace(/[\s.-]/g, "")
    .toUpperCase();

const escapar = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );

/** Hoy en Colombia (UTC−5) como AAAA-MM-DD, y la hora (0 a 23). */
export function ahoraColombia(ahora = new Date()) {
  const co = new Date(ahora.getTime() - 5 * 3600_000);
  return { hoy: co.toISOString().slice(0, 10), hora: co.getUTCHours() };
}

const huella = (token) => createHash("sha256").update(token).digest("hex");
const tokenNuevo = () => randomBytes(32).toString("base64url");

// ---------------------------------------------------------------- contraseñas

const SCRYPT = { N: 16384, r: 8, p: 1 };

export async function cifrarClave(clave) {
  const sal = randomBytes(16);
  const hash = await scryptAsync(clave, sal, 64, SCRYPT);
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${sal.toString("base64")}$${hash.toString("base64")}`;
}

export async function claveCorrecta(clave, guardada) {
  const partes = String(guardada ?? "").split("$");
  if (partes.length !== 6 || partes[0] !== "scrypt") return false;
  const [, N, r, p, sal, hash] = partes;
  const esperado = Buffer.from(hash, "base64");
  const calculado = await scryptAsync(
    String(clave),
    Buffer.from(sal, "base64"),
    esperado.length,
    { N: Number(N), r: Number(r), p: Number(p) },
  );
  return timingSafeEqual(esperado, calculado);
}

// Para comparar en el mismo tiempo aunque el correo no exista.
let claveFalsa;
const hashFalso = async () =>
  (claveFalsa ??= await cifrarClave("x".repeat(12)));

// ---------------------------------------------------------------- sesión

export function firmarSesion(datos, secreto) {
  const cuerpo = Buffer.from(JSON.stringify(datos)).toString("base64url");
  const firma = createHmac("sha256", secreto)
    .update(cuerpo)
    .digest("base64url");
  return `${cuerpo}.${firma}`;
}

export function leerSesion(valor, secreto, ahora = Date.now()) {
  if (typeof valor !== "string" || !valor.includes(".")) return null;
  const [cuerpo, firma] = valor.split(".");
  const esperada = createHmac("sha256", secreto).update(cuerpo).digest();
  const recibida = Buffer.from(firma ?? "", "base64url");
  if (
    recibida.length !== esperada.length ||
    !timingSafeEqual(recibida, esperada)
  ) {
    return null;
  }
  try {
    const datos = JSON.parse(Buffer.from(cuerpo, "base64url").toString());
    return typeof datos?.u === "string" && datos.v > ahora ? datos : null;
  } catch {
    return null;
  }
}

function leerCookie(req, nombre) {
  for (const parte of (req.get("cookie") ?? "").split(";")) {
    const [k, ...v] = parte.trim().split("=");
    if (k === nombre) return decodeURIComponent(v.join("="));
  }
  return null;
}

// ---------------------------------------------------------------- validación

export function validarRegistro(c) {
  const d = {
    nombre: texto(c?.nombre, 60),
    apellido: texto(c?.apellido, 60),
    tipo_documento: texto(c?.tipoDocumento, 5),
    documento: normalizarDocumento(c?.documento),
    correo: normalizarCorreo(c?.correo),
  };
  const clave = typeof c?.clave === "string" ? c.clave : "";
  if (!d.nombre) return { error: "nombre" };
  if (!d.apellido) return { error: "apellido" };
  if (!TIPOS_DOCUMENTO.includes(d.tipo_documento))
    return { error: "tipoDocumento" };
  if (!/^[A-Z0-9]{5,15}$/.test(d.documento)) return { error: "documento" };
  if (!correoValido(d.correo)) return { error: "correo" };
  if (clave.length < 8 || clave.length > 200) return { error: "clave" };
  const a = c?.autorizacion;
  if (!a || typeof a !== "object" || typeof a.texto !== "string")
    return { error: "autorizacion" };
  return {
    datos: d,
    clave,
    autorizacion: {
      texto: texto(a.texto, 1000),
      versionPolitica: texto(a.versionPolitica, 40),
      paginaOrigen: "/mi-presupuesto/registro",
    },
  };
}

export const TIPOS_MOVIMIENTO = ["ingreso", "retiro", "traslado"];

/**
 * Los traslados con un bolsillo: `a_bolsillo` sale de una cuenta (o de la
 * plata sin cuenta) hacia un bolsillo y `de_bolsillo` llega desde un
 * bolsillo. Solo los crea `POST /bolsillos/:id/traslado`, que también mueve
 * el saldo del bolsillo; no se editan y al borrarlos el bolsillo vuelve a
 * como estaba.
 */
export const TIPOS_BOLSILLO = ["a_bolsillo", "de_bolsillo"];

/** Id de cuenta: null si no viene, undefined si es inválido. */
const idCuenta = (x) =>
  x == null || x === ""
    ? null
    : /^[\w-]{1,40}$/.test(String(x))
      ? String(x)
      : undefined;

/** Lo que la pantalla recibe de un movimiento. */
export const movimientoPublico = (m) => ({
  id: m.id,
  fecha: m.fecha,
  tipo: m.tipo,
  concepto: m.concepto,
  monto: Number(m.monto),
  cuenta: m.cuenta ?? null,
  cuentaDestino: m.cuenta_destino ?? null,
  bolsillo: m.bolsillo ?? null,
  creado: m.creado ?? null,
});

/**
 * Un traslado entre un bolsillo y una cuenta: `direccion` es `a_bolsillo`
 * (de la cuenta al bolsillo) o `de_bolsillo` (del bolsillo a la cuenta).
 * La cuenta puede faltar (plata sin cuenta).
 */
export function validarTrasladoBolsillo(c, hoy) {
  const t = {
    direccion: c?.direccion,
    monto: Number(c?.monto),
    cuenta: idCuenta(c?.cuenta),
    // Opcionales: el día del movimiento (por defecto hoy) y una nota.
    fecha: c?.fecha || hoy,
    nota: texto(c?.nota, 80),
  };
  if (!TIPOS_BOLSILLO.includes(t.direccion)) return { error: "direccion" };
  if (t.cuenta === undefined) return { error: "cuenta" };
  if (!esFecha(t.fecha) || t.fecha > hoy || t.fecha < "1990-01-01")
    return { error: "fecha" };
  if (!(t.monto > 0) || t.monto > 1e13) return { error: "monto" };
  t.monto = Math.round(t.monto * 100) / 100;
  return { traslado: t };
}

export function validarMovimiento(c, hoy) {
  const m = {
    fecha: c?.fecha,
    tipo: c?.tipo,
    concepto: texto(c?.concepto, 80),
    monto: Number(c?.monto),
    // La cuenta de donde salió o a donde llegó (opcional). En un traslado
    // es la cuenta de donde sale y `cuenta_destino` a donde llega.
    cuenta: idCuenta(c?.cuenta),
    cuenta_destino: c?.tipo === "traslado" ? idCuenta(c?.cuentaDestino) : null,
  };
  if (m.cuenta === undefined || m.cuenta_destino === undefined)
    return { error: "cuenta" };
  if (!esFecha(m.fecha) || m.fecha > hoy || m.fecha < "1990-01-01")
    return { error: "fecha" };
  if (!TIPOS_MOVIMIENTO.includes(m.tipo)) return { error: "tipo" };
  if (m.tipo === "traslado") {
    // Un traslado no es ingreso ni gasto: mueve plata entre dos cuentas.
    if (!m.cuenta || !m.cuenta_destino || m.cuenta === m.cuenta_destino)
      return { error: "cuentas" };
    m.concepto ||= "Traslado";
  }
  if (!m.concepto) return { error: "concepto" };
  if (!(m.monto > 0) || m.monto > 1e13) return { error: "monto" };
  m.monto = Math.round(m.monto * 100) / 100;
  return { movimiento: m };
}

export function validarRecordatorio(c) {
  const r = {
    titulo: texto(c?.titulo, 80),
    tipo: c?.tipo,
    monto:
      c?.monto === null || c?.monto === undefined || c?.monto === ""
        ? null
        : Number(c.monto),
    frecuencia: c?.frecuencia,
    fecha_inicio: c?.fechaInicio,
    dias_antes: Number(c?.diasAntes ?? 0),
    avisar_el_dia: c?.avisarElDia === true,
    activo: c?.activo !== false,
    notas: texto(c?.notas, 300) || null,
  };
  if (!r.titulo) return { error: "titulo" };
  if (!(r.tipo in TIPOS_RECORDATORIO)) return { error: "tipo" };
  if (r.monto !== null && (!(r.monto > 0) || r.monto > 1e13))
    return { error: "monto" };
  if (!(r.frecuencia in FRECUENCIAS)) return { error: "frecuencia" };
  if (!esFecha(r.fecha_inicio) || r.fecha_inicio < "2000-01-01")
    return { error: "fechaInicio" };
  if (!Number.isInteger(r.dias_antes) || r.dias_antes < 0 || r.dias_antes > 30)
    return { error: "diasAntes" };
  return { recordatorio: r };
}

/**
 * Un bolsillo: dónde tiene la persona su plata (cuenta de ahorros, CDT,
 * Nequi…), con el saldo que ella escribe y la tasa E.A. que le pagan.
 * `hoy` queda como fecha del saldo para estimar lo que ha rentado desde ahí.
 */
export const TIPOS_CUENTA = [
  "efectivo",
  "ahorros",
  "corriente",
  "billetera",
  "otra",
];

/**
 * Una cuenta de la persona (Efectivo, ahorros, Nequi…) con su banco, su
 * número y el saldo con que empezó a anotar; el saldo actual lo calcula la
 * pantalla con los movimientos de esa cuenta.
 */
export function validarCuenta(c) {
  const efectivo = c?.tipo === "efectivo";
  const d = {
    nombre: texto(c?.nombre, 60),
    tipo: c?.tipo,
    banco: efectivo ? "" : texto(c?.banco, 60),
    numero: efectivo ? "" : texto(c?.numero, 30),
    saldo_inicial: Number(c?.saldoInicial ?? 0),
  };
  if (!d.nombre) return { error: "nombre" };
  if (!TIPOS_CUENTA.includes(d.tipo)) return { error: "tipo" };
  if (!/^[0-9A-Za-z -]*$/.test(d.numero)) return { error: "numero" };
  if (!Number.isFinite(d.saldo_inicial) || Math.abs(d.saldo_inicial) > 1e13)
    return { error: "saldo" };
  d.saldo_inicial = Math.round(d.saldo_inicial * 100) / 100;
  return { cuenta: d };
}

export function validarBolsillo(c, hoy) {
  const b = {
    nombre: texto(c?.nombre, 60),
    saldo: Number(c?.saldo),
    tasa_ea: Number(c?.tasaEA ?? 0),
    saldo_fecha: hoy,
  };
  if (!b.nombre) return { error: "nombre" };
  if (!Number.isFinite(b.saldo) || b.saldo < 0 || b.saldo > 1e13)
    return { error: "saldo" };
  if (!Number.isFinite(b.tasa_ea) || b.tasa_ea < 0 || b.tasa_ea > 100)
    return { error: "tasa" };
  b.saldo = Math.round(b.saldo * 100) / 100;
  b.tasa_ea = Math.round(b.tasa_ea * 1000) / 1000;
  return { bolsillo: b };
}

const centavos = (n) => Math.round(n * 100) / 100;

/**
 * Liquidación diaria de un bolsillo, como las cuentas que pagan intereses
 * cada día (Nu, por ejemplo): al terminar cada día (a la medianoche de
 * Colombia) el interés de ese día se suma al saldo y desde ahí también
 * renta. `saldo_fecha` es el día desde el que falta liquidar; si quedaron
 * varios días sin liquidar se suman uno por uno.
 * Devuelve los cambios, o null si no hay nada que liquidar.
 */
export function liquidarBolsillo(b, hoy) {
  const desde = b.saldo_fecha;
  if (!desde || desde >= hoy) return null;
  const tasa = Number(b.tasa_ea ?? 0);
  const diaria = tasa > 0 ? Math.pow(1 + tasa / 100, 1 / 365) - 1 : 0;
  let saldo = Number(b.saldo);
  let rentado = Number(b.rentado ?? 0);
  let ultimo = 0;
  const dias = Math.round((aMs(hoy) - aMs(desde)) / MS_DIA);
  for (let i = 0; i < dias; i++) {
    ultimo = saldo > 0 ? centavos(saldo * diaria) : 0;
    saldo = centavos(saldo + ultimo);
    rentado = centavos(rentado + ultimo);
  }
  return {
    saldo,
    saldo_fecha: hoy,
    rentado,
    ultimo_rendimiento: ultimo,
  };
}

/** De qué es cada ingreso fijo del mes. Los egresos usan TIPOS_RECORDATORIO. */
export const CATEGORIAS_INGRESO = {
  salario: "Salario",
  ventas: "Ventas",
  honorarios: "Honorarios",
  arriendos: "Arriendos que recibo",
  pension: "Pensión",
  inversiones: "Inversiones",
  otro: "Otro ingreso",
};

/**
 * Una partida del presupuesto mensual: un ingreso o un egreso que se repite
 * cada mes (salario, arriendo, cuota del carro…), con el día del mes en que
 * llega o se paga. Un egreso con `recordar` tiene un recordatorio mensual
 * que el servidor crea y mantiene igual a la partida.
 */
export function validarPartida(c) {
  const p = {
    tipo: c?.tipo,
    categoria: c?.categoria,
    concepto: texto(c?.concepto, 80),
    monto: Number(c?.monto),
    dia:
      c?.dia === null || c?.dia === undefined || c?.dia === ""
        ? null
        : Number(c.dia),
    // "No tener en cuenta": queda guardada pero no suma en el presupuesto.
    excluida: c?.excluida === true,
  };
  const recordar = p.tipo === "egreso" && c?.recordar === true;
  const diasAntes = Number(c?.diasAntes ?? 3);
  if (!["ingreso", "egreso"].includes(p.tipo)) return { error: "tipo" };
  const categorias =
    p.tipo === "ingreso" ? CATEGORIAS_INGRESO : TIPOS_RECORDATORIO;
  if (!(p.categoria in categorias)) return { error: "categoria" };
  if (!p.concepto) return { error: "concepto" };
  if (!(p.monto > 0) || p.monto > 1e13) return { error: "monto" };
  p.monto = Math.round(p.monto * 100) / 100;
  if (p.dia !== null && (!Number.isInteger(p.dia) || p.dia < 1 || p.dia > 31))
    return { error: "dia" };
  if (recordar && p.dia === null) return { error: "dia" };
  if (!Number.isInteger(diasAntes) || diasAntes < 0 || diasAntes > 30)
    return { error: "diasAntes" };
  return { partida: p, recordar, diasAntes };
}

/** El próximo día `dia` del mes desde `hoy` (en meses cortos, el último). */
export function proximoDia(dia, hoy) {
  const [a, m, d] = hoy.split("-").map(Number);
  const fecha = (anio, mes) => {
    const ultimo = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
    return `${anio}-${String(mes).padStart(2, "0")}-${String(Math.min(dia, ultimo)).padStart(2, "0")}`;
  };
  const este = fecha(a, m);
  if (Number(este.slice(8)) >= d) return este;
  return m === 12 ? fecha(a + 1, 1) : fecha(a, m + 1);
}

// ---------------------------------------------------------------- fechas

const MS_DIA = 86_400_000;
const aMs = (f) => Date.parse(`${f}T00:00:00Z`);
const aFecha = (ms) => new Date(ms).toISOString().slice(0, 10);
export const sumarDias = (f, n) => aFecha(aMs(f) + n * MS_DIA);

function sumarMeses(f, n) {
  const [a, m, d] = f.split("-").map(Number);
  const fin = new Date(Date.UTC(a, m - 1 + n + 1, 0)).getUTCDate();
  return aFecha(Date.UTC(a, m - 1 + n, Math.min(d, fin)));
}

const PASO = {
  semanal: [7, 0],
  quincenal: [15, 0],
  mensual: [0, 1],
  bimestral: [0, 2],
  trimestral: [0, 3],
  semestral: [0, 6],
  anual: [0, 12],
};

/**
 * La primera fecha de pago en `desde` o después. Las mensuales cuentan
 * desde la fecha de inicio (un 31 cae el último día de los meses cortos y
 * vuelve al 31). Una sola vez: la fecha, o null si ya pasó.
 */
export function siguientePago(inicio, frecuencia, desde) {
  if (inicio >= desde) return inicio;
  if (frecuencia === "una_vez" || !PASO[frecuencia]) return null;
  const [dias, meses] = PASO[frecuencia];
  if (dias) {
    const saltos = Math.ceil((aMs(desde) - aMs(inicio)) / (dias * MS_DIA));
    return sumarDias(inicio, saltos * dias);
  }
  const [a0, m0] = inicio.split("-").map(Number);
  const [a1, m1] = desde.split("-").map(Number);
  let n = Math.max(0, Math.floor(((a1 - a0) * 12 + (m1 - m0)) / meses));
  let f = sumarMeses(inicio, n * meses);
  while (f < desde) f = sumarMeses(inicio, ++n * meses);
  return f;
}

/**
 * Qué aviso le toca hoy a un recordatorio: "antes" (faltan `dias_antes`
 * días o menos y no se ha mandado para este pago), "dia" (hoy es el pago y
 * pidió aviso ese día) o null.
 */
export function avisoPendiente(r, hoy) {
  if (!r.activo) return null;
  const pago = siguientePago(r.fecha_inicio, r.frecuencia, hoy);
  if (!pago) return null;
  if (pago === hoy && r.avisar_el_dia && r.dias_antes > 0) {
    return r.avisado_dia_para === pago ? null : { pago, cual: "dia" };
  }
  if (sumarDias(pago, -r.dias_antes) <= hoy && r.avisado_para !== pago) {
    return { pago, cual: "antes" };
  }
  return null;
}

// ---------------------------------------------------------------- Directus

/** Almacén en Directus con el token del "Servidor presupuesto". */
export function almacenDirectus(token = process.env.PRESUPUESTO_TOKEN) {
  async function api(metodo, ruta, cuerpo) {
    if (!token) throw new Error("Falta PRESUPUESTO_TOKEN");
    const r = await fetch(DIRECTUS + ruta, {
      method: metodo,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(cuerpo ? { "Content-Type": "application/json" } : {}),
      },
      body: cuerpo ? JSON.stringify(cuerpo) : undefined,
      signal: AbortSignal.timeout(15_000),
    });
    if (r.status === 204) return null;
    const t = await r.text();
    if (!r.ok) {
      const e = new Error(
        `Directus ${r.status} en ${metodo} ${ruta.split("?")[0]}: ${t.slice(0, 200)}`,
      );
      e.status = r.status;
      throw e;
    }
    return t ? JSON.parse(t).data : null;
  }
  const filtro = (f) => encodeURIComponent(JSON.stringify(f));
  const uno = async (col, f) =>
    (await api("GET", `/items/${col}?limit=1&filter=${filtro(f)}`))[0] ?? null;
  const num = (x) => (x == null ? x : Number(x));
  // `creado` es la fecha y hora en que se anotó: ordena los del mismo día.
  const mov = ({ date_created, ...m }) => ({
    ...m,
    monto: num(m.monto),
    creado: date_created ?? null,
  });
  const rec = (r) => ({ ...r, monto: num(r.monto) });
  const bol = (b) => ({
    ...b,
    saldo: num(b.saldo),
    tasa_ea: num(b.tasa_ea),
    rentado: num(b.rentado) ?? 0,
    ultimo_rendimiento: num(b.ultimo_rendimiento) ?? 0,
  });
  const usu = (u) => u && { ...u, tasa_ea: num(u.tasa_ea) ?? 0 };
  const U = "usuarios_presupuesto";
  const M = "movimientos_presupuesto";
  const R = "recordatorios_presupuesto";
  const B = "bolsillos_presupuesto";
  const P = "partidas_presupuesto";
  const C = "cuentas_presupuesto";
  const CAMPOS_CUE = "id,nombre,tipo,banco,numero,saldo_inicial";
  const cue = (x) => ({ ...x, saldo_inicial: num(x.saldo_inicial) ?? 0 });
  const CAMPOS_PAR =
    "id,tipo,categoria,concepto,monto,dia,recordatorio,excluida";
  const par = (x) => ({ ...x, monto: num(x.monto), dia: num(x.dia) });
  const CAMPOS_BOL =
    "id,nombre,saldo,tasa_ea,saldo_fecha,rentado,ultimo_rendimiento";
  const CAMPOS_MOV =
    "id,fecha,tipo,concepto,monto,cuenta,cuenta_destino,bolsillo,date_created";
  const CAMPOS_REC =
    "id,titulo,tipo,monto,frecuencia,fecha_inicio,dias_antes,avisar_el_dia,activo,notas,avisado_para,avisado_dia_para";
  return {
    usuarioPorCorreo: async (correo) =>
      usu(await uno(U, { correo: { _eq: correo } })),
    usuarioPorDocumento: async (tipo, numero) =>
      usu(
        await uno(U, {
          tipo_documento: { _eq: tipo },
          documento: { _eq: numero },
        }),
      ),
    usuarioPorToken: async (hash) =>
      usu(await uno(U, { token_hash: { _eq: hash } })),
    usuario: async (id) =>
      usu(
        await api("GET", `/items/${U}/${encodeURIComponent(id)}`).catch((e) => {
          // Directus responde 403 cuando el registro no existe.
          if (e.status === 403 || e.status === 404) return null;
          throw e;
        }),
      ),
    crearUsuario: async (d) => usu(await api("POST", `/items/${U}`, d)),
    cambiarUsuario: (id, d) =>
      api("PATCH", `/items/${U}/${encodeURIComponent(id)}`, d),
    borrarUsuario: async (id) => {
      // Primero lo de la persona (las relaciones también borran en cascada).
      for (const col of [M, R, B, P, C]) {
        const ids = (
          await api(
            "GET",
            `/items/${col}?limit=-1&fields=id&filter=${filtro({ usuario: { _eq: id } })}`,
          )
        ).map((x) => x.id);
        if (ids.length) await api("DELETE", `/items/${col}`, ids);
      }
      await api("DELETE", `/items/${U}/${encodeURIComponent(id)}`);
    },
    movimientos: async (usuario) =>
      (
        await api(
          "GET",
          `/items/${M}?limit=-1&fields=${CAMPOS_MOV}&sort=fecha,date_created&filter=${filtro({ usuario: { _eq: usuario } })}`,
        )
      ).map(mov),
    contarMovimientos: async (usuario) =>
      Number(
        (
          await api(
            "GET",
            `/items/${M}?aggregate[count]=id&filter=${filtro({ usuario: { _eq: usuario } })}`,
          )
        )[0]?.count?.id ?? 0,
      ),
    crearMovimiento: async (d) =>
      mov(await api("POST", `/items/${M}?fields=${CAMPOS_MOV}`, d)),
    movimientoDe: (usuario, id) =>
      uno(M, { id: { _eq: id }, usuario: { _eq: usuario } }),
    cambiarMovimiento: async (id, d) =>
      mov(
        await api(
          "PATCH",
          `/items/${M}/${encodeURIComponent(id)}?fields=${CAMPOS_MOV}`,
          d,
        ),
      ),
    borrarMovimiento: (id) =>
      api("DELETE", `/items/${M}/${encodeURIComponent(id)}`),
    recordatorios: async (usuario) =>
      (
        await api(
          "GET",
          `/items/${R}?limit=-1&fields=${CAMPOS_REC}&sort=fecha_inicio&filter=${filtro({ usuario: { _eq: usuario } })}`,
        )
      ).map(rec),
    recordatorioDe: (usuario, id) =>
      uno(R, { id: { _eq: id }, usuario: { _eq: usuario } }),
    crearRecordatorio: async (d) =>
      rec(await api("POST", `/items/${R}?fields=${CAMPOS_REC}`, d)),
    cambiarRecordatorio: async (id, d) =>
      rec(
        await api(
          "PATCH",
          `/items/${R}/${encodeURIComponent(id)}?fields=${CAMPOS_REC}`,
          d,
        ),
      ),
    borrarRecordatorio: (id) =>
      api("DELETE", `/items/${R}/${encodeURIComponent(id)}`),
    cuentas: async (usuario) =>
      (
        await api(
          "GET",
          `/items/${C}?limit=-1&fields=${CAMPOS_CUE}&sort=date_created&filter=${filtro({ usuario: { _eq: usuario } })}`,
        )
      ).map(cue),
    cuentaDe: (usuario, id) =>
      uno(C, { id: { _eq: id }, usuario: { _eq: usuario } }),
    crearCuenta: async (d) =>
      cue(await api("POST", `/items/${C}?fields=${CAMPOS_CUE}`, d)),
    cambiarCuenta: async (id, d) =>
      cue(
        await api(
          "PATCH",
          `/items/${C}/${encodeURIComponent(id)}?fields=${CAMPOS_CUE}`,
          d,
        ),
      ),
    // Los movimientos de la cuenta quedan sin cuenta (on_delete SET NULL).
    borrarCuenta: (id) =>
      api("DELETE", `/items/${C}/${encodeURIComponent(id)}`),
    bolsillos: async (usuario) =>
      (
        await api(
          "GET",
          `/items/${B}?limit=-1&fields=${CAMPOS_BOL}&sort=date_created&filter=${filtro({ usuario: { _eq: usuario } })}`,
        )
      ).map(bol),
    bolsilloDe: (usuario, id) =>
      uno(B, { id: { _eq: id }, usuario: { _eq: usuario } }),
    crearBolsillo: async (d) =>
      bol(await api("POST", `/items/${B}?fields=${CAMPOS_BOL}`, d)),
    cambiarBolsillo: async (id, d) =>
      bol(
        await api(
          "PATCH",
          `/items/${B}/${encodeURIComponent(id)}?fields=${CAMPOS_BOL}`,
          d,
        ),
      ),
    borrarBolsillo: (id) =>
      api("DELETE", `/items/${B}/${encodeURIComponent(id)}`),
    /** Los bolsillos con días sin liquidar (de todas las cuentas). */
    bolsillosPorLiquidar: async (hoy) =>
      (
        await api(
          "GET",
          `/items/${B}?limit=-1&fields=${CAMPOS_BOL}&filter=${filtro({ saldo_fecha: { _lt: hoy }, tasa_ea: { _gt: 0 }, saldo: { _gt: 0 } })}`,
        )
      ).map(bol),
    /**
     * Guarda la liquidación solo si nadie la guardó antes (`saldo_fecha`
     * sigue siendo `fechaAnterior`); así no se suma dos veces el mismo día.
     */
    guardarLiquidacion: async (id, fechaAnterior, cambios) =>
      (
        await api("PATCH", `/items/${B}?fields=id`, {
          query: {
            filter: {
              id: { _eq: id },
              saldo_fecha: { _eq: fechaAnterior },
            },
          },
          data: cambios,
        })
      ).length > 0,
    partidas: async (usuario) =>
      (
        await api(
          "GET",
          `/items/${P}?limit=-1&fields=${CAMPOS_PAR}&sort=date_created&filter=${filtro({ usuario: { _eq: usuario } })}`,
        )
      ).map(par),
    partidaDe: (usuario, id) =>
      uno(P, { id: { _eq: id }, usuario: { _eq: usuario } }),
    crearPartida: async (d) =>
      par(await api("POST", `/items/${P}?fields=${CAMPOS_PAR}`, d)),
    cambiarPartida: async (id, d) =>
      par(
        await api(
          "PATCH",
          `/items/${P}/${encodeURIComponent(id)}?fields=${CAMPOS_PAR}`,
          d,
        ),
      ),
    borrarPartida: (id) =>
      api("DELETE", `/items/${P}/${encodeURIComponent(id)}`),
    /** Borra las cuentas sin confirmar creadas antes de `fecha` (ISO). */
    borrarSinConfirmar: async (fecha) => {
      const ids = (
        await api(
          "GET",
          `/items/${U}?limit=-1&fields=id&filter=${filtro({ estado: { _eq: "pendiente" }, date_created: { _lt: fecha } })}`,
        )
      ).map((x) => x.id);
      if (ids.length) await api("DELETE", `/items/${U}`, ids);
      return ids.length;
    },
    /** Los activos de cuentas activas, con el nombre y correo del dueño. */
    recordatoriosActivos: async () =>
      (
        await api(
          "GET",
          `/items/${R}?limit=-1&fields=${CAMPOS_REC},usuario.id,usuario.nombre,usuario.correo,usuario.estado&filter=${filtro({ activo: { _eq: true }, usuario: { estado: { _eq: "activo" } } })}`,
        )
      ).map(rec),
  };
}

// ---------------------------------------------------------------- correos

const pesos = (n) =>
  "$" + new Intl.NumberFormat("es-CO", { maximumFractionDigits: 0 }).format(n);

const FECHA_LARGA = new Intl.DateTimeFormat("es-CO", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
export const fechaLarga = (f) => FECHA_LARGA.format(new Date(`${f}T00:00:00Z`));

/**
 * Correo con el formato de Credimetría: logo, título, párrafos (HTML ya
 * escapado), botón opcional y pie.
 */
export function plantillaCorreo(
  { to, subject, previa, titulo, parrafos, boton, pie, texto: plano },
  logo = logoCorreo(),
) {
  const azul = "#0b4f8c";
  const tinta = "#1b2733";
  const srcLogo = logo ? `cid:${CID_LOGO}` : `${SITIO}/correo/credimetria.png`;
  const html = `<!doctype html>
<html lang="es">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapar(subject)}</title></head>
<body style="margin:0;padding:0;background:#eef3f8">
  <div style="display:none;max-height:0;overflow:hidden">${escapar(previa)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef3f8">
    <tr><td align="center" style="padding:24px 12px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:12px;overflow:hidden">
        <tr><td style="padding:24px 32px;border-bottom:4px solid ${azul}">
          <a href="${SITIO}"><img src="${srcLogo}" width="190" alt="Credimetría" style="display:block;border:0;width:190px;height:auto"></a>
        </td></tr>
        <tr><td style="padding:32px 32px 8px">
          <h1 style="margin:0 0 12px;font:bold 22px/1.3 Arial,sans-serif;color:${tinta}">${escapar(titulo)}</h1>
          ${parrafos.map((p) => `<p style="margin:0 0 16px;font:15px/1.6 Arial,sans-serif;color:${tinta}">${p}</p>`).join("\n          ")}
        </td></tr>
        ${
          boton
            ? `<tr><td style="padding:0 32px 28px">
          <a href="${escapar(boton.url)}" style="display:inline-block;background:${azul};color:#ffffff;font:bold 16px Arial,sans-serif;text-decoration:none;padding:14px 28px;border-radius:10px">${escapar(boton.texto)}</a>
        </td></tr>`
            : ""
        }
        <tr><td style="padding:20px 32px;background:#0b2a4a;font:12px/1.6 Arial,sans-serif;color:#c9d6e3">
          ${pie} <a href="${SITIO}/politica-de-datos" style="color:#ffffff">Política de tratamiento de datos</a>.
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
  return {
    to,
    subject,
    html,
    text: plano,
    ...(logo && {
      attachments: [
        {
          filename: "credimetria.png",
          content: logo,
          contentType: "image/png",
          cid: CID_LOGO,
          contentDisposition: "inline",
        },
      ],
    }),
  };
}

const PIE_CUENTA =
  "Recibes este correo porque tienes una cuenta en Mi presupuesto de Credimetría.";

export function correoConfirmar(u, token) {
  const url = `${SITIO}/mi-presupuesto/confirmar?token=${token}`;
  return plantillaCorreo({
    to: u.correo,
    subject: "Confirma tu cuenta de Mi presupuesto",
    previa: "Un clic y listo: ya puedes organizar tu presupuesto.",
    titulo: `Hola, ${u.nombre}: confirma tu cuenta`,
    parrafos: [
      "Gracias por registrarte en <b>Mi presupuesto</b> de Credimetría. Confirma tu correo para empezar a anotar tus movimientos, ver cuánto te renta tu dinero y crear recordatorios de pago.",
      "El enlace vence en 48 horas. Si no fuiste tú, ignora este correo y no se crea nada.",
    ],
    boton: { url, texto: "Confirmar mi cuenta" },
    pie: "Recibes este correo porque alguien se registró con esta dirección en Mi presupuesto de Credimetría.",
    texto: [
      `Hola, ${u.nombre}: confirma tu cuenta de Mi presupuesto.`,
      "",
      `Abre este enlace (vence en 48 horas): ${url}`,
      "",
      "Si no fuiste tú, ignora este correo.",
      "— Equipo de Credimetría",
    ].join("\n"),
  });
}

export function correoRestablecer(u, token) {
  const url = `${SITIO}/mi-presupuesto/restablecer?token=${token}`;
  return plantillaCorreo({
    to: u.correo,
    subject: "Cambia tu contraseña de Mi presupuesto",
    previa: "Pediste cambiar tu contraseña.",
    titulo: `Hola, ${u.nombre}: cambia tu contraseña`,
    parrafos: [
      "Pediste cambiar la contraseña de tu cuenta de Mi presupuesto. Usa el botón para poner una nueva.",
      "El enlace vence en 2 horas. Si no lo pediste, ignora este correo: tu contraseña sigue igual.",
    ],
    boton: { url, texto: "Poner una contraseña nueva" },
    pie: PIE_CUENTA,
    texto: [
      `Hola, ${u.nombre}: pediste cambiar tu contraseña de Mi presupuesto.`,
      "",
      `Abre este enlace (vence en 2 horas): ${url}`,
      "",
      "Si no lo pediste, ignora este correo.",
      "— Equipo de Credimetría",
    ].join("\n"),
  });
}

export function correoRecordatorio(r, usuario, pago, hoy) {
  const faltan = Math.round((aMs(pago) - aMs(hoy)) / MS_DIA);
  const cuando =
    faltan <= 0 ? "hoy" : faltan === 1 ? "mañana" : `en ${faltan} días`;
  const tipo = TIPOS_RECORDATORIO[r.tipo] ?? "Pago";
  const monto = r.monto ? ` por ${pesos(r.monto)}` : "";
  const url = `${SITIO}/mi-presupuesto/recordatorios`;
  return plantillaCorreo({
    to: usuario.correo,
    subject: `Recordatorio: ${r.titulo} vence ${cuando}`,
    previa: `${tipo}${monto}: ${fechaLarga(pago)}.`,
    titulo: `Hola, ${usuario.nombre}: ${r.titulo} vence ${cuando}`,
    parrafos: [
      `Te recordamos pagar <b>${escapar(r.titulo)}</b>${escapar(monto)} el <b>${escapar(fechaLarga(pago))}</b>.`,
      `<span style="color:#5b6b7b">${escapar(tipo)} · ${escapar(FRECUENCIAS[r.frecuencia] ?? "")}</span>`,
      ...(r.notas ? [escapar(r.notas)] : []),
      "Pagar a tiempo evita intereses de mora y reportes en las centrales de riesgo.",
    ],
    boton: { url, texto: "Ver mis recordatorios" },
    pie: `${PIE_CUENTA} Puedes cambiar o quitar este recordatorio en Mi presupuesto.`,
    texto: [
      `Hola, ${usuario.nombre}: ${r.titulo} vence ${cuando}.`,
      "",
      `Pagar ${r.titulo}${monto} el ${fechaLarga(pago)}.`,
      ...(r.notas ? ["", r.notas] : []),
      "",
      `Tus recordatorios: ${url}`,
      "— Equipo de Credimetría",
    ].join("\n"),
  });
}

// ---------------------------------------------------------------- recordatorios

/**
 * Manda los avisos que tocan hoy y los marca como enviados. Solo entre las
 * 7 a. m. y las 9 p. m. de Colombia. Devuelve cuántos mandó.
 */
export async function revisarRecordatorios({
  almacen,
  mandar = mandarCorreo,
  ahora = new Date(),
}) {
  const { hoy, hora } = ahoraColombia(ahora);
  if (hora < 7 || hora >= 21) return 0;
  let enviados = 0;
  for (const r of await almacen.recordatoriosActivos()) {
    const aviso = avisoPendiente(r, hoy);
    if (!aviso || !r.usuario?.correo) continue;
    // Se marca antes de mandar: si el correo falla no se repite cada hora.
    await almacen.cambiarRecordatorio(
      r.id,
      aviso.cual === "dia"
        ? { avisado_dia_para: aviso.pago }
        : { avisado_para: aviso.pago },
    );
    await mandar(correoRecordatorio(r, r.usuario, aviso.pago, hoy));
    enviados++;
  }
  return enviados;
}

/** Las cuentas sin confirmar se borran a los 7 días (lo dice la política). */
export async function limpiarSinConfirmar(almacen, ahora = new Date()) {
  const n = await almacen.borrarSinConfirmar(
    new Date(ahora.getTime() - 7 * MS_DIA).toISOString(),
  );
  if (n) console.log(`Presupuesto: ${n} cuenta(s) sin confirmar borrada(s).`);
  return n;
}

// ---------------------------------------------------------------- rutas

function limitador(maximo, ventanaMs) {
  const marcas = new Map();
  return (clave) => {
    const ahora = Date.now();
    const lista = (marcas.get(clave) ?? []).filter(
      (t) => ahora - t < ventanaMs,
    );
    if (lista.length >= maximo) return false;
    lista.push(ahora);
    marcas.set(clave, lista);
    if (marcas.size > 10_000) marcas.clear();
    return true;
  };
}

const ipDe = (req) =>
  req.get("cf-connecting-ip") ??
  req.get("x-forwarded-for")?.split(",")[0].trim() ??
  req.socket.remoteAddress ??
  null;

/** Lo que el navegador ve de la cuenta (nunca la clave ni los tokens). */
const cuentaPublica = (u) => ({
  nombre: u.nombre,
  apellido: u.apellido,
  correo: u.correo,
  tipoDocumento: u.tipo_documento,
  documento: u.documento,
  tasaEA: Number(u.tasa_ea ?? 0),
});

const recordatorioPublico = (r) => ({
  id: r.id,
  titulo: r.titulo,
  tipo: r.tipo,
  monto: r.monto,
  frecuencia: r.frecuencia,
  fechaInicio: r.fecha_inicio,
  diasAntes: r.dias_antes,
  avisarElDia: r.avisar_el_dia,
  activo: r.activo,
  notas: r.notas,
});

const bolsilloPublico = (b) => ({
  id: b.id,
  nombre: b.nombre,
  saldo: Number(b.saldo),
  tasaEA: Number(b.tasa_ea ?? 0),
  saldoFecha: b.saldo_fecha,
  rentado: Number(b.rentado ?? 0),
  ultimoRendimiento: Number(b.ultimo_rendimiento ?? 0),
});

/**
 * El saldo de una cuenta: el saldo con que empezó más lo que le entró menos
 * lo que salió (ingresos, gastos, traslados y lo que va o viene de los
 * bolsillos). `sin` es el id de un movimiento que no se cuenta.
 */
export function saldoCuenta(cuenta, movimientos, sin = null) {
  if (!cuenta) return 0;
  let saldo = Number(cuenta.saldo_inicial ?? 0);
  for (const m of movimientos) {
    if (m.id === sin) continue;
    const monto = Number(m.monto);
    if (m.tipo === "traslado") {
      if (m.cuenta === cuenta.id) saldo -= monto;
      if (m.cuenta_destino === cuenta.id) saldo += monto;
    } else if (m.cuenta === cuenta.id) {
      saldo +=
        m.tipo === "ingreso" || m.tipo === "de_bolsillo" ? monto : -monto;
    }
  }
  return centavos(saldo);
}

/** Liquida un bolsillo si le faltan días y devuelve cómo quedó. */
async function alDia(almacen, b, hoy) {
  const cambios = liquidarBolsillo(b, hoy);
  if (!cambios) return b;
  await almacen.guardarLiquidacion(b.id, b.saldo_fecha, cambios);
  return { ...b, ...cambios };
}

/**
 * Liquida todos los bolsillos con días pendientes (corre cada hora con los
 * recordatorios, así la liquidación de la noche queda guardada aunque la
 * persona no entre). Devuelve cuántos liquidó.
 */
export async function liquidarBolsillos({ almacen, ahora = new Date() }) {
  const { hoy } = ahoraColombia(ahora);
  let n = 0;
  for (const b of await almacen.bolsillosPorLiquidar(hoy)) {
    const cambios = liquidarBolsillo(b, hoy);
    if (
      cambios &&
      (await almacen.guardarLiquidacion(b.id, b.saldo_fecha, cambios))
    )
      n++;
  }
  return n;
}

/** La partida como la ve el navegador, con su recordatorio si existe. */
const partidaPublica = (p, rec) => ({
  id: p.id,
  tipo: p.tipo,
  categoria: p.categoria,
  concepto: p.concepto,
  monto: Number(p.monto),
  dia: p.dia == null ? null : Number(p.dia),
  excluida: p.excluida === true,
  recordar: !!rec,
  diasAntes: rec ? Number(rec.dias_antes) : 3,
  recordatorio: rec ? rec.id : null,
});

/**
 * /api/presupuesto/*. `almacen`, `mandar`, `verificar` y `secreto` se
 * cambian en las pruebas; `revisarCada` (ms) en 0 no revisa recordatorios.
 */
export function rutasPresupuesto(
  app,
  {
    almacen = almacenDirectus(),
    mandar = mandarCorreo,
    verificar = verificarTurnstile,
    secreto = process.env.SESION_SECRETO,
    token = process.env.PRESUPUESTO_TOKEN,
    revisarCada = 60 * 60_000,
    ahora = () => new Date(),
  } = {},
) {
  const listo = !!token && typeof secreto === "string" && secreto.length >= 32;
  console.log(
    listo
      ? "Mi presupuesto: listo."
      : `Mi presupuesto: APAGADO (falta ${[!token && "PRESUPUESTO_TOKEN", !(secreto?.length >= 32) && "SESION_SECRETO"].filter(Boolean).join(" y ")}).`,
  );

  const limiteRegistro = limitador(5, 10 * 60_000);
  const limiteEntrar = limitador(10, 10 * 60_000);
  const limiteCorreo = limitador(5, 15 * 60_000);
  const limiteOlvide = limitador(5, 10 * 60_000);

  const r = express.Router();
  r.use(express.json({ limit: "20kb" }));
  r.use((req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (!listo) {
      return res
        .status(503)
        .json({ error: "Mi presupuesto no está disponible por ahora." });
    }
    // Contra CSRF: solo JSON y, si el navegador manda Origin, el mismo sitio.
    if (req.method !== "GET") {
      const origen = req.get("origin");
      if (origen) {
        let host = "";
        try {
          host = new URL(origen).host;
        } catch {
          // Origin raro: se rechaza abajo.
        }
        const propio = req.get("x-forwarded-host") ?? req.get("host");
        if (host !== propio)
          return res.status(403).json({ error: "Origen no permitido." });
      }
      // Con cuerpo, solo JSON (un formulario de otro sitio no puede mandarlo).
      const conCuerpo = Number(req.get("content-length") ?? 0) > 0;
      if (conCuerpo && !req.is("application/json")) {
        return res.status(415).json({ error: "Se espera JSON." });
      }
    }
    next();
  });

  const ponerSesion = (res, u) => {
    const valor = firmarSesion(
      { u: u.id, s: u.sesion_version ?? 1, v: Date.now() + DURACION_SESION_MS },
      secreto,
    );
    res.cookie(COOKIE, valor, {
      httpOnly: true,
      secure:
        process.env.NODE_ENV === "production" || SITIO.startsWith("https"),
      sameSite: "lax",
      path: "/api/presupuesto",
      maxAge: DURACION_SESION_MS,
    });
  };
  const quitarSesion = (res) =>
    res.clearCookie(COOKIE, { path: "/api/presupuesto" });

  /** Pide sesión: deja la cuenta en req.usuario o responde 401. */
  const conSesion = async (req, res, next) => {
    const s = leerSesion(leerCookie(req, COOKIE), secreto);
    if (!s) return res.status(401).json({ error: "sesion" });
    try {
      const u = await almacen.usuario(s.u);
      if (!u || u.estado !== "activo" || (u.sesion_version ?? 1) !== s.s) {
        quitarSesion(res);
        return res.status(401).json({ error: "sesion" });
      }
      req.usuario = u;
      next();
    } catch (e) {
      console.error("Presupuesto: no se pudo leer la sesión:", e.message);
      res.status(503).json({ error: "No pudimos cargar tu cuenta." });
    }
  };

  const envolver = (fn) => async (req, res) => {
    try {
      await fn(req, res);
    } catch (e) {
      console.error(`Presupuesto: falló ${req.method} ${req.path}:`, e.message);
      if (!res.headersSent)
        res
          .status(503)
          .json({ error: "No pudimos hacerlo; intenta de nuevo." });
    }
  };

  const mandarConfirmacion = async (u) => {
    const t = tokenNuevo();
    await almacen.cambiarUsuario(u.id, {
      token_hash: huella(t),
      token_tipo: "confirmar",
      token_vence: new Date(Date.now() + VIGENCIA_ENLACE_MS).toISOString(),
    });
    await mandar(correoConfirmar(u, t));
  };

  // ---- cuenta

  r.post(
    "/registro",
    envolver(async (req, res) => {
      const ip = ipDe(req);
      if (!limiteRegistro(ip))
        return res
          .status(429)
          .json({ error: "Demasiados intentos; espera unos minutos." });
      if (!(await verificar(req.body?.turnstileToken, ip)))
        return res.status(400).json({ error: "verificacion" });
      const v = validarRegistro(req.body);
      if (v.error) return res.status(400).json({ error: v.error });
      const { datos, clave } = v;

      const yaCorreo = await almacen.usuarioPorCorreo(datos.correo);
      if (yaCorreo) {
        // Si no la ha confirmado, se le vuelve a mandar el enlace.
        if (yaCorreo.estado === "pendiente") {
          await mandarConfirmacion(yaCorreo);
          return res.status(200).json({ ok: true, reenviado: true });
        }
        return res.status(409).json({ error: "existe" });
      }
      if (
        await almacen.usuarioPorDocumento(datos.tipo_documento, datos.documento)
      )
        return res.status(409).json({ error: "existe" });

      const u = await almacen.crearUsuario({
        ...datos,
        estado: "pendiente",
        clave_hash: await cifrarClave(clave),
        sesion_version: 1,
        tasa_ea: 0,
        autorizacion: {
          ...v.autorizacion,
          fecha: ahora().toISOString(),
          ip,
        },
      });
      res.status(201).json({ ok: true });
      console.log("Presupuesto: cuenta nueva (pendiente de confirmar).");
      await mandarConfirmacion(u);
    }),
  );

  r.post(
    "/confirmar",
    envolver(async (req, res) => {
      const t = typeof req.body?.token === "string" ? req.body.token : "";
      if (!t || t.length > 100)
        return res.status(400).json({ error: "enlace" });
      const u = await almacen.usuarioPorToken(huella(t));
      if (
        !u ||
        u.token_tipo !== "confirmar" ||
        Date.parse(u.token_vence) < Date.now()
      ) {
        return res.status(400).json({ error: "enlace" });
      }
      await almacen.cambiarUsuario(u.id, {
        estado: "activo",
        confirmado_en: ahora().toISOString(),
        token_hash: null,
        token_tipo: null,
        token_vence: null,
      });
      ponerSesion(res, u);
      res.json({ ok: true, cuenta: cuentaPublica(u) });
    }),
  );

  r.post(
    "/reenviar",
    envolver(async (req, res) => {
      const correo = normalizarCorreo(req.body?.correo);
      if (!limiteCorreo(`reenviar:${correo}`) || !limiteOlvide(ipDe(req)))
        return res
          .status(429)
          .json({ error: "Demasiados intentos; espera unos minutos." });
      const u =
        correoValido(correo) && (await almacen.usuarioPorCorreo(correo));
      if (u && u.estado === "pendiente") await mandarConfirmacion(u);
      // Igual para todos: no revela qué correos tienen cuenta.
      res.json({ ok: true });
    }),
  );

  r.post(
    "/entrar",
    envolver(async (req, res) => {
      const correo = normalizarCorreo(req.body?.correo);
      const clave = typeof req.body?.clave === "string" ? req.body.clave : "";
      if (!limiteEntrar(ipDe(req)) || !limiteCorreo(`entrar:${correo}`))
        return res
          .status(429)
          .json({ error: "Demasiados intentos; espera unos minutos." });
      const u =
        correoValido(correo) && (await almacen.usuarioPorCorreo(correo));
      const bien = await claveCorrecta(
        clave.slice(0, 200),
        u ? u.clave_hash : await hashFalso(),
      );
      if (!u || !bien || u.estado === "bloqueado")
        return res.status(401).json({ error: "datos" });
      if (u.estado !== "activo")
        return res.status(403).json({ error: "pendiente" });
      await almacen.cambiarUsuario(u.id, {
        ultimo_ingreso: ahora().toISOString(),
      });
      ponerSesion(res, u);
      res.json({ ok: true, cuenta: cuentaPublica(u) });
    }),
  );

  r.post("/salir", (req, res) => {
    quitarSesion(res);
    res.json({ ok: true });
  });

  r.post(
    "/olvide",
    envolver(async (req, res) => {
      const ip = ipDe(req);
      const correo = normalizarCorreo(req.body?.correo);
      if (!limiteOlvide(ip) || !limiteCorreo(`olvide:${correo}`))
        return res
          .status(429)
          .json({ error: "Demasiados intentos; espera unos minutos." });
      if (!(await verificar(req.body?.turnstileToken, ip)))
        return res.status(400).json({ error: "verificacion" });
      const u =
        correoValido(correo) && (await almacen.usuarioPorCorreo(correo));
      res.json({ ok: true }); // Igual para todos.
      if (u && u.estado !== "bloqueado") {
        const t = tokenNuevo();
        await almacen.cambiarUsuario(u.id, {
          token_hash: huella(t),
          token_tipo: "restablecer",
          token_vence: new Date(
            Date.now() + VIGENCIA_RESTABLECER_MS,
          ).toISOString(),
        });
        await mandar(correoRestablecer(u, t));
      }
    }),
  );

  r.post(
    "/restablecer",
    envolver(async (req, res) => {
      const t = typeof req.body?.token === "string" ? req.body.token : "";
      const clave = typeof req.body?.clave === "string" ? req.body.clave : "";
      if (clave.length < 8 || clave.length > 200)
        return res.status(400).json({ error: "clave" });
      const u =
        t && t.length < 100 && (await almacen.usuarioPorToken(huella(t)));
      if (
        !u ||
        u.token_tipo !== "restablecer" ||
        Date.parse(u.token_vence) < Date.now()
      ) {
        return res.status(400).json({ error: "enlace" });
      }
      const nueva = {
        ...u,
        estado: u.estado === "pendiente" ? "activo" : u.estado,
        sesion_version: (u.sesion_version ?? 1) + 1,
      };
      await almacen.cambiarUsuario(u.id, {
        clave_hash: await cifrarClave(clave),
        estado: nueva.estado,
        sesion_version: nueva.sesion_version,
        token_hash: null,
        token_tipo: null,
        token_vence: null,
      });
      if (nueva.estado === "activo") ponerSesion(res, nueva);
      res.json({ ok: true });
    }),
  );

  r.get(
    "/yo",
    conSesion,
    envolver(async (req, res) => {
      res.json({ cuenta: cuentaPublica(req.usuario) });
    }),
  );

  r.patch(
    "/yo",
    conSesion,
    envolver(async (req, res) => {
      const tasa = Number(req.body?.tasaEA);
      if (!(tasa >= 0 && tasa <= 100))
        return res.status(400).json({ error: "tasaEA" });
      await almacen.cambiarUsuario(req.usuario.id, {
        tasa_ea: Math.round(tasa * 1000) / 1000,
      });
      res.json({ ok: true });
    }),
  );

  /** Borra la cuenta y todo lo suyo (Ley 1581). Pide la contraseña. */
  r.post(
    "/borrar-cuenta",
    conSesion,
    envolver(async (req, res) => {
      const clave = typeof req.body?.clave === "string" ? req.body.clave : "";
      if (!(await claveCorrecta(clave.slice(0, 200), req.usuario.clave_hash)))
        return res.status(401).json({ error: "clave" });
      await almacen.borrarUsuario(req.usuario.id);
      quitarSesion(res);
      console.log("Presupuesto: una persona borró su cuenta.");
      res.json({ ok: true });
    }),
  );

  // ---- cuentas (Efectivo, ahorros, Nequi…)

  /** Sin cuenta vale; si trae una, tiene que ser de la persona. */
  const cuentaValida = async (usuario, id) =>
    id === null || !!(await almacen.cuentaDe(usuario, id));

  /**
   * Si de la cuenta no alcanza a salir `monto`, devuelve su saldo (lo
   * máximo que se puede pasar); si alcanza, null. Sin cuenta no se revisa.
   * `sin` es un movimiento que no se cuenta (el que se está editando).
   */
  const faltaSaldo = async (usuario, id, monto, sin = null) => {
    if (!id) return null;
    const saldo = saldoCuenta(
      await almacen.cuentaDe(usuario, id),
      await almacen.movimientos(usuario),
      sin,
    );
    return monto > saldo ? Math.max(0, saldo) : null;
  };

  const cuentaDineroPublica = (c) => ({
    id: c.id,
    nombre: c.nombre,
    tipo: c.tipo,
    banco: c.banco ?? "",
    numero: c.numero ?? "",
    saldoInicial: Number(c.saldo_inicial ?? 0),
  });

  r.get(
    "/cuentas",
    conSesion,
    envolver(async (req, res) => {
      res.json({
        cuentas: (await almacen.cuentas(req.usuario.id)).map(
          cuentaDineroPublica,
        ),
      });
    }),
  );

  r.post(
    "/cuentas",
    conSesion,
    envolver(async (req, res) => {
      const v = validarCuenta(req.body);
      if (v.error) return res.status(400).json({ error: v.error });
      if ((await almacen.cuentas(req.usuario.id)).length >= MAX_CUENTAS)
        return res.status(400).json({ error: "maximo" });
      const c = await almacen.crearCuenta({
        ...v.cuenta,
        usuario: req.usuario.id,
      });
      res.status(201).json({ cuenta: cuentaDineroPublica(c) });
    }),
  );

  r.patch(
    "/cuentas/:id",
    conSesion,
    envolver(async (req, res) => {
      if (!(await almacen.cuentaDe(req.usuario.id, req.params.id)))
        return res.status(404).json({ error: "No existe." });
      const v = validarCuenta(req.body);
      if (v.error) return res.status(400).json({ error: v.error });
      res.json({
        cuenta: cuentaDineroPublica(
          await almacen.cambiarCuenta(req.params.id, v.cuenta),
        ),
      });
    }),
  );

  r.delete(
    "/cuentas/:id",
    conSesion,
    envolver(async (req, res) => {
      if (!(await almacen.cuentaDe(req.usuario.id, req.params.id)))
        return res.status(404).json({ error: "No existe." });
      await almacen.borrarCuenta(req.params.id);
      res.json({ ok: true });
    }),
  );

  // ---- movimientos

  r.get(
    "/movimientos",
    conSesion,
    envolver(async (req, res) => {
      res.json({
        movimientos: (await almacen.movimientos(req.usuario.id)).map(
          movimientoPublico,
        ),
      });
    }),
  );

  r.post(
    "/movimientos",
    conSesion,
    envolver(async (req, res) => {
      const { hoy } = ahoraColombia(ahora());
      const v = validarMovimiento(req.body, hoy);
      if (v.error) return res.status(400).json({ error: v.error });
      if (
        !(await cuentaValida(req.usuario.id, v.movimiento.cuenta)) ||
        !(await cuentaValida(req.usuario.id, v.movimiento.cuenta_destino))
      )
        return res.status(400).json({ error: "cuenta" });
      if ((await almacen.contarMovimientos(req.usuario.id)) >= MAX_MOVIMIENTOS)
        return res.status(400).json({ error: "maximo" });
      // Un traslado no saca de la cuenta más de lo que tiene.
      if (v.movimiento.tipo === "traslado") {
        const saldo = await faltaSaldo(
          req.usuario.id,
          v.movimiento.cuenta,
          v.movimiento.monto,
        );
        if (saldo !== null)
          return res.status(400).json({ error: "saldoCuenta", saldo });
      }
      const m = await almacen.crearMovimiento({
        ...v.movimiento,
        usuario: req.usuario.id,
      });
      res.status(201).json({ movimiento: movimientoPublico(m) });
    }),
  );

  r.patch(
    "/movimientos/:id",
    conSesion,
    envolver(async (req, res) => {
      const actual = await almacen.movimientoDe(req.usuario.id, req.params.id);
      if (!actual) return res.status(404).json({ error: "No existe." });
      // Un traslado con un bolsillo no se edita: se borra y se hace otra vez.
      if (TIPOS_BOLSILLO.includes(actual.tipo))
        return res.status(400).json({ error: "bolsillo" });
      const { hoy } = ahoraColombia(ahora());
      const v = validarMovimiento(req.body, hoy);
      if (v.error) return res.status(400).json({ error: v.error });
      if (
        !(await cuentaValida(req.usuario.id, v.movimiento.cuenta)) ||
        !(await cuentaValida(req.usuario.id, v.movimiento.cuenta_destino))
      )
        return res.status(400).json({ error: "cuenta" });
      if (v.movimiento.tipo === "traslado") {
        const saldo = await faltaSaldo(
          req.usuario.id,
          v.movimiento.cuenta,
          v.movimiento.monto,
          actual.id,
        );
        if (saldo !== null)
          return res.status(400).json({ error: "saldoCuenta", saldo });
      }
      res.json({
        movimiento: movimientoPublico(
          await almacen.cambiarMovimiento(req.params.id, v.movimiento),
        ),
      });
    }),
  );

  r.delete(
    "/movimientos/:id",
    conSesion,
    envolver(async (req, res) => {
      const m = await almacen.movimientoDe(req.usuario.id, req.params.id);
      if (!m) return res.status(404).json({ error: "No existe." });
      // Al borrar un traslado con un bolsillo, el bolsillo vuelve a como
      // estaba (si todavía existe): lo que llegó se resta y lo que salió
      // se devuelve.
      let bolsillo = null;
      const b =
        TIPOS_BOLSILLO.includes(m.tipo) && m.bolsillo
          ? await almacen.bolsilloDe(req.usuario.id, m.bolsillo)
          : null;
      if (b) {
        const { hoy } = ahoraColombia(ahora());
        const base = await alDia(almacen, b, hoy);
        const monto = Number(m.monto);
        const saldo = centavos(
          Math.max(
            0,
            Number(base.saldo) + (m.tipo === "a_bolsillo" ? -monto : monto),
          ),
        );
        bolsillo = bolsilloPublico(
          await almacen.cambiarBolsillo(b.id, { saldo }),
        );
      }
      await almacen.borrarMovimiento(req.params.id);
      res.json({ ok: true, bolsillo });
    }),
  );

  // ---- recordatorios

  r.get(
    "/recordatorios",
    conSesion,
    envolver(async (req, res) => {
      const lista = await almacen.recordatorios(req.usuario.id);
      res.json({ recordatorios: lista.map(recordatorioPublico) });
    }),
  );

  r.post(
    "/recordatorios",
    conSesion,
    envolver(async (req, res) => {
      const v = validarRecordatorio(req.body);
      if (v.error) return res.status(400).json({ error: v.error });
      if (
        (await almacen.recordatorios(req.usuario.id)).length >=
        MAX_RECORDATORIOS
      )
        return res.status(400).json({ error: "maximo" });
      const nuevo = await almacen.crearRecordatorio({
        ...v.recordatorio,
        usuario: req.usuario.id,
      });
      res.status(201).json({ recordatorio: recordatorioPublico(nuevo) });
    }),
  );

  r.patch(
    "/recordatorios/:id",
    conSesion,
    envolver(async (req, res) => {
      const actual = await almacen.recordatorioDe(
        req.usuario.id,
        req.params.id,
      );
      if (!actual) return res.status(404).json({ error: "No existe." });
      const v = validarRecordatorio(req.body);
      if (v.error) return res.status(400).json({ error: v.error });
      const cambios = { ...v.recordatorio };
      // Si cambia la fecha o la frecuencia, los avisos empiezan de nuevo.
      if (
        actual.fecha_inicio !== cambios.fecha_inicio ||
        actual.frecuencia !== cambios.frecuencia ||
        Number(actual.dias_antes) !== cambios.dias_antes
      ) {
        cambios.avisado_para = null;
        cambios.avisado_dia_para = null;
      }
      const r2 = await almacen.cambiarRecordatorio(req.params.id, cambios);
      res.json({ recordatorio: recordatorioPublico(r2) });
    }),
  );

  r.delete(
    "/recordatorios/:id",
    conSesion,
    envolver(async (req, res) => {
      if (!(await almacen.recordatorioDe(req.usuario.id, req.params.id)))
        return res.status(404).json({ error: "No existe." });
      await almacen.borrarRecordatorio(req.params.id);
      res.json({ ok: true });
    }),
  );

  // ---- bolsillos

  r.get(
    "/bolsillos",
    conSesion,
    envolver(async (req, res) => {
      const { hoy } = ahoraColombia(ahora());
      const lista = await Promise.all(
        (await almacen.bolsillos(req.usuario.id)).map((b) =>
          alDia(almacen, b, hoy),
        ),
      );
      res.json({ bolsillos: lista.map(bolsilloPublico) });
    }),
  );

  r.post(
    "/bolsillos",
    conSesion,
    envolver(async (req, res) => {
      const { hoy } = ahoraColombia(ahora());
      const v = validarBolsillo(req.body, hoy);
      if (v.error) return res.status(400).json({ error: v.error });
      if ((await almacen.bolsillos(req.usuario.id)).length >= MAX_BOLSILLOS)
        return res.status(400).json({ error: "maximo" });
      // Si trae `cuenta` (un id o null = sin cuenta), el saldo sale de ahí:
      // queda anotado como un traslado de la cuenta al bolsillo.
      const desde = Object.hasOwn(req.body ?? {}, "cuenta");
      const cuenta = desde ? idCuenta(req.body.cuenta) : null;
      const conMovimiento = desde && v.bolsillo.saldo > 0;
      if (conMovimiento) {
        if (
          cuenta === undefined ||
          !(await cuentaValida(req.usuario.id, cuenta))
        )
          return res.status(400).json({ error: "cuenta" });
        if (
          (await almacen.contarMovimientos(req.usuario.id)) >= MAX_MOVIMIENTOS
        )
          return res.status(400).json({ error: "maximoMovimientos" });
        const saldo = await faltaSaldo(
          req.usuario.id,
          cuenta,
          v.bolsillo.saldo,
        );
        if (saldo !== null)
          return res.status(400).json({ error: "saldoCuenta", saldo });
      }
      const nuevo = await almacen.crearBolsillo({
        ...v.bolsillo,
        rentado: 0,
        ultimo_rendimiento: 0,
        usuario: req.usuario.id,
      });
      let movimiento = null;
      if (conMovimiento) {
        try {
          movimiento = movimientoPublico(
            await almacen.crearMovimiento({
              usuario: req.usuario.id,
              fecha: hoy,
              tipo: "a_bolsillo",
              concepto: texto(`Al bolsillo ${nuevo.nombre}`, 80),
              monto: v.bolsillo.saldo,
              cuenta,
              cuenta_destino: null,
              bolsillo: nuevo.id,
            }),
          );
        } catch (e) {
          // Sin el movimiento no queda el bolsillo a medias.
          await almacen.borrarBolsillo(nuevo.id).catch(() => {});
          throw e;
        }
      }
      res.status(201).json({ bolsillo: bolsilloPublico(nuevo), movimiento });
    }),
  );

  r.patch(
    "/bolsillos/:id",
    conSesion,
    envolver(async (req, res) => {
      const actual = await almacen.bolsilloDe(req.usuario.id, req.params.id);
      if (!actual) return res.status(404).json({ error: "No existe." });
      const { hoy } = ahoraColombia(ahora());
      const v = validarBolsillo(req.body, hoy);
      if (v.error) return res.status(400).json({ error: v.error });
      // Primero se liquidan los días pendientes con la tasa que tenía.
      const base = { ...actual, ...(liquidarBolsillo(actual, hoy) ?? {}) };
      const cambios = {
        ...v.bolsillo,
        saldo_fecha: base.saldo_fecha ?? hoy,
        rentado: Number(base.rentado ?? 0),
        ultimo_rendimiento: Number(base.ultimo_rendimiento ?? 0),
      };
      // Si la pantalla manda el saldo de antes de la liquidación (estaba
      // abierta desde ayer), no se pierde el interés de la noche.
      if (
        cambios.saldo === Number(actual.saldo) ||
        cambios.saldo === Number(base.saldo)
      )
        cambios.saldo = Number(base.saldo);
      const b2 = await almacen.cambiarBolsillo(req.params.id, cambios);
      res.json({ bolsillo: bolsilloPublico(b2) });
    }),
  );

  r.delete(
    "/bolsillos/:id",
    conSesion,
    envolver(async (req, res) => {
      if (!(await almacen.bolsilloDe(req.usuario.id, req.params.id)))
        return res.status(404).json({ error: "No existe." });
      await almacen.borrarBolsillo(req.params.id);
      res.json({ ok: true });
    }),
  );

  // Pasa plata entre un bolsillo y una cuenta (o la plata sin cuenta):
  // cambia el saldo del bolsillo y anota el movimiento en Movimientos.
  r.post(
    "/bolsillos/:id/traslado",
    conSesion,
    envolver(async (req, res) => {
      const b = await almacen.bolsilloDe(req.usuario.id, req.params.id);
      if (!b) return res.status(404).json({ error: "No existe." });
      const { hoy } = ahoraColombia(ahora());
      const v = validarTrasladoBolsillo(req.body, hoy);
      if (v.error) return res.status(400).json({ error: v.error });
      const { direccion, monto, cuenta, fecha, nota } = v.traslado;
      if (!(await cuentaValida(req.usuario.id, cuenta)))
        return res.status(400).json({ error: "cuenta" });
      if ((await almacen.contarMovimientos(req.usuario.id)) >= MAX_MOVIMIENTOS)
        return res.status(400).json({ error: "maximo" });
      // Primero se suman los intereses que falten, para mover lo que hay.
      const base = await alDia(almacen, b, hoy);
      const antes = Number(base.saldo);
      const sale = direccion === "de_bolsillo";
      if (sale && monto > antes)
        return res.status(400).json({ error: "saldo", saldo: antes });
      if (!sale) {
        const saldo = await faltaSaldo(req.usuario.id, cuenta, monto);
        if (saldo !== null)
          return res.status(400).json({ error: "saldoCuenta", saldo });
      }
      const b2 = await almacen.cambiarBolsillo(b.id, {
        saldo: centavos(sale ? antes - monto : antes + monto),
      });
      let m;
      try {
        m = await almacen.crearMovimiento({
          usuario: req.usuario.id,
          fecha,
          tipo: direccion,
          concepto:
            nota ||
            texto(
              sale
                ? `Desde el bolsillo ${b.nombre}`
                : `Al bolsillo ${b.nombre}`,
              80,
            ),
          monto,
          cuenta,
          cuenta_destino: null,
          bolsillo: b.id,
        });
      } catch (e) {
        // Si no se pudo anotar, el bolsillo queda como estaba.
        await almacen.cambiarBolsillo(b.id, { saldo: antes }).catch(() => {});
        throw e;
      }
      res.status(201).json({
        bolsillo: bolsilloPublico(b2),
        movimiento: movimientoPublico(m),
      });
    }),
  );

  // ---- presupuesto mensual (partidas)

  /** El recordatorio mensual de una partida de egreso. */
  const datosRecordatorio = (p, diasAntes, hoy) => ({
    titulo: p.concepto,
    tipo: p.categoria,
    monto: p.monto,
    frecuencia: "mensual",
    fecha_inicio: proximoDia(p.dia, hoy),
    dias_antes: diasAntes,
    avisar_el_dia: true,
    activo: true,
    notas: "Creado desde tu presupuesto mensual.",
  });

  /**
   * Deja el recordatorio de la partida como debe quedar: lo crea, lo cambia
   * o lo borra. Devuelve el recordatorio (o null).
   */
  async function sincronizarRecordatorio(usuario, partida, v, hoy, anterior) {
    const actual = partida.recordatorio
      ? await almacen.recordatorioDe(usuario, partida.recordatorio)
      : null;
    if (!v.recordar) {
      if (actual) await almacen.borrarRecordatorio(actual.id);
      return null;
    }
    const datos = datosRecordatorio(v.partida, v.diasAntes, hoy);
    if (!actual) {
      if ((await almacen.recordatorios(usuario)).length >= MAX_RECORDATORIOS)
        return null;
      return almacen.crearRecordatorio({ ...datos, usuario });
    }
    const cambios = {
      titulo: datos.titulo,
      tipo: datos.tipo,
      monto: datos.monto,
      dias_antes: datos.dias_antes,
    };
    // Solo si cambia el día se mueve la fecha y los avisos empiezan de nuevo.
    if (
      anterior?.dia !== v.partida.dia ||
      Number(actual.dias_antes) !== v.diasAntes
    ) {
      cambios.fecha_inicio = datos.fecha_inicio;
      cambios.avisado_para = null;
      cambios.avisado_dia_para = null;
    }
    return almacen.cambiarRecordatorio(actual.id, cambios);
  }

  r.get(
    "/partidas",
    conSesion,
    envolver(async (req, res) => {
      const [lista, recs] = await Promise.all([
        almacen.partidas(req.usuario.id),
        almacen.recordatorios(req.usuario.id),
      ]);
      const porId = new Map(recs.map((x) => [x.id, x]));
      res.json({
        partidas: lista.map((p) =>
          partidaPublica(p, p.recordatorio ? porId.get(p.recordatorio) : null),
        ),
      });
    }),
  );

  r.post(
    "/partidas",
    conSesion,
    envolver(async (req, res) => {
      const { hoy } = ahoraColombia(ahora());
      const v = validarPartida(req.body);
      if (v.error) return res.status(400).json({ error: v.error });
      if ((await almacen.partidas(req.usuario.id)).length >= MAX_PARTIDAS)
        return res.status(400).json({ error: "maximo" });
      let p = await almacen.crearPartida({
        ...v.partida,
        recordatorio: null,
        usuario: req.usuario.id,
      });
      const rec = await sincronizarRecordatorio(req.usuario.id, p, v, hoy);
      if (rec) p = await almacen.cambiarPartida(p.id, { recordatorio: rec.id });
      res.status(201).json({ partida: partidaPublica(p, rec) });
    }),
  );

  r.patch(
    "/partidas/:id",
    conSesion,
    envolver(async (req, res) => {
      const anterior = await almacen.partidaDe(req.usuario.id, req.params.id);
      if (!anterior) return res.status(404).json({ error: "No existe." });
      const { hoy } = ahoraColombia(ahora());
      const v = validarPartida(req.body);
      if (v.error) return res.status(400).json({ error: v.error });
      const anteriorDatos = {
        dia: anterior.dia == null ? null : Number(anterior.dia),
      };
      const rec = await sincronizarRecordatorio(
        req.usuario.id,
        anterior,
        v,
        hoy,
        anteriorDatos,
      );
      const p = await almacen.cambiarPartida(req.params.id, {
        ...v.partida,
        recordatorio: rec ? rec.id : null,
      });
      res.json({ partida: partidaPublica(p, rec) });
    }),
  );

  r.delete(
    "/partidas/:id",
    conSesion,
    envolver(async (req, res) => {
      const p = await almacen.partidaDe(req.usuario.id, req.params.id);
      if (!p) return res.status(404).json({ error: "No existe." });
      // El recordatorio que se creó desde la partida se va con ella.
      if (p.recordatorio) {
        const rec = await almacen.recordatorioDe(
          req.usuario.id,
          p.recordatorio,
        );
        if (rec) await almacen.borrarRecordatorio(rec.id);
      }
      await almacen.borrarPartida(req.params.id);
      res.json({ ok: true });
    }),
  );

  r.use((req, res) => res.status(404).json({ error: "No existe." }));
  app.use("/api/presupuesto", r);

  // ---- revisión de recordatorios cada hora
  if (listo && revisarCada > 0) {
    const revisar = () =>
      limpiarSinConfirmar(almacen, ahora())
        .then(() => liquidarBolsillos({ almacen, ahora: ahora() }))
        .then(
          (n) =>
            n && console.log(`Presupuesto: ${n} bolsillo(s) liquidado(s).`),
        )
        .then(() => revisarRecordatorios({ almacen, mandar, ahora: ahora() }))
        .then(
          (n) =>
            n && console.log(`Presupuesto: ${n} recordatorio(s) enviado(s).`),
        )
        .catch((e) =>
          console.error(
            "Presupuesto: no se pudieron revisar los recordatorios:",
            e.message,
          ),
        );
    setTimeout(revisar, 60_000).unref();
    setInterval(revisar, revisarCada).unref();
  }
}
