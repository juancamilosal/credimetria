// Crea en Directus lo de Mi presupuesto: las colecciones
// `usuarios_presupuesto`, `movimientos_presupuesto`,
// `recordatorios_presupuesto`, `bolsillos_presupuesto`,
// `partidas_presupuesto` y `cuentas_presupuesto` (con borrado en cascada),
// la política "Servidor presupuesto" (solo esas 6 colecciones) y
// su usuario con token,
// que es el PRESUPUESTO_TOKEN del servidor web. Se puede correr varias
// veces: lo que ya existe no se toca.
//
//   DIRECTUS_ADMIN_TOKEN=… node servidor/scripts/crear-presupuesto.mjs \
//     --token-en <archivo>
//
// El token nuevo del usuario se escribe en <archivo> (no en la pantalla) y
// solo cuando se crea el usuario. (Detrás de un proxy, con
// NODE_USE_ENV_PROXY=1.)

import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";

const D = process.env.DIRECTUS_URL ?? "https://api.credimetria.com";
const TOKEN = process.env.DIRECTUS_ADMIN_TOKEN;
if (!TOKEN) throw new Error("Falta DIRECTUS_ADMIN_TOKEN");
const i = process.argv.indexOf("--token-en");
const ARCHIVO_TOKEN = i > 0 ? process.argv[i + 1] : null;
const CORREO_SERVIDOR = "servidor-presupuesto@credimetria.com";

async function api(metodo, ruta, cuerpo) {
  const r = await fetch(D + ruta, {
    method: metodo,
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      ...(cuerpo ? { "Content-Type": "application/json" } : {}),
    },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
  });
  const texto = await r.text();
  if (!r.ok) throw new Error(`${metodo} ${ruta}: ${r.status} ${texto}`);
  return texto ? JSON.parse(texto).data : null;
}
const existe = (ruta) =>
  api("GET", ruta).then(
    () => true,
    () => false,
  );
const filtro = (f) => encodeURIComponent(JSON.stringify(f));
const opciones = (pares) => pares.map(([value, text]) => ({ value, text }));

const ID = {
  field: "id",
  type: "uuid",
  schema: { is_primary_key: true },
  meta: { special: ["uuid"], hidden: true, readonly: true },
};
const CREADO = {
  field: "date_created",
  type: "timestamp",
  meta: { special: ["date-created"], interface: "datetime", readonly: true },
};
const oculto = (field, type = "string") => ({
  field,
  type,
  meta: { hidden: true, readonly: true },
});
const USUARIO_REL = {
  field: "usuario",
  type: "uuid",
  schema: { is_nullable: false },
  meta: {
    interface: "select-dropdown-m2o",
    special: ["m2o"],
    display: "related-values",
    display_options: { template: "{{nombre}} {{apellido}}" },
    required: true,
  },
};

const USUARIOS = {
  collection: "usuarios_presupuesto",
  meta: {
    icon: "account_circle",
    note: "Cuentas de Mi presupuesto (credimetria.com/mi-presupuesto)",
    display_template: "{{nombre}} {{apellido}} ({{correo}})",
  },
  schema: {},
  fields: [
    ID,
    CREADO,
    {
      field: "estado",
      type: "string",
      schema: { default_value: "pendiente", is_nullable: false },
      meta: {
        interface: "select-dropdown",
        display: "labels",
        options: {
          choices: opciones([
            ["pendiente", "Sin confirmar el correo"],
            ["activo", "Activo"],
            ["bloqueado", "Bloqueado"],
          ]),
        },
      },
    },
    { field: "nombre", type: "string", schema: { is_nullable: false } },
    { field: "apellido", type: "string", schema: { is_nullable: false } },
    {
      field: "tipo_documento",
      type: "string",
      schema: { is_nullable: false },
      meta: {
        interface: "select-dropdown",
        options: {
          choices: opciones([
            ["CC", "Cédula de ciudadanía"],
            ["CE", "Cédula de extranjería"],
            ["PPT", "Permiso por Protección Temporal"],
            ["PA", "Pasaporte"],
          ]),
        },
      },
    },
    { field: "documento", type: "string", schema: { is_nullable: false } },
    {
      field: "correo",
      type: "string",
      schema: { is_nullable: false, is_unique: true },
    },
    {
      field: "tasa_ea",
      type: "decimal",
      schema: { numeric_precision: 6, numeric_scale: 3, default_value: 0 },
      meta: { note: "Tasa E.A. de su cuenta, en %" },
    },
    {
      field: "autorizacion",
      type: "json",
      meta: {
        interface: "input-code",
        special: ["cast-json"],
        readonly: true,
        note: "Prueba de la autorización (Ley 1581): fecha, texto, versión e IP",
      },
    },
    {
      field: "confirmado_en",
      type: "timestamp",
      meta: { interface: "datetime", readonly: true },
    },
    {
      field: "ultimo_ingreso",
      type: "timestamp",
      meta: { interface: "datetime", readonly: true },
    },
    oculto("clave_hash"),
    {
      field: "sesion_version",
      type: "integer",
      schema: { default_value: 1 },
      meta: { hidden: true },
    },
    oculto("token_hash"),
    oculto("token_tipo"),
    oculto("token_vence", "timestamp"),
  ],
};

