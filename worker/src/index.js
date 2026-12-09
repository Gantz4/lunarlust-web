// LunarLust · Worker: login con Discord, pagos de Ko-fi y Patreon, logos y panel de admin.
// Datos en Cloudflare KV ("DB"). La lista de rangos y los logos se publican en GitHub Pages,
// que es lo que lee el mundo de VRChat (sin pedir "Allow Untrusted URLs").
import { createHmac, timingSafeEqual } from "node:crypto";
import * as L from "./logica.js";
import * as C from "./config.js";
import { firmar, verificar } from "./sesion.js";
import { escribir, borrar } from "./github.js";

const ahora = () => Math.floor(Date.now() / 1000);
const SESION_DIAS = 30;

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (req.method === "OPTIONS") return cors(env, new Response(null, { status: 204 }));
    try {
      const r = await rutas(req, env, ctx, url);
      return cors(env, r);
    } catch (e) {
      console.error(e);
      return cors(env, json({ error: "Error del servidor" }, 500));
    }
  },
  async scheduled(_ev, env) { await publicar(env); },
};

async function rutas(req, env, ctx, url) {
  const p = url.pathname, m = req.method;
  if (m === "GET" && p === "/api/catalogo") return json(catalogo());
  if (m === "GET" && p === "/auth/discord") return loginDiscord(env, url);
  if (m === "GET" && p === "/auth/discord/vuelta") return vueltaDiscord(env, url);
  if (m === "GET" && p === "/auth/patreon/vuelta") return vueltaPatreon(env, ctx, url);
  if (m === "POST" && p === "/webhook/kofi") return webhookKofi(req, env, ctx);
  if (m === "POST" && p === "/webhook/patreon") return webhookPatreon(req, env, ctx);

  const yo = await sesion(req, env);
  if (p.startsWith("/api/me")) {
    if (!yo) return json({ error: "Inicia sesión" }, 401);
    if (m === "GET" && p === "/api/me") return json(await conCuadros(env, vista(await reclamar(env, ctx, await usuario(env, yo.id)), env)));
    if (m === "POST" && p === "/api/me/kofi") return correoKofi(req, env, ctx, yo.id);
    if (m === "POST" && p === "/api/me/datos") return guardarDatos(req, env, ctx, yo.id);
    if (m === "POST" && p === "/api/me/logo") return subirLogo(req, env, yo.id);
    if (m === "POST" && p === "/api/me/titulo") return ponerTitulo(req, env, ctx, yo.id);
    if (m === "POST" && p === "/api/me/poster") return subirPoster(req, env, ctx, yo.id);
    if (m === "POST" && p === "/api/me/patreon") return loginPatreon(env, yo.id);
  }
  if (p.startsWith("/api/admin")) {
    if (!yo || !esAdmin(env, yo.id)) return json({ error: "Solo administradores" }, 403);
    return admin(req, env, ctx, p);
  }
  return json({ error: "No existe" }, 404);
}

/* ------------------------------------------------------------ utilidades */

function json(datos, status = 200) { return new Response(JSON.stringify(datos), { status, headers: { "Content-Type": "application/json; charset=utf-8" } }); }
function ir(a) { return new Response(null, { status: 302, headers: { Location: a } }); }
function cors(env, r) {
  const h = new Headers(r.headers);
  h.set("Access-Control-Allow-Origin", new URL(env.SITE_URL).origin);
  h.set("Access-Control-Allow-Headers", "Authorization, Content-Type");
  h.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  h.set("Vary", "Origin");
  return new Response(r.body, { status: r.status, headers: h });
}
const esAdmin = (env, id) => (env.ADMINS || "").split(",").map(s => s.trim()).includes(id);
async function cuerpo(req) { try { return await req.json(); } catch { return {}; } }

async function sesion(req, env) {
  const a = req.headers.get("Authorization") || "";
  const s = a.startsWith("Bearer ") ? await verificar(a.slice(7), env.SESSION_SECRET, ahora()) : null;
  return s && !s.tipo ? s : null; // el "state" de Patreon no vale como sesión
}

