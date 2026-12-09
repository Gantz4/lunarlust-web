// LunarLust · Lo que se vende. Cambia precios, días y códigos de Ko-fi aquí y vuelve a desplegar.
// "kofi" = el código del producto en tu tienda de Ko-fi (lo que va tras ko-fi.com/s/).
export const TIENDA_KOFI = "https://ko-fi.com/gantz4vt/shop";
export const PATREON_URL = ""; // vacío = sin Patreon (la web no lo muestra)

export const RANGO_VENTA = "Gerente";

export const PASES = [
  { id: "dia",    nombre: "Pase 1 día",   dias: 1,  precio: "$3",  kofi: "3fe7db1f1f" },
  { id: "finde",  nombre: "Pase 3 días",  dias: 3,  precio: "$7",  kofi: "57b4bc90b3" },
  { id: "semana", nombre: "Pase 7 días",  dias: 7,  precio: "$10", kofi: "b965cdfc34" },
  { id: "mes",    nombre: "Pase 30 días", dias: 30, precio: "$35", kofi: "a6c2115a94" },
];

// Patreon: cualquier mecenas activo es Gerente mientras pague (hasta el próximo cobro + días de margen).
export const PATREON = { nombre: "Patreon mensual", precio: "10 €", diasMargen: 3 };

// Lo que ve la gente que incluye el rango (solo texto de la web).
export const BENEFICIOS = [
  "Mismos permisos que el Owner en el club: VIP, bar, zonas cerradas y cabina del DJ",
  "Controla el reproductor de vídeos, el candado y qué suena en el club",
  "Moderación: cárcel, congelar, silenciar, traer y mandar a un punto",
  "Etiqueta dorada GERENTE sobre tu cabeza",
  "Tu logo en el muro de patrocinadores de la web",
];

// Rangos que el admin puede regalar desde el panel (deben existir en el mundo con el mismo nombre).
export const RANGOS_ADMIN = ["Gerente", "VIP+", "VIP", "DJ", "Host"];
