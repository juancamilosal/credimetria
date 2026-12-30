import assert from "node:assert/strict";
import { test } from "node:test";
import express from "express";
import {
  COOKIE,
  avisoPendiente,
  cifrarClave,
  claveCorrecta,
  correoRecordatorio,
  firmarSesion,
  leerSesion,
  limpiarSinConfirmar,
  revisarRecordatorios,
  rutasPresupuesto,
  siguientePago,
  validarRecordatorio,
  validarCuenta,
  proximoDia,
  liquidarBolsillo,
  liquidarBolsillos,
} from "../presupuesto.mjs";

const SECRETO = "s".repeat(40);

/** Almacén en memoria con la misma forma que el de Directus. */
function almacenMemoria() {
  const U = new Map();
  const M = new Map();
  const R = new Map();
  const B = new Map();
  const P = new Map();
  const C = new Map();
  let n = 0;
  const id = () => `id-${++n}`;
  const de = (mapa, usuario) =>
    [...mapa.values()].filter((x) => x.usuario === usuario);
  return {
    U,
    M,
    R,
    B,
    P,
    C,
    usuarioPorCorreo: async (c) =>
      [...U.values()].find((u) => u.correo === c) ?? null,
    usuarioPorDocumento: async (t, d) =>
      [...U.values()].find(
        (u) => u.tipo_documento === t && u.documento === d,
      ) ?? null,
    usuarioPorToken: async (h) =>
      [...U.values()].find((u) => u.token_hash === h) ?? null,
    usuario: async (i) => (U.has(i) ? { ...U.get(i) } : null),
    crearUsuario: async (d) => {
      const u = { id: id(), date_created: new Date().toISOString(), ...d };
      U.set(u.id, u);
      return { ...u };
    },
    cambiarUsuario: async (i, d) => Object.assign(U.get(i), d),
    borrarUsuario: async (i) => {
      U.delete(i);
      for (const m of de(M, i)) M.delete(m.id);
      for (const r of de(R, i)) R.delete(r.id);
      for (const b of de(B, i)) B.delete(b.id);
      for (const x of de(P, i)) P.delete(x.id);
    },
    movimientos: async (u) => de(M, u),
    contarMovimientos: async (u) => de(M, u).length,
    crearMovimiento: async (d) => {
      const m = { id: id(), creado: new Date().toISOString(), ...d };
      M.set(m.id, m);
      return m;
    },
    movimientoDe: async (u, i) => (M.get(i)?.usuario === u ? M.get(i) : null),
    cambiarMovimiento: async (i, d) => Object.assign(M.get(i), d),
    borrarMovimiento: async (i) => M.delete(i),
    recordatorios: async (u) => de(R, u),
    recordatorioDe: async (u, i) => (R.get(i)?.usuario === u ? R.get(i) : null),
    crearRecordatorio: async (d) => {
      const r = { id: id(), avisado_para: null, avisado_dia_para: null, ...d };
      R.set(r.id, r);
      return r;
    },
    cambiarRecordatorio: async (i, d) => Object.assign(R.get(i), d),
    borrarRecordatorio: async (i) => R.delete(i),
    cuentas: async (u) => de(C, u),
    cuentaDe: async (u, i) => (C.get(i)?.usuario === u ? C.get(i) : null),
    crearCuenta: async (d) => {
      const c = { id: id(), ...d };
      C.set(c.id, c);
      return c;
    },
    cambiarCuenta: async (i, d) => Object.assign(C.get(i), d),
    borrarCuenta: async (i) => {
      C.delete(i);
      for (const m of M.values()) {
        if (m.cuenta === i) m.cuenta = null;
        if (m.cuenta_destino === i) m.cuenta_destino = null;
      }
    },
    bolsillos: async (u) => de(B, u),
    bolsilloDe: async (u, i) => (B.get(i)?.usuario === u ? B.get(i) : null),
    crearBolsillo: async (d) => {
      const b = { id: id(), ...d };
      B.set(b.id, b);
      return b;
    },
    cambiarBolsillo: async (i, d) => Object.assign(B.get(i), d),
    borrarBolsillo: async (i) => {
      B.delete(i);
      for (const m of M.values()) if (m.bolsillo === i) m.bolsillo = null;
    },
    bolsillosPorLiquidar: async (hoy) =>
      [...B.values()].filter(
        (b) => b.saldo_fecha < hoy && b.tasa_ea > 0 && b.saldo > 0,
      ),
    guardarLiquidacion: async (i, fecha, d) => {
      if (B.get(i)?.saldo_fecha !== fecha) return false;
      Object.assign(B.get(i), d);
      return true;
    },
    partidas: async (u) => de(P, u),
    partidaDe: async (u, i) => (P.get(i)?.usuario === u ? P.get(i) : null),
    crearPartida: async (d) => {
      const x = { id: id(), ...d };
      P.set(x.id, x);
      return { ...x };
    },
    cambiarPartida: async (i, d) => ({ ...Object.assign(P.get(i), d) }),
    borrarPartida: async (i) => P.delete(i),
    borrarSinConfirmar: async (fecha) => {
      let n = 0;
      for (const u of [...U.values()]) {
        if (u.estado === "pendiente" && (u.date_created ?? "") < fecha) {
          U.delete(u.id);
          n++;
        }
      }
      return n;
    },
    recordatoriosActivos: async () =>
      [...R.values()]
        .filter((r) => r.activo && U.get(r.usuario)?.estado === "activo")
        .map((r) => ({ ...r, usuario: U.get(r.usuario) })),
  };
}

async function servidor(opciones = {}) {
  const almacen = almacenMemoria();
  const correos = [];
  const app = express();
  rutasPresupuesto(app, {
    almacen,
    mandar: async (c) => correos.push(c),
    verificar: async (t) => t === "token-bueno",
    secreto: SECRETO,
    token: "x",
    revisarCada: 0,
    ...opciones,
  });
  const srv = app.listen(0);
  const base = `http://127.0.0.1:${srv.address().port}/api/presupuesto`;
  let cookie = "";
  const pedir = async (metodo, ruta, cuerpo) => {
    const r = await fetch(base + ruta, {
      method: metodo,
      headers: {
        ...(cuerpo ? { "Content-Type": "application/json" } : {}),
        ...(cookie ? { Cookie: cookie } : {}),
      },
      body: cuerpo ? JSON.stringify(cuerpo) : undefined,
    });
    const puesta = r.headers.get("set-cookie");
    if (puesta)
      cookie = puesta.split(";")[0].endsWith("=") ? "" : puesta.split(";")[0];
    return { status: r.status, datos: await r.json().catch(() => null) };
  };
  return {
    almacen,
    correos,
    pedir,
    base,
    olvidarCookie: () => (cookie = ""),
    cerrar: () => srv.close(),
  };
}

