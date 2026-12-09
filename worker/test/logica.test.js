import { test } from "node:test";
import assert from "node:assert/strict";
import * as L from "../src/logica.js";
import { firmar, verificar } from "../src/sesion.js";
import { PASES } from "../src/config.js";

const T = 1_800_000_000;

test("nombres de VRChat", () => {
  assert.equal(L.limpiarNombre("  Luna  Neón "), "Luna Neón");
  for (const malo of ["", "a,b", "x:y", "a@1", "#x", "x".repeat(33), 5]) assert.equal(L.limpiarNombre(malo), null);
});

test("los pases se suman y caducan", () => {
  const u = {};
  L.agregarPase(u, { rango: "Gerente", dias: 1, origen: "kofi", ref: "a" }, T);
  L.agregarPase(u, { rango: "Gerente", dias: 7, origen: "kofi", ref: "b" }, T);
  assert.equal(Math.max(...u.pases.map(p => p.hasta)), T + 8 * L.DIA);
  assert.equal(L.activos(u, T + 8 * L.DIA).length, 0);
  L.quitarActivos(u, T + 10);
  assert.equal(L.activos(u, T + 10).length, 0);
});

test("lista para el mundo", () => {
  const us = [
    { vrchat: "Zeta", pases: [{ rango: "Gerente", hasta: T + 100 }, { rango: "Gerente", hasta: T + 50 }] },
    { vrchat: "Alfa", pases: [{ rango: "Gerente", hasta: T + 10 }, { rango: "VIP", hasta: T + 20 }] },
    { vrchat: "Viejo", pases: [{ rango: "Gerente", hasta: T - 1 }] },
    { pases: [{ rango: "Gerente", hasta: T + 99 }] },
  ];
  const lineas = L.construirLista(us, T).split("\n").filter(l => l && !l.startsWith("#"));
  assert.deepEqual(lineas, [`Gerente: Alfa @${T + 10}, Zeta @${T + 100}`, `VIP: Alfa @${T + 20}`]);
});

test("Ko-fi: productos y código", () => {
  const d = { shop_items: [{ direct_link_code: PASES[2].kofi, quantity: 2 }, { direct_link_code: "otro", quantity: 1 }] };
  const r = L.pasesDeKofi(d, PASES);
  assert.equal(r.length, 1);
  assert.equal(r[0].cantidad * r[0].pase.dias, 14);
  assert.equal(L.codigoEn("hola mi código es ll-ab12cd gracias"), "LL-AB12CD");
  assert.equal(L.codigoEn("nada"), null);
});

test("Patreon activo y baja", () => {
  const alta = L.estadoPatreon({ data: { attributes: { patron_status: "active_patron", email: "A@B.c", next_charge_date: new Date((T + 40 * L.DIA) * 1000).toISOString() }, relationships: { user: { data: { id: "9" } } } } }, 3, T);
  assert.deepEqual([alta.activo, alta.hasta, alta.email, alta.userId], [true, T + 43 * L.DIA, "a@b.c", "9"]);
  const u = { pases: [] };
  L.ponerPatreon(u, alta, "Gerente", T);
  L.ponerPatreon(u, alta, "Gerente", T);
  assert.equal(u.pases.length, 1);
  L.ponerPatreon(u, { activo: false, hasta: T }, "Gerente", T);
  assert.equal(u.pases.length, 0);
});

test("imágenes", () => {
  assert.equal(L.imagenValida("data:image/png;base64,iVBORw0KGgo=").ext, "png");
  assert.equal(L.imagenValida("data:image/svg+xml;base64,PHN2Zz4="), null);
  assert.equal(L.imagenValida("data:image/png;base64," + "A".repeat(700004)), null);
});

test("sesión firmada", async () => {
  const t = await firmar({ id: "1", exp: T + 10 }, "secreto");
  assert.equal((await verificar(t, "secreto", T)).id, "1");
  assert.equal(await verificar(t, "otro", T), null);
  assert.equal(await verificar(t, "secreto", T + 11), null);
  assert.equal(await verificar(t.slice(0, -2) + "xx", "secreto", T), null);
});

