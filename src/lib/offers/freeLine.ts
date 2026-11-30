/**
 * LIGNE LIBRE D'UN VÉHICULE (« 600 T-GEN3 1.2 HYBRID TURBO 145CH PACK BVA ») → puissance, boîte, énergie, moteur.
 * Module sans dépendance (30/11) : partagé par le lecteur de fichiers fournisseurs et par le FYC (navigateur et
 * worker), qui complète les rapports d'inspection muets sur l'énergie, la boîte ou les chevaux depuis leur version.
 */
/** Décomposition d'une ligne libre « 600 T-GEN3 1.2 HYBRID TURBO 145CH PACK BVA » — règles lisibles, rien de deviné au-delà. */
export function parseFreeLine(line: string): { power_ch: number | null; gearbox: string | null; fuel: string | null; engine: string | null } {
  // Sans accents : « Automático » (stockbook espagnol 22/10) restait « AUTOMÁTICO » au lieu d'AUTOMATIQUE.
  const s = ` ${line} `.normalize('NFD').replace(/\p{M}/gu, '');
  // « 190HK » / « 150 hk » : chevaux suédois, danois, norvégiens (liste Mixed Brands 13/10).
  const p = s.match(/(\d{2,3})\s?(?:ch|cv|hp|ps|hk|hkr)\b/i);
  const kw = s.match(/(\d{2,3})\s?kw\b/i);
  // Chevaux écrits après la FAMILLE MOTEUR, sans unité (liste SY 17/11 : « BlueHDi 130 », « Hybrid 145 », « Gasolina
  // 100 », « PureTech 130 ») — jamais quand le nombre est une capacité (« eléctrico 50 kWh »).
  // « HYBRIDE 145 » (liste WILAR 30/11 : « 308 Berline Allure HYBRIDE 145 AUTO ») : la forme française aussi.
  const fam = s.match(/\b(?:bluehdi|puretech|hdi|hybride?|gasolina|diesel|thp|vti|tce|dci|tdi|tsi|tfsi|ecoboost|ecoblue|ecob|multijet|e-?tense|electrico|electrique|t-?gdi|crdi|power|mhev|hev|dig-?t|mivec)\s?(\d{2,3})\b(?!\s?kwh?\b)/i);
  // « 2008 180 e-EAT8 », « 208 145 EDCS6 » (catalogue Espagne 20/11) : la puissance juste devant la boîte Stellantis.
  const box = s.match(/\b(\d{2,3})\s?(?:e-?eat8|e-?dcs?6|edcs6|e-?dct\d?)\b/i);
  const power_ch = p ? Number(p[1]) : kw ? Math.round(Number(kw[1]) * 1.36) : fam ? Number(fam[1]) : box ? Number(box[1]) : null;
  // « AT-8 » / « MT-6 » (fichiers allemands), « Automatik », « BVA »…
  // « AUT » (catalogue Record Rent a Car 07/10 : « 252CV AUT »), « E-CVT ».
  // « AUTO » seul (liste Drivalia 12/11 : « 1.5T EHS PHEV LUXURY AUTO »).
  // « BVA8 » collé (DEKRA X3 xDrive30e, 30/11) : le chiffre suit la boîte.
  const gearbox = /\b(bva\d?|au?to?ma?ti?(que|c|k|co)|automaat|aut|auto|e?-?dct\d?|e?-?eat\d|e-?dcs?\d?|e-?dsc\d?|edc|e-?cvt|at|dsg|s-?tronic|steptronic|multitronic|xtronic|automat|at-?\d)\b/i.test(s) ? 'AUTOMATIQUE' // « eEAT8 » collé (liste REBU 16/11)
    : /\b(bvm\d?|manuel(le)?|manual|schalt|mt-?\d)\b/i.test(s) || /\b[56]v\b|\b[56]\s?vel\.?\s?(man)?\b/i.test(s) ? 'MANUELLE' : null; // « 6v », « 6 Vel. MAN » (Espagne, 17/11)
  // « 300PHEV » collé (RAV4), « HEV » (Tucson), « GLP » / « ECO-G » (GPL
  // espagnol / Dacia) — catalogue du 07/10.
  // Les marqueurs FORTS d'électrique (« EV60 » = batterie 60 kWh, liste Megane
  // E-Tech 14/10 ; kWh, e-tron, ID.4…) passent AVANT l'hybride : « E-Tech »
  // chez Renault désigne aussi bien une Clio hybride qu'une Megane électrique.
  // « P300e » / « P400e » (Land Rover, liste Drivalia 12/11) : hybride rechargeable ; « Flex Fuel » / « E85 » : essence.
  // Listes espagnoles Vigo / REBU (16/11) : « Eléctrico », « Híbrido », « Gasolina » ; noms de gamme Stellantis —
  // électriques « ë-C3 / ë-C4 / e-208 / Combo-e / Mokka-e / Corsa-e », rechargeables « E-Tense 225 / 300 / 360 »,
  // « Hybrid 180 / 195 / 225 / 300 / 360 », « Hybrid4 », boîte « e-EAT8 » (« Hybrid 136 / 145 » = hybride légère) ;
  // « E-Tense » sans chiffre (DS 3) = électrique.
  // « xDrive30e », « 330e », « 225xe », « 300 de » (BMW / Mercedes, liste loueur 18/11) : rechargeables — jamais
  // devant un tiret (« 58 e-Boost » est une électrique).
  const fuel = /phev|\b(plug-?in|e-?tense 4x4|rechargeable|tfsi e|e-?hybrid|p[2-5]\d0e)\b/i.test(s) || /e-?tense\s?[23]\d{2}\b|\bhybrid\s?(?:180|195|225|300|360)\b|\bhybrid4\b|\be-?eat8\b/i.test(s) || /\d{2,3}\s?[xd]?e\b(?!-)/i.test(s) ? 'HYBRIDE RECHARGEABLE'
    : /\b([ée]lectri(que|c|co|ca)|ev|ev\d{2}|e-?208|e-?2008|electric|kwh|e-?tron|id\.? ?[3-7]|eqa|eqb|eqc|eqe|eqs|\bbev\b|e-?tense)\b/i.test(s) || /\d\s?kwh\b/i.test(s)
      || /(?:^|\s)[eë]-?(?:c[345]|308|3008|rifter|berlingo|expert|traveller|jumpy|spacetourer|partner|boxer|jumper|doblo|scudo|ducato|up|golf|corsa|combo|mokka|vivaro|zafira|movano|500|niro|soul)\b|\b(?:combo|mokka|corsa|vivaro|zafira|movano|berlingo|partner|rifter)-e\b/i.test(s) ? 'ELECTRIQUE' // « 45KWH » collé (MG ZS 15/10)
    : /\b(hybrid|hybride|hibrido|hibrida|hev|e-?tech|e-?power|mhev|bsg)\b/i.test(s) ? 'HYBRIDE'
    : /\b(gpl|glp|lpg|eco-?g)\b/i.test(s) ? 'GPL'
    : /\b(diesel|hdi|bluehdi|dci|tdi|cdi|crdi|d\b|multijet)/i.test(s) ? 'DIESEL'
    : /\b(essence|petrol|benzin|gasolina|puretech|tce|tsi|tfsi|turbo|1\.[0-9]|dig-t|flex ?fuel|e85)\b/i.test(s) ? 'ESSENCE' : null;
  const e = s.match(/\b(\d\.\d\s?(?:turbo|puretech|tce|tsi|hybrid|hdi|bluehdi|dci|e-?hybrid|t\d)?[^,|]{0,20}?)(?=\s\d{2,3}\s?(?:ch|cv|kw|hk|hp|ps)|$)/i);
  return { power_ch, gearbox, fuel, engine: e ? e[1].trim() : null };
}