const registro = (extra = {}) => ({
  nombre: "Laura",
  apellido: "Gómez",
  tipoDocumento: "CC",
  documento: "1.020.304.050",
  correo: "Laura@Correo.com",
  clave: "clave-segura",
  autorizacion: { texto: "Autorizo…", versionPolitica: "2026-12-17" },
  turnstileToken: "token-bueno",
  ...extra,
});

/** El token del enlace del último correo. */
const tokenDel = (correo) => correo.text.match(/token=([\w-]+)/)[1];

test("contraseñas con scrypt", async () => {
  const h = await cifrarClave("clave-segura");
  assert.match(h, /^scrypt\$/);
  assert.equal(await claveCorrecta("clave-segura", h), true);
  assert.equal(await claveCorrecta("otra", h), false);
  assert.equal(await claveCorrecta("x", "basura"), false);
});

test("sesión firmada: vence y no se puede cambiar", () => {
  const v = firmarSesion({ u: "a", s: 1, v: Date.now() + 1000 }, SECRETO);
  assert.equal(leerSesion(v, SECRETO).u, "a");
  assert.equal(leerSesion(v, "otro".repeat(10)), null);
  const [cuerpo, firma] = v.split(".");
  const falso = Buffer.from(
    JSON.stringify({ u: "b", s: 1, v: Date.now() + 1000 }),
  ).toString("base64url");
  assert.equal(leerSesion(`${falso}.${firma}`, SECRETO), null);
  assert.equal(
    leerSesion(`${cuerpo}.${firma}`, SECRETO, Date.now() + 5000),
    null,
  );
});

test("siguiente pago según la frecuencia", () => {
  assert.equal(
    siguientePago("2026-12-20", "mensual", "2026-12-17"),
    "2026-12-20",
  );
  assert.equal(
    siguientePago("2026-01-31", "mensual", "2026-02-10"),
    "2026-02-28",
  );
  assert.equal(
    siguientePago("2026-01-31", "mensual", "2026-03-01"),
    "2026-03-31",
  );
  assert.equal(
    siguientePago("2026-12-01", "semanal", "2026-12-17"),
    "2026-12-22",
  );
  assert.equal(
    siguientePago("2026-12-01", "quincenal", "2026-12-17"),
    "2026-12-31",
  );
  assert.equal(
    siguientePago("2025-03-10", "anual", "2026-12-17"),
    "2027-03-10",
  );
  assert.equal(
    siguientePago("2026-10-05", "trimestral", "2026-12-17"),
    "2027-01-05",
  );
  assert.equal(siguientePago("2026-12-01", "una_vez", "2026-12-17"), null);
});

test("qué aviso toca hoy", () => {
  const r = {
    activo: true,
    fecha_inicio: "2026-01-20",
    frecuencia: "mensual",
    dias_antes: 3,
    avisar_el_dia: true,
    avisado_para: null,
    avisado_dia_para: null,
  };
  assert.equal(avisoPendiente(r, "2026-12-16"), null);
  assert.deepEqual(avisoPendiente(r, "2026-12-17"), {
    pago: "2026-12-20",
    cual: "antes",
  });
  assert.equal(
    avisoPendiente({ ...r, avisado_para: "2026-12-20" }, "2026-12-18"),
    null,
  );
  assert.deepEqual(
    avisoPendiente({ ...r, avisado_para: "2026-12-20" }, "2026-12-20"),
    {
      pago: "2026-12-20",
      cual: "dia",
    },
  );
  assert.equal(
    avisoPendiente(
      { ...r, avisado_para: "2026-12-20", avisado_dia_para: "2026-12-20" },
      "2026-12-20",
    ),
    null,
  );
  assert.equal(avisoPendiente({ ...r, activo: false }, "2026-12-17"), null);
});

test("valida los recordatorios", () => {
  const bien = {
    titulo: "Cuota carro",
    tipo: "credito",
    monto: 850000,
    frecuencia: "mensual",
    fechaInicio: "2026-12-20",
    diasAntes: 3,
  };
  assert.ok(validarRecordatorio(bien).recordatorio);
  assert.equal(validarRecordatorio({ ...bien, tipo: "x" }).error, "tipo");
  assert.equal(
    validarRecordatorio({ ...bien, diasAntes: 40 }).error,
    "diasAntes",
  );
  assert.equal(
    validarRecordatorio({ ...bien, fechaInicio: "2026-02-30" }).error,
    "fechaInicio",
  );
  assert.equal(
    validarRecordatorio({ ...bien, monto: "" }).recordatorio.monto,
    null,
  );
});

test("registro, confirmación, entrar y salir", async () => {
  const s = await servidor();
  try {
    assert.equal(
      (await s.pedir("POST", "/registro", registro({ turnstileToken: "malo" })))
        .status,
      400,
    );
    assert.equal(
      (await s.pedir("POST", "/registro", registro({ documento: "12" }))).datos
        .error,
      "documento",
    );

    const r = await s.pedir("POST", "/registro", registro());
    assert.equal(r.status, 201);
    await new Promise((ok) => setTimeout(ok, 50));
    const u = [...s.almacen.U.values()][0];
    assert.equal(u.correo, "laura@correo.com");
    assert.equal(u.documento, "1020304050");
    assert.equal(u.estado, "pendiente");
    assert.ok(!JSON.stringify(u).includes("clave-segura"));
    assert.equal(s.correos.length, 1);
    assert.match(s.correos[0].subject, /Confirma/);

    // Sin confirmar no entra.
    assert.equal(
      (
        await s.pedir("POST", "/entrar", {
          correo: "laura@correo.com",
          clave: "clave-segura",
        })
      ).datos.error,
      "pendiente",
    );
    // Mismo documento con otro correo: ya existe.
    assert.equal(
      (
        await s.pedir(
          "POST",
          "/registro",
          registro({ correo: "otra@correo.com" }),
        )
      ).status,
      409,
    );

    const c = await s.pedir("POST", "/confirmar", {
      token: tokenDel(s.correos[0]),
    });
    assert.equal(c.status, 200);
    assert.equal(c.datos.cuenta.nombre, "Laura");
    assert.equal(u.estado, "activo");
    // El enlace sirve una sola vez.
    assert.equal(
      (await s.pedir("POST", "/confirmar", { token: tokenDel(s.correos[0]) }))
        .status,
      400,
    );

    assert.equal((await s.pedir("GET", "/yo")).status, 200);
    await s.pedir("POST", "/salir");
    assert.equal((await s.pedir("GET", "/yo")).status, 401);

    assert.equal(
      (
        await s.pedir("POST", "/entrar", {
          correo: "laura@correo.com",
          clave: "mala-clave",
        })
      ).status,
      401,
    );
    const e = await s.pedir("POST", "/entrar", {
      correo: "LAURA@correo.com",
      clave: "clave-segura",
    });
    assert.equal(e.status, 200);
    assert.equal(
      (await s.pedir("GET", "/yo")).datos.cuenta.correo,
      "laura@correo.com",
    );
  } finally {
    s.cerrar();
  }
});

