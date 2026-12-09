// LunarLust · Web de pases (sin librerías). Todo texto de usuarios se pinta con textContent.
const API = (window.LL && window.LL.api) || "";
const $ = (s) => document.querySelector(s);

function h(tag, attrs = {}, ...hijos) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") e.className = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) e.setAttribute(k, v === true ? "" : v);
  }
  for (const c of hijos.flat()) if (c != null && c !== false) e.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return e;
}

// Sesión: llega en el #sesion=… tras el login y se guarda en este navegador.
const token = {
  get: () => localStorage.getItem("ll_sesion"),
  set: (t) => localStorage.setItem("ll_sesion", t),
  borrar: () => localStorage.removeItem("ll_sesion"),
};
const hash = new URLSearchParams(location.hash.slice(1));
if (hash.get("sesion")) { token.set(hash.get("sesion")); history.replaceState(null, "", location.pathname); }

async function api(ruta, opciones = {}) {
  const r = await fetch(API + ruta, {
    ...opciones,
    headers: { "Content-Type": "application/json", ...(token.get() ? { Authorization: "Bearer " + token.get() } : {}) },
  });
  const datos = await r.json().catch(() => ({}));
  if (r.status === 401) token.borrar();
  if (!r.ok) throw new Error(datos.error || "Error " + r.status);
  return datos;
}
const post = (ruta, cuerpo) => api(ruta, { method: "POST", body: JSON.stringify(cuerpo || {}) });

function aviso(texto, bien = false) {
  const m = $("#mensaje");
  if (m) { m.replaceChildren(h("div", { class: "aviso" + (bien ? " ok" : "") }, texto)); return; }
  const t = h("div", { class: "toast", role: "status" }, texto);
  document.body.append(t);
  setTimeout(() => t.remove(), 3500);
}

function queda(seg) {
  if (seg <= 0) return "caducado";
  const d = Math.floor(seg / 86400), hh = Math.floor(seg % 86400 / 3600), mm = Math.floor(seg % 3600 / 60), ss = seg % 60;
  return (d ? d + "d " : "") + String(hh).padStart(2, "0") + ":" + String(mm).padStart(2, "0") + ":" + String(ss).padStart(2, "0");
}
const fecha = (s) => new Date(s * 1000).toLocaleString("es", { dateStyle: "medium", timeStyle: "short" });

const CATALOGO_RESPALDO = { rangos: [] };
async function catalogo() { try { return await api("/api/catalogo"); } catch { return CATALOGO_RESPALDO; } }

function tarjetasPases(cat, conCodigo) {
  const caja = $("#lista-pases");
  if (!caja) return;
  const grupos = cat.rangos.map(r => {
    const destacado = r.pases.length > 2 ? r.pases[r.pases.length - 2].id : null;
    return h("div", { class: "grupo-rango" },
      h("h3", { class: "degradado" }, r.rango),
      h("ul", { class: "lista suave" }, ...r.beneficios.map(b => h("li", {}, b))),
      h("div", { class: "rejilla-tarjetas" }, ...r.pases.map(p => h("div", { class: "tarjeta pase" + (p.id === destacado ? " destacado" : "") },
        p.id === destacado ? h("span", { class: "insignia" }, "MÁS ELEGIDO") : null,
        h("h3", {}, p.nombre),
        h("div", { class: "precio degradado" }, p.precio),
        h("div", { class: "suave" }, `${p.dias} ${p.dias === 1 ? "día" : "días"} de ${r.rango}`),
        h("a", { class: "btn" + (p.id === destacado ? " lleno" : ""), href: p.url, target: "_blank", rel: "noopener",
          onclick: conCodigo ? () => aviso("Paga con el correo de tu Discord o con el que pusiste en \"Tu correo de Ko-fi\". Luego recarga esta página.", true) : null }, "Comprar en Ko-fi"),
      ))));
  });
  // Dos pestañas: primero VIP (una tarjeta por rango, de más barato a más caro) y luego los pases de Gerente.
  const esGerente = cat.rangos.map(r => r.rango === "Gerente");
  const precio = (p) => parseFloat(String(p.precio).replace(/[^0-9.]/g, "")) || 0;
  const vip = cat.rangos.filter((_, i) => !esGerente[i]).flatMap(r => r.pases.map(p => ({ r, p }))).sort((x, y) => precio(x.p) - precio(y.p));
  const tarjetasVip = vip.length ? [h("div", { class: "rejilla-tarjetas rangos" }, ...vip.map(({ r, p }) => h("div", { class: "tarjeta pase" },
    h("h3", { class: "degradado" }, r.rango),
    h("div", { class: "precio" }, p.precio),
    h("div", { class: "suave" }, p.dias >= 365 ? "1 año" : `${p.dias} días`),
    h("ul", { class: "lista" }, ...r.beneficios.map(b => h("li", {}, b))),
    h("a", { class: "btn", href: p.url, target: "_blank", rel: "noopener",
      onclick: conCodigo ? () => aviso("Paga con el correo de tu Discord o con el que pusiste en \"Tu correo de Ko-fi\". Luego recarga esta página.", true) : null }, "Comprar en Ko-fi"))))] : [];
  const pestanas = [
    { nombre: "VIP y Partner", grupos: tarjetasVip },
    { nombre: "Pases Gerente", grupos: grupos.filter((_, i) => esGerente[i]) },
  ].filter(p => p.grupos.length);
  const paneles = pestanas.map(p => h("div", { class: "panel-pestana", role: "tabpanel" }, ...p.grupos));
  const botones = pestanas.map((p, i) => h("button", { type: "button", class: "pestana", role: "tab", onclick: () => elegir(i) }, p.nombre));
  function elegir(i) {
    botones.forEach((b, k) => b.setAttribute("aria-selected", String(k === i)));
    paneles.forEach((pn, k) => pn.classList.toggle("oculto", k !== i));
  }
  elegir(0);
  caja.replaceChildren(h("div", { class: "pestanas", role: "tablist" }, ...botones), ...paneles);
}