const usuario = async (env, id) => JSON.parse((await env.DB.get("user:" + id)) || "null");
const guardar = (env, u) => env.DB.put("user:" + u.id, JSON.stringify(u));

async function todos(env) {
  const out = [];
  let cursor;
  do {
    const r = await env.DB.list({ prefix: "user:", cursor });
    for (const k of r.keys) { const u = JSON.parse((await env.DB.get(k.name)) || "null"); if (u) out.push(u); }
    cursor = r.list_complete ? undefined : r.cursor;
  } while (cursor);
  return out;
}

function codigoNuevo() {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", b = crypto.getRandomValues(new Uint8Array(6));
  return "LL-" + [...b].map(x => abc[x % abc.length]).join("");
}

function catalogo() {
  return {
    tienda: C.TIENDA_KOFI,
    rangos: C.RANGOS.map(r => ({ rango: r.titulo || r.rango, beneficios: r.beneficios,
      pases: r.pases.filter(p => p.kofi).map(({ id, nombre, dias, precio, kofi }) => ({ id, nombre, dias, precio, url: `https://ko-fi.com/s/${kofi}` })) }))
      .filter(r => r.pases.length),
    patreon: C.PATREON_URL ? { ...C.PATREON, url: C.PATREON_URL } : null,
  };
}

function vista(u, env) {
  const t = ahora();
  return {
    id: u.id, discord: u.discord, avatar: u.avatar, vrchat: u.vrchat || "", marca: u.marca || "", codigo: u.codigo, kofiEmail: u.kofiEmail || "",
    patreon: !!u.patreonId, admin: esAdmin(env, u.id), logo: u.logo ? { estado: u.logo.estado, archivo: u.logo.archivo || null } : null,
    pases: L.activos(u, t).map(p => ({ rango: p.tipo === "anio" ? "VIP 1 año" : p.rango, desde: p.desde, hasta: p.hasta, origen: p.origen })), ahora: t,
    titulo: u.titulo || "", puedeTitulo: L.tieneAnio(u, t), tituloMax: C.TITULO_MAX,
    cupoPosters: L.cupoPosters(u, t, C.RANGOS_POSTER, C.POSTERS_ANIO), posters: L.postersValidos(u, t, C.RANGOS_POSTER, C.POSTERS_ANIO).map(x => x.n),
  };
}

// Vuelve a escribir la lista del mundo y los patrocinadores (solo hace commit si cambian).
async function publicar(env) {
  const t = ahora(), us = await todos(env);
  for (const u of us) { const n = (u.pases || []).length; L.podar(u, t); if ((u.pases || []).length !== n) await guardar(env, u); }
  await escribir(env, "docs/data/rangos.txt", L.construirLista(us, t), "Lista de rangos");
  await escribir(env, "docs/data/patrocinadores.json", JSON.stringify(L.construirPatrocinadores(us), null, 1), "Patrocinadores");
  await publicarHuecos(env, us, t);
}

// Logos y Galería VIP del mundo: cada imagen ocupa un hueco fijo (logos/hueco-N.png, posters/hueco-N.png),
// porque VRChat solo puede descargar URLs escritas al subir el mundo.
async function publicarHuecos(env, us, t) {
  const logos = us.filter(u => u.vrchat && u.logo?.archivo && L.activos(u, t).some(p => C.RANGOS_LOGO.includes(p.rango)))
    .map(u => ({ id: u.id, archivo: u.logo.archivo, vrchat: u.vrchat, marca: u.marca || u.vrchat, clave: "logopub:" + u.id }));
  const posters = us.filter(u => u.vrchat).flatMap(u => L.postersValidos(u, t, C.RANGOS_POSTER, C.POSTERS_ANIO)
    .map(x => ({ id: `${u.id}:${x.n}`, slot: x.n, archivo: x.v, vrchat: u.vrchat, marca: u.vrchat, clave: `poster:${u.id}:${x.n}` })));
  await huecos(env, "logos", logos, C.HUECOS_LOGO);
  await huecos(env, "posters", posters, C.HUECOS_POSTER, true);
}