async function conCuenta(s) {
  await s.pedir("POST", "/registro", registro());
  await new Promise((ok) => setTimeout(ok, 50));
  await s.pedir("POST", "/confirmar", { token: tokenDel(s.correos.at(-1)) });
}

test("movimientos y tasa: cada quien ve solo lo suyo", async () => {
  const s = await servidor();
  try {
    assert.equal((await s.pedir("GET", "/movimientos")).status, 401);
    await conCuenta(s);
    const m = await s.pedir("POST", "/movimientos", {
      fecha: "2026-12-01",
      tipo: "ingreso",
      concepto: "Salario",
      monto: 4200000,
    });
    assert.equal(m.status, 201);
    assert.equal(
      (
        await s.pedir("POST", "/movimientos", {
          fecha: "2999-01-01",
          tipo: "ingreso",
          concepto: "x",
          monto: 1,
        })
      ).datos.error,
      "fecha",
    );
    assert.equal(
      (await s.pedir("GET", "/movimientos")).datos.movimientos.length,
      1,
    );

    // Editar: cambia los datos y conserva la hora en que se anotó.
    const creado = m.datos.movimiento.creado;
    assert.ok(creado);
    const editado = await s.pedir(
      "PATCH",
      `/movimientos/${m.datos.movimiento.id}`,
      {
        fecha: "2026-12-02",
        tipo: "ingreso",
        concepto: "Sueldo",
        monto: 4300000.5,
      },
    );
    assert.equal(editado.status, 200);
    assert.equal(editado.datos.movimiento.concepto, "Sueldo");
    assert.equal(editado.datos.movimiento.monto, 4300000.5);
    assert.equal(editado.datos.movimiento.fecha, "2026-12-02");
    assert.equal(editado.datos.movimiento.creado, creado);
    assert.equal(
      (
        await s.pedir("PATCH", `/movimientos/${m.datos.movimiento.id}`, {
          fecha: "2026-12-02",
          tipo: "ingreso",
          concepto: "",
          monto: 1,
        })
      ).datos.error,
      "concepto",
    );
    assert.equal((await s.pedir("PATCH", "/yo", { tasaEA: 8.25 })).status, 200);
    assert.equal((await s.pedir("GET", "/yo")).datos.cuenta.tasaEA, 8.25);

    // Otra persona no ve ni borra el movimiento.
    s.olvidarCookie();
    await s.pedir(
      "POST",
      "/registro",
      registro({ correo: "pedro@correo.com", documento: "99887766" }),
    );
    await new Promise((ok) => setTimeout(ok, 50));
    await s.pedir("POST", "/confirmar", { token: tokenDel(s.correos.at(-1)) });
    assert.equal(
      (await s.pedir("GET", "/movimientos")).datos.movimientos.length,
      0,
    );
    assert.equal(
      (
        await s.pedir("PATCH", `/movimientos/${m.datos.movimiento.id}`, {
          fecha: "2026-12-02",
          tipo: "retiro",
          concepto: "Ajeno",
          monto: 1,
        })
      ).status,
      404,
    );
    assert.equal(
      (await s.pedir("DELETE", `/movimientos/${m.datos.movimiento.id}`)).status,
      404,
    );
  } finally {
    s.cerrar();
  }
});

test("validarCuenta: tipo, número y saldo", () => {
  assert.deepEqual(
    validarCuenta({
      nombre: " Nómina ",
      tipo: "ahorros",
      banco: "Bancolombia",
      numero: "123-456789-01",
      saldoInicial: 1500000.555,
    }),
    {
      cuenta: {
        nombre: "Nómina",
        tipo: "ahorros",
        banco: "Bancolombia",
        numero: "123-456789-01",
        saldo_inicial: 1500000.56,
      },
    },
  );
  // Efectivo no lleva banco ni número.
  assert.deepEqual(
    validarCuenta({
      nombre: "Efectivo",
      tipo: "efectivo",
      banco: "X",
      numero: "1",
    }).cuenta,
    {
      nombre: "Efectivo",
      tipo: "efectivo",
      banco: "",
      numero: "",
      saldo_inicial: 0,
    },
  );
  assert.equal(validarCuenta({ nombre: "", tipo: "ahorros" }).error, "nombre");
  assert.equal(validarCuenta({ nombre: "A", tipo: "cdt" }).error, "tipo");
  assert.equal(
    validarCuenta({ nombre: "A", tipo: "ahorros", numero: "12<b>" }).error,
    "numero",
  );
});