/* ------------------------------------------------------------ portada */

async function inicio() {
  const cat = await catalogo();
  if (cat.rangos[0]) $("#beneficios").replaceChildren(...cat.rangos[0].beneficios.map(b => h("li", {}, b)));
  tarjetasPases(cat);
  try {
    const lista = await fetch("data/patrocinadores.json", { cache: "no-store" }).then(r => r.json());
    $("#logos").replaceChildren(...(lista.length ? lista.map(p => h("div", { class: "logo" }, h("img", { src: p.logo, alt: p.nombre, loading: "lazy" }), p.nombre))
      : [h("div", { class: "logo" }, "¿Tu logo aquí? Hazte Gerente o Partner")]));
  } catch { /* sin patrocinadores todavía */ }
}

/* ------------------------------------------------------------ mi cuenta */

let reloj;
async function cuenta() {
  $("#boton-discord").href = API + "/auth/discord";
  if (hash.get("error")) aviso("No se pudo completar: " + hash.get("error") + ". Inténtalo otra vez.");
  if (hash.get("patreon") === "ok") aviso("Patreon vinculado. Si eres mecenas activo, tu pase ya está puesto.", true);
  if (hash.get("error") || hash.get("patreon")) history.replaceState(null, "", location.pathname);
  if (!token.get()) { $("#sin-sesion").classList.remove("oculto"); return; }
  let yo;
  try { yo = await api("/api/me"); } catch (e) { token.borrar(); $("#sin-sesion").classList.remove("oculto"); return; }
  $("#con-sesion").classList.remove("oculto");
  pintarCuenta(yo);
  tarjetasPases(await catalogo(), yo.codigo);

  $("#salir").onclick = () => { token.borrar(); location.reload(); };
  $("#form-kofi").onsubmit = async (ev) => {
    ev.preventDefault();
    const antes = yo.pases.length;
    try { yo = await post("/api/me/kofi", { email: $("#kofi-email").value }); pintarCuenta(yo); aviso(yo.pases.length > antes ? "¡Pago encontrado! Tu pase ya está activo." : "Guardado. Los pagos con ese correo llegarán a tu cuenta.", true); }
    catch (e) { aviso(e.message); }
  };
  $("#copiar").onclick = () => navigator.clipboard.writeText(yo.codigo).then(() => aviso("Código copiado", true));
  $("#form-datos").onsubmit = async (ev) => {
    ev.preventDefault();
    try { yo = await post("/api/me/datos", { vrchat: $("#vrchat").value, marca: $("#marca").value }); pintarCuenta(yo); aviso("Guardado. El mundo lo verá en unos minutos.", true); }
    catch (e) { aviso(e.message); }
  };
  if ($("#vincular-patreon")) $("#vincular-patreon").onclick = async () => { try { location.href = (await post("/api/me/patreon")).url; } catch (e) { aviso(e.message); } };

  let imagen = null;
  $("#archivo-logo").onchange = async (ev) => {
    const f = ev.target.files[0];
    if (!f) return;
    try { imagen = await reducir(f, 512); $("#vista-logo").src = imagen; $("#vista-logo").classList.remove("oculto"); $("#subir-logo").disabled = false; }
    catch { aviso("No se pudo leer la imagen"); }
  };
  $("#form-titulo").onsubmit = async (ev) => {
    ev.preventDefault();
    try { yo = await post("/api/me/titulo", { titulo: $("#titulo").value }); pintarCuenta(yo); aviso("Título guardado. En el club sale en unos minutos.", true); }
    catch (e) { aviso(e.message); }
  };
  $("#subir-logo").onclick = async () => {
    try { yo = await post("/api/me/logo", { imagen }); pintarCuenta(yo); $("#subir-logo").disabled = true; aviso("Logo enviado. Te avisamos cuando esté aprobado.", true); }
    catch (e) { aviso(e.message); }
  };
}

