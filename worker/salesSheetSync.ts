/**
 * SYNCHRO TABLEUR DE VENTES (Google Sheets → ADA), sens unique.
 *
 * Structure PROUVÉE sur le classeur réel (McExport_Tab.xlsx, 27/07/2026) :
 *   - un onglet par MOIS (« AOUT 2025 » … « JUILLET 2026 ») ;
 *   - l'en-tête est la ligne contenant « REF » (ligne 2 en pratique) ;
 *   - les colonnes CHANGENT d'ordre et de nom selon les mois (DOUANE/DOUANES,
 *     ACOMPTE/RÉCUPERER apparaissent, « FACTURE » existe en double : n° FACxxx
 *     et case à cocher) → lecture par NOM d'en-tête, jamais par position ;
 *   - une ligne = une vente, identifiée par REF (YC575, BM191…).
 *
 * Règles anti-duplication (demande Channing) :
 *   - clé = REF ↔ transactions_admin.reference : une REF déjà présente dans
 *     ADA n'est JAMAIS réinsérée ni modifiée (le dossier ADA fait foi) ;
 *   - import « nouvelles lignes seulement », le tableur n'est jamais écrit.
 *
 * BRANCHEMENT (2 choses) :
 *   1. Railway `GOOGLE_SERVICE_ACCOUNT_JSON` = clé JSON d'un compte de
 *      service (API Sheets activée), tableur partagé avec son email en
 *      lecture.
 *   2. app_config 'gsheet_sales' :
 *      { "spreadsheetId": "…", "sinceMonth": "2026-07" }
 *      sinceMonth = premier onglet mensuel importé (évite de dupliquer les
 *      dossiers historiques déjà saisis dans ADA sans référence).
 */
import { createSign } from 'node:crypto';
import { sharedSupabase as supabase } from '../src/lib/supabaseShared';
import { recordLearningCase, resolveLearningCase } from './learningBox';
import { pageAll } from '../src/lib/pageAll';
import { linkNewSale } from './salesVehicleLink';

const POLL_MS = 10 * 60 * 1000;

const MONTHS: Record<string, number> = {
  JANVIER: 1, FEVRIER: 2, FÉVRIER: 2, MARS: 3, AVRIL: 4, MAI: 5, JUIN: 6,
  JUILLET: 7, AOUT: 8, AOÛT: 8, SEPTEMBRE: 9, OCTOBRE: 10, NOVEMBRE: 11,
  DECEMBRE: 12, DÉCEMBRE: 12,
};

function monthOfTab(title: string): string | null {
  const m = title.trim().toUpperCase().match(/^([A-ZÉÛ]+)\s+(\d{4})$/);
  if (!m || !MONTHS[m[1]]) return null;
  return `${m[2]}-${String(MONTHS[m[1]]).padStart(2, '0')}`;
}

// ── Auth Google (JWT RS256, zéro dépendance) ────────────────────────────────
let tokenCache: { at: number; token: string } | null = null;
async function accessToken(credsJson: string): Promise<string> {
  if (tokenCache && Date.now() - tokenCache.at < 45 * 60 * 1000) return tokenCache.token;
  const creds = JSON.parse(credsJson) as { client_email: string; private_key: string };
  const now = Math.floor(Date.now() / 1000);
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const unsigned = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({
    iss: creds.client_email,
    scope: 'https://www.googleapis.com/auth/spreadsheets.readonly',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now, exp: now + 3600,
  })}`;
  const sig = createSign('RSA-SHA256').update(unsigned).sign(creds.private_key).toString('base64url');
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: `grant_type=${encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer')}&assertion=${unsigned}.${sig}`,
  });
  const j = (await res.json()) as { access_token?: string; error_description?: string };
  if (!j.access_token) throw new Error(`token Google refusé: ${j.error_description ?? res.status}`);
  tokenCache = { at: Date.now(), token: j.access_token };
  return j.access_token;
}