test("cuentas: se crean, se eligen en los movimientos y son de cada quien", async () => {
  const s = await servidor();
  try {
    assert.equal((await s.pedir("GET", "/cuentas")).status, 401);
    await conCuenta(s);
    const c = await s.pedir("POST", "/cuentas", {
      nombre: "Nómina",
      tipo: "ahorros",
      banco: "Bancolombia",
      numero: "12345678901",
      saldoInicial: 100000,
    });
    assert.equal(c.status, 201);
    const cuenta = c.datos.cuenta;
    assert.equal(cuenta.numero, "12345678901");
    assert.equal(cuenta.saldoInicial, 100000);

    // Movimiento con la cuenta, y otro sin cuenta.
    const m = await s.pedir("POST", "/movimientos", {
      fecha: "2026-12-01",
      tipo: "ingreso",
      concepto: "Salario",
      monto: 50000,
      cuenta: cuenta.id,
    });
    assert.equal(m.status, 201);
    assert.equal(m.datos.movimiento.cuenta, cuenta.id);
    const sin = await s.pedir("POST", "/movimientos", {
      fecha: "2026-12-01",
      tipo: "retiro",
      concepto: "Mercado",
      monto: 1000,
    });
    assert.equal(sin.datos.movimiento.cuenta, null);
    // Al editar se le pone cuenta.
    const editado = await s.pedir(
      "PATCH",
      `/movimientos/${sin.datos.movimiento.id}`,
      {
        fecha: "2026-12-01",
        tipo: "retiro",
        concepto: "Mercado",
        monto: 1000,
        cuenta: cuenta.id,
      },
    );
    assert.equal(editado.datos.movimiento.cuenta, cuenta.id);
    // Una cuenta que no existe no se acepta.
    assert.equal(
      (
        await s.pedir("POST", "/movimientos", {
          fecha: "2026-12-01",
          tipo: "retiro",
          concepto: "x",
          monto: 1,
          cuenta: "id-999",
        })
      ).datos.error,
      "cuenta",
    );

    // Traslado entre dos cuentas: necesita origen y destino distintos.
    const otra = (
      await s.pedir("POST", "/cuentas", { nombre: "Nequi", tipo: "billetera" })
    ).datos.cuenta;
    const t = await s.pedir("POST", "/movimientos", {
      fecha: "2026-12-02",
      tipo: "traslado",
      concepto: "",
      monto: 20000,
      cuenta: cuenta.id,
      cuentaDestino: otra.id,
    });
    assert.equal(t.status, 201);
    assert.equal(t.datos.movimiento.tipo, "traslado");
    assert.equal(t.datos.movimiento.concepto, "Traslado");
    assert.equal(t.datos.movimiento.cuentaDestino, otra.id);
    for (const malo of [
      { cuenta: cuenta.id, cuentaDestino: cuenta.id },
      { cuenta: cuenta.id },
      { cuentaDestino: otra.id },
    ])
      assert.equal(
        (
          await s.pedir("POST", "/movimientos", {
            fecha: "2026-12-02",
            tipo: "traslado",
            concepto: "x",
            monto: 1,
            ...malo,
          })
        ).datos.error,
        "cuentas",
      );
    // Un ingreso no guarda cuenta de destino.
    const ing = await s.pedir("POST", "/movimientos", {
      fecha: "2026-12-02",
      tipo: "ingreso",
      concepto: "x",
      monto: 1,
      cuenta: cuenta.id,
      cuentaDestino: otra.id,
    });
    assert.equal(ing.datos.movimiento.cuentaDestino, null);

    const cambiada = await s.pedir("PATCH", `/cuentas/${cuenta.id}`, {
      nombre: "Nómina principal",
      tipo: "ahorros",
      banco: "Bancolombia",
      numero: "12345678901",
      saldoInicial: 0,
    });
    assert.equal(cambiada.datos.cuenta.nombre, "Nómina principal");

    // Otra persona no ve, no cambia ni usa la cuenta.
    s.olvidarCookie();
    await s.pedir(
      "POST",
      "/registro",
      registro({ correo: "pedro@correo.com", documento: "99887766" }),
    );
    await new Promise((ok) => setTimeout(ok, 50));
    await s.pedir("POST", "/confirmar", { token: tokenDel(s.correos.at(-1)) });
    assert.deepEqual((await s.pedir("GET", "/cuentas")).datos.cuentas, []);
    assert.equal(
      (
        await s.pedir("PATCH", `/cuentas/${cuenta.id}`, {
          nombre: "Mía",
          tipo: "ahorros",
        })
      ).status,
      404,
    );
    assert.equal(
      (await s.pedir("DELETE", `/cuentas/${cuenta.id}`)).status,
      404,
    );
    assert.equal(
      (
        await s.pedir("POST", "/movimientos", {
          fecha: "2026-12-01",
          tipo: "retiro",
          concepto: "x",
          monto: 1,
          cuenta: cuenta.id,
        })
      ).datos.error,
      "cuenta",
    );

    // La dueña la borra: sus movimientos quedan sin cuenta.
    s.olvidarCookie();
    await s.pedir("POST", "/entrar", {
      correo: "laura@correo.com",
      clave: "clave-segura",
    });
    assert.equal(
      (await s.pedir("DELETE", `/cuentas/${cuenta.id}`)).status,
      200,
    );
    const movs = (await s.pedir("GET", "/movimientos")).datos.movimientos;
    assert.ok(movs.every((x) => x.cuenta === null));
    // El traslado conserva su destino (la otra cuenta sigue).
    assert.equal(
      movs.find((x) => x.tipo === "traslado").cuentaDestino,
      otra.id,
    );
  } finally {
    await s.cerrar();
  }
});

test("bolsillos: varios saldos con su tasa, cada quien los suyos", async () => {
  const s = await servidor();
  try {
    assert.equal((await s.pedir("GET", "/bolsillos")).status, 401);
    await conCuenta(s);
    const a = await s.pedir("POST", "/bolsillos", {
      nombre: "Cuenta de ahorros",
      saldo: 1285460.86,
      tasaEA: 9.5,
    });
    assert.equal(a.status, 201);
    assert.equal(a.datos.bolsillo.saldo, 1285460.86);
    assert.equal(a.datos.bolsillo.tasaEA, 9.5);
    assert.match(a.datos.bolsillo.saldoFecha, /^\d{4}-\d{2}-\d{2}$/);
    const c = await s.pedir("POST", "/bolsillos", {
      nombre: "CDT",
      saldo: 5000000,
      tasaEA: 11,
    });
    assert.equal(c.status, 201);
    for (const [cuerpo, error] of [
      [{ nombre: "", saldo: 1, tasaEA: 1 }, "nombre"],
      [{ nombre: "x", saldo: -5, tasaEA: 1 }, "saldo"],
      [{ nombre: "x", saldo: 5, tasaEA: 150 }, "tasa"],
    ]) {
      assert.equal(
        (await s.pedir("POST", "/bolsillos", cuerpo)).datos.error,
        error,
      );
    }
    const cambiado = await s.pedir(
      "PATCH",
      `/bolsillos/${c.datos.bolsillo.id}`,
      { nombre: "CDT Banco X", saldo: 5000000, tasaEA: 11.2 },
    );
    assert.equal(cambiado.datos.bolsillo.nombre, "CDT Banco X");
    assert.equal(cambiado.datos.bolsillo.tasaEA, 11.2);
    assert.equal(
      (await s.pedir("GET", "/bolsillos")).datos.bolsillos.length,
      2,
    );
    assert.equal(
      (await s.pedir("DELETE", `/bolsillos/${a.datos.bolsillo.id}`)).status,
      200,
    );
    assert.equal(
      (await s.pedir("GET", "/bolsillos")).datos.bolsillos.length,
      1,
    );

    // Otra persona no ve ni cambia los bolsillos.
    s.olvidarCookie();
    await s.pedir(
      "POST",
      "/registro",
      registro({ correo: "pedro@correo.com", documento: "99887766" }),
    );
    await new Promise((ok) => setTimeout(ok, 50));
    await s.pedir("POST", "/confirmar", { token: tokenDel(s.correos.at(-1)) });
    assert.equal(
      (await s.pedir("GET", "/bolsillos")).datos.bolsillos.length,
      0,
    );
    assert.equal(
      (
        await s.pedir("PATCH", `/bolsillos/${c.datos.bolsillo.id}`, {
          nombre: "mío",
          saldo: 1,
          tasaEA: 1,
        })
      ).status,
      404,
    );
  } finally {
    s.cerrar();
  }
});

