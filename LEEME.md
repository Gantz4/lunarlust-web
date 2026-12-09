# LunarLust · Web de pases

La web vende pases **Gerente** por días (Ko-fi) o por meses (Patreon). Al pagar, el comprador sale en una lista
que lee el mundo de VRChat, y el rango se quita solo cuando caduca.

```
docs/      → la web (GitHub Pages) + data/rangos.txt (lo lee el mundo) + logos aprobados
worker/    → Cloudflare Worker: login con Discord, webhooks de Ko-fi y Patreon, panel de admin
```

## Puesta en marcha (una vez)

### 1. GitHub
1. Crea un repo **público** llamado `lunarlust-web` y sube esta carpeta.
2. Settings → Pages → *Deploy from a branch* → `main` / `/docs`.
3. Crea un token: Settings → Developer settings → *Fine-grained tokens*, solo ese repo, permiso **Contents: Read and write**.

### 2. Discord (login)
1. https://discord.com/developers/applications → New Application → OAuth2.
2. Redirect: `https://lunarlust-web.TU_SUBDOMINIO.workers.dev/auth/discord/vuelta`
3. Copia *Client ID* y *Client Secret*. Tu id de Discord (modo desarrollador → clic derecho → Copiar ID) va en `ADMINS`.

### 3. Ko-fi (pases por días)
1. En tu tienda de Ko-fi crea un producto digital por pase (1, 3, 7, 30 días). El código es lo que va tras `ko-fi.com/s/`.
2. Ponlos en `worker/src/config.js` (`PASES`, `TIENDA_KOFI`).
3. Ko-fi → Settings → API → Webhook URL: `https://…workers.dev/webhook/kofi`. Copia el *Verification Token*.

### 4. Patreon (mensual)
1. https://www.patreon.com/portal/registration/register-clients → nuevo cliente. Redirect: `https://…workers.dev/auth/patreon/vuelta`.
2. En el mismo portal añade un webhook a `https://…workers.dev/webhook/patreon` con los eventos `members:create`, `members:update`, `members:delete` y `members:pledge:*`. Copia su *secret*.

### 5. Cloudflare Worker
```powershell
cd worker
npx wrangler login
npx wrangler kv namespace create DB          # copia el id en wrangler.toml
npx wrangler secret put DISCORD_CLIENT_SECRET
npx wrangler secret put SESSION_SECRET        # cualquier texto largo y aleatorio
npx wrangler secret put KOFI_TOKEN
npx wrangler secret put PATREON_CLIENT_SECRET
npx wrangler secret put PATREON_WEBHOOK_SECRET
npx wrangler secret put GITHUB_TOKEN
npx wrangler deploy
```
Rellena antes todo lo que empieza por `TU_` en `wrangler.toml`, `src/config.js` y `docs/config.js`.

### 6. El mundo
En Unity, objeto **LL Rangos** → *Url Nombres*: `https://TU_USUARIO.github.io/lunarlust-web/data/rangos.txt`.
El mundo la vuelve a leer cada 5 min (*Recargar Cada*) y quita los pases caducados cada minuto.
El rango **Gerente** ya existe (debajo de Owner): modera y tiene los mismos permisos que Owner
(`Permisos De = Owner`), pero **no** puede dar rangos ni tocar al Owner.

## Cómo se enlaza un pago con una persona
1. Ko-fi: código `LL-XXXXXX` en el mensaje del pago → si no, el correo de su Discord → si no, *Pagos sin asignar* en el panel admin.
2. Patreon: la persona pulsa *Vincular Patreon* en su cuenta → si no, el correo.

## Pruebas
```powershell
cd worker
npm test
```

## Límites conocidos
- El rango va por **nombre de VRChat**: si alguien se cambia el nombre, debe cambiarlo en *Mi cuenta* (o tú en el panel).
- La lista es pública (nombres de VRChat y fecha de caducidad).
- El mundo admite hasta 512 nombres entre el inspector y la lista.
- GitHub Pages tarda ~1 min en publicar cada cambio; el mundo lo ve en la siguiente recarga (≤ 5 min).
- Revisa las normas de VRChat sobre vender ventajas del mundo con pagos externos antes de abrirlo al público.