const MOVIMIENTOS = {
  collection: "movimientos_presupuesto",
  meta: {
    icon: "receipt_long",
    note: "Ingresos y retiros de cada cuenta de Mi presupuesto",
    display_template: "{{fecha}} {{concepto}}",
  },
  schema: {},
  fields: [
    ID,
    CREADO,
    USUARIO_REL,
    { field: "fecha", type: "date", schema: { is_nullable: false } },
    {
      field: "tipo",
      type: "string",
      schema: { is_nullable: false },
      meta: {
        interface: "select-dropdown",
        options: {
          choices: opciones([
            ["ingreso", "Ingreso"],
            ["retiro", "Retiro o gasto"],
            ["traslado", "Traslado entre cuentas"],
            ["a_bolsillo", "De una cuenta a un bolsillo"],
            ["de_bolsillo", "De un bolsillo a una cuenta"],
          ]),
        },
      },
    },
    { field: "concepto", type: "string", schema: { is_nullable: false } },
    {
      field: "monto",
      type: "decimal",
      schema: { numeric_precision: 16, numeric_scale: 2, is_nullable: false },
    },
    {
      field: "cuenta",
      type: "uuid",
      schema: { is_nullable: true },
      meta: {
        interface: "select-dropdown-m2o",
        special: ["m2o"],
        display: "related-values",
        display_options: { template: "{{nombre}}" },
        note: "De dónde salió o a dónde llegó (opcional)",
      },
    },
    {
      field: "cuenta_destino",
      type: "uuid",
      schema: { is_nullable: true },
      meta: {
        interface: "select-dropdown-m2o",
        special: ["m2o"],
        display: "related-values",
        display_options: { template: "{{nombre}}" },
        note: "En un traslado, la cuenta a donde llega la plata",
      },
    },
    {
      field: "bolsillo",
      type: "uuid",
      schema: { is_nullable: true },
      meta: {
        interface: "select-dropdown-m2o",
        special: ["m2o"],
        display: "related-values",
        display_options: { template: "{{nombre}}" },
        note: "En un traslado con un bolsillo, el bolsillo de donde sale o a donde llega",
      },
    },
  ],
};

const CUENTAS = {
  collection: "cuentas_presupuesto",
  meta: {
    icon: "account_balance",
    note: "Cuentas de cada persona (Efectivo, ahorros, Nequi…) para sus movimientos",
    display_template: "{{nombre}}",
  },
  schema: {},
  fields: [
    ID,
    CREADO,
    USUARIO_REL,
    { field: "nombre", type: "string", schema: { is_nullable: false } },
    {
      field: "tipo",
      type: "string",
      schema: { is_nullable: false },
      meta: {
        interface: "select-dropdown",
        options: {
          choices: opciones([
            ["efectivo", "Efectivo"],
            ["ahorros", "Cuenta de ahorros"],
            ["corriente", "Cuenta corriente"],
            ["billetera", "Billetera digital"],
            ["otra", "Otra"],
          ]),
        },
      },
    },
    { field: "banco", type: "string" },
    { field: "numero", type: "string", meta: { note: "Número de la cuenta" } },
    {
      field: "saldo_inicial",
      type: "decimal",
      schema: { numeric_precision: 16, numeric_scale: 2, default_value: 0 },
      meta: { note: "Saldo con que empezó a anotar en esta cuenta" },
    },
  ],
};

/** Los movimientos de una cuenta borrada quedan sin cuenta. */
async function relacionCuenta(
  campo = "cuenta",
  coleccion = "cuentas_presupuesto",
) {
  const ya = await api("GET", "/relations/movimientos_presupuesto").then((rs) =>
    rs.some((r) => r.field === campo),
  );
  if (ya) return;
  await api("POST", "/relations", {
    collection: "movimientos_presupuesto",
    field: campo,
    related_collection: coleccion,
    schema: { on_delete: "SET NULL" },
  });
  console.log(`Relación movimientos_presupuesto.${campo} → ${coleccion}`);
}

