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

export const GLOSSARY = `Glosario uruguayo (no lo confundas):
- "pulpón", "pulpa", "pulpa de vacío" son cortes de carne vacuna, no pulpo; "pulpa de bondiola" es cerdo. "Pulpo" es el molusco.
- "chivito" = sándwich o plato de lomo; "pancho" = hot dog; "milanga" = milanesa; "muzza" = pizza muzzarella; "torta frita" = masa frita; "chajá" y "Martín Fierro" = postres; "pascualina" = tarta de acelga; "olímpico" y "sándwich caliente" = sándwiches; "capeletis", "sorrentinos" = pastas rellenas.`;