async function huecos(env, tipo, elegibles, n, fijos = false) {
  const antes = JSON.parse((await env.DB.get("huecos:" + tipo)) || (tipo === "logos" && (await env.DB.get("huecos"))) || "[]");
  const r = fijos ? L.huecosFijos(antes, elegibles, n) : L.asignarHuecos(antes, elegibles, n);
  for (const i of r.cambiados) {
    const img = JSON.parse((await env.DB.get(elegibles.find(e => e.id === r.huecos[i].id).clave)) || "null");
    if (img) await escribir(env, `docs/${tipo}/hueco-${i}.png`, { b64: img.b64 }, tipo === "logos" ? "Logo en el mundo" : "Foto de la Galería VIP");
    else r.huecos[i] = null; // sin copia de la imagen: que la vuelva a subir
  }
  // Hueco que queda libre: se borra la imagen para que no siga en la web.
  for (let i = 0; i < n; i++) if (antes[i] && !r.huecos[i]) await borrar(env, `docs/${tipo}/hueco-${i}.png`, "Hueco libre").catch(() => {});
  await env.DB.put("huecos:" + tipo, JSON.stringify(r.huecos));
  await escribir(env, `docs/data/${tipo}.txt`, L.construirLogos(r.huecos), tipo === "logos" ? "Logos del mundo" : "Galería VIP");
}

/* ------------------------------------------------------------ Discord */

async function loginDiscord(env, url) {
  const estado = codigoNuevo();
  await env.DB.put("estado:" + estado, "1", { expirationTtl: 600 });
  const q = new URLSearchParams({ client_id: env.DISCORD_CLIENT_ID, response_type: "code", scope: "identify email", state: estado, redirect_uri: env.WORKER_URL + "/auth/discord/vuelta", prompt: "none" });
  return ir("https://discord.com/oauth2/authorize?" + q);
}

async function vueltaDiscord(env, url) {
  const code = url.searchParams.get("code"), estado = url.searchParams.get("state");
  if (!code || !estado || !(await env.DB.get("estado:" + estado))) return ir(env.SITE_URL + "/cuenta.html#error=login");
  await env.DB.delete("estado:" + estado);
  const tok = await fetch("https://discord.com/api/oauth2/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: env.DISCORD_CLIENT_ID, client_secret: env.DISCORD_CLIENT_SECRET, grant_type: "authorization_code", code, redirect_uri: env.WORKER_URL + "/auth/discord/vuelta" }),
  }).then(r => r.json());
  if (!tok.access_token) return ir(env.SITE_URL + "/cuenta.html#error=login");
  const d = await fetch("https://discord.com/api/users/@me", { headers: { Authorization: "Bearer " + tok.access_token } }).then(r => r.json());
  if (!d.id) return ir(env.SITE_URL + "/cuenta.html#error=login");

  let u = await usuario(env, d.id);
  if (!u) { u = { id: d.id, codigo: codigoNuevo(), pases: [], creado: ahora() }; await env.DB.put("codigo:" + u.codigo, u.id); }
  u.discord = d.global_name || d.username;
  u.avatar = d.avatar ? `https://cdn.discordapp.com/avatars/${d.id}/${d.avatar}.png?size=128` : null;
  if (d.email && d.verified) {
    const email = d.email.toLowerCase();
    if (u.email && u.email !== email) await env.DB.delete("email:" + u.email);
    u.email = email;
    await env.DB.put("email:" + email, u.id);
  }
  await guardar(env, u);
  await reclamar(env, null, u);
  const token = await firmar({ id: u.id, exp: ahora() + SESION_DIAS * L.DIA }, env.SESSION_SECRET);
  return ir(env.SITE_URL + "/cuenta.html#sesion=" + token);
}

/* ------------------------------------------------------------ datos del comprador */