test("huecos de logos: estables, reusa libres y reescribe si cambia el logo", () => {
  const e = (id, archivo = id + ".png") => ({ id, archivo, vrchat: "N" + id, marca: "M" + id });
  let r = L.asignarHuecos([], [e("a"), e("b")], 3);
  assert.deepEqual(r.cambiados, [0, 1]);
  r = L.asignarHuecos(r.huecos, [e("b"), e("c")], 3); // a se va: c ocupa su hueco
  assert.deepEqual(r.huecos.map(h => h && h.id), ["c", "b", null]);
  assert.deepEqual(r.cambiados, [0]);
  r = L.asignarHuecos(r.huecos, [e("b", "b2.png"), e("c")], 3);
  assert.deepEqual(r.cambiados, [1]);
  assert.equal(L.construirLogos(r.huecos), "0\tNc\tMc\n1\tNb\tMb\n");
  assert.equal(L.asignarHuecos([], [e("a"), e("b")], 1).huecos.length, 1);
});

test("duración escrita por el admin", () => {
  assert.equal(L.duracionDias("30"), 30);
  assert.equal(L.duracionDias("60 días"), 60);
  assert.equal(L.duracionDias("2m"), 60);
  assert.equal(L.duracionDias("2 meses"), 60);
  assert.equal(L.duracionDias("1a"), 365);
  assert.equal(L.duracionDias("2s"), 14);
  assert.equal(L.duracionDias("12h"), 0.5);
  assert.equal(L.duracionDias("0"), null);
  assert.equal(L.duracionDias("abc"), null);
  assert.equal(L.duracionDias("20a"), null);
});

test("título propio y pósters del VIP 1 año", () => {
  const T = 1_000_000;
  const u = { vrchat: "Ana", titulo: "REINA", pases: [] };
  assert.equal(L.cupoPosters(u, T, ["VIP+"], 2), 0);
  L.agregarPase(u, { rango: "VIP+", dias: 30, origen: "x", ref: "a" }, T);
  assert.equal(L.cupoPosters(u, T, ["VIP+"], 2), 1);
  assert.ok(!L.construirLista([u], T).includes("Titulo"));
  L.agregarPase(u, { rango: "VIP+", dias: 365, origen: "x", ref: "b", tipo: "anio" }, T);
  assert.equal(L.cupoPosters(u, T, ["VIP+"], 2), 2);
  assert.ok(L.construirLista([u], T).includes("Titulo: Ana = REINA\n"));
  assert.equal(L.limpiarTitulo(" reina  de la noche ", 18), "REINA DE LA NOCHE");
  assert.equal(L.limpiarTitulo("a,b", 18), null);
  assert.equal(L.limpiarTitulo("x".repeat(19), 18), null);
});

test("cuadros numerados: cada foto en su número, reescribe solo lo cambiado", () => {
  const e = (id, slot, archivo = "1") => ({ id, slot, archivo, vrchat: id, marca: id });
  let r = L.huecosFijos([], [e("a", 2), e("b", 0)], 4);
  assert.deepEqual(r.huecos.map(h => h && h.id), ["b", null, "a", null]);
  assert.deepEqual(r.cambiados, [0, 2]);
  r = L.huecosFijos(r.huecos, [e("a", 2, "2"), e("b", 0), e("c", 0)], 4); // c no puede quitarle el 0 a b
  assert.deepEqual(r.huecos.map(h => h && h.id), ["b", null, "a", null]);
  assert.deepEqual(r.cambiados, [2]);
  const u = { posters: [{ n: 5 }, { n: 1 }], pases: [{ rango: "VIP+", hasta: 2e9 }] };
  assert.deepEqual(L.postersValidos(u, 1e9, ["VIP+"], 2).map(x => x.n), [5]);
});