test("bolsillos: traslados con las cuentas, en las dos direcciones", async () => {
  const s = await servidor();
  try {
    await conCuenta(s);
    const b = (
      await s.pedir("POST", "/bolsillos", { nombre: "CDT", saldo: 1000000 })
    ).datos.bolsillo;
    const c = (
      await s.pedir("POST", "/cuentas", {
        nombre: "Nómina",
        tipo: "ahorros",
        banco: "Bancolombia",
        numero: "123",
        saldoInicial: 50000,
      })
    ).datos.cuenta;
    const ruta = `/bolsillos/${b.id}/traslado`;

    // Del bolsillo a la cuenta: el bolsillo baja y queda el movimiento.
    const sale = await s.pedir("POST", ruta, {
      direccion: "de_bolsillo",
      monto: 400000.555,
      cuenta: c.id,
    });
    assert.equal(sale.status, 201);
    assert.equal(sale.datos.bolsillo.saldo, 599999.44);
    assert.equal(sale.datos.movimiento.tipo, "de_bolsillo");
    assert.equal(sale.datos.movimiento.monto, 400000.56);
    assert.equal(sale.datos.movimiento.cuenta, c.id);
    assert.equal(sale.datos.movimiento.bolsillo, b.id);
    assert.equal(sale.datos.movimiento.concepto, "Desde el bolsillo CDT");

    // No se saca más de lo que hay.
    const mucho = await s.pedir("POST", ruta, {
      direccion: "de_bolsillo",
      monto: 600000,
      cuenta: c.id,
    });
    assert.equal(mucho.status, 400);
    assert.equal(mucho.datos.error, "saldo");
    assert.equal(mucho.datos.saldo, 599999.44);

    // De la plata sin cuenta al bolsillo.
    const entra = await s.pedir("POST", ruta, {
      direccion: "a_bolsillo",
      monto: 100000,
      cuenta: null,
    });
    assert.equal(entra.status, 201);
    assert.equal(entra.datos.bolsillo.saldo, 699999.44);
    assert.equal(entra.datos.movimiento.concepto, "Al bolsillo CDT");
    assert.equal(entra.datos.movimiento.cuenta, null);

    for (const [cuerpo, error] of [
      [{ direccion: "otra", monto: 1 }, "direccion"],
      [{ direccion: "a_bolsillo", monto: 0 }, "monto"],
      [{ direccion: "a_bolsillo", monto: 1, cuenta: "no existe" }, "cuenta"],
      [{ direccion: "a_bolsillo", monto: 1, cuenta: "ffff" }, "cuenta"],
    ])
      assert.equal((await s.pedir("POST", ruta, cuerpo)).datos.error, error);
    // Por la ruta de movimientos no se crean ni se editan.
    assert.equal(
      (
        await s.pedir("POST", "/movimientos", {
          fecha: "2026-01-02",
          tipo: "a_bolsillo",
          concepto: "x",
          monto: 1,
        })
      ).datos.error,
      "tipo",
    );
    assert.equal(
      (
        await s.pedir("PATCH", `/movimientos/${entra.datos.movimiento.id}`, {
          fecha: "2026-01-02",
          tipo: "retiro",
          concepto: "x",
          monto: 1,
        })
      ).datos.error,
      "bolsillo",
    );

    const lista = (await s.pedir("GET", "/movimientos")).datos.movimientos;
    assert.equal(lista.length, 2);

    // Al borrar el movimiento el bolsillo vuelve a como estaba.
    const borra = await s.pedir(
      "DELETE",
      `/movimientos/${sale.datos.movimiento.id}`,
    );
    assert.equal(borra.status, 200);
    assert.equal(borra.datos.bolsillo.saldo, 1100000);
    const borra2 = await s.pedir(
      "DELETE",
      `/movimientos/${entra.datos.movimiento.id}`,
    );
    assert.equal(borra2.datos.bolsillo.saldo, 1000000);

    // Si se borra el bolsillo, el movimiento se queda sin bolsillo.
    const otro = await s.pedir("POST", ruta, {
      direccion: "de_bolsillo",
      monto: 1000,
      cuenta: c.id,
    });
    await s.pedir("DELETE", `/bolsillos/${b.id}`);
    const queda = (await s.pedir("GET", "/movimientos")).datos.movimientos;
    assert.equal(queda.length, 1);
    assert.equal(queda[0].bolsillo, null);
    const sinBolsillo = await s.pedir(
      "DELETE",
      `/movimientos/${otro.datos.movimiento.id}`,
    );
    assert.equal(sinBolsillo.datos.bolsillo, null);

    // Otra persona no usa el bolsillo ajeno.
    const b2 = (
      await s.pedir("POST", "/bolsillos", { nombre: "Ahorro", saldo: 10 })
    ).datos.bolsillo;
    s.olvidarCookie();
    await s.pedir(
      "POST",
      "/registro",
      registro({ correo: "pedro@correo.com", documento: "99887766" }),
    );
    await new Promise((ok) => setTimeout(ok, 50));
    await s.pedir("POST", "/confirmar", { token: tokenDel(s.correos.at(-1)) });
    assert.equal(
      (
        await s.pedir("POST", `/bolsillos/${b2.id}/traslado`, {
          direccion: "de_bolsillo",
          monto: 1,
        })
      ).status,
      404,
    );
  } finally {
    s.cerrar();
  }
});