function pintarCuenta(yo) {
  if (yo.avatar) $("#avatar").src = yo.avatar;
  $("#nombre-discord").textContent = yo.discord;
  $("#vrchat").value = yo.vrchat;
  $("#marca").value = yo.marca;
  $("#kofi-email").value = yo.kofiEmail || "";
  $("#codigo").textContent = yo.codigo;
  $("#enlace-admin").classList.toggle("oculto", !yo.admin);
  const tiene = yo.pases.length > 0;
  $("#estado-rango").replaceChildren(...[tiene ? h("span", { class: "chip oro" }, "★ " + yo.pases[0].rango.toUpperCase() + " ACTIVO") : h("span", { class: "chip gris" }, "Sin pase activo"),
    yo.vrchat ? null : h("span", { class: "chip", style: "margin-left:8px;color:var(--magenta)" }, "Falta tu nombre de VRChat")].filter(Boolean));
  if ($("#patreon-estado")) $("#patreon-estado").replaceChildren(yo.patreon ? h("span", { class: "chip" }, "Patreon vinculado") : h("span", { class: "chip gris" }, "Sin vincular"));
  if ($("#vincular-patreon")) $("#vincular-patreon").textContent = yo.patreon ? "Volver a vincular" : "Vincular Patreon";
  const est = { pendiente: ["En revisión", "chip"], aprobado: ["Publicado", "chip oro"], rechazado: ["Rechazado: prueba con otro", "chip gris"] }[yo.logo?.estado];
  $("#logo-estado").replaceChildren(est ? h("span", { class: est[1] }, est[0]) : "");
  if (yo.logo?.archivo && $("#vista-logo").classList.contains("oculto")) { $("#vista-logo").src = yo.logo.archivo; $("#vista-logo").classList.remove("oculto"); }

  $("#caja-titulo").classList.toggle("oculto", !yo.puedeTitulo);
  $("#titulo-max").textContent = yo.tituloMax;
  $("#titulo").maxLength = yo.tituloMax;
  if (document.activeElement !== $("#titulo")) $("#titulo").value = yo.titulo;
  pintarPosters(yo);

  // Agrupa por rango: un pase que sigue a otro cuenta como uno solo.
  const fin = {};
  for (const p of yo.pases) fin[p.rango] = Math.max(fin[p.rango] || 0, p.hasta);
  const diff = Math.floor(Date.now() / 1000) - yo.ahora;
  const filas = Object.entries(fin).map(([r, hasta]) => {
    const c = h("span", { class: "cuenta-atras" });
    c.dataset.hasta = hasta;
    const origen = yo.pases.some(p => p.rango === r && p.origen === "patreon") ? " · Patreon (se renueva solo)" : "";
    return h("div", { class: "pase-activo" }, h("div", {}, h("b", {}, r), h("div", { class: "suave", style: "font-size:13px" }, "Hasta " + fecha(hasta) + origen)), c);
  });
  $("#pases-activos").replaceChildren(...(filas.length ? filas : [h("p", { class: "suave" }, "Todavía no tienes pases. Elige uno abajo.")]));
  clearInterval(reloj);
  const tic = () => document.querySelectorAll(".cuenta-atras").forEach(e => e.textContent = queda(+e.dataset.hasta - (Math.floor(Date.now() / 1000) - diff)));
  tic();
  reloj = setInterval(tic, 1000);
}

