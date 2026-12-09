// Sesión firmada (HMAC-SHA256): la web la guarda y la manda en "Authorization: Bearer".
const enc = new TextEncoder();
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const desdeB64u = (s) => atob(s.replace(/-/g, "+").replace(/_/g, "/"));

async function clave(secreto) {
  return crypto.subtle.importKey("raw", enc.encode(secreto), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

export async function firmar(datos, secreto) {
  const cuerpo = b64u(enc.encode(JSON.stringify(datos)));
  const firma = b64u(await crypto.subtle.sign("HMAC", await clave(secreto), enc.encode(cuerpo)));
  return cuerpo + "." + firma;
}

export async function verificar(token, secreto, ahora) {
  if (typeof token !== "string" || !secreto) return null;
  const [cuerpo, firma] = token.split(".");
  if (!cuerpo || !firma) return null;
  const bytes = Uint8Array.from(desdeB64u(firma), c => c.charCodeAt(0));
  const ok = await crypto.subtle.verify("HMAC", await clave(secreto), bytes, enc.encode(cuerpo));
  if (!ok) return null;
  const datos = JSON.parse(new TextDecoder().decode(Uint8Array.from(desdeB64u(cuerpo), c => c.charCodeAt(0))));
  return datos.exp && datos.exp > ahora ? datos : null;
}