async function guardarDatos(req, env, ctx, id) {
  const b = await cuerpo(req), u = await usuario(env, id);
  if ("vrchat" in b) {
    const n = L.limpiarNombre(b.vrchat);
    if (!n) return json({ error: "Nombre de VRChat no válido (sin , : @ #, máx. 32)" }, 400);
    if (n !== u.vrchat && u.cambioNombre && ahora() - u.cambioNombre < L.DIA) return json({ error: "Solo puedes cambiar el nombre una vez al día" }, 429);
    if (n !== u.vrchat) { u.vrchat = n; u.cambioNombre = ahora(); }
  }
  if ("marca" in b) u.marca = L.limpiarTexto(b.marca, 40);
  await guardar(env, u);
  publicarLuego(env, ctx);
  return json(await conCuadros(env, vista(u, env)));
}

async function ponerTitulo(req, env, ctx, id) {
  const b = await cuerpo(req), u = await usuario(env, id);
  if (!L.tieneAnio(u, ahora())) return json({ error: "El título propio es del pase VIP 1 año" }, 403);
  const tt = L.limpiarTitulo(b.titulo, C.TITULO_MAX);
  if (tt === null) return json({ error: `Título no válido (máx. ${C.TITULO_MAX} letras, sin , : @ # =)` }, 400);
  u.titulo = tt;
  await guardar(env, u);
  publicarLuego(env, ctx);
  return json(await conCuadros(env, vista(u, env)));
}

// Cuadros numerados: qué números están cogidos (por quién) para que el comprador elija uno libre.
async function cuadrosOcupados(env, t = ahora()) {
  const dueno = Array(C.HUECOS_POSTER).fill(null);
  for (const u of await todos(env)) for (const x of L.postersValidos(u, t, C.RANGOS_POSTER, C.POSTERS_ANIO)) if (x.n < dueno.length && !dueno[x.n]) dueno[x.n] = u.id;
  return dueno;
}
async function conCuadros(env, v) {
  const dueno = await cuadrosOcupados(env);
  v.cuadros = C.LUGARES_POSTER.map((lugar, n) => ({ n, lugar, estado: !dueno[n] ? "libre" : dueno[n] === v.id ? "tuyo" : "ocupado" }));
  return v;
}

// Galería VIP: se publica sola, sin aprobación. El admin puede quitar las fotos de un usuario.
async function subirPoster(req, env, ctx, id) {
  const b = await cuerpo(req), u = await usuario(env, id), n = Number(b.n), t = ahora();
  const cupo = L.cupoPosters(u, t, C.RANGOS_POSTER, C.POSTERS_ANIO);
  if (!cupo) return json({ error: "Los cuadros son para VIP+, Partner, Gerente y VIP 1 año" }, 403);
  if (!Number.isInteger(n) || n < 0 || n >= C.HUECOS_POSTER) return json({ error: "Ese cuadro no existe" }, 400);
  const mios = L.postersValidos(u, t, C.RANGOS_POSTER, C.POSTERS_ANIO);
  if (b.quitar) {
    u.posters = (u.posters || []).filter(x => x.n !== n);
    await env.DB.delete(`poster:${id}:${n}`);
  } else {
    if (!mios.some(x => x.n === n)) {
      if (mios.length >= cupo) return json({ error: `Ya tienes ${cupo} cuadro(s). Quita uno para elegir otro número.` }, 409);
      const dueno = (await cuadrosOcupados(env, t))[n];
      if (dueno && dueno !== id) return json({ error: "Ese número ya está apartado. Elige otro." }, 409);
    }
    // Las fotos que ya no cuentan (pase más bajo) se sueltan para no ocupar números.
    u.posters = mios.filter(x => x.n !== n);
    const img = L.imagenValida(b.imagen, 2_000_000);
    if (!img || img.mime !== "image/png") return json({ error: "Imagen no válida o demasiado grande" }, 400);
    await env.DB.put(`poster:${id}:${n}`, JSON.stringify(img));
    u.posters.push({ n, v: String(t) });
  }
  await guardar(env, u);
  publicarLuego(env, ctx);
  return json(await conCuadros(env, vista(u, env)));
}

async function subirLogo(req, env, id) {
  const b = await cuerpo(req), img = L.imagenValida(b.imagen);
  if (!img) return json({ error: "Imagen PNG, JPG o WEBP de hasta 512 KB" }, 400);
  const u = await usuario(env, id);
  await env.DB.put("logo:" + id, JSON.stringify(img));
  u.logo = { ...(u.logo || {}), estado: "pendiente" };
  await guardar(env, u);
  return json(await conCuadros(env, vista(u, env)));
}

