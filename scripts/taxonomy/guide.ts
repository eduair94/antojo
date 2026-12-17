/**
 * Shared vocabulary of the Claude prompts (classify, review): what each
 * category, cuisine and rarity level means, and the Uruguayan words the model
 * misreads. Change it here so every step judges dishes the same way.
 */

export const CATEGORY_GUIDE = `- category: el tipo de plato. Un agregado o extra de otro plato ("agregá huevo frito", "extra queso") = "salsas-y-extras" con dish null (lista cerrada). Bebidas sin alcohol = "bebidas"; cervezas, vinos y tragos = "bebidas-alcoholicas"; productos envasados o de góndola = "almacen"; combos de varios platos distintos = "combos"; lo que no es comida = "no-comida".`;

export const CUISINE_GUIDE = `- cuisine: la cocina de origen del plato. Platos de bodegón y minutas rioplatenses = "uruguaya" (milanesa, chivito, pizza de pizzería uruguaya, fainá, torta frita, chajá). Hamburguesas = "estadounidense". Si es genérico y no tiene origen claro, "internacional".`;

export const RARITY_GUIDE = `- rarity: qué tan difícil es encontrarlo en Uruguay (no qué tan exótico es en su país):
  0 = clásico que hay en cualquier rotisería, pizzería, parrilla o bar (milanesa, chivito, pizza, empanadas, hamburguesa, papas fritas, refrescos, helado, alfajor).
  1 = habitual pero de nicho: lo venden muchos lugares de un tipo (rolls de sushi clásicos, tacos, burritos, wok, poke, wraps, ensaladas gourmet, pastas rellenas, sorrentinos).
  2 = poco común en Uruguay: cocinas con poca presencia o platos de autor (ramen, bao, gyozas, shawarma, falafel, arepas, ceviche, curry, pad thai, kebab, tequeños, bibimbap, chipá, coxinha, pastel de nata).
  3 = exótico o rarísimo en Uruguay: casi nadie lo vende (pho, laksa, okonomiyaki, takoyaki, mole poblano, injera, pupusas, cocina de Etiopía o Filipinas, carnes poco usuales como ciervo, jabalí, yacaré, conejo, pulpo como plato principal, insectos).`;

/** Rarity of a drink, same scale as dishes. */
export const DRINK_RARITY_GUIDE = `- rarity de una bebida: qué tan difícil es encontrarla en Uruguay:
  0 = la hay en cualquier lado (gaseosas, agua, jugo de naranja, café, cortado, cappuccino, cerveza industrial, vino tinto o blanco común, licuados comunes, té en saquito).
  1 = habitual pero de nicho: la venden muchos lugares de un tipo (flat white, cold brew, latte saborizado, frappé, smoothies, cerveza artesanal o IPA, tragos clásicos como caipirinha, mojito, gin tonic o fernet con coca, vinos de cepa, limonada con menta, té en hebras).
  2 = poco común en Uruguay: matcha, chai, kombucha, bubble tea, açaí, agua de jamaica, horchata, sake, tragos de autor, cervezas importadas poco vistas, bebidas típicas de otras cocinas.
  3 = rarísima: casi nadie la vende (café vietnamita, tepache, chicha morada, papelón con limón, lassi, bebidas de cocinas con poquísima presencia).
  La rareza es la de la bebida, no la del tamaño, la marca común o el sabor: "Coca-Cola 600 ml" es 0, "Licuado de frutilla y banana" es 0.`;

/** Kinds of drink, the same list as DRINK_TYPES in lib/taxonomy/schema.ts. */
export const DRINK_TYPE_GUIDE = `- drinkType: el tipo de bebida: "gaseosas" (refrescos, colas, tónica, malta), "aguas" (agua mineral, con gas, saborizada), "jugos" (jugos, exprimidos, limonadas, aguas frescas), "licuados" (licuados, smoothies, batidos, milkshakes, açaí bebible), "cafe" (todo lo que tiene café como base, frappuccinos incluidos), "te" (té, chai, matcha, mate, infusiones, kombucha, bubble tea), "chocolate" (chocolate caliente o frío, submarino, leche chocolatada), "energizantes" (energizantes e isotónicas), "cervezas", "vinos" (vinos, espumantes, sidras), "tragos" (cócteles y tragos mezclados), "destilados" (whisky, gin, ron, vodka, licores, sake, fernet solo), "otras".`;

export const GLOSSARY = `Glosario uruguayo (no lo confundas):
- "pulpón", "pulpa", "pulpa de vacío" son cortes de carne vacuna, no pulpo; "pulpa de bondiola" es cerdo. "Pulpo" es el molusco.
- "chivito" = sándwich o plato de lomo; "pancho" = hot dog; "milanga" = milanesa; "muzza" = pizza muzzarella; "torta frita" = masa frita; "chajá" y "Martín Fierro" = postres; "pascualina" = tarta de acelga; "olímpico" y "sándwich caliente" = sándwiches; "capeletis", "sorrentinos" = pastas rellenas.`;
