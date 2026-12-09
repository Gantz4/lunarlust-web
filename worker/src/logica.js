// LunarLust · Lógica pura (sin red ni almacenamiento): se prueba con  npm test.
export const DIA = 86400;

// Nombre de VRChat tal cual se ve en el juego. Sin , : @ # ni saltos: romperían la lista que lee el mundo.
export function limpiarNombre(s) {
  if (typeof s !== "string") return null;
  const n = s.normalize("NFC").replace(/\s+/g, " ").trim();
  if (n.length < 1 || n.length > 32 || /[,:@#]/.test(n)) return null;
  return n;
}

export function limpiarTexto(s, max) {
  if (typeof s !== "string") return "";
  return s.normalize("NFC").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, max);
}

export function activos(u, ahora) { return (u.pases || []).filter(p => p.hasta > ahora); }

// Un pase nuevo empieza cuando acaba el que ya tiene del mismo rango (los días se suman).
export function agregarPase(u, { rango, dias, origen, ref, tipo }, ahora) {
  u.pases = u.pases || [];
  const fin = u.pases.filter(p => p.rango === rango && p.hasta > ahora && p.origen !== "patreon")
    .reduce((m, p) => Math.max(m, p.hasta), ahora);
  const p = { rango, desde: fin, hasta: fin + Math.round(dias * DIA), origen, ref };
  if (tipo) p.tipo = tipo;
  u.pases.push(p);
  return p;
}

// Patreon: un único pase que se renueva con cada cobro y se corta si deja de pagar.
export function ponerPatreon(u, estado, rango, ahora) {
  u.pases = (u.pases || []).filter(p => p.origen !== "patreon");
  if (estado.activo && estado.hasta > ahora) u.pases.push({ rango, desde: ahora, hasta: estado.hasta, origen: "patreon", ref: "patreon" });
}

export function quitarActivos(u, ahora) {
  for (const p of u.pases || []) if (p.hasta > ahora) p.hasta = ahora;
}

// Borra lo caducado hace más de 60 días para que no crezca sin fin.
export function podar(u, ahora) { u.pases = (u.pases || []).filter(p => p.hasta > ahora - 60 * DIA); }

// La lista que lee el mundo:  Rango: nombre @caduca, otro @caduca
export function construirLista(usuarios, ahora) {
  const por = new Map();
  for (const u of usuarios) {
    if (!u.vrchat) continue;
    const fin = new Map();
    for (const p of activos(u, ahora)) fin.set(p.rango, Math.max(fin.get(p.rango) || 0, p.hasta));
    for (const [r, h] of fin) { if (!por.has(r)) por.set(r, []); por.get(r).push(`${u.vrchat} @${h}`); }
  }
  let t = `# LunarLust · pases de la web (${new Date(ahora * 1000).toISOString()})\n# Rango: nombre de VRChat @caduca (segundos Unix UTC)\n`;
  for (const r of [...por.keys()].sort()) t += `${r}: ${por.get(r).sort().join(", ")}\n`;
  const tit = usuarios.filter(u => u.vrchat && u.titulo && tieneAnio(u, ahora)).map(u => `${u.vrchat} = ${u.titulo}`);
  if (tit.length) t += `Titulo: ${tit.sort().join(", ")}\n`;
  return t;
}

export const tieneAnio = (u, ahora) => activos(u, ahora).some(p => p.tipo === "anio");

// Título propio de la etiqueta: sin , : @ # = (romperían la lista), en mayúsculas.
export function limpiarTitulo(s, max) {
  if (typeof s !== "string") return null;
  const n = s.normalize("NFC").replace(/\s+/g, " ").trim().toUpperCase();
  if (n.length > max || /[,:@#=<>\u0000-\u001f]/.test(n)) return null;
  return n;
}

// Cuántas fotos puede tener en la Galería VIP según sus pases activos.
export function cupoPosters(u, ahora, rangosPoster, deAnio) {
  const a = activos(u, ahora);
  if (a.some(p => p.tipo === "anio")) return deAnio;
  return a.some(p => rangosPoster.includes(p.rango)) ? 1 : 0;
}

// Tiempo escrito por el admin: "30" o "30d" días, "2s" semanas, "2m" meses (30 d), "1a" años, "12h" horas.
export function duracionDias(texto) {
  const m = /^\s*(\d+(?:[.,]\d+)?)\s*([dhsmay]?)\S*\s*$/i.exec(String(texto ?? ""));
  if (!m) return null;
  const k = { "": 1, d: 1, h: 1 / 24, s: 7, m: 30, a: 365, y: 365 }[m[2].toLowerCase()];
  const d = parseFloat(m[1].replace(",", ".")) * k;
  return d > 0 && d <= 3650 ? d : null;
}

export function construirPatrocinadores(usuarios) {
  return usuarios.filter(u => u.logo && u.logo.estado === "aprobado" && u.logo.archivo)
    .map(u => ({ nombre: u.marca || u.vrchat || u.discord, logo: u.logo.archivo }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre));
}

// Huecos de logos del mundo: quien sigue con el mismo logo conserva su hueco; los nuevos ocupan huecos libres.
// "cambiados" = huecos cuyo archivo hay que (re)escribir. Si no caben todos, se quedan fuera los últimos.
export function asignarHuecos(antes, elegibles, n) {
  const huecos = Array.from({ length: n }, (_, i) => {
    const a = antes[i], e = a && elegibles.find(x => x.id === a.id);
    return e ? { ...e, nuevo: e.archivo !== a.archivo } : null;
  });
  for (const e of elegibles) {
    if (huecos.some(h => h && h.id === e.id)) continue;
    const libre = huecos.indexOf(null);
    if (libre < 0) break;
    huecos[libre] = { ...e, nuevo: true };
  }
  const cambiados = huecos.map((h, i) => (h && h.nuevo ? i : -1)).filter(i => i >= 0);
  return { huecos: huecos.map(h => h && { id: h.id, archivo: h.archivo, vrchat: h.vrchat, marca: h.marca }), cambiados };
}

// Cuadros con número elegido por el comprador: cada imagen va a su hueco. "cambiados" = huecos a (re)escribir.
export function huecosFijos(antes, elegibles, n) {
  const huecos = Array(n).fill(null);
  for (const e of elegibles) if (e.slot >= 0 && e.slot < n && !huecos[e.slot]) huecos[e.slot] = { id: e.id, archivo: e.archivo, vrchat: e.vrchat, marca: e.marca };
  const cambiados = huecos.map((h, i) => (h && (!antes[i] || antes[i].id !== h.id || antes[i].archivo !== h.archivo) ? i : -1)).filter(i => i >= 0);
  return { huecos, cambiados };
}

// Fotos que cuentan de un usuario: las primeras que le permite su pase (las demás quedan libres para otros).
export function postersValidos(u, ahora, rangosPoster, deAnio) {
  return (u.posters || []).slice(0, cupoPosters(u, ahora, rangosPoster, deAnio));
}

// Lo que lee el mundo: hueco<TAB>nombre VRChat<TAB>marca
export function construirLogos(huecos) {
  return huecos.map((h, i) => (h ? `${i}\t${h.vrchat}\t${h.marca.replace(/[\t\r\n]/g, " ")}\n` : "")).join("");
}

// Ko-fi: productos de la tienda → pases del catálogo.
export function pasesDeKofi(datos, catalogo) {
  const out = [];
  for (const it of datos.shop_items || []) {
    const p = catalogo.find(c => c.kofi && c.kofi === it.direct_link_code);
    if (p) out.push({ pase: p, cantidad: Math.max(1, Math.min(12, parseInt(it.quantity, 10) || 1)) });
  }
  return out;
}

export function codigoEn(texto) {
  const m = /LL-[A-Z0-9]{6}/i.exec(texto || "");
  return m ? m[0].toUpperCase() : null;
}

// Patreon (webhook members:*): ¿paga ahora y hasta cuándo?
export function estadoPatreon(payload, diasMargen, ahora) {
  const a = (payload && payload.data && payload.data.attributes) || {};
  const userId = payload?.data?.relationships?.user?.data?.id || null;
  const activo = a.patron_status === "active_patron";
  const cobro = a.next_charge_date ? Math.floor(Date.parse(a.next_charge_date) / 1000) : 0;
  const hasta = activo ? Math.max(cobro, ahora + 31 * DIA) + diasMargen * DIA : ahora;
  return { userId, email: (a.email || "").toLowerCase(), activo, hasta };
}

export function imagenValida(dataUrl, max = 700000) { // max en caracteres base64 (700000 ≈ 512 KB)
  const m = /^data:(image\/(png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl || "");
  if (!m) return null;
  if (m[3].length > max) return null;
  return { mime: m[1], ext: m[2] === "jpeg" ? "jpg" : m[2], b64: m[3] };
}