test("bolsillos: el bolsillo nuevo saca su saldo de una cuenta", async () => {
  const s = await servidor();
  try {
    await conCuenta(s);
    const c = (
      await s.pedir("POST", "/cuentas", {
        nombre: "Nómina",
        tipo: "ahorros",
        saldoInicial: 3000000,
      })
    ).datos.cuenta;
    const r = await s.pedir("POST", "/bolsillos", {
      nombre: "CDT",
      saldo: 2000000,
      tasaEA: 10,
      cuenta: c.id,
    });
    assert.equal(r.status, 201);
    assert.equal(r.datos.bolsillo.saldo, 2000000);
    assert.equal(r.datos.movimiento.tipo, "a_bolsillo");
    assert.equal(r.datos.movimiento.monto, 2000000);
    assert.equal(r.datos.movimiento.cuenta, c.id);
    assert.equal(r.datos.movimiento.bolsillo, r.datos.bolsillo.id);
    assert.equal(r.datos.movimiento.concepto, "Al bolsillo CDT");
    // Sin saldo no hay movimiento; sin `cuenta` tampoco (como antes).
    const vacio = await s.pedir("POST", "/bolsillos", {
      nombre: "Vacío",
      saldo: 0,
      cuenta: c.id,
    });
    assert.equal(vacio.datos.movimiento, null);
    const viejo = await s.pedir("POST", "/bolsillos", {
      nombre: "Viejo",
      saldo: 5,
    });
    assert.equal(viejo.datos.movimiento, null);
    // Una cuenta ajena o inválida no crea el bolsillo.
    const antes = (await s.pedir("GET", "/bolsillos")).datos.bolsillos.length;
    assert.equal(
      (
        await s.pedir("POST", "/bolsillos", {
          nombre: "X",
          saldo: 5,
          cuenta: "ffff",
        })
      ).datos.error,
      "cuenta",
    );
    assert.equal(
      (await s.pedir("GET", "/bolsillos")).datos.bolsillos.length,
      antes,
    );
    // No sale de la cuenta más de lo que tiene (le queda 1.000.000).
    const mucho = await s.pedir("POST", "/bolsillos", {
      nombre: "Otro",
      saldo: 1000000.01,
      cuenta: c.id,
    });
    assert.equal(mucho.datos.error, "saldoCuenta");
    assert.equal(mucho.datos.saldo, 1000000);
    const muchoTraslado = await s.pedir(
      "POST",
      `/bolsillos/${r.datos.bolsillo.id}/traslado`,
      { direccion: "a_bolsillo", monto: 1000001, cuenta: c.id },
    );
    assert.equal(muchoTraslado.datos.error, "saldoCuenta");
    const otra = (
      await s.pedir("POST", "/cuentas", {
        nombre: "Nequi",
        tipo: "billetera",
        saldoInicial: 0,
      })
    ).datos.cuenta;
    const entreCuentas = (monto, de = c.id, a = otra.id) =>
      s.pedir("POST", "/movimientos", {
        fecha: "2026-01-02",
        tipo: "traslado",
        concepto: "",
        monto,
        cuenta: de,
        cuentaDestino: a,
      });
    // Nequi no tiene plata: no puede pasar nada.
    const vacia = await entreCuentas(1, otra.id, c.id);
    assert.equal(vacia.datos.error, "saldoCuenta");
    assert.equal(vacia.datos.saldo, 0);
    assert.equal((await entreCuentas(1000000.5)).datos.error, "saldoCuenta");
    // Todo el saldo sí se puede.
    const todo = await entreCuentas(1000000);
    assert.equal(todo.status, 201);
    // Al editar, el mismo traslado no cuenta: se puede dejar en lo que había.
    const editado = await s.pedir(
      "PATCH",
      `/movimientos/${todo.datos.movimiento.id}`,
      {
        fecha: "2026-01-02",
        tipo: "traslado",
        concepto: "",
        monto: 900000,
        cuenta: c.id,
        cuentaDestino: otra.id,
      },
    );
    assert.equal(editado.status, 200);
    const editadoMucho = await s.pedir(
      "PATCH",
      `/movimientos/${todo.datos.movimiento.id}`,
      {
        fecha: "2026-01-02",
        tipo: "traslado",
        concepto: "",
        monto: 1000001,
        cuenta: c.id,
        cuentaDestino: otra.id,
      },
    );
    assert.equal(editadoMucho.datos.error, "saldoCuenta");
    assert.equal(editadoMucho.datos.saldo, 1000000);
    // Le quedan 100.000 a Nómina.
    // El traslado acepta fecha y nota.
    const t = await s.pedir(
      "POST",
      `/bolsillos/${r.datos.bolsillo.id}/traslado`,
      {
        direccion: "a_bolsillo",
        monto: 10,
        cuenta: c.id,
        fecha: "2026-01-05",
        nota: "Ahorro de enero",
      },
    );
    assert.equal(t.datos.movimiento.fecha, "2026-01-05");
    assert.equal(t.datos.movimiento.concepto, "Ahorro de enero");
    assert.equal(
      (
        await s.pedir("POST", `/bolsillos/${r.datos.bolsillo.id}/traslado`, {
          direccion: "a_bolsillo",
          monto: 10,
          fecha: "2999-01-01",
        })
      ).datos.error,
      "fecha",
    );
  } finally {
    s.cerrar();
  }
});

test("liquidación diaria: el interés de cada día se suma en la noche", () => {
  const b = { saldo: 1_000_000, tasa_ea: 9.25, saldo_fecha: "2026-12-18" };
  // El mismo día no se suma nada.
  assert.equal(liquidarBolsillo(b, "2026-12-18"), null);
  const diaria = Math.pow(1.0925, 1 / 365) - 1;
  const uno = liquidarBolsillo(b, "2026-12-19");
  assert.equal(
    uno.ultimo_rendimiento,
    Math.round(1_000_000 * diaria * 100) / 100,
  );
  assert.equal(uno.saldo, 1_000_000 + uno.ultimo_rendimiento);
  assert.equal(uno.saldo_fecha, "2026-12-19");
  // Tres noches seguidas: interés sobre interés, día por día.
  const tres = liquidarBolsillo(b, "2026-12-21");
  let saldo = 1_000_000;
  for (let i = 0; i < 3; i++)
    saldo =
      Math.round((saldo + Math.round(saldo * diaria * 100) / 100) * 100) / 100;
  assert.equal(tres.saldo, saldo);
  assert.equal(tres.rentado, Math.round((saldo - 1_000_000) * 100) / 100);
  // Sin tasa solo avanza la fecha.
  const sin = liquidarBolsillo({ ...b, tasa_ea: 0 }, "2026-12-20");
  assert.equal(sin.saldo, 1_000_000);
  assert.equal(sin.rentado, 0);
});