// Cuadros numerados del mapa: el comprador aparta un número libre subiendo su foto ahí.
function pintarPosters(yo) {
  $("#caja-posters").classList.toggle("oculto", !yo.cupoPosters);
  if (!yo.cupoPosters) return;
  const quedan = yo.cupoPosters - yo.posters.length;
  $("#cupo-posters").textContent = quedan > 0 ? `Puedes apartar ${quedan} cuadro(s) más.` : `Ya tienes tus ${yo.cupoPosters} cuadro(s). Para cambiar de número, quita uno.`;
  const subir = (n, boton) => {
    const archivo = h("input", { type: "file", accept: "image/png,image/jpeg,image/webp", class: "oculto" });
    archivo.onchange = async () => {
      const f = archivo.files[0];
      if (!f) return;
      boton.disabled = true;
      try {
        const imagen = await reducir(f, 1024, 2 / 3);
        yo = await post("/api/me/poster", { n, imagen });
        pintarPosters(yo);
        aviso(`Foto puesta en el cuadro Nº ${n + 1}. En el club sale en unos minutos.`, true);
      } catch (e) { boton.disabled = false; aviso(e.message || "No se pudo leer la imagen"); }
    };
    archivo.click();
  };
  $("#posters").replaceChildren(...yo.cuadros.map(c => {
    const tuyo = c.estado === "tuyo", libre = c.estado === "libre";
    const boton = h("button", { class: "btn peque" + (tuyo ? "" : " oro") }, tuyo ? "Cambiar foto" : "Apartar");
    boton.onclick = () => subir(c.n, boton);
    return h("div", { class: "tarjeta cuadro " + c.estado },
      h("div", { class: "numero" }, "Nº " + (c.n + 1)),
      h("div", { class: "suave", style: "font-size:13px" }, c.lugar),
      h("span", { class: tuyo ? "chip oro" : libre ? "chip" : "chip gris" }, tuyo ? "Tuyo" : libre ? "Libre" : "Ocupado"),
      h("div", { class: "fila", style: "margin-top:10px" },
        tuyo || (libre && quedan > 0) ? boton : null,
        tuyo ? h("button", { class: "btn peque magenta", onclick: async () => {
          try { yo = await post("/api/me/poster", { n: c.n, quitar: true }); pintarPosters(yo); aviso("Cuadro liberado", true); } catch (e) { aviso(e.message); }
        } }, "Quitar") : null));
  }));
}

// Ajusta la imagen a "max" px en el navegador (pesa menos y quita datos ocultos del archivo).
function reducir(archivo, max, proporcion = 1) {
  return new Promise((ok, mal) => {
    const img = new Image();
    img.onload = () => {
      // Lienzo cuadrado con el logo centrado: en el mundo sale en un panel cuadrado.
      // Lienzo con la proporción del cuadro del mundo (cuadrado para logos, 2:3 para pósters) y la imagen centrada.
      const k = Math.min(1, max / Math.max(img.width, img.height)), w = Math.round(img.width * k), hh = Math.round(img.height * k);
      const alto = Math.max(hh, Math.round(w / proporcion)), ancho = Math.round(alto * proporcion);
      const c = h("canvas", { width: ancho, height: alto });
      c.getContext("2d").drawImage(img, (ancho - w) / 2, (alto - hh) / 2, w, hh);
      URL.revokeObjectURL(img.src);
      ok(c.toDataURL("image/png"));
    };
    img.onerror = mal;
    img.src = URL.createObjectURL(archivo);
  });
}

/* ------------------------------------------------------------ admin */

let datosAdmin;
async function admin() {
  if (!token.get()) { location.href = "cuenta.html"; return; }
  $("#enlace-admin").classList.remove("oculto");
  $("#publicar").onclick = () => accion("/api/admin/publicar", {}, "Publicando: GitHub tarda ~1 min");
  $("#buscar").oninput = pintarUsuarios;
  await recargarAdmin();
}