const BOLSILLOS = {
  collection: "bolsillos_presupuesto",
  meta: {
    icon: "savings",
    note: "Dónde tiene cada persona su plata (ahorros, CDT…), con su saldo y su tasa",
    display_template: "{{nombre}}",
  },
  schema: {},
  fields: [
    ID,
    CREADO,
    USUARIO_REL,
    { field: "nombre", type: "string", schema: { is_nullable: false } },
    {
      field: "saldo",
      type: "decimal",
      schema: { numeric_precision: 16, numeric_scale: 2, is_nullable: false },
    },
    {
      field: "tasa_ea",
      type: "decimal",
      schema: { numeric_precision: 6, numeric_scale: 3, default_value: 0 },
      meta: { note: "Tasa efectiva anual en %" },
    },
    {
      field: "saldo_fecha",
      type: "date",
      meta: {
        note: "Día desde el que falta sumar intereses (se liquida cada noche)",
      },
    },
    {
      field: "rentado",
      type: "decimal",
      schema: { numeric_precision: 16, numeric_scale: 2, default_value: 0 },
      meta: { note: "Intereses sumados al saldo desde que se creó" },
    },
    {
      field: "ultimo_rendimiento",
      type: "decimal",
      schema: { numeric_precision: 16, numeric_scale: 2, default_value: 0 },
      meta: { note: "Interés que se sumó en la última liquidación (noche)" },
    },
  ],
};

const PARTIDAS = {
  collection: "partidas_presupuesto",
  meta: {
    icon: "account_balance_wallet",
    note: "Presupuesto mensual: ingresos y egresos que se repiten cada mes",
    display_template: "{{concepto}}",
  },
  schema: {},
  fields: [
    ID,
    CREADO,
    USUARIO_REL,
    {
      field: "tipo",
      type: "string",
      schema: { is_nullable: false },
      meta: {
        interface: "select-dropdown",
        options: {
          choices: opciones([
            ["ingreso", "Ingreso"],
            ["egreso", "Egreso"],
          ]),
        },
      },
    },
    { field: "categoria", type: "string", schema: { is_nullable: false } },
    { field: "concepto", type: "string", schema: { is_nullable: false } },
    {
      field: "monto",
      type: "decimal",
      schema: { numeric_precision: 16, numeric_scale: 2, is_nullable: false },
    },
    {
      field: "dia",
      type: "integer",
      meta: { note: "Día del mes en que llega o se paga (1 a 31)" },
    },
    {
      field: "recordatorio",
      type: "uuid",
      meta: {
        note: "El recordatorio mensual creado desde esta partida (si hay)",
      },
    },
    {
      field: "excluida",
      type: "boolean",
      schema: { default_value: false },
      meta: { note: '"No tener en cuenta": no suma en el presupuesto' },
    },
  ],
};

const RECORDATORIOS = {
  collection: "recordatorios_presupuesto",
  meta: {
    icon: "notifications",
    note: "Recordatorios de pago que llegan por correo",
    display_template: "{{titulo}}",
  },
  schema: {},
  fields: [
    ID,
    CREADO,
    USUARIO_REL,
    { field: "titulo", type: "string", schema: { is_nullable: false } },
    {
      field: "tipo",
      type: "string",
      meta: {
        interface: "select-dropdown",
        options: {
          choices: opciones([
            ["credito", "Cuota de crédito"],
            ["tarjeta", "Tarjeta de crédito"],
            ["servicios", "Servicios públicos"],
            ["arriendo", "Arriendo o administración"],
            ["impuestos", "Impuestos"],
            ["seguro", "Seguro"],
            ["suscripcion", "Suscripción"],
            ["educacion", "Educación"],
            ["otro", "Otro pago"],
          ]),
        },
      },
    },
    {
      field: "monto",
      type: "decimal",
      schema: { numeric_precision: 16, numeric_scale: 2 },
    },
    {
      field: "frecuencia",
      type: "string",
      meta: {
        interface: "select-dropdown",
        options: {
          choices: opciones([
            ["una_vez", "Una sola vez"],
            ["semanal", "Cada semana"],
            ["quincenal", "Cada 15 días"],
            ["mensual", "Cada mes"],
            ["bimestral", "Cada 2 meses"],
            ["trimestral", "Cada 3 meses"],
            ["semestral", "Cada 6 meses"],
            ["anual", "Cada año"],
          ]),
        },
      },
    },
    {
      field: "fecha_inicio",
      type: "date",
      schema: { is_nullable: false },
      meta: { note: "Primer pago; los siguientes se cuentan desde aquí" },
    },
    {
      field: "dias_antes",
      type: "integer",
      schema: { default_value: 3 },
      meta: { note: "Cuántos días antes llega el correo" },
    },
    {
      field: "avisar_el_dia",
      type: "boolean",
      schema: { default_value: false },
      meta: { note: "Otro correo el mismo día del pago" },
    },
    { field: "activo", type: "boolean", schema: { default_value: true } },
    { field: "notas", type: "text", meta: { interface: "input-multiline" } },
    {
      field: "avisado_para",
      type: "date",
      meta: { readonly: true, note: "Pago del último aviso enviado" },
    },
    {
      field: "avisado_dia_para",
      type: "date",
      meta: { readonly: true, note: "Pago del último aviso del mismo día" },
    },
  ],
};