/* ------------------------------------------------------------ Ko-fi */

// La tienda de Ko-fi no tiene campo de mensaje: el pago se enlaza por correo. Si alguien pagó antes de
// crear su cuenta (o con otro correo que luego apunta aquí), al entrar se le asignan sus pagos pendientes.
async function reclamar(env, ctx, u) {
  const correos = [u.email, u.kofiEmail].filter(Boolean);
  if (!correos.length) return u;
  let cambios = false;
  for (const k of (await env.DB.list({ prefix: "sinasignar:" })).keys) {
    const s = JSON.parse((await env.DB.get(k.name)) || "null");
    if (!s || !correos.includes(s.email)) continue;
    for (const x of s.pases) L.agregarPase(u, { rango: x.rango || C.RANGO_VENTA, dias: x.dias, tipo: x.tipo, origen: s.origen, ref: s.ref }, ahora());
    await env.DB.delete(k.name);
    await env.DB.put("pago:" + s.ref, u.id);
    cambios = true;
  }
  if (cambios) { await guardar(env, u); if (ctx) publicarLuego(env, ctx); else await publicar(env); }
  return u;
}

async function correoKofi(req, env, ctx, id) {
  const b = await cuerpo(req), u = await usuario(env, id);
  const email = String(b.email || "").trim().toLowerCase();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "Correo no válido" }, 400);
  if (email) {
    const otro = await env.DB.get("email:" + email);
    if (otro && otro !== id) return json({ error: "Ese correo ya está en otra cuenta. Escríbenos por Discord." }, 409);
  }
  if (u.kofiEmail && u.kofiEmail !== u.email && u.kofiEmail !== email) await env.DB.delete("email:" + u.kofiEmail);
  u.kofiEmail = email;
  if (email) await env.DB.put("email:" + email, id);
  await guardar(env, u);
  return json(await conCuadros(env, vista(await reclamar(env, ctx, u), env)));
}

async function webhookKofi(req, env, ctx) {
  const form = await req.formData();
  let d;
  try { d = JSON.parse(form.get("data")); } catch { console.warn("kofi: sin campo data válido"); return json({ error: "datos" }, 400); }
  // trim: el token pegado en la terminal puede traer espacios o un salto de línea
  if (!env.KOFI_TOKEN || String(d.verification_token || "").trim() !== env.KOFI_TOKEN.trim()) {
    console.warn("kofi: token no coincide (largo recibido " + String(d.verification_token || "").length + ", guardado " + (env.KOFI_TOKEN || "").length + ")");
    return json({ error: "token" }, 401);
  }
  console.log("kofi: " + d.type + " recibido");
  const ref = "kofi:" + d.kofi_transaction_id;
  if (await env.DB.get("pago:" + ref)) return json({ ok: true, repetido: true });
  const pases = L.pasesDeKofi(d, C.PASES);
  if (!pases.length) { console.log("kofi: sin pase del catálogo (" + (d.shop_items || []).map(i => i.direct_link_code).join(",") + ")"); await env.DB.put("pago:" + ref, "sin-pase"); return json({ ok: true, ignorado: true }); }
  const resumen = { ref, origen: "kofi", de: d.from_name || "", email: (d.email || "").toLowerCase(), mensaje: L.limpiarTexto(d.message, 200), importe: `${d.amount} ${d.currency}`, fecha: ahora(), pases: pases.map(x => ({ id: x.pase.id, rango: x.pase.rango, tipo: x.pase.tipo, dias: x.pase.dias * x.cantidad })) };

  const codigo = L.codigoEn(d.message);
  const id = (codigo && await env.DB.get("codigo:" + codigo)) || (resumen.email && await env.DB.get("email:" + resumen.email));
  if (id) await aplicarPago(env, id, resumen);
  else await env.DB.put("sinasignar:" + ref, JSON.stringify(resumen));
  await env.DB.put("pago:" + ref, id || "sin-asignar");
  publicarLuego(env, ctx);
  return json({ ok: true });
}

