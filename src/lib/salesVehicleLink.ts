/**
 * RAPPROCHEMENT DOSSIER DE VENTE ↔ VÉHICULE (05/12, Channing : « seules 113 ventes sur 333 ont un véhicule avec une
 * année »). Le tableur ne donne que la REF, un libellé libre (« YARIS CROSS TRAIL* »), les 3 DERNIERS caractères du
 * VIN et parfois un n° de facture. Ce module décide, sans jamais deviner, quel véhicule connu d'ADA est celui du
 * dossier, à partir de candidats porteurs d'un VIN complet (fiches véhicules, inspections FYC, factures d'achat,
 * lignes bancaires rattachées au dossier) et de preuves (facture émise dans ADA).
 *
 * Règles (énoncé du 05/12) : la REF fait foi ; un candidat doit avoir un VIN complet qui finit par les 3 caractères du
 * tableur ET une marque / un modèle compatibles avec le libellé ; une facture connue est une preuve forte ; un seul
 * candidat sûr → relié, zéro ou plusieurs → rien, le cas est signalé ; un vehicle_id déjà posé n'est jamais écrasé.
 * Pur : testé sans réseau.
 */

// ── Ce que disent les notes du dossier (écrites par la synchro du tableur) ──────────────────────────────────────
export interface SheetFacts { vehicule: string | null; vinEnd: string | null; facture: string | null }
const noteField = (notes: string | null | undefined, key: string): string | null => {
  const m = (notes ?? '').match(new RegExp(`^${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} : (.*)$`, 'm'));
  const v = m?.[1]?.trim() ?? '';
  return v && v !== '—' ? v : null;
};
export function sheetFacts(notes: string | null | undefined): SheetFacts {
  const vin = noteField(notes, 'VIN (fin)');
  const end = vin ? vin.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(-3) : '';
  const fac = noteField(notes, 'Facture');
  return { vehicule: noteField(notes, 'Véhicule'), vinEnd: end.length === 3 ? end : null, facture: fac && /\d/.test(fac) ? fac.toUpperCase().replace(/\s+/g, '') : null };
}

// ── VIN ────────────────────────────────────────────────────────────────────────────────────────────────────────
/** Un VIN complet : 17 caractères, jamais I, O ni Q (ce qui écarte les faux VIN lus dans les libellés bancaires). */
export const vinOk = (v: string | null | undefined): boolean => /^[A-HJ-NPR-Z0-9]{17}$/.test((v ?? '').trim().toUpperCase());
export const vinKey = (v: string | null | undefined): string => (v ?? '').trim().toUpperCase();
/** Année-modèle au 10e caractère (A = 2010 … Y = 2030, 1–9 = 2031–2039 ; les chiffres valaient aussi 2001–2009 — nos
 *  véhicules sont récents). SEULEMENT pour les VIN qui l'encodent : Amérique du Nord (1–5), Chine (L), Mexique (3) —
 *  les constructeurs européens (VNK Toyota France, TSM Suzuki Hongrie, W… allemands) mettent un caractère de série à
 *  cette place, qui ressemble à une année et n'en est pas une. Toujours marquée « déduite ». */
export function modelYearFromVin(vin: string): number | null {
  if (!vinOk(vin)) return null;
  const k = vinKey(vin);
  if (!/^[1-57L]/.test(k)) return null;
  const c = k[9];
  const letters = 'ABCDEFGHJKLMNPRSTVWXY';
  const i = letters.indexOf(c);
  if (i >= 0) return 2010 + i;
  if (/[1-9]/.test(c)) return 2030 + Number(c);
  return null;
}

