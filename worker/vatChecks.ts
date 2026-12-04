/**
 * VÉRIFICATION VIES D'UN NUMÉRO DE TVA (04/12, facturation des ventes : une livraison intracommunautaire exige un
 * numéro d'acquéreur valide, art. 262 ter I du CGI). Le front dépose le numéro dans vat_checks ; toutes les 15 s le
 * worker interroge le service VIES de la Commission européenne et range la réponse (valide, nom, adresse).
 * VIES tombe souvent (MS_UNAVAILABLE, GLOBAL_MAX_CONCURRENT_REQ) : l'erreur est rangée telle quelle, l'équipe réessaie.
 */
import { sharedSupabase as supabase } from '../src/lib/supabaseShared';

const db = supabase as unknown as { from: (t: string) => any }; // eslint-disable-line @typescript-eslint/no-explicit-any
const POLL_MS = 15_000;
let running = false;

export function startVatChecks(): void {
  setInterval(() => void tick(), POLL_MS);
  console.log('[VIES] vérifications de TVA actives (poll 15 s)');
}

async function tick(): Promise<void> {
  if (running) return;
  running = true;
  try {
    const { data, error } = await db.from('vat_checks').select('vat_number').is('checked_at', null).order('requested_at').limit(5);
    if (error) { if (!/does not exist|schema cache/i.test(error.message)) console.warn(`[VIES] file illisible : ${error.message}`); return; }
    for (const row of (data ?? []) as Array<{ vat_number: string }>) {
      // VIES refuse souvent du premier coup (MS_MAX_CONCURRENT_REQ, MS_UNAVAILABLE…) : jusqu'à quatre essais espacés.
      let r = await checkVies(row.vat_number);
      for (let i = 0; i < 3 && r.error && /MS_MAX_CONCURRENT_REQ|MS_UNAVAILABLE|SERVICE_UNAVAILABLE|TIMEOUT|GLOBAL_MAX_CONCURRENT_REQ|VIES 5\d\d/i.test(r.error); i++) {
        await new Promise((res) => setTimeout(res, 3000 * (i + 1)));
        r = await checkVies(row.vat_number);
      }
      await db.from('vat_checks').update({ checked_at: new Date().toISOString(), valid: r.valid, name: r.name, address: r.address, error: r.error }).eq('vat_number', row.vat_number);
      console.warn(`[VIES] ${row.vat_number} : ${r.error ? `erreur ${r.error}` : r.valid ? `valide (${r.name ?? '?'})` : 'INVALIDE'}`);
    }
  } finally { running = false; }
}

export async function checkVies(vat: string): Promise<{ valid: boolean | null; name: string | null; address: string | null; error: string | null }> {
  const n = vat.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const m = n.match(/^([A-Z]{2})([A-Z0-9]{2,12})$/);
  if (!m) return { valid: null, name: null, address: null, error: 'numéro mal formé' };
  try {
    const res = await fetch('https://ec.europa.eu/taxation_customs/vies/rest-api/check-vat-number', {
      method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ countryCode: m[1], vatNumber: m[2] }),
    });
    const j = (await res.json()) as { valid?: boolean; name?: string; address?: string; userError?: string; errorWrappers?: Array<{ error?: string }> };
    const err = j.errorWrappers?.[0]?.error ?? (j.userError && j.userError !== 'VALID' && j.userError !== 'INVALID' ? j.userError : null);
    if (!res.ok || err) return { valid: null, name: null, address: null, error: err ?? `VIES ${res.status}` };
    const clean = (s?: string) => (s && s !== '---' ? s.replace(/\s+/g, ' ').trim() : null);
    return { valid: j.valid === true, name: clean(j.name), address: clean(j.address), error: null };
  } catch (e) {
    return { valid: null, name: null, address: null, error: e instanceof Error ? e.message : String(e) };
  }
}