async function aplicarPago(env, id, resumen) {
  const u = await usuario(env, id);
  if (!u) return false;
  for (const x of resumen.pases) L.agregarPase(u, { rango: x.rango || C.RANGO_VENTA, dias: x.dias, tipo: x.tipo, origen: resumen.origen, ref: resumen.ref }, ahora());
  await guardar(env, u);
  return true;
}

/* ------------------------------------------------------------ Patreon */

// Devuelve el enlace de Patreon con un "state" firmado de 10 minutos (la sesión nunca va en la URL).
async function loginPatreon(env, id) {
  const estado = await firmar({ id, exp: ahora() + 600, tipo: "patreon" }, env.SESSION_SECRET);
  const q = new URLSearchParams({ response_type: "code", client_id: env.PATREON_CLIENT_ID, redirect_uri: env.WORKER_URL + "/auth/patreon/vuelta", scope: "identity identity[email]", state: estado });
  return json({ url: "https://www.patreon.com/oauth2/authorize?" + q });
}

async function vueltaPatreon(env, ctx, url) {
  const s = await verificar(url.searchParams.get("state"), env.SESSION_SECRET, ahora());
  const code = url.searchParams.get("code");
  if (!s || s.tipo !== "patreon" || !code) return ir(env.SITE_URL + "/cuenta.html#error=patreon");
  const tok = await fetch("https://www.patreon.com/api/oauth2/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ code, grant_type: "authorization_code", client_id: env.PATREON_CLIENT_ID, client_secret: env.PATREON_CLIENT_SECRET, redirect_uri: env.WORKER_URL + "/auth/patreon/vuelta" }),
  }).then(r => r.json());
  if (!tok.access_token) return ir(env.SITE_URL + "/cuenta.html#error=patreon");
  const yo = await fetch("https://www.patreon.com/api/oauth2/v2/identity", { headers: { Authorization: "Bearer " + tok.access_token } }).then(r => r.json());
  const pid = yo?.data?.id;
  if (!pid) return ir(env.SITE_URL + "/cuenta.html#error=patreon");
  const u = await usuario(env, s.id);
  u.patreonId = pid;
  await env.DB.put("patreon:" + pid, u.id);
  const estado = JSON.parse((await env.DB.get("patreonestado:" + pid)) || "null");
  if (estado) L.ponerPatreon(u, estado, C.RANGO_VENTA, ahora());
  await guardar(env, u);
  publicarLuego(env, ctx);
  return ir(env.SITE_URL + "/cuenta.html#patreon=ok");
}

async function webhookPatreon(req, env, ctx) {
  const texto = await req.text();
  const firma = req.headers.get("X-Patreon-Signature") || "";
  const esperada = createHmac("md5", env.PATREON_WEBHOOK_SECRET || "").update(texto).digest("hex");
  if (!env.PATREON_WEBHOOK_SECRET || firma.length !== esperada.length || !timingSafeEqual(Buffer.from(firma), Buffer.from(esperada))) return json({ error: "firma" }, 401);
  const est = L.estadoPatreon(JSON.parse(texto), C.PATREON.diasMargen, ahora());
  if (!est.userId) return json({ ok: true });
  await env.DB.put("patreonestado:" + est.userId, JSON.stringify(est));
  const id = (await env.DB.get("patreon:" + est.userId)) || (est.email && await env.DB.get("email:" + est.email));
  if (id) {
    const u = await usuario(env, id);
    if (u) { L.ponerPatreon(u, est, C.RANGO_VENTA, ahora()); await guardar(env, u); }
  }
  publicarLuego(env, ctx);
  return json({ ok: true });
}

/* ------------------------------------------------------------ admin */

