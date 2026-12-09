// LunarLust · Lo que se vende. Cambia precios, días y códigos de Ko-fi aquí y vuelve a desplegar.
// "kofi" = el código del producto en tu tienda de Ko-fi (lo que va tras ko-fi.com/s/).
export const TIENDA_KOFI = "https://ko-fi.com/gantz4vt/shop";
export const PATREON_URL = ""; // vacío = sin Patreon (la web no lo muestra)

export const RANGO_VENTA = "Gerente"; // rango de los pagos antiguos sin rango y de Patreon

// Rangos a la venta, en el orden en que salen en la web. Cada rango debe existir en el mundo con el mismo nombre.
// Un pase sin "kofi" no se muestra: crea el producto en Ko-fi, pon aquí su código y precio, y despliega.
export const RANGOS = [
  { rango: "Gerente", beneficios: [
      "Permisos de Owner en las instancias que tú abras: VIP, bar, zonas cerradas y cabina del DJ",
      "Controla el reproductor de vídeos, el candado y qué suena en el club",
      "Moderación en tu instancia: cárcel, congelar, silenciar, traer y mandar a un punto",
      "Tu logo en las pantallas del club (PRESENTADO POR) mientras estás en la instancia",
      "Etiqueta dorada GERENTE · en instancias de otros eres VIP",
    ], pases: [
      { id: "dia",    nombre: "Gerente 1 día",   dias: 1,  precio: "$3",  kofi: "3fe7db1f1f" },
      { id: "finde",  nombre: "Gerente 3 días",  dias: 3,  precio: "$7",  kofi: "57b4bc90b3" },
      { id: "semana", nombre: "Gerente 7 días",  dias: 7,  precio: "$10", kofi: "b965cdfc34" },
      { id: "mes",    nombre: "Gerente 30 días", dias: 30, precio: "$35", kofi: "a6c2115a94" },
    ] },
  { rango: "Partner", beneficios: [
      "Tu logo en las pantallas del club (PRESENTADO POR) mientras estás en la instancia",
      "Acceso VIP+ en todas las instancias",
      "Etiqueta PARTNER",
    ], pases: [
      { id: "partner-mes", nombre: "Partner 30 días", dias: 30, precio: "", kofi: "" },
    ] },
  { rango: "VIP+", beneficios: ["Zona VIP y balcón VIP", "Etiqueta VIP+"], pases: [
      { id: "vipmas-mes", nombre: "VIP+ 30 días", dias: 30, precio: "", kofi: "" },
    ] },
  { rango: "VIP", beneficios: ["Zona VIP", "Etiqueta VIP"], pases: [
      { id: "vip-mes", nombre: "VIP 30 días", dias: 30, precio: "", kofi: "" },
      { id: "vip-anio", nombre: "VIP 1 año", dias: 365, precio: "", kofi: "" },
    ] },
];
// Todos los pases en una lista, cada uno con su rango.
export const PASES = RANGOS.flatMap(r => r.pases.map(p => ({ ...p, rango: r.rango })));

// Rangos cuyo logo sale en el mundo, y cuántos huecos hay (debe coincidir con HuecosLogo en Unity).
export const RANGOS_LOGO = ["Gerente", "Partner"];
export const HUECOS_LOGO = 8;

// Patreon: cualquier mecenas activo es Gerente mientras pague (hasta el próximo cobro + días de margen).
export const PATREON = { nombre: "Patreon mensual", precio: "10 €", diasMargen: 3 };

// Rangos que el admin puede regalar desde el panel (deben existir en el mundo con el mismo nombre).
export const RANGOS_ADMIN = ["Gerente", "Partner", "VIP+", "VIP", "DJ", "Host"];