// ── Marques : par le WMI du VIN, par le libellé du tableur ─────────────────────────────────────────────────────
/** Groupes de marques équivalentes pour la comparaison (le tableur écrit « MERCEDES », la fiche « MERCEDES-BENZ »). */
const BRAND_GROUPS: string[][] = [['MERCEDES', 'MERCEDES-BENZ', 'MERCEDESBENZ'], ['VW', 'VOLKSWAGEN'], ['CUPRA', 'SEAT'], ['ALFA', 'ALFA ROMEO', 'ALFAROMEO'], ['DS', 'CITROEN', 'CITROËN'], ['SUZUKI', 'SUZUK'], ['LAND ROVER', 'LANDROVER', 'RANGE ROVER']];
export const canonBrand = (b: string | null | undefined): string | null => {
  const k = (b ?? '').normalize('NFD').replace(/\p{M}/gu, '').toUpperCase().replace(/[^A-Z]/g, '');
  if (!k) return null;
  for (const g of BRAND_GROUPS) if (g.some((x) => x.replace(/[^A-Z]/g, '') === k)) return g[0];
  return k;
};
const WMI: Record<string, string> = {
  JTD: 'TOYOTA', JTE: 'TOYOTA', JTM: 'TOYOTA', JTN: 'TOYOTA', JTK: 'TOYOTA', JTB: 'TOYOTA', JTF: 'TOYOTA', JTG: 'TOYOTA', JTL: 'TOYOTA', JTP: 'TOYOTA', JTW: 'TOYOTA', JT1: 'TOYOTA', JT2: 'TOYOTA', JT3: 'TOYOTA', SB1: 'TOYOTA', VNK: 'TOYOTA', YAR: 'TOYOTA', NMT: 'TOYOTA', MR0: 'TOYOTA', MHF: 'TOYOTA', JTH: 'LEXUS', JTJ: 'LEXUS',
  JSA: 'SUZUKI', JS2: 'SUZUKI', JS3: 'SUZUKI', JS1: 'SUZUKI', TSM: 'SUZUKI', MA3: 'SUZUKI', MMS: 'SUZUKI', JSB: 'SUZUKI', JSC: 'SUZUKI',
  WDB: 'MERCEDES', WDD: 'MERCEDES', WDC: 'MERCEDES', WDF: 'MERCEDES', W1V: 'MERCEDES', W1K: 'MERCEDES', W1N: 'MERCEDES', W1T: 'MERCEDES', W1X: 'MERCEDES', WMX: 'MERCEDES', WD3: 'MERCEDES', WD4: 'MERCEDES', WD5: 'MERCEDES', WDZ: 'MERCEDES', VSA: 'MERCEDES', VS9: 'MERCEDES', W1W: 'MERCEDES', W1Y: 'MERCEDES', W1Z: 'MERCEDES',
  WP0: 'PORSCHE', WP1: 'PORSCHE', KMH: 'HYUNDAI', TMA: 'HYUNDAI', KMF: 'HYUNDAI', KMJ: 'HYUNDAI', KMX: 'HYUNDAI', NLH: 'HYUNDAI', MAL: 'HYUNDAI', KM8: 'HYUNDAI', TMB: 'SKODA', TMP: 'SKODA', KNA: 'KIA', KND: 'KIA', KNE: 'KIA', U5Y: 'KIA', U6Y: 'KIA', KNC: 'KIA', KNH: 'KIA',
  '5YJ': 'TESLA', '7SA': 'TESLA', LRW: 'TESLA', XP7: 'TESLA', '7G2': 'TESLA', WF0: 'FORD', WF1: 'FORD', NM0: 'FORD', '1FA': 'FORD', '1FM': 'FORD', '1FT': 'FORD', '3FA': 'FORD', ZAR: 'ALFA', ZFA: 'FIAT', ZFC: 'FIAT', ZFB: 'FIAT', WMW: 'MINI', WMZ: 'MINI',
  WVW: 'VW', WVG: 'VW', WV1: 'VW', WV2: 'VW', WV3: 'VW', '3VW': 'VW', '1VW': 'VW', '9BW': 'VW', LSV: 'VW', AAV: 'VW', VR1: 'DS', VF7: 'DS', VR7: 'DS', VXK: 'OPEL', VXE: 'OPEL', W0L: 'OPEL', W0V: 'OPEL', VSS: 'CUPRA', LSJ: 'MG', SDP: 'MG',
  VF1: 'RENAULT', VNV: 'RENAULT', UU1: 'DACIA', VF3: 'PEUGEOT', VR3: 'PEUGEOT', WBA: 'BMW', WBS: 'BMW', WBY: 'BMW', WAU: 'AUDI', WA1: 'AUDI', WUA: 'AUDI', YV1: 'VOLVO', YV4: 'VOLVO', LYV: 'VOLVO', SAL: 'LAND ROVER', SAJ: 'JAGUAR', SAD: 'JAGUAR', SJN: 'NISSAN', JN1: 'NISSAN', VSK: 'NISSAN', SHH: 'HONDA', JHM: 'HONDA', JMZ: 'MAZDA', JM1: 'MAZDA', WMA: 'MAN', ZCF: 'IVECO', '1C4': 'JEEP', ZAC: 'JEEP', JF1: 'SUBARU', MR1: 'DAIHATSU',
};
export const brandFromVin = (vin: string | null | undefined): string | null => (vinOk(vin) ? (WMI[vinKey(vin).slice(0, 3)] ?? null) : null);
/** Modèles (mots du libellé) → marque, quand le tableur n'écrit pas la marque (« YARIS CROSS TRAIL », « KONA CREATIVE »). */
const MODEL_BRAND: Record<string, string> = {
  YARIS: 'TOYOTA', AYGO: 'TOYOTA', COROLLA: 'TOYOTA', CHR: 'TOYOTA', BZ4X: 'TOYOTA', RAV4: 'TOYOTA', HILUX: 'TOYOTA', PROACE: 'TOYOTA', SUPRA: 'TOYOTA', LANDCRUISER: 'TOYOTA', CAMRY: 'TOYOTA', PRIUS: 'TOYOTA',
  SWIFT: 'SUZUKI', IGNIS: 'SUZUKI', VITARA: 'SUZUKI', SCROSS: 'SUZUKI', JIMNY: 'SUZUKI', SWACE: 'SUZUKI', ACROSS: 'SUZUKI',
  SPRINTER: 'MERCEDES', VITO: 'MERCEDES', GLC: 'MERCEDES', GLA: 'MERCEDES', GLB: 'MERCEDES', GLE: 'MERCEDES', CLA: 'MERCEDES', EQA: 'MERCEDES', EQB: 'MERCEDES', EQC: 'MERCEDES', EQE: 'MERCEDES', EQS: 'MERCEDES', CLASSE: 'MERCEDES',
  TONALE: 'ALFA', GIULIA: 'ALFA', STELVIO: 'ALFA', JUNIOR: 'ALFA', TRANSIT: 'FORD', MACHE: 'FORD', MUSTANG: 'FORD', PUMA: 'FORD', KUGA: 'FORD', FOCUS: 'FORD', FIESTA: 'FORD', RANGER: 'FORD', TOURNEO: 'FORD', EXPLORER: 'FORD',
  ELROQ: 'SKODA', ENYAQ: 'SKODA', OCTAVIA: 'SKODA', KODIAQ: 'SKODA', KAROQ: 'SKODA', KAMIQ: 'SKODA', FABIA: 'SKODA', SUPERB: 'SKODA', SCALA: 'SKODA',
  KONA: 'HYUNDAI', TUCSON: 'HYUNDAI', IONIQ: 'HYUNDAI', I10: 'HYUNDAI', I20: 'HYUNDAI', I30: 'HYUNDAI', SANTA: 'HYUNDAI', BAYON: 'HYUNDAI',
  ID3: 'VW', ID4: 'VW', ID5: 'VW', ID7: 'VW', IDBUZZ: 'VW', GOLF: 'VW', POLO: 'VW', TIGUAN: 'VW', PASSAT: 'VW', TOUAREG: 'VW', TAIGO: 'VW', TROC: 'VW', TCROSS: 'VW', MULTIVAN: 'VW', CADDY: 'VW', TRANSPORTER: 'VW', CALIFORNIA: 'VW', CRAFTER: 'VW',
  DS3: 'DS', DS4: 'DS', DS7: 'DS', DS9: 'DS', EV3: 'KIA', EV6: 'KIA', EV9: 'KIA', NIRO: 'KIA', SPORTAGE: 'KIA', CEED: 'KIA', XCEED: 'KIA', PICANTO: 'KIA', STONIC: 'KIA', SORENTO: 'KIA',
  MODEL: 'TESLA', BORN: 'CUPRA', FORMENTOR: 'CUPRA', LEON: 'CUPRA', ATECA: 'CUPRA', TAVASCAN: 'CUPRA', TERRAMAR: 'CUPRA', MG4: 'MG', MG5: 'MG', ZS: 'MG', EHS: 'MG', MARVEL: 'MG',
  '911': 'PORSCHE', '992': 'PORSCHE', '997': 'PORSCHE', '991': 'PORSCHE', CAYENNE: 'PORSCHE', MACAN: 'PORSCHE', TAYCAN: 'PORSCHE', PANAMERA: 'PORSCHE', BOXSTER: 'PORSCHE', CAYMAN: 'PORSCHE', '500': 'FIAT', '500E': 'FIAT', PANDA: 'FIAT', DUCATO: 'FIAT', TIPO: 'FIAT', DOBLO: 'FIAT',
  COOPER: 'MINI', COUNTRYMAN: 'MINI', CLUBMAN: 'MINI', ACEMAN: 'MINI', TGE: 'MAN', TGX: 'MAN', TGS: 'MAN', TGL: 'MAN', TGM: 'MAN', DAILY: 'IVECO',
};
const EXPLICIT_BRANDS = new Set(['TOYOTA', 'SUZUKI', 'SUZUK', 'MERCEDES', 'MERCEDESBENZ', 'PORSCHE', 'SKODA', 'TESLA', 'FIAT', 'MAN', 'MINI', 'KIA', 'FORD', 'HYUNDAI', 'VW', 'VOLKSWAGEN', 'CUPRA', 'SEAT', 'MG', 'BMW', 'AUDI', 'PEUGEOT', 'RENAULT', 'CITROEN', 'DS', 'OPEL', 'NISSAN', 'VOLVO', 'LEXUS', 'JEEP', 'DACIA', 'MAZDA', 'HONDA', 'JAGUAR', 'ALFA', 'IVECO', 'SUBARU', 'LANDROVER', 'DAIHATSU']);
/** Mots de finition / motorisation qui ne désignent pas un modèle. */
const TRIM = new Set(['TRAIL', 'COLLECTION', 'DESIGN', 'DYNAMIC', 'CREATIVE', 'SPORTLINE', 'LIMITED', 'AIR', 'EDITION', 'PACK', 'HYBRID', 'HYBRIDE', 'PHEV', 'ELECTRIQUE', 'ELECTRIC', 'AUTO', 'BVA', 'PREMIUM', 'STYLE', 'EXECUTIVE', 'BUSINESS', 'GT', 'LINE', 'PLUS', 'SPORT', 'LOUNGE', 'TECHNO', 'INTENS', 'INITIALE', 'ICONIC', 'ZEN', 'LIFE', 'ACTIVE', 'ELEGANCE', 'AMBITION', 'SELECTION', 'FIRST', 'LAUNCH', 'LONG', 'COURT', 'L1', 'L2', 'L3', 'H1', 'H2', 'H3', 'FOURGON', 'VAN', 'UTILITAIRE', 'CUSTOM', 'TREND', 'TITANIUM', 'ALLURE', 'EXCLUSIVE', 'PRIVILEGE', 'SE', 'SX', 'XL', 'XLE', 'AWD', '4X4', '4WD', 'E', 'EV', 'RWD', 'PERFORMANCE', 'STANDARD', 'GRAND', 'PRO', 'MAX', 'TOUR', 'TOURER', 'COMBI', 'CABINE', 'DOUBLE', 'SIMPLE', 'CLASSIC', 'COMFORT', 'AMBIENTE', 'CONFORT', 'TTE', 'VP', 'CTTE']);
const words = (s: string | null | undefined): string[] => (s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toUpperCase().replace(/\*/g, ' ').replace(/[^A-Z0-9]+/g, ' ').trim().split(/\s+/).filter(Boolean);
/** Mots de modèle : « ID.3 » → ID3, « MACH-E » → MACHE, « T-ROC » → TROC. */
const modelWords = (s: string | null | undefined): string[] => (s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toUpperCase().replace(/\*/g, ' ').replace(/[.-]/g, '').replace(/[^A-Z0-9]+/g, ' ').trim().split(/\s+/).filter((w) => w && !TRIM.has(w));
export function brandFromLabel(label: string | null | undefined): string | null {
  for (const w of words(label)) if (EXPLICIT_BRANDS.has(w)) return canonBrand(w);
  for (const w of modelWords(label)) if (MODEL_BRAND[w]) return canonBrand(MODEL_BRAND[w]);
  return null;
}

export type Compat = 'match' | 'conflict' | 'unknown';
/**
 * Le libellé du tableur et un candidat désignent-ils la même voiture ? Marque par marque (libellé, fiche, WMI du VIN)
 * puis modèle par modèle : un mot de modèle du libellé doit se retrouver dans le modèle de la fiche quand elle en a un.
 * « SUZUKI SWIFT » / fiche SUZUKI IGNIS → conflict ; « YARIS CROSS TRAIL » / TOYOTA YARIS CROSS → match ;
 * « SPINTER* » (faute de frappe) / MERCEDES sans modèle → unknown.
 */
export function labelCompat(label: string | null | undefined, cand: { brand?: string | null; model?: string | null; commercial_name?: string | null; vin?: string | null }): Compat {
  const lb = brandFromLabel(label);
  const cb = canonBrand(cand.brand) ?? brandFromVin(cand.vin);
  if (lb && cb && lb !== cb) return 'conflict';
  const lm = modelWords(label).filter((w) => !EXPLICIT_BRANDS.has(w));
  const cm = new Set([...modelWords(cand.model), ...modelWords(cand.commercial_name)].filter((w) => !EXPLICIT_BRANDS.has(w)));
  if (cm.size && lm.length) {
    if (lm.some((w) => cm.has(w))) return 'match';
    // Le libellé ne porte qu'une marque explicite (« TOYOTA ») : compatible sans contredire.
    return lb && cb && lb === cb && lm.every((w) => MODEL_BRAND[w] === undefined) ? 'unknown' : 'conflict';
  }
  if (lb && cb && lb === cb) return 'match';
  return 'unknown';
}

// ── Candidats et décision ─────────────────────────────────────────────────────────────────────────────────────
export type Source = 'fiche' | 'fyc' | 'facture_achat' | 'banque';
export interface Candidate {
  source: Source; vin: string;
  /** Fiche vehicles_admin existante (source fiche) — reliée au dossier si elle gagne. */
  vehicle_id?: string | null;
  brand?: string | null; model?: string | null; commercial_name?: string | null; plate?: string | null; mileage?: number | null;
  first_registration?: string | null;
  /** Date et prix connus de la source (date du rapport, de la facture, de la ligne bancaire) pour départager. */
  date?: string | null; price?: number | null;
  /** Dossier auquel la source est déjà rattachée (ligne bancaire → transaction_id ; fiche → dossier qui la porte). */
  linked_tx?: string | null;
  /** Complétude de la fiche (pour choisir entre doublons du même VIN). */
  created_at?: string | null;
}
export interface SaleRow { id: string; reference: string | null; vehicle_id: string | null; notes: string | null; sale_price: number | null; purchase_price: number | null; transaction_date: string | null; client?: string | null }
export interface KnownInvoice { number: string; transaction_id: string | null; vehicle_id: string | null; vin: string | null }
export type Status = 'deja_relie' | 'relie' | 'ambigu' | 'introuvable' | 'sans_donnees';
export interface Decision {
  ref: string; status: Status; label: string | null; vinEnd: string | null; facture: string | null;
  invoice_number: string | null;
  vin?: string; source?: Source; proof?: string;
  /** Fiche existante à relier, ou fiche à créer (VIN complet certain). */
  vehicle_id?: string | null;
  create?: { vin: string; brand: string | null; model: string | null; commercial_name: string | null; plate: string | null; mileage: number | null; first_registration: string | null; model_year: number | null; model_year_deduced: boolean; vin_source: Source };
  reason?: string;
  candidates: Array<{ source: Source; vin: string; brand: string | null; model: string | null; why: string }>;
}
/** FAC512 ↔ FAC00000512 : même numéro. */
export const invoiceKey = (n: string | null | undefined): string | null => { const m = (n ?? '').toUpperCase().replace(/\s+/g, '').match(/^([A-Z]+)0*(\d+)$/); return m ? `${m[1]}${Number(m[2])}` : null; };
const daysBetween = (a: string | null | undefined, b: string | null | undefined): number | null => (a && b ? Math.abs((Date.parse(a) - Date.parse(b)) / 86_400_000) : null);
const bestRecord = (xs: Candidate[]): Candidate => [...xs].sort((a, b) => (Number(!!b.first_registration) - Number(!!a.first_registration)) || (Number(!!b.plate) - Number(!!a.plate)) || String(a.created_at ?? '').localeCompare(String(b.created_at ?? '')))[0];

export function decide(sale: SaleRow, cands: Candidate[], ctx: { vehicleTx: Map<string, string>; invoices: Map<string, KnownInvoice> }): Decision {
  const facts = sheetFacts(sale.notes);
  const base: Decision = { ref: sale.reference ?? '?', status: 'introuvable', label: facts.vehicule, vinEnd: facts.vinEnd, facture: facts.facture, invoice_number: facts.facture, candidates: [] };
  if (sale.vehicle_id) return { ...base, status: 'deja_relie', vehicle_id: sale.vehicle_id };
  // 3. Une facture émise dans ADA pour CE dossier, avec son véhicule : preuve forte.
  const inv = facts.facture ? ctx.invoices.get(invoiceKey(facts.facture) ?? '') : undefined;
  if (inv && inv.transaction_id === sale.id && inv.vehicle_id) return { ...base, status: 'relie', vehicle_id: inv.vehicle_id, vin: inv.vin ?? undefined, source: 'fiche', proof: `facture ${inv.number} émise dans ADA pour ce dossier` };
  if (inv && inv.transaction_id && inv.transaction_id !== sale.id) base.candidates.push({ source: 'fiche', vin: inv.vin ?? '', brand: null, model: null, why: `la facture ${inv.number} est celle d'un autre dossier` });
  if (!facts.vinEnd) return { ...base, status: 'sans_donnees', reason: facts.vehicule ? 'pas de fin de VIN dans le tableur' : 'ni véhicule ni fin de VIN dans le tableur' };
  // 2. VIN complet valide finissant par les 3 caractères ; regroupés par VIN (doublons de fiches).
  const byVin = new Map<string, Candidate[]>();
  for (const c of cands) {
    if (!vinOk(c.vin) || !vinKey(c.vin).endsWith(facts.vinEnd)) continue;
    // Une ligne bancaire ne vaut que rattachée à CE dossier : un VIN dans le virement d'un autre dossier n'est pas une preuve.
    if (c.source === 'banque' && c.linked_tx !== sale.id) continue;
    (byVin.get(vinKey(c.vin)) ?? byVin.set(vinKey(c.vin), []).get(vinKey(c.vin))!).push({ ...c, vin: vinKey(c.vin) });
  }
  const groups: Array<{ vin: string; members: Candidate[]; compat: Compat; ownedBy: string | null; date: string | null; price: number | null }> = [];
  for (const [vin, members] of byVin) {
    const compats = members.map((m) => labelCompat(facts.vehicule, { brand: m.brand ?? brandFromVin(vin), model: m.model, commercial_name: m.commercial_name, vin }));
    const compat: Compat = compats.includes('conflict') && !compats.includes('match') ? 'conflict' : compats.includes('match') ? 'match' : 'unknown';
    // 5. Une fiche déjà reliée à un autre dossier n'est pas candidate.
    const owned = members.map((m) => (m.vehicle_id ? ctx.vehicleTx.get(m.vehicle_id) : null)).find((t) => t && t !== sale.id) ?? null;
    const dated = members.find((m) => m.date)?.date ?? null;
    const priced = members.find((m) => m.price != null)?.price ?? null;
    groups.push({ vin, members, compat, ownedBy: owned, date: dated, price: priced });
    for (const m of members) base.candidates.push({ source: m.source, vin, brand: m.brand ?? brandFromVin(vin), model: m.model ?? null, why: compat === 'conflict' ? 'marque / modèle incompatibles avec le libellé' : owned ? `fiche déjà reliée au dossier ${owned}` : compat === 'match' ? 'marque / modèle compatibles' : 'marque / modèle non vérifiables' });
  }
  let keep = groups.filter((g) => !g.ownedBy && g.compat === 'match');
  if (keep.length === 0) {
    const unknown = groups.filter((g) => !g.ownedBy && g.compat === 'unknown');
    if (unknown.length) return { ...base, status: 'ambigu', reason: `${unknown.length} VIN finissant par ${facts.vinEnd} mais marque / modèle non vérifiables face à « ${facts.vehicule ?? '?'} »` };
    const incompatible = groups.filter((g) => g.compat === 'conflict').length;
    const owned = groups.filter((g) => g.ownedBy && g.compat !== 'conflict').length;
    return { ...base, status: 'introuvable', reason: groups.length ? `${groups.length} VIN finissant par ${facts.vinEnd} mais ${[incompatible ? `${incompatible} incompatible(s) avec le libellé` : '', owned ? `${owned} déjà relié(s) à un autre dossier (même voiture vendue deux fois, ou même fin de VIN par hasard)` : ''].filter(Boolean).join(' et ')}` : `aucun VIN complet finissant par ${facts.vinEnd} dans ADA` };
  }
  if (keep.length > 1) {
    // Départage : date de la source proche de la date du dossier (45 jours), puis prix d'achat identique.
    const near = keep.filter((g) => { const d = daysBetween(g.date, sale.transaction_date); return d != null && d <= 45; });
    if (near.length === 1) keep = near;
    else {
      const priced = (near.length ? near : keep).filter((g) => g.price != null && sale.purchase_price != null && Math.abs(g.price - sale.purchase_price) < 1);
      if (priced.length === 1) keep = priced;
    }
    if (keep.length > 1) return { ...base, status: 'ambigu', reason: `${keep.length} véhicules compatibles finissant par ${facts.vinEnd} : ${keep.map((g) => g.vin).join(', ')}` };
  }
  const g = keep[0];
  const fiche = g.members.filter((m) => m.source === 'fiche' && m.vehicle_id);
  const proofSrc = (g.members.find((m) => m.source !== 'fiche') ?? g.members[0]).source;
  if (fiche.length) {
    const rec = bestRecord(fiche);
    return { ...base, status: 'relie', vin: g.vin, source: 'fiche', vehicle_id: rec.vehicle_id, proof: `fiche véhicule existante (${fiche.length > 1 ? `${fiche.length} doublons, la plus complète` : 'libre'})${g.members.length > fiche.length ? `, confirmée par ${proofSrc}` : ''}` };
  }
  const src = g.members.find((m) => m.first_registration) ?? g.members[0];
  const brand = canonBrand(src.brand) ?? brandFromVin(g.vin) ?? brandFromLabel(facts.vehicule);
  const model = src.model?.trim() || modelWords(facts.vehicule).filter((w) => !EXPLICIT_BRANDS.has(w)).join(' ') || null;
  return {
    ...base, status: 'relie', vin: g.vin, source: src.source, proof: `VIN complet ${src.source === 'banque' ? 'dans la ligne bancaire rattachée au dossier' : src.source === 'fyc' ? 'du rapport d\'inspection FYC' : 'de la facture d\'achat'}, fin ${facts.vinEnd} et libellé « ${facts.vehicule} » concordants`,
    create: { vin: g.vin, brand: brand ? displayBrand(brand) : null, model, commercial_name: src.commercial_name ?? null, plate: src.plate ?? null, mileage: src.mileage ?? null, first_registration: src.first_registration ?? null, model_year: modelYearFromVin(g.vin), model_year_deduced: true, vin_source: src.source },
  };
}
const DISPLAY: Record<string, string> = { MERCEDES: 'MERCEDES-BENZ', VW: 'VOLKSWAGEN', ALFA: 'ALFA ROMEO', 'LAND ROVER': 'LAND ROVER' };
export const displayBrand = (b: string): string => DISPLAY[b] ?? b;

/** Un même VIN ne peut être relié qu'à UN dossier par passage : deux dossiers qui le réclament deviennent ambigus (même
 *  voiture saisie sous deux REF, ou deux voitures à la même fin de VIN dont une seule a sa fiche). */
export function reconcile(decisions: Decision[]): Decision[] {
  const claims = new Map<string, number>();
  for (const d of decisions) if (d.status === 'relie' && d.vin) claims.set(d.vin, (claims.get(d.vin) ?? 0) + 1);
  return decisions.map((d) => (d.status === 'relie' && d.vin && (claims.get(d.vin) ?? 0) > 1
    ? { ...d, status: 'ambigu', vehicle_id: undefined, create: undefined, reason: `le VIN ${d.vin} est réclamé par ${claims.get(d.vin)} dossiers (${decisions.filter((x) => x.vin === d.vin && x.status === 'relie').map((x) => x.ref).join(', ')}) : même voiture sous deux REF, ou fin de VIN commune — à trancher à la main` }
    : d));
}

/** Résumé chiffré d'une liste de décisions (rapport de simulation). */
export function summarize(decisions: Decision[]): Record<Status, number> {
  const out: Record<Status, number> = { deja_relie: 0, relie: 0, ambigu: 0, introuvable: 0, sans_donnees: 0 };
  for (const d of decisions) out[d.status]++;
  return out;
}
