/**
 * CE QUE LA VERSION DIT QUAND LE RAPPORT SE TAIT (30/11, DEKRA BMW X3 xDrive30e « 292ch M Sport BVA8 » lu sans
 * énergie, boîte ni chevaux ; Captur « E-Tech full hybrid » de même). Les filtres du marché cible et du client
 * cible partent de ces trois champs : vides, ils ne filtrent rien. On les complète depuis « marque modèle version »
 * avec les mêmes règles que les fichiers fournisseurs — jamais par-dessus une valeur lue dans le rapport.
 */
import { parseFreeLine } from './offers/freeLine';
import { vehicleFuelFamily } from './vehicleFamilies';

const FUEL_LABEL: Record<string, string> = { phev: 'Hybride rechargeable', hybrid: 'Hybride', electric: 'Électrique', diesel: 'Diesel', petrol: 'Essence', gas: 'GPL' };

export function completeFromVersion<T extends { brand?: string | null; model?: string | null; version?: string | null; fuel?: string | null; gearbox?: string | null; power_ch?: number | null }>(f: T): Partial<Pick<T, 'fuel' | 'gearbox' | 'power_ch'>> {
  const line = [f.brand, f.model, f.version].filter((x) => (x ?? '').trim()).join(' ');
  if (!line) return {};
  const free = parseFreeLine(line);
  const out: Partial<Pick<T, 'fuel' | 'gearbox' | 'power_ch'>> = {};
  if (!(f.fuel ?? '').trim()) {
    const fam = vehicleFuelFamily(free.fuel, line);
    if (fam) out.fuel = FUEL_LABEL[fam] as T['fuel'];
  }
  if (!(f.gearbox ?? '').trim()) {
    // Une électrique, une hybride rechargeable ou une « full hybrid » / E-Tech n'a pas de boîte manuelle.
    const fam = vehicleFuelFamily(free.fuel, line);
    const gb = free.gearbox ?? (fam === 'electric' || fam === 'phev' || /full\s?hybrid|e-tech/i.test(line) ? 'AUTOMATIQUE' : null);
    if (gb) out.gearbox = (gb === 'AUTOMATIQUE' ? 'Automatique' : 'Manuelle') as T['gearbox'];
  }
  if (f.power_ch == null && free.power_ch != null) out.power_ch = free.power_ch as T['power_ch'];
  return out;
}