async function recargarAdmin() {
  try { datosAdmin = await api("/api/admin/resumen"); }
  catch (e) { aviso(e.message); return; }
  const activos = datosAdmin.usuarios.filter(u => u.pases.length).length;
  $("#cifras").replaceChildren(
    h("div", { class: "tarjeta" }, h("div", { class: "precio degradado" }, activos), h("div", { class: "suave" }, "Pases activos")),
    h("div", { class: "tarjeta" }, h("div", { class: "precio degradado" }, datosAdmin.usuarios.length), h("div", { class: "suave" }, "Cuentas")),
    h("div", { class: "tarjeta" }, h("div", { class: "precio degradado" }, datosAdmin.sinAsignar.length), h("div", { class: "suave" }, "Pagos sin asignar")),
  );
  const opciones = () => h("select", {}, h("option", { value: "" }, "Elige usuario…"), ...datosAdmin.usuarios.map(u => h("option", { value: u.id }, `${u.discord} · ${u.vrchat || "sin VRChat"} · ${u.codigo}`)));
  $("#sin-asignar").replaceChildren(...(datosAdmin.sinAsignar.length ? datosAdmin.sinAsignar.map(s => {
    const sel = opciones();
    return h("tr", {}, h("td", {}, fecha(s.fecha)), h("td", {}, s.de, h("div", { class: "suave" }, s.email)), h("td", {}, s.mensaje),
      h("td", {}, s.pases.map(p => p.dias + " días").join(", "), h("div", { class: "suave" }, s.importe)),
      h("td", {}, sel),
      h("td", {}, h("div", { class: "fila" },
        h("button", { class: "btn peque", onclick: () => sel.value ? accion("/api/admin/asignar", { ref: s.ref, id: sel.value }, "Pase asignado") : aviso("Elige un usuario") }, "Asignar"),
        h("button", { class: "btn peque magenta", onclick: () => confirm("¿Descartar este pago? No da ningún pase.") && accion("/api/admin/descartar", { ref: s.ref }, "Descartado") }, "Descartar"))));
  }) : [h("tr", {}, h("td", { colspan: 6, class: "suave" }, "Nada pendiente"))]));
  pintarUsuarios();
  try {
    const logos = await api("/api/admin/logos");
    $("#logos-pendientes").replaceChildren(...(logos.length ? logos.map(l => h("div", { class: "logo" },
      h("img", { src: l.imagen, alt: l.nombre }), l.nombre,
      h("div", { class: "fila" },
        h("button", { class: "btn peque", onclick: () => accion("/api/admin/logo", { id: l.id, aprobar: true }, "Logo publicado") }, "Aprobar"),
        h("button", { class: "btn peque magenta", onclick: () => accion("/api/admin/logo", { id: l.id, aprobar: false }, "Logo rechazado") }, "Rechazar"))))
      : [h("p", { class: "suave" }, "No hay logos pendientes")]));
  } catch (e) { aviso(e.message); }
}

function pintarUsuarios() {
  const q = $("#buscar").value.trim().toLowerCase();
  const lista = datosAdmin.usuarios.filter(u => !q || [u.discord, u.vrchat, u.email, u.codigo].some(x => (x || "").toLowerCase().includes(q)));
  $("#usuarios").replaceChildren(...lista.map(u => {
    const dias = h("input", { value: "30", style: "max-width:90px", "aria-label": "Tiempo", title: "30 = 30 días · 2m = 2 meses · 2s = 2 semanas · 1a = 1 año · 12h = 12 horas" });
    const rango = h("select", { "aria-label": "Rango" }, ...datosAdmin.rangos.map(r => h("option", { value: r }, r)));
    const fin = {};
    for (const p of u.pases) fin[p.rango] = Math.max(fin[p.rango] || 0, p.hasta);
    return h("tr", {},
      h("td", {}, u.avatar ? h("img", { class: "mini-av", src: u.avatar, alt: "" }) : null, u.discord, h("div", { class: "suave" }, u.codigo + (u.patreon ? " · Patreon" : "") + (u.logo ? " · logo " + u.logo : "") + (u.titulo ? " · título " + u.titulo : "")),
        u.posters ? h("button", { class: "btn peque magenta", style: "margin-top:4px", onclick: () => confirm(`¿Borrar las ${u.posters} fotos de ${u.discord} de la Galería VIP?`) && accion("/api/admin/posters", { id: u.id }, "Fotos borradas") }, `Borrar ${u.posters} foto(s)`) : null),
      h("td", {}, h("button", { class: "btn peque", title: "Cambiar nombre de VRChat", onclick: () => { const n = prompt("Nombre de VRChat", u.vrchat); if (n != null) accion("/api/admin/vrchat", { id: u.id, vrchat: n }, "Nombre cambiado"); } }, u.vrchat || "— poner —")),
      h("td", {}, Object.keys(fin).length ? Object.entries(fin).map(([r, t]) => h("div", {}, h("span", { class: "chip oro" }, r), " " + queda(t - datosAdmin.ahora))) : h("span", { class: "suave" }, "—")),
      h("td", {}, h("div", { class: "fila" }, dias, rango, h("button", { class: "btn peque oro", onclick: () => accion("/api/admin/pase", { id: u.id, dias: dias.value, rango: rango.value }, "Pase dado") }, "Dar"))),
      h("td", {}, u.pases.length ? h("button", { class: "btn peque magenta", onclick: () => confirm(`¿Quitar los pases de ${u.discord}?`) && accion("/api/admin/quitar", { id: u.id }, "Pases quitados") }, "Quitar") : null),
    );
  }));
}

async function accion(ruta, cuerpo, texto) {
  try { await post(ruta, cuerpo); aviso(texto, true); await recargarAdmin(); }
  catch (e) { aviso(e.message); }
}

/* ------------------------------------------------------------ arranque */

if (token.get()) $("#enlace-cuenta").textContent = "Mi cuenta";
({ inicio, cuenta, admin })[document.body.dataset.pagina]?.();
