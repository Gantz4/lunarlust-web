// Escribe archivos en el repo de GitHub Pages (la lista que lee el mundo y los logos aprobados).
function b64DeTexto(s) {
  const bytes = new TextEncoder().encode(s);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(bin);
}

async function gh(env, metodo, ruta, cuerpo) {
  const r = await fetch(`https://api.github.com/repos/${env.GITHUB_REPO}/contents/${ruta}`, {
    method: metodo,
    headers: { Authorization: `Bearer ${env.GITHUB_TOKEN}`, Accept: "application/vnd.github+json", "User-Agent": "lunarlust-web", "Content-Type": "application/json" },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
  });
  return r;
}

// contenido: texto, o { b64 } para binarios. No hace commit si no cambia nada.
export async function escribir(env, ruta, contenido, mensaje) {
  const b64 = typeof contenido === "string" ? b64DeTexto(contenido) : contenido.b64;
  const previo = await gh(env, "GET", `${ruta}?ref=${env.GITHUB_BRANCH}`);
  let sha;
  if (previo.ok) {
    const p = await previo.json();
    if ((p.content || "").replace(/\n/g, "") === b64) return false;
    sha = p.sha;
  }
  const r = await gh(env, "PUT", ruta, { message: mensaje, content: b64, branch: env.GITHUB_BRANCH, sha });
  if (!r.ok) throw new Error(`GitHub ${r.status}: ${await r.text()}`);
  return true;
}

export async function borrar(env, ruta, mensaje) {
  const previo = await gh(env, "GET", `${ruta}?ref=${env.GITHUB_BRANCH}`);
  if (!previo.ok) return;
  const { sha } = await previo.json();
  await gh(env, "DELETE", ruta, { message: mensaje, sha, branch: env.GITHUB_BRANCH });
}