async function admin(req, env, ctx, p) {
  const t = ahora();
  if (req.method === "GET" && p === "/api/admin/resumen") {
    const us = await todos(env);
    const sin = [];
    for (const k of (await env.DB.list({ prefix: "sinasignar:" })).keys) sin.push(JSON.parse(await env.DB.get(k.name)));
    return json({
      ahora: t, rangos: C.RANGOS_ADMIN,
      usuarios: us.map(u => ({ id: u.id, discord: u.discord, avatar: u.avatar, vrchat: u.vrchat || "", email: u.email || "", codigo: u.codigo, patreon: !!u.patreonId, logo: u.logo?.estado || null, posters: (u.posters || []).length, titulo: u.titulo || "", pases: L.activos(u, t) }))
        .sort((a, b) => b.pases.length - a.pases.length || (a.vrchat || a.discord).localeCompare(b.vrchat || b.discord)),
      sinAsignar: sin.sort((a, b) => b.fecha - a.fecha),
    });
  }
  if (req.method === "GET" && p === "/api/admin/logos") {
    const out = [];
    for (const k of (await env.DB.list({ prefix: "logo:" })).keys) {
      const id = k.name.slice(5), u = await usuario(env, id);
      if (u?.logo?.estado !== "pendiente") continue;
      const img = JSON.parse(await env.DB.get(k.name));
      out.push({ id, nombre: u.marca || u.vrchat || u.discord, imagen: `data:${img.mime};base64,${img.b64}` });
    }
    return json(out);
  }
  if (req.method !== "POST") return json({ error: "No existe" }, 404);
  const b = await cuerpo(req);
  const u = b.id ? await usuario(env, String(b.id)) : null;

  if (p === "/api/admin/pase") {
    const dias = L.duracionDias(b.dias), anio = b.rango === "VIP 1 año";
    if (!u || !C.RANGOS_ADMIN.includes(b.rango) || !dias) return json({ error: "Datos no válidos. Tiempo: 30, 60, 2m (meses), 2s (semanas), 1a (año), 12h" }, 400);
    L.agregarPase(u, { rango: anio ? "VIP+" : b.rango, dias, tipo: anio ? "anio" : undefined, origen: "admin", ref: "admin:" + t }, t);
    await guardar(env, u);
  } else if (p === "/api/admin/posters") {
    if (!u) return json({ error: "No existe" }, 404);
    for (const x of u.posters || []) await env.DB.delete(`poster:${u.id}:${x.n}`);
    u.posters = [];
    await guardar(env, u);
  } else if (p === "/api/admin/quitar") {
    if (!u) return json({ error: "No existe" }, 404);
    L.quitarActivos(u, t);
    await guardar(env, u);
  } else if (p === "/api/admin/vrchat") {
    const n = L.limpiarNombre(b.vrchat);
    if (!u || !n) return json({ error: "Nombre no válido" }, 400);
    u.vrchat = n;
    await guardar(env, u);
  } else if (p === "/api/admin/asignar") {
    const s = JSON.parse((await env.DB.get("sinasignar:" + b.ref)) || "null");
    if (!s || !u) return json({ error: "No existe" }, 404);
    await aplicarPago(env, u.id, s);
    await env.DB.delete("sinasignar:" + b.ref);
    await env.DB.put("pago:" + b.ref, u.id);
  } else if (p === "/api/admin/descartar") {
    await env.DB.delete("sinasignar:" + b.ref);
  } else if (p === "/api/admin/logo") {
    if (!u) return json({ error: "No existe" }, 404);
    const img = JSON.parse((await env.DB.get("logo:" + u.id)) || "null");
    if (b.aprobar && img) {
      if (u.logo?.archivo) await borrar(env, "docs/" + u.logo.archivo, "Logo anterior");
      const archivo = `logos/${u.id}-${t}.${img.ext}`;
      await escribir(env, "docs/" + archivo, { b64: img.b64 }, "Logo aprobado");
      u.logo = { estado: "aprobado", archivo };
      await env.DB.put("logopub:" + u.id, JSON.stringify(img)); // copia para los huecos del mundo
    } else {
      u.logo = { ...(u.logo || {}), estado: u.logo?.archivo ? "aprobado" : "rechazado" };
    }
    await env.DB.delete("logo:" + u.id);
    await guardar(env, u);
  } else if (p !== "/api/admin/publicar") return json({ error: "No existe" }, 404);

  publicarLuego(env, ctx);
  return json({ ok: true });
}