test("liquidación diaria: la ruta, la revisión de cada hora y no sumar dos veces", async () => {
  let dias = 0;
  const reloj = () => new Date(Date.now() + dias * 86_400_000);
  const s = await servidor({ ahora: reloj });
  try {
    await conCuenta(s);
    const a = (
      await s.pedir("POST", "/bolsillos", {
        nombre: "Cajita Nu",
        saldo: 2_000_000,
        tasaEA: 9.25,
      })
    ).datos.bolsillo;
    assert.equal(a.rentado, 0);
    // Pasa una noche: la revisión de cada hora lo liquida una sola vez.
    dias = 1;
    assert.equal(
      await liquidarBolsillos({ almacen: s.almacen, ahora: reloj() }),
      1,
    );
    assert.equal(
      await liquidarBolsillos({ almacen: s.almacen, ahora: reloj() }),
      0,
    );
    const [b] = (await s.pedir("GET", "/bolsillos")).datos.bolsillos;
    assert.ok(b.ultimoRendimiento > 400 && b.ultimoRendimiento < 500);
    assert.equal(b.saldo, 2_000_000 + b.ultimoRendimiento);
    assert.equal(b.rentado, b.ultimoRendimiento);
    // Otra noche sin revisión: al abrir la página se liquida.
    dias = 2;
    const [c] = (await s.pedir("GET", "/bolsillos")).datos.bolsillos;
    assert.ok(c.saldo > b.saldo);
    assert.equal(c.rentado, Math.round((c.saldo - 2_000_000) * 100) / 100);
    // La pantalla abierta desde antes manda el saldo viejo al cambiar el
    // nombre: no se pierde lo liquidado.
    dias = 3;
    const d = (
      await s.pedir("PATCH", `/bolsillos/${a.id}`, {
        nombre: "Cajita",
        saldo: c.saldo,
        tasaEA: 9.25,
      })
    ).datos.bolsillo;
    assert.ok(d.saldo > c.saldo);
    assert.equal(d.nombre, "Cajita");
    // Si escribe un saldo nuevo, ese queda y lo rentado se guarda.
    const e = (
      await s.pedir("PATCH", `/bolsillos/${a.id}`, {
        nombre: "Cajita",
        saldo: 3_000_000,
        tasaEA: 9.25,
      })
    ).datos.bolsillo;
    assert.equal(e.saldo, 3_000_000);
    assert.equal(e.rentado, d.rentado);
  } finally {
    s.cerrar();
  }
});

test("próximo día del mes para el recordatorio", () => {
  assert.equal(proximoDia(15, "2026-12-18"), "2027-01-15");
  assert.equal(proximoDia(18, "2026-12-18"), "2026-12-18");
  assert.equal(proximoDia(31, "2026-02-10"), "2026-02-28");
  assert.equal(proximoDia(25, "2026-12-26"), "2027-01-25");
});

test("presupuesto mensual: partidas y su recordatorio", async () => {
  const s = await servidor();
  try {
    assert.equal((await s.pedir("GET", "/partidas")).status, 401);
    await conCuenta(s);
    const salario = await s.pedir("POST", "/partidas", {
      tipo: "ingreso",
      categoria: "salario",
      concepto: "Salario",
      monto: 4200000,
      dia: 30,
      recordar: true, // un ingreso no lleva recordatorio
    });
    assert.equal(salario.status, 201);
    assert.equal(salario.datos.partida.recordar, false);
    assert.equal(s.almacen.R.size, 0);

    const carro = await s.pedir("POST", "/partidas", {
      tipo: "egreso",
      categoria: "credito",
      concepto: "Cuota del carro",
      monto: 850000,
      dia: 5,
      recordar: true,
      diasAntes: 2,
    });
    assert.equal(carro.status, 201);
    assert.equal(carro.datos.partida.recordar, true);
    const rec = [...s.almacen.R.values()][0];
    assert.equal(rec.titulo, "Cuota del carro");
    assert.equal(rec.frecuencia, "mensual");
    assert.equal(rec.dias_antes, 2);
    assert.match(rec.fecha_inicio, /-05$/);

    // Recordar sin día no se puede.
    assert.equal(
      (
        await s.pedir("POST", "/partidas", {
          tipo: "egreso",
          categoria: "servicios",
          concepto: "Energía",
          monto: 120000,
          recordar: true,
        })
      ).datos.error,
      "dia",
    );

    // Cambiar la partida cambia su recordatorio.
    const id = carro.datos.partida.id;
    const cambio = await s.pedir("PATCH", `/partidas/${id}`, {
      tipo: "egreso",
      categoria: "credito",
      concepto: "Cuota del carro",
      monto: 900000,
      dia: 10,
      recordar: true,
      diasAntes: 2,
    });
    assert.equal(cambio.status, 200);
    assert.equal(rec.monto, 900000);
    assert.match(rec.fecha_inicio, /-10$/);

    const lista = (await s.pedir("GET", "/partidas")).datos.partidas;
    assert.equal(lista.length, 2);
    assert.equal(lista.find((x) => x.id === id).diasAntes, 2);

    // "No tener en cuenta" se guarda y se puede quitar.
    const fuera = await s.pedir("PATCH", `/partidas/${id}`, {
      tipo: "egreso",
      categoria: "credito",
      concepto: "Cuota del carro",
      monto: 900000,
      dia: 10,
      recordar: true,
      diasAntes: 2,
      excluida: true,
    });
    assert.equal(fuera.datos.partida.excluida, true);
    assert.equal(
      (await s.pedir("GET", "/partidas")).datos.partidas.find(
        (x) => x.id === id,
      ).excluida,
      true,
    );
    assert.equal(salario.datos.partida.excluida, false);

    // Quitar "recordar" borra el recordatorio; borrar la partida también.
    await s.pedir("PATCH", `/partidas/${id}`, {
      tipo: "egreso",
      categoria: "credito",
      concepto: "Cuota del carro",
      monto: 900000,
      dia: 10,
      recordar: false,
    });
    assert.equal(s.almacen.R.size, 0);
    await s.pedir("PATCH", `/partidas/${id}`, {
      tipo: "egreso",
      categoria: "credito",
      concepto: "Cuota del carro",
      monto: 900000,
      dia: 10,
      recordar: true,
    });
    assert.equal(s.almacen.R.size, 1);
    assert.equal((await s.pedir("DELETE", `/partidas/${id}`)).status, 200);
    assert.equal(s.almacen.R.size, 0);
    assert.equal(s.almacen.P.size, 1);
  } finally {
    s.cerrar();
  }
});