async function crearColeccion(def) {
  if (await existe(`/collections/${def.collection}`)) {
    console.log(`Ya existe la colección ${def.collection}`);
    // Los campos que se agregaron después (p. ej. la liquidación diaria).
    const hay = new Set(
      (await api("GET", `/fields/${def.collection}`)).map((f) => f.field),
    );
    for (const campo of def.fields) {
      if (hay.has(campo.field)) continue;
      await api("POST", `/fields/${def.collection}`, campo);
      console.log(`Campo ${def.collection}.${campo.field} creado`);
    }
    return;
  }
  await api("POST", "/collections", def);
  console.log(`Colección ${def.collection} creada`);
}

async function relacionUsuario(coleccion) {
  const ya = await api("GET", `/relations/${coleccion}`).then((rs) =>
    rs.some((r) => r.field === "usuario"),
  );
  if (ya) return;
  await api("POST", "/relations", {
    collection: coleccion,
    field: "usuario",
    related_collection: "usuarios_presupuesto",
    schema: { on_delete: "CASCADE" },
  });
  console.log(`Relación ${coleccion}.usuario → usuarios_presupuesto (cascada)`);
}

async function politica() {
  const nombre = "Servidor presupuesto";
  const ya = await api(
    "GET",
    `/policies?filter=${filtro({ name: { _eq: nombre } })}&fields=id`,
  );
  const id =
    ya[0]?.id ??
    (
      await api("POST", "/policies", {
        name: nombre,
        icon: "dns",
        description:
          "Lo usa el servidor de credimetria.com para Mi presupuesto. Solo estas 3 colecciones.",
        admin_access: false,
        app_access: false,
      })
    ).id;
  if (!ya[0]) console.log(`Política "${nombre}" creada`);
  for (const coleccion of [
    "usuarios_presupuesto",
    "movimientos_presupuesto",
    "recordatorios_presupuesto",
    "bolsillos_presupuesto",
    "partidas_presupuesto",
    "cuentas_presupuesto",
  ]) {
    for (const accion of ["create", "read", "update", "delete"]) {
      const hay = await api(
        "GET",
        `/permissions?limit=1&filter=${filtro({ policy: { _eq: id }, collection: { _eq: coleccion }, action: { _eq: accion } })}`,
      );
      if (hay.length) continue;
      await api("POST", "/permissions", {
        policy: id,
        collection: coleccion,
        action: accion,
        fields: ["*"],
        permissions: {},
        validation: {},
      });
    }
  }
  console.log("Permisos de la política listos");
  return id;
}

async function usuarioServidor(idPolitica) {
  const ya = await api(
    "GET",
    `/users?filter=${filtro({ email: { _eq: CORREO_SERVIDOR } })}&fields=id`,
  );
  if (ya[0]) {
    console.log("El usuario del servidor ya existe (no se cambia su token)");
    return;
  }
  if (!ARCHIVO_TOKEN) throw new Error("Falta --token-en <archivo>");
  const token = randomBytes(32).toString("base64url");
  const u = await api("POST", "/users", {
    first_name: "Servidor",
    last_name: "Mi presupuesto",
    email: CORREO_SERVIDOR,
    status: "active",
    token,
    role: null,
  });
  await api("POST", "/access", { user: u.id, policy: idPolitica });
  writeFileSync(ARCHIVO_TOKEN, token, { mode: 0o600 });
  console.log(
    `Usuario del servidor creado; su token quedó en ${ARCHIVO_TOKEN}`,
  );
}

await crearColeccion(USUARIOS);
await crearColeccion(MOVIMIENTOS);
await crearColeccion(RECORDATORIOS);
await relacionUsuario("movimientos_presupuesto");
await crearColeccion(BOLSILLOS);
await relacionUsuario("recordatorios_presupuesto");
await crearColeccion(PARTIDAS);
await relacionUsuario("bolsillos_presupuesto");
await relacionUsuario("partidas_presupuesto");
await crearColeccion(CUENTAS);
await relacionUsuario("cuentas_presupuesto");
await relacionCuenta();
await relacionCuenta("cuenta_destino");
await relacionCuenta("bolsillo", "bolsillos_presupuesto");
await usuarioServidor(await politica());
console.log("Listo.");