async function sheetsGet(token: string, path: string): Promise<unknown> {
  const res = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${path}`, {
    headers: { authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(`Sheets API ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

// ── Lecture d'un onglet mensuel ─────────────────────────────────────────────
export interface SheetSale {
  ref: string; facture: string; vehicule: string; vin: string; ville: string;
  prixAchat: number | null; prixVente: number | null; commissions: number | null;
  commissionHt: number | null; fraisHt: number | null; modePaiement: string;
  dateAchat: string | null; dateLivraison: string | null; convoyeur: string;
  client: string; seller: string; paiement: boolean; livre: boolean;
  /** En-tête du bloc (noms de colonnes) : preuve à joindre quand une ligne est incohérente. */
  header: string[];
}

const truthy = (v: string) => /^(true|vrai|oui|1|x)$/i.test((v ?? '').trim());
const num = (v: string) => {
  const n = Number(String(v ?? '').replace(/[€\s]/g, '').replace(',', '.'));
  return Number.isFinite(n) && n !== 0 ? Math.round(n) : null;
};
const frDate = (v: string) => {
  const m = String(v ?? '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : null;
};

/** Marge : décimales conservées (1428,43 €), contrairement aux prix ronds. */
const numDec = (v: string) => {
  const n = Number(String(v ?? '').replace(/[€\s]/g, '').replace(',', '.'));
  return Number.isFinite(n) && n !== 0 ? Math.round(n * 100) / 100 : null;
};

/**
 * Un onglet contient PLUSIEURS blocs vendeurs (prouvé JUILLET 2026 : bloc
 * « ANTOINE » puis, plus bas, bloc « CHANNING » avec son propre en-tête).
 * Chaque ligne REF est rattachée au bloc courant ; le COMMERCIAL du dossier
 * est le TITRE du bloc (une ligne texte sans chiffre au-dessus de l'en-tête),
 * jamais le convoyeur.
 */
export function parseTab(values: string[][]): SheetSale[] {
  const out: SheetSale[] = [];
  let cols: Record<string, number> | null = null;
  let factureNoCol = -1;
  let factureCols: number[] = [];
  let seller = '';
  let pendingTitle = '';
  let headerNames: string[] = [];
  const get = (r: string[], i: number) => (i >= 0 ? String(r[i] ?? '').trim() : '');

  for (const row of values) {
    const cells = row.map((v) => String(v ?? '').trim());
    const isHeader = cells.some((v) => v.toUpperCase() === 'REF');
    if (isHeader) {
      const header = cells.map((v) => v.toUpperCase());
      const col = (...names: string[]) => header.findIndex((h) => names.includes(h));
      cols = {
        ref: col('REF'), vehicule: col('VEHICULE', 'VÉHICULE'), vin: col('VIN'),
        ville: col('VILLE'), prixAchat: col('PRIX ACHAT'), prixVente: col('PRIX VENTE'),
        commissions: col('COMMISSIONS'), commissionHt: col('COMMISSIONS HT', 'COMMISSION HT'),
        fraisHt: col('FRAIS HT'),
        mode: col('MODE DE PAIMENT', 'MODE DE PAIEMENT'), dateAchat: col('DATE ACHAT'),
        dateLivraison: col('DATE LIVRAISON'), convoyeur: col('CONVOYEUR'),
        client: col('CLIENT', 'NOTES'), paiement: col('PAIEMENT'), livre: col('LIVRÉ', 'LIVRE'),
      };
      factureCols = header.map((h, i) => (h === 'FACTURE' ? i : -1)).filter((i) => i >= 0);
      headerNames = header.filter(Boolean);
      factureNoCol = -1; // désambiguïsé sur les premières lignes du bloc
      seller = pendingTitle;
      if (!seller) {
        // Bandeau posé en zone de texte flottante (pas une cellule) — l'API
        // ne le voit pas. Le nom doit être TAPÉ dans une cellule au-dessus
        // de l'en-tête du bloc (comme « ANTOINE » en A1).
        console.warn('[SHEET_SYNC] bloc sans titre vendeur détecté — commercial laissé vide (écrire le prénom dans une cellule au-dessus de l\'en-tête)');
      }
      pendingTitle = '';
      continue;
    }
    // Ligne titre de bloc (« ANTOINE », « CHANNING ») : du texte, aucun
    // chiffre, une seule cellule remplie — mémorisée pour le prochain en-tête.
    const filled = cells.filter(Boolean);
    if (filled.length === 1 && /^[A-ZÀ-Ü' -]{2,25}$/i.test(filled[0]) && !/\d/.test(filled[0])) {
      pendingTitle = filled[0].toUpperCase();
      continue;
    }
    if (!cols) continue;
    const ref = get(cells, cols.ref).toUpperCase();
    // Une vraie REF porte lettres ET chiffres (YC793) — écarte en-têtes
    // répétés (« REF ») et lignes à REF pas encore attribuée (« YC »).
    if (!ref || ref.length < 2 || !/[A-Z]/.test(ref) || !/\d/.test(ref)) continue;
    if (factureNoCol < 0 && factureCols.length > 0) {
      factureNoCol = factureCols.find((i) => /^FAC/i.test(get(cells, i))) ?? -1;
    }
    // Ligne sans prix d'achat NI prix de vente (YC334 janvier, 03/10 soir : commission
    // 69 139 € et commission HT 57 616 € = cellules de total du bloc) : la ligne est
    // gardée (véhicule, VIN, client) mais ses montants de commission et de frais ne
    // valent rien sans prix — ignorés, sinon la marge du mois est fausse.
    const priced = num(get(cells, cols.prixAchat)) != null && num(get(cells, cols.prixVente)) != null;
    if (!priced && (num(get(cells, cols.commissions)) != null || numDec(get(cells, cols.commissionHt)) != null)) console.warn(`[SHEET_SYNC] ${ref} : commission sans prix d'achat / de vente — ignorée (cellule de total ?)`);
    out.push({
      ref, facture: factureNoCol >= 0 ? get(cells, factureNoCol) : '',
      vehicule: get(cells, cols.vehicule), vin: get(cells, cols.vin), ville: get(cells, cols.ville),
      prixAchat: num(get(cells, cols.prixAchat)), prixVente: num(get(cells, cols.prixVente)),
      commissions: priced ? num(get(cells, cols.commissions)) : null,
      commissionHt: priced ? numDec(get(cells, cols.commissionHt)) : null,
      fraisHt: priced ? num(get(cells, cols.fraisHt)) : null,
      modePaiement: get(cells, cols.mode), dateAchat: frDate(get(cells, cols.dateAchat)),
      dateLivraison: frDate(get(cells, cols.dateLivraison)),
      convoyeur: get(cells, cols.convoyeur), client: get(cells, cols.client),
      seller, header: headerNames,
      paiement: truthy(get(cells, cols.paiement)), livre: truthy(get(cells, cols.livre)),
    });
  }
  return out;
}

// ── Une REF sur plusieurs lignes (19/10) ───────────────────────────────────
// Constat : 10 REF du tableur (YC134 … YC979) désignent chacune DEUX Yaris Cross (autre fin de VIN, souvent
// autre finition, autre mois), toutes vendues à Autogroep Oostendorp. ADA n'a qu'un dossier par REF : chaque
// passage y recopiait le véhicule et le VIN d'une ligne puis de l'autre (20 écritures toutes les 10 minutes),
// le dossier gardait ceux de l'autre voiture (et son astérisque, que la Trésorerie lit pour la TVA), YC206 et
// YC301 étaient comptés en février avec les prix des voitures de juillet, YC206 avait la TVA récupérable de
// l'autre voiture, et la seconde vente n'avait pas de dossier.

/** Une ligne du tableur, avec son onglet. */
export interface TabRow { tab: string; row: SheetSale }
/** Ce que chaque ligne fait dans ADA, pour toutes les REF du passage. */
export interface RefPlan {
  /** Les lignes qui écrivent dans ADA : une seule par REF. */
  writes: Set<SheetSale>;
  /** L'onglet du dossier de chaque REF présente dans le tableur. */
  tabOf: Map<string, string>;
  /** Une REF sur plusieurs véhicules : la ligne du dossier, et les autres (sans dossier tant qu'elles n'ont pas leur REF). */
  conflicts: Array<{ ref: string; kept: TabRow; others: TabRow[] }>;
  /** Le même véhicule recopié dans plusieurs onglets (onglets du plus ancien au plus récent). */
  copies: Array<{ ref: string; kept: TabRow; tabs: string[] }>;
}

const vinKey = (v: string) => String(v ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const labelKey = (v: string) => String(v ?? '').toUpperCase().replace(/\*/g, '').replace(/\s+/g, ' ').trim();
/** « * » en fin de véhicule = TVA récupérable ; « ** » = import acheté HT, sans TVA récupérable (03/10 soir). */
export const starOf = (vehicule: string | null | undefined) => /\*\s*$/.test(vehicule ?? '') && !/\*\*\s*$/.test(vehicule ?? '');

/** Deux lignes d'une même REF : le même véhicule ? La fin de VIN si les deux l'ont, sinon le libellé et les deux prix. */
export function sameVehicle(a: SheetSale, b: SheetSale): boolean {
  const va = vinKey(a.vin), vb = vinKey(b.vin);
  if (va && vb) return va === vb;
  return labelKey(a.vehicule) === labelKey(b.vehicule) && a.prixAchat === b.prixAchat && a.prixVente === b.prixVente;
}

/**
 * Qui alimente le dossier d'une REF vue sur plusieurs lignes : la ligne dont les prix sont ceux du dossier ADA
 * (ses chiffres viennent d'elle), sinon la première — onglet le plus ancien, puis la plus haute. Les autres lignes
 * n'écrivent rien. `sheets` : onglets du plus ancien au plus récent.
 */
export function refPlan(
  sheets: Array<{ tab: string; rows: SheetSale[] }>,
  dossier: (ref: string) => { purchase_price: number | null; sale_price: number | null } | null,
): RefPlan {
  const byRef = new Map<string, TabRow[]>();
  for (const sh of sheets) for (const row of sh.rows) (byRef.get(row.ref) ?? byRef.set(row.ref, []).get(row.ref)!).push({ tab: sh.tab, row });
  const plan: RefPlan = { writes: new Set(), tabOf: new Map(), conflicts: [], copies: [] };
  for (const [ref, rows] of byRef) {
    const d = dossier(ref);
    const priced = d && rows.length > 1 ? rows.filter((x) => x.row.prixAchat != null && x.row.prixAchat === d.purchase_price && x.row.prixVente === d.sale_price) : [];
    const kept = priced.length === 1 ? priced[0] : rows[0];
    plan.writes.add(kept.row);
    const others = rows.filter((x) => x !== kept && !sameVehicle(kept.row, x.row));
    const tabs = [...new Set(rows.map((x) => x.tab))];
    if (others.length) {
      plan.conflicts.push({ ref, kept, others });
      plan.tabOf.set(ref, kept.tab);
    } else {
      // Recopie du même véhicule (04/10) : le dossier reste au plus ancien onglet — la première apparition est le mois de vente.
      if (tabs.length > 1) plan.copies.push({ ref, kept, tabs });
      plan.tabOf.set(ref, tabs[0]);
    }
  }
  return plan;
}

/** Les REF à plusieurs lignes dans la boîte à apprendre (équipe), fermées seules une fois le tableur corrigé ; un log quand la liste change. */
let lastDuplicates = '';
async function reportRefDuplicates(plan: RefPlan): Promise<void> {
  const desc = (x: TabRow) => `${x.tab} : ${x.row.vehicule || 'véhicule ?'}${x.row.vin ? ` (VIN …${x.row.vin})` : ''}`;
  const info = (x: TabRow) => ({ onglet: x.tab, vehicule: x.row.vehicule || null, vin: x.row.vin || null, achat: x.row.prixAchat, vente: x.row.prixVente, client: x.row.client || null, commercial: x.row.seller || null });
  for (const c of plan.conflicts) {
    void recordLearningCase({
      kind: 'sheet_ref_duplicate', key: c.ref, actor: 'equipe', link: '/ventes',
      title: `Tableur : la REF ${c.ref} désigne ${c.others.length + 1} véhicules — ${desc(c.kept)} a le dossier ADA ; ${c.others.map(desc).join(' ; ')} ${c.others.length > 1 ? 'n\'en ont pas : leur donner chacun sa propre REF dans le tableur, ADA créera leurs dossiers' : 'n\'en a pas : lui donner sa propre REF dans le tableur, ADA créera son dossier'}`,
      detail: { ref: c.ref, dossier: info(c.kept), sans_dossier: c.others.map(info) },
    });
  }
  for (const c of plan.copies) {
    void recordLearningCase({
      kind: 'sheet_ref_duplicate', key: c.ref, actor: 'equipe', link: '/ventes',
      title: `Tableur : la REF ${c.ref} (même véhicule) est recopiée dans ${c.tabs.length} onglets (${c.tabs.join(', ')}) — gardée dans ${c.tabs[0]} ; supprimer la recopie`,
      detail: { ref: c.ref, tabs: c.tabs, kept: c.tabs[0] },
    });
  }
  const open = new Set([...plan.conflicts, ...plan.copies].map((c) => c.ref));
  const sb = supabase as unknown as { from: (t: string) => any }; // eslint-disable-line @typescript-eslint/no-explicit-any
  const { data } = await sb.from('learning_cases').select('key').eq('kind', 'sheet_ref_duplicate').eq('status', 'open');
  for (const r of (data ?? []) as Array<{ key: string }>) if (!open.has(r.key)) void resolveLearningCase('sheet_ref_duplicate', r.key, 'une seule ligne pour cette REF dans le tableur');
  const sig = plan.conflicts.map((c) => `${c.ref} (${[c.kept, ...c.others].map((x) => x.tab).join(' / ')})`).join(', ');
  if (sig !== lastDuplicates) {
    lastDuplicates = sig;
    if (sig) console.warn(`[SHEET_SYNC] ${plan.conflicts.length} REF sur plusieurs véhicules — seule la ligne du dossier ADA écrit, les autres attendent leur propre REF : ${sig}`);
  }
}

// ── Boucle ──────────────────────────────────────────────────────────────────
export function startSalesSheetSync(): void {
  const creds = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (!creds) {
    console.log('[SHEET_SYNC] en attente de GOOGLE_SERVICE_ACCOUNT_JSON — synchro tableur inactive');
    return;
  }
  setInterval(() => void syncOnce(creds).catch((e) => console.warn(`[SHEET_SYNC] échec: ${e instanceof Error ? e.message : e}`)), POLL_MS);
  setTimeout(() => void syncOnce(creds).catch((e) => console.warn(`[SHEET_SYNC] échec: ${e instanceof Error ? e.message : e}`)), 60_000);
  console.log('[SHEET_SYNC] synchro tableur active (poll 10 min)');
}

export async function syncOnce(creds: string): Promise<void> {
  const { data } = await supabase.from('app_config').select('value').eq('key', 'gsheet_sales').maybeSingle();
  const cfg = (data?.value ?? null) as { spreadsheetId?: string; sinceMonth?: string } | null;
  if (!cfg?.spreadsheetId) {
    console.warn('[SHEET_SYNC] app_config.gsheet_sales absent (spreadsheetId requis) — rien à faire');
    return;
  }
  const since = cfg.sinceMonth ?? '2026-07';
  // REFs à RELIRE en écrasant (demandées depuis Trésorerie › Véhicules, 03/10 soir) : prix, frais,
  // commission, date d'achat repris du tableur quelle que soit la valeur ADA ; la liste est vidée ensuite.
  const refreshRow = await supabase.from('app_config').select('value').eq('key', 'gsheet_refresh').maybeSingle();
  const forced = new Set<string>((((refreshRow.data?.value ?? null) as { refs?: string[] } | null)?.refs ?? []).map((r) => String(r).toUpperCase()));
  const token = await accessToken(creds);
  const meta = (await sheetsGet(token, `${cfg.spreadsheetId}?fields=sheets.properties.title`)) as
    { sheets?: Array<{ properties: { title: string } }> };
  const tabs = (meta.sheets ?? [])
    .map((s) => s.properties.title)
    .filter((t) => { const m = monthOfTab(t); return m != null && m >= since; });
  if (tabs.length === 0) { console.warn(`[SHEET_SYNC] aucun onglet mensuel ≥ ${since}`); return; }

  // Références déjà connues d'ADA — jamais dupliquées. Depuis le 18/09 une
  // vente poussée depuis une négociation porte sa REF (fenêtre « référence »)
  // : la ligne du tableur la RETROUVE et la COMPLÈTE (champs vides seulement,
  // le dossier ADA fait toujours foi) au lieu de créer un deuxième dossier.
  type Known = { id: string; reference: string | null; notes: string | null; purchase_price: number | null; sale_price: number | null; fees: number | null; commission_ht: number | null; commercial: string | null; buyer_contact_id: string | null; seller_contact_id: string | null; seller_contact_id_2: string | null; supplier_contact_id: string | null; client_contact_id: string | null; transaction_date: string | null; status: string | null; closed_at: string | null; transaction_type: string | null; vat_recoverable?: boolean | null; invoice_number?: string | null };
  // TVA RÉCUPÉRABLE (30/09) : l'astérisque en fin de véhicule du tableur
  // devient une donnée du dossier, relue à CHAQUE passage (un « * » ajouté
  // après coup est pris). Colonne absente tant que le SQL n'est pas collé.
  const vatProbe = await supabase.from('transactions_admin').select('vat_recoverable').limit(1);
  const hasVat = !vatProbe.error;
  // N° DE FACTURE DANS UN VRAI CHAMP (05/12) : invoice_number, posé à la création et dès que le tableur le donne
  // (il est souvent rempli après coup) ; colonne absente tant que le SQL n'est pas collé → notes seulement.
  const invProbe = await supabase.from('transactions_admin').select('invoice_number').limit(1);
  const hasInvoice = !invProbe.error;
  // Par pages de 1 000 (plafond PostgREST, constat 02/10) : au-delà de 1 000
  // dossiers, une REF connue serait réinsérée en double.
  const { data: existing } = await pageAll((from, to) => supabase.from('transactions_admin')
    .select(`id, reference, notes, purchase_price, sale_price, fees, commission_ht, commercial, buyer_contact_id, seller_contact_id, seller_contact_id_2, supplier_contact_id, client_contact_id, transaction_date, status, closed_at, transaction_type${hasVat ? ', vat_recoverable' : ''}${hasInvoice ? ', invoice_number' : ''}`)
    .not('reference', 'is', null).order('id').range(from, to));
  // Fiche MC Export : le côté qui change de rôle à la bascule achat → vente.
  const { data: mcRow } = await supabase.from('contacts').select('id').eq('siren', '93033811600013').order('created_at', { ascending: true }).limit(1).maybeSingle();
  const mcId = (mcRow as { id?: string } | null)?.id ?? null;
  const known = new Map<string, Known>();
  for (const r of ((existing ?? []) as unknown as Known[])) { const k = (r.reference ?? '').trim().toUpperCase(); if (k && !known.has(k)) known.set(k, r); }

  // Contacts ADA pour l'attribution automatique du client acheteur. Clé =
  // mots triés et canonisés : « AUTOGROEP OOSTENDORP » ↔ « OOSTENDORP
  // AUTOGROEP », « WILAR BV » ↔ « Wilar B.V. » — l'ordre et la ponctuation
  // ne comptent pas.
  const canonName = (v: string) => String(v ?? '')
    .normalize('NFD').replace(/\p{M}/gu, '').toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ').trim().split(/\s+/).filter(Boolean).sort().join('');
  const { data: contactRows } = await pageAll((from, to) => supabase.from('contacts')
    .select('id, company_name, first_name, last_name').order('id').range(from, to));
  const contactByKey = new Map<string, string>();
  // RAPPROCHEMENT TOLÉRANT (02/10, boîte à apprendre : « VAN EKRIS MIJDRECHT »
  // vs « Automobielbedrijf van Ekris Mijdrecht B.V », « BELLON MOTORSPORT »
  // vs « BELLON MOTORSPORT DI GIACOMO BELLON », « LOUWMAN OCCASION CENTER »
  // vs « LOUWMAN OCCASION CENTER B.V »). Après l'égalité stricte : les
  // jetons du tableur (≥ 2, formes juridiques retirées) tous présents dans
  // UN SEUL contact → rattaché ; deux candidats ou plus → rien (jamais de
  // devinette sur un acheteur).
  const LEGAL = new Set(['BV', 'B', 'V', 'NV', 'N', 'GMBH', 'SARL', 'SAS', 'SA', 'SRL', 'LTD', 'LIMITED', 'AG', 'KG', 'CO', 'SPA', 'SL', 'SLU', 'EURL', 'SASU', 'DI', 'DE', 'VAN', 'DER', 'DEN', 'THE', 'AND', 'EN']);
  const tokensOf = (label: string) => new Set(label.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim().split(/\s+/).filter((t) => t && !LEGAL.has(t)));
  const contactTokens: Array<{ id: string; tokens: Set<string> }> = [];
  for (const ct of (contactRows ?? []) as Array<{ id: string; company_name: string | null; first_name: string | null; last_name: string | null }>) {
    for (const label of [ct.company_name, `${ct.first_name ?? ''} ${ct.last_name ?? ''}`]) {
      const key = canonName(label ?? '');
      if (key && !contactByKey.has(key)) contactByKey.set(key, ct.id);
      const toks = tokensOf(label ?? '');
      if (toks.size > 0) contactTokens.push({ id: ct.id, tokens: toks });
    }
  }
  const resolveContact = (client: string | null | undefined): string | null => {
    if (!client) return null;
    const exact = contactByKey.get(canonName(client));
    if (exact) return exact;
    const want = tokensOf(client);
    if (want.size === 0) return null;
    // Un seul mot (« LOUWMAN », ligne RV464) : accepté s'il fait ≥ 5 lettres
    // et qu'UN SEUL contact le porte — sinon rien.
    if (want.size === 1 && [...want][0].length < 5) return null;
    const hits = new Set(contactTokens.filter((c) => [...want].every((t) => c.tokens.has(t))).map((c) => c.id));
    return hits.size === 1 ? [...hits][0] : null;
  };

  let inserted = 0, skipped = 0, matched = 0, completed = 0;
  const refreshed: string[] = [];
  // LIGNE INCOHÉRENTE (02/10, onglet JANVIER 2026 : cellules décalées sur
  // un brouillon → « prix achat » 175 €, « véhicule » FILLINGE). Un achat
  // sous 20 % de la vente n'est pas un prix. Si la MÊME REF a aussi une
  // ligne cohérente dans l'onglet (brouillon laissé à côté de la ligne
  // corrigée, constat Channing 02/10 soir), le brouillon est ignoré et le
  // cas se ferme ; sinon rien n'est écrit (données fausses < zéro donnée),
  // la commission HT reste, et le cas va dans la boîte avec l'en-tête.
  const incoherent = (s: SheetSale) => s.prixAchat != null && s.prixVente != null && s.prixAchat < s.prixVente * 0.2;
  // Tous les onglets d'abord, du plus ancien au plus récent (19/10) : une REF vue sur plusieurs lignes
  // n'alimente son dossier que par UNE ligne (refPlan) — une ligne déplacée d'un onglet à l'autre suit,
  // une REF disparue est marquée « absente » (03/10 soir : janvier avait 14 Swift dans ADA pour 10 dans
  // le tableur, 800 € de frais de trop dans le mois).
  const sheets: Array<{ tab: string; rows: SheetSale[] }> = [];
  for (const tab of [...tabs].sort((a, b) => (monthOfTab(a) ?? '').localeCompare(monthOfTab(b) ?? ''))) {
    const res = (await sheetsGet(token, `${cfg.spreadsheetId}/values/${encodeURIComponent(`'${tab}'!A1:AH1050`)}`)) as { values?: string[][] };
    const parsed = parseTab(res.values ?? []);
    const okRefs = new Set(parsed.filter((s) => !incoherent(s)).map((s) => s.ref));
    sheets.push({ tab, rows: parsed.filter((s) => {
      if (!incoherent(s) || !okRefs.has(s.ref)) return true;
      void resolveLearningCase('sheet_row_incoherent', `${tab}|${s.ref}`, 'ligne corrigée dans le tableur — brouillon ignoré');
      return false;
    }) });
  }
  const plan = refPlan(sheets, (ref) => known.get(ref) ?? null);
  const conflictOf = new Map(plan.conflicts.map((c) => [c.ref, c]));
  await reportRefDuplicates(plan);
  for (const { tab, rows } of sheets) {
    for (const s of rows) {
      // Une autre ligne de la même REF (autre véhicule, ou recopie) : rien d'écrit — le dossier a déjà sa ligne.
      if (!plan.writes.has(s)) continue;
      if (incoherent(s)) {
        void recordLearningCase({ kind: 'sheet_row_incoherent', key: `${tab}|${s.ref}`, actor: 'dev', link: '/admin', title: `Tableur ${tab} : ligne ${s.ref} incohérente (achat ${s.prixAchat} €, vente ${s.prixVente} €) — colonnes du bloc à vérifier`, detail: { tab, ref: s.ref, header: s.header, vehicule: s.vehicule, prixAchat: s.prixAchat, prixVente: s.prixVente, fraisHt: s.fraisHt, commissionHt: s.commissionHt } });
        s.prixAchat = null; s.prixVente = null; s.fraisHt = null;
      }
      // PLUS DE CLÔTURE AUTOMATIQUE (26/11, Antoine : « une fois qu'on indique une date de livraison dans le tableau,
      // les dossiers sont automatiquement clôturés ; il faudrait que ce soit nous, manuellement »). Le tableur
      // (PAIEMENT + LIVRÉ cochés) ne ferme plus un dossier : la clôture se fait dans ADA (« Clôturer »). Un dossier
      // rouvert à la main n'est plus refermé par la synchro suivante.

      const buyerId = resolveContact(s.client);
      const tableurNotes = [
        `[Tableur ${tab}]`,
        s.vehicule && `Véhicule : ${s.vehicule}`, s.vin && `VIN (fin) : ${s.vin}`,
        s.ville && `Ville : ${s.ville}`,
        s.client && `Client : ${s.client}${buyerId ? '' : ' (contact ADA introuvable)'}`,
        s.convoyeur && `Convoyeur : ${s.convoyeur}`,
        s.facture && `Facture : ${s.facture}`, s.modePaiement && `Paiement : ${s.modePaiement}`,
        s.commissions != null && `Commission : ${s.commissions} €`,
        s.commissionHt != null && `Commission HT (marge) : ${s.commissionHt} €`,
      ].filter(Boolean).join('\n');
      const prev = known.get(s.ref);
      // Boîte à apprendre (02/10) : client du tableur introuvable dans les
      // contacts → cas « equipe » (créer le contact ou corriger le nom) ;
      // retrouvé plus tard → le cas se ferme seul.
      if (s.client && s.ref) {
        if (!buyerId && !prev?.buyer_contact_id) {
          void recordLearningCase({ kind: 'sheet_row_unmatched', key: s.ref, title: `Tableur ${tab} : client « ${s.client} » introuvable dans les contacts (REF ${s.ref})`, actor: 'equipe', link: '/ventes', detail: { tab, client: s.client, vehicule: s.vehicule ?? null, seller: s.seller ?? null } });
        } else if (buyerId) {
          void resolveLearningCase('sheet_row_unmatched', s.ref, `client « ${s.client} » rattaché`);
        }
      }
      if (prev) {
        // COMPLÉTION sans écrasement : seuls les champs vides du dossier ADA
        // reçoivent la valeur du tableur ; le bloc « [Tableur] » n'est ajouté
        // aux notes qu'une fois ; un dossier « achat » (négociation) devient
        // une vente dès que le tableur donne un prix de vente.
        const patch: Record<string, unknown> = {};
        const force = forced.has(s.ref);
        if (force) {
          patch.sale_price = s.prixVente; patch.purchase_price = s.prixAchat; patch.fees = s.fraisHt; patch.commission_ht = s.commissionHt;
          if (s.dateAchat) patch.transaction_date = s.dateAchat;
          console.warn(`[SHEET_SYNC] ${s.ref} relu depuis le tableur à la demande : achat ${s.prixAchat} vente ${s.prixVente} frais ${s.fraisHt} commission ${s.commissionHt}`);
          forced.delete(s.ref); refreshed.push(s.ref);
        }
        if (prev.sale_price == null && s.prixVente != null) patch.sale_price = s.prixVente;
        if (prev.purchase_price == null && s.prixAchat != null) patch.purchase_price = s.prixAchat;
        if (prev.fees == null && s.fraisHt != null) patch.fees = s.fraisHt;
        if (prev.commission_ht == null && s.commissionHt != null) patch.commission_ht = s.commissionHt;
        // Commission posée avant la règle « sans prix » (YC334) : retirée tant que la ligne n'a pas de prix.
        if (prev.commission_ht != null && s.prixAchat == null && s.prixVente == null && prev.purchase_price == null && prev.sale_price == null) patch.commission_ht = null;
        if (!prev.commercial && s.seller) patch.commercial = s.seller;
        if (hasVat) {
          const star = starOf(s.vehicule); // « ** » = import HT, pas de TVA récupérable (03/10 soir)
          const other = conflictOf.get(s.ref)?.others.find((x) => starOf(x.row.vehicule));
          if (star && prev.vat_recoverable !== true) patch.vat_recoverable = true;
          else if (!star && prev.vat_recoverable == null) patch.vat_recoverable = false;
          else if (!star && prev.vat_recoverable === true && other) {
            // 19/10 : posée par l'astérisque de l'AUTRE véhicule de la REF (YC206 : sa voiture de juillet n'en a pas) — retirée.
            patch.vat_recoverable = false;
            console.warn(`[SHEET_SYNC] ${s.ref} : TVA récupérable retirée — l'astérisque venait de l'autre véhicule de la REF (${other.tab} : ${other.row.vehicule})`);
          }
        }
        if (!prev.buyer_contact_id && buyerId) patch.buyer_contact_id = buyerId;
        if (!prev.transaction_date && s.dateAchat) patch.transaction_date = s.dateAchat;
        if (prev.transaction_type === 'purchase' && s.prixVente != null) {
          // BASCULE ACHAT → VENTE AVEC LES PARTIES (29/09, dossier I776 : le
          // type changeait seul, MC Export restait acheteur et le co-vendeur
          // du particulier suivait MC Export sur le certificat de revente).
          patch.transaction_type = 'sale';
          const prevSeller = prev.seller_contact_id && prev.seller_contact_id !== mcId ? prev.seller_contact_id : null;
          if (!prev.supplier_contact_id && prevSeller) patch.supplier_contact_id = prevSeller;
          if (mcId) patch.seller_contact_id = mcId;
          patch.seller_contact_id_2 = null;
          const client = buyerId ?? prev.client_contact_id ?? null;
          patch.buyer_contact_id = client && client !== mcId ? client : null;
          if (!prev.client_contact_id && client && client !== mcId) patch.client_contact_id = client;
        }
        if (!(prev.notes ?? '').includes('[Tableur')) patch.notes = [prev.notes, tableurNotes].filter(Boolean).join('\n');
        else if ((prev.notes ?? '').includes('[Tableur : absent')) { patch.notes = (prev.notes ?? '').replace(/\n?\[Tableur : absent[^\]]*\]/g, ''); console.warn(`[SHEET_SYNC] ${s.ref} : revenu dans le tableur (${tab})`); }
        // Libellé véhicule relu à chaque passage : les étoiles (« * » TVA récupérable, « ** » import HT) sont une
        // donnée du tableur qui change après coup (Astra « ASTRA* » → « ASTRA** » le 04/10, ADA gardait l'ancien).
        // Idem pour le numéro de facture et la fin de VIN, souvent remplis APRÈS la création de la ligne
        // (04/10 : Factuur:FAC00000537/541/547 « sans dossier » alors que les dossiers existaient, sans « Facture : »).
        {
          let base = (patch.notes as string | undefined) ?? prev.notes ?? '';
          const upsert = (key: string, value: string | null | undefined) => {
            if (!value || !value.trim()) return;
            const re = new RegExp(`^${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} : (.*)$`, 'm');
            const m = base.match(re);
            if (m && m[1].trim() === value.trim()) return;
            if (m) base = base.replace(re, `${key} : ${value}`); else base = base.replace(/(\[Tableur [^\]]+\])/, `$1\n${key} : ${value}`);
            console.warn(`[SHEET_SYNC] ${s.ref} : ${key} « ${m?.[1]?.trim() ?? '—'} » → « ${value} »`);
            patch.notes = base;
          };
          upsert('Véhicule', s.vehicule); upsert('Facture', s.facture); upsert('VIN (fin)', s.vin);
        }
        if (hasInvoice && s.facture && /\d/.test(s.facture) && !prev.invoice_number) patch.invoice_number = s.facture.toUpperCase().replace(/\s+/g, '');
        // L'onglet du dossier est décidé par refPlan, sur tous les onglets (une REF vue dans plusieurs onglets, 04/10).
        if (Object.keys(patch).length === 0) { skipped++; continue; }
        const { error } = await supabase.from('transactions_admin').update(patch as never).eq('id', prev.id);
        if (error) { console.warn(`[SHEET_SYNC] complétion ${s.ref} impossible: ${error.message}`); continue; }
        Object.assign(prev, patch);
        completed++;
        continue;
      }
      if (buyerId) matched++;
      const { data: ins, error } = await supabase.from('transactions_admin').insert({
        transaction_type: 'sale',
        reference: s.ref,
        status: 'en_cours',
        closed_at: null,
        purchase_price: s.prixAchat, sale_price: s.prixVente, fees: s.fraisHt,
        // Marge du dossier = COMMISSIONS HT du tableur (règle Channing 27/07).
        commission_ht: s.commissionHt,
        // Le commercial est le TITRE du bloc (ANTOINE, CHANNING…), jamais le
        // convoyeur — celui-ci reste tracé dans les notes.
        commercial: s.seller || null,
        ...(hasVat ? { vat_recoverable: /\*\s*$/.test(s.vehicule ?? '') && !/\*\*\s*$/.test(s.vehicule ?? '') } : {}),
        buyer_contact_id: buyerId,
        transaction_date: s.dateAchat,
        notes: tableurNotes,
        ...(hasInvoice && s.facture && /\d/.test(s.facture) ? { invoice_number: s.facture.toUpperCase().replace(/\s+/g, '') } : {}),
      }).select('id').single();
      if (error) { console.warn(`[SHEET_SYNC] insert ${s.ref} impossible: ${error.message}`); continue; }
      // VÉHICULE DU DOSSIER (05/12) : relié tout de suite quand ADA connaît un VIN complet sûr (fiche, FYC, facture
      // d'achat, virement rattaché) qui finit par la fin de VIN du tableur et dont la marque / le modèle concordent ;
      // sinon le cas part dans la boîte à apprendre. Jamais de devinette.
      void linkNewSale((ins as { id: string }).id);
      known.set(s.ref, { id: (ins as { id: string }).id, reference: s.ref, notes: tableurNotes, purchase_price: s.prixAchat, sale_price: s.prixVente, fees: s.fraisHt, commission_ht: s.commissionHt, commercial: s.seller || null, buyer_contact_id: buyerId, transaction_date: s.dateAchat, status: 'en_cours', closed_at: null, transaction_type: 'sale' });
      inserted++;
    }
  }
  if (inserted > 0 || completed > 0 || skipped === 0) {
    console.warn(`[SHEET_SYNC] ${tabs.length} onglet(s) ≥ ${since} : ${inserted} vente(s) créée(s) (${matched} clients rattachés), ${completed} dossier(s) complété(s) par REF, ${skipped} déjà à jour (REF)`);
  }
  // Dossiers venus du tableur (onglet ≥ since) dont la REF n'est plus dans aucun onglet : marqués
  // « absent » (jamais supprimés), exclus des totaux du mois côté trésorerie ; le marqueur tombe si la ligne revient.
  // ONGLET D'UN DOSSIER (04/10, constat : SW350/370/644/868 et YC427 « déplacés » en février / mars alors
  // qu'ils sont toujours dans janvier, 779 + 800 € de frais sortis du mois) : celui de sa ligne (refPlan) —
  // une recopie du même véhicule reste au plus ANCIEN onglet (la première apparition est le mois de vente).
  for (const k of known.values()) {
    const m = (k.notes ?? '').match(/\[Tableur ([A-ZÉÛ]+ \d{4})\]/);
    if (!m || !k.reference) continue;
    const target = plan.tabOf.get(k.reference);
    if (target) {
      if (target !== m[1]) {
        await supabase.from('transactions_admin').update({ notes: (k.notes ?? '').replace(/\[Tableur [A-ZÉÛ]+ \d{4}\]/, `[Tableur ${target}]`) } as never).eq('id', k.id);
        console.warn(`[SHEET_SYNC] ${k.reference} : onglet ${m[1]} → ${target}`);
      }
      continue;
    }
    if ((k.notes ?? '').includes('[Tableur : absent')) continue;
    const month = monthOfTab(m[1]);
    if (!month || month < since) continue;
    const today = new Date().toISOString().slice(0, 10).split('-').reverse().join('/');
    await supabase.from('transactions_admin').update({ notes: `${k.notes}\n[Tableur : absent le ${today}]` } as never).eq('id', k.id);
    console.warn(`[SHEET_SYNC] ${k.reference} (${m[1]}) : plus aucune ligne dans le tableur — marqué absent, exclu des totaux du mois`);
  }
  // Demandes de relecture traitées : retirées de la liste ; celles sans ligne dans le tableur restent (dites).
  if (refreshed.length > 0 || forced.size > 0) {
    if (forced.size > 0) console.warn(`[SHEET_SYNC] relecture demandée sans ligne trouvée dans les onglets ≥ ${since} : ${[...forced].join(', ')}`);
    await supabase.from('app_config').upsert({ key: 'gsheet_refresh', value: { refs: [...forced], done: refreshed, done_at: new Date().toISOString() }, updated_at: new Date().toISOString() }, { onConflict: 'key' });
  }
}