test("recordatorios: crear, cambiar, borrar y mandar el aviso", async () => {
  const s = await servidor();
  try {
    await conCuenta(s);
    const nuevo = await s.pedir("POST", "/recordatorios", {
      titulo: "Cuota del carro",
      tipo: "credito",
      monto: 850000,
      frecuencia: "mensual",
      fechaInicio: "2026-01-20",
      diasAntes: 3,
      avisarElDia: true,
    });
    assert.equal(nuevo.status, 201);
    assert.equal(nuevo.datos.recordatorio.titulo, "Cuota del carro");

    const antes = s.correos.length;
    // 17 dic 2026 a las 9 a. m. de Colombia: faltan 3 días.
    const nueve = new Date("2026-12-17T14:00:00Z");
    assert.equal(
      await revisarRecordatorios({
        almacen: s.almacen,
        mandar: async (c) => s.correos.push(c),
        ahora: nueve,
      }),
      1,
    );
    assert.match(s.correos.at(-1).subject, /Cuota del carro vence en 3 días/);
    assert.match(s.correos.at(-1).text, /\$850\.000/);
    // La siguiente hora ya no lo repite.
    assert.equal(
      await revisarRecordatorios({
        almacen: s.almacen,
        mandar: async (c) => s.correos.push(c),
        ahora: new Date("2026-12-17T15:00:00Z"),
      }),
      0,
    );
    // De noche no manda.
    assert.equal(
      await revisarRecordatorios({
        almacen: s.almacen,
        mandar: async () => {},
        ahora: new Date("2026-12-20T03:00:00Z"),
      }),
      0,
    );
    // El día del pago, el segundo aviso.
    assert.equal(
      await revisarRecordatorios({
        almacen: s.almacen,
        mandar: async (c) => s.correos.push(c),
        ahora: new Date("2026-12-20T13:00:00Z"),
      }),
      1,
    );
    assert.match(s.correos.at(-1).subject, /vence hoy/);
    assert.equal(s.correos.length, antes + 2);

    const id = nuevo.datos.recordatorio.id;
    const cambio = await s.pedir("PATCH", `/recordatorios/${id}`, {
      ...nuevo.datos.recordatorio,
      diasAntes: 5,
    });
    assert.equal(cambio.datos.recordatorio.diasAntes, 5);
    assert.equal(s.almacen.R.get(id).avisado_para, null);
    assert.equal((await s.pedir("DELETE", `/recordatorios/${id}`)).status, 200);
    assert.equal(
      (await s.pedir("GET", "/recordatorios")).datos.recordatorios.length,
      0,
    );
  } finally {
    s.cerrar();
  }
});

test("olvidé mi contraseña y borrar la cuenta", async () => {
  const s = await servidor();
  try {
    await conCuenta(s);
    await s.pedir("POST", "/movimientos", {
      fecha: "2026-12-01",
      tipo: "ingreso",
      concepto: "x",
      monto: 1,
    });
    // Responde igual aunque el correo no exista.
    assert.equal(
      (
        await s.pedir("POST", "/olvide", {
          correo: "nadie@correo.com",
          turnstileToken: "token-bueno",
        })
      ).status,
      200,
    );
    await s.pedir("POST", "/olvide", {
      correo: "laura@correo.com",
      turnstileToken: "token-bueno",
    });
    await new Promise((ok) => setTimeout(ok, 50));
    assert.match(s.correos.at(-1).subject, /contraseña/);
    assert.equal(
      (
        await s.pedir("POST", "/restablecer", {
          token: tokenDel(s.correos.at(-1)),
          clave: "nueva-clave-1",
        })
      ).status,
      200,
    );
    assert.equal(
      (
        await s.pedir("POST", "/entrar", {
          correo: "laura@correo.com",
          clave: "clave-segura",
        })
      ).status,
      401,
    );
    assert.equal(
      (
        await s.pedir("POST", "/entrar", {
          correo: "laura@correo.com",
          clave: "nueva-clave-1",
        })
      ).status,
      200,
    );

    assert.equal(
      (await s.pedir("POST", "/borrar-cuenta", { clave: "mala" })).status,
      401,
    );
    assert.equal(
      (await s.pedir("POST", "/borrar-cuenta", { clave: "nueva-clave-1" }))
        .status,
      200,
    );
    assert.equal(s.almacen.U.size, 0);
    assert.equal(s.almacen.M.size, 0);
  } finally {
    s.cerrar();
  }
});

test("rechaza otro origen y responde 503 sin configuración", async () => {
  const s = await servidor();
  try {
    const r = await fetch(s.base + "/entrar", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://malo.com",
      },
      body: "{}",
    });
    assert.equal(r.status, 403);
    const sinJson = await fetch(s.base + "/entrar", {
      method: "POST",
      body: "correo=x",
    });
    assert.equal(sinJson.status, 415);
  } finally {
    s.cerrar();
  }
  const apagado = await servidor({ secreto: "corto" });
  try {
    assert.equal((await apagado.pedir("GET", "/yo")).status, 503);
  } finally {
    apagado.cerrar();
  }
});

test("el correo del recordatorio escapa el texto", () => {
  const c = correoRecordatorio(
    {
      titulo: "<b>x</b>",
      tipo: "otro",
      monto: null,
      frecuencia: "una_vez",
      notas: null,
    },
    { nombre: "Ana", correo: "a@b.co" },
    "2026-12-20",
    "2026-12-20",
  );
  assert.ok(!c.html.includes("<b>x</b>"));
  assert.match(c.subject, /vence hoy/);
  assert.equal(COOKIE, "cm_presupuesto");
});

test("borra las cuentas sin confirmar de más de 7 días", async () => {
  const a = almacenMemoria();
  await a.crearUsuario({
    estado: "pendiente",
    date_created: "2026-12-01T00:00:00Z",
  });
  await a.crearUsuario({
    estado: "pendiente",
    date_created: "2026-12-15T00:00:00Z",
  });
  await a.crearUsuario({
    estado: "activo",
    date_created: "2026-11-01T00:00:00Z",
  });
  assert.equal(
    await limpiarSinConfirmar(a, new Date("2026-12-17T12:00:00Z")),
    1,
  );
  assert.equal(a.U.size, 2);
});
