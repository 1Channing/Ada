/**
 * LE PDF D'UNE FACTURE DE VENTE (04/12 ; Channing : « pas de gros rectangle bleu grossier, de la finesse, un logo
 * MC Export dans le fond, visible mais qui ajoute du cachet, police Montserrat Light, un style épuré »).
 *
 * A4 portrait. Montserrat Light pour tout, Montserrat Medium pour les quelques mots qui portent (numéro, net à payer,
 * noms) — polices servies avec l'application (public/fonts, licence OFL), Helvetica en repli si elles ne chargent pas.
 * Pas de bandeau plein : des titres de section en petites capitales grises et des filets de 0,2 mm. Le logo en
 * filigrane au centre de la page, à 6 % d'opacité. Rien n'est calculé ici : la facture arrive figée.
 */
import jsPDF from 'jspdf';
import { regimeMentions, FIXED_MENTIONS, REGIME_LABEL, fmtDate, type InvoiceRegime, type InvoiceLine, type InvoiceClient, type InvoiceVehicle, type InvoiceIssuer, type InvoiceCredit, type InvoiceTotals } from './salesInvoices';

const ENCRE: [number, number, number] = [0x22, 0x34, 0x6e];
const TEXTE: [number, number, number] = [0x1f, 0x29, 0x37];
const GRIS: [number, number, number] = [0x6b, 0x72, 0x80];
const GRIS_CLAIR: [number, number, number] = [0x9c, 0xa3, 0xaf];
const FILET: [number, number, number] = [0xd9, 0xde, 0xe5];
const eur = (n: number) => `${n.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/[\u202f\u00a0]/g, ' ')} €`;

async function fetchDataUrl(path: string): Promise<string | null> {
  try {
    const res = await fetch(path);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string>((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result)); r.onerror = reject; r.readAsDataURL(blob); });
  } catch { return null; }
}
const fontCache = new Map<string, string | null>();
/** Montserrat (Light = normal, Medium = bold) dans jsPDF ; faux si une police manque (Helvetica alors). */
async function loadFonts(pdf: jsPDF): Promise<boolean> {
  const files: Array<[string, string]> = [['Montserrat-Light.ttf', 'normal'], ['Montserrat-Medium.ttf', 'bold']];
  for (const [file] of files) if (!fontCache.has(file)) fontCache.set(file, (await fetchDataUrl(`/fonts/${file}`))?.split(',')[1] ?? null);
  if (files.some(([f]) => !fontCache.get(f))) return false;
  for (const [file, style] of files) { pdf.addFileToVFS(file, fontCache.get(file)!); pdf.addFont(file, 'Montserrat', style); }
  return true;
}

export interface InvoicePdfInput {
  number: string; issue_date: string; due_date: string | null; regime: InvoiceRegime; vat_rate: number;
  issuer: InvoiceIssuer; client: InvoiceClient; vehicle: InvoiceVehicle; lines: InvoiceLine[]; totals: InvoiceTotals; notes: string | null;
  vies?: { checked_at: string | null; valid: boolean | null } | null;
  /** Avoir : la facture annulée — titre AVOIR, « Net à rembourser », pas d'échéance ni de pénalités. */
  credits?: InvoiceCredit | null;
}

export async function buildInvoicePdf(inv: InvoicePdfInput): Promise<Blob> {
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const W = pdf.internal.pageSize.getWidth();
  const H = pdf.internal.pageSize.getHeight();
  const M = 18;
  const R = W - M;
  const hasFont = await loadFonts(pdf);
  const FONT = hasFont ? 'Montserrat' : 'helvetica';
  const safe = (t: string) => (hasFont ? t : t.replace(/€/g, 'EUR').replace(/[–—]/g, '-').replace(/[«»]/g, '"').replace(/[’]/g, "'")).replace(/[\u202f\u00a0]/g, ' ');
  const logo = await fetchDataUrl('/logo-mark.png');
  let page = 1;
  let y = 0;
  const font = (bold = false, size = 9, color: [number, number, number] = TEXTE) => { pdf.setFont(FONT, bold ? 'bold' : 'normal'); pdf.setFontSize(size); pdf.setTextColor(...color); };
  const rule = (yy: number, from = M, to = R) => { pdf.setDrawColor(...FILET); pdf.setLineWidth(0.2); pdf.line(from, yy, to, yy); };

  const watermark = () => {
    if (!logo) return;
    try {
      const w = 120; const h = w * 314 / 394;
      const g = (pdf as unknown as { GState: new (o: { opacity: number }) => unknown }).GState;
      const set = (pdf as unknown as { setGState: (s: unknown) => void }).setGState.bind(pdf);
      set(new g({ opacity: 0.06 }));
      pdf.addImage(logo, 'PNG', (W - w) / 2, (H - h) / 2, w, h);
      set(new g({ opacity: 1 }));
    } catch { /* sans filigrane */ }
  };
  const header = () => {
    watermark();
    if (logo) { try { pdf.addImage(logo, 'PNG', M, 14, 12, 12 * 314 / 394); } catch { /* logo illisible */ } }
    font(true, 11, ENCRE); pdf.text('MC EXPORT', M + (logo ? 15 : 0), 21);
    font(false, 7.5, GRIS); pdf.text(safe('Négociant automobile · Export from France'), M + (logo ? 15 : 0), 25);
    font(false, 20, ENCRE); pdf.text(inv.credits ? 'AVOIR' : 'FACTURE', R, 21, { align: 'right' });
    font(true, 10, ENCRE); pdf.text(safe(inv.number), R, 27, { align: 'right' });
    // Les dates sous le numéro, dans l'en-tête : la colonne « Facturé à » reste à elle.
    font(false, 7.5, GRIS); pdf.text(safe(inv.credits ? `Émis le ${fmtDate(inv.issue_date)}   ·   annule la facture ${inv.credits.number} du ${fmtDate(inv.credits.issue_date)}` : `Émise le ${fmtDate(inv.issue_date)}${inv.due_date ? `   ·   Échéance le ${fmtDate(inv.due_date)}` : ''}`), R, 32, { align: 'right' });
    rule(36);
    y = 44;
  };
  const footer = () => {
    const i = inv.issuer;
    rule(H - 16);
    font(false, 6.5, GRIS_CLAIR);
    pdf.text(safe(`${i.name} · ${i.address}, ${i.postal_code} ${i.city}, ${i.country} · SIREN ${i.siren} · ${i.rcs}${i.capital ? ` · Capital ${i.capital}` : ''} · TVA ${i.vat_number}`), W / 2, H - 11.5, { align: 'center' });
    pdf.text(safe(`${i.email}${i.phone ? ` · ${i.phone}` : ''} · mc-export.com`), W / 2, H - 8, { align: 'center' });
    pdf.text(`${page}`, R, H - 8, { align: 'right' });
  };
  const ensure = (h: number) => { if (y + h > H - 22) { footer(); pdf.addPage(); page++; header(); } };
  const section = (title: string) => {
    ensure(12);
    font(false, 7, GRIS_CLAIR); pdf.text(safe(title).toUpperCase(), M, y, { charSpace: 0.8 } as never);
    rule(y + 1.6);
    y += 7;
  };
  const para = (text: string, size = 8, color: [number, number, number] = TEXTE, bold = false) => {
    font(bold, size, color);
    const lines = pdf.splitTextToSize(safe(text), R - M) as string[];
    ensure(lines.length * size * 0.45 + 2);
    pdf.text(lines, M, y);
    y += lines.length * size * 0.45 + 2;
  };

  header();
  // Vendeur et client face à face.
  const colW = (R - M) / 2 - 6;
  const block = (x: number, title: string, rows: string[]) => {
    font(false, 7, GRIS_CLAIR); pdf.text(safe(title).toUpperCase(), x, y, { charSpace: 0.8 } as never);
    let yy = y + 5;
    rows.filter(Boolean).forEach((r, i) => {
      font(i === 0, i === 0 ? 10 : 8.5, i === 0 ? ENCRE : TEXTE);
      const ls = pdf.splitTextToSize(safe(r), colW) as string[];
      pdf.text(ls, x, yy); yy += ls.length * (i === 0 ? 4.8 : 4.1);
    });
    return yy;
  };
  const i = inv.issuer; const c = inv.client;
  const yA = block(M, 'Vendeur', [i.name, i.address, `${i.postal_code} ${i.city}, ${i.country}`, `SIREN ${i.siren} · ${i.rcs}`, `TVA intracommunautaire ${i.vat_number}`, i.email]);
  const yB = block(M + colW + 12, 'Facturé à', [c.name, c.address, `${c.postal_code} ${c.city}, ${c.country}`, c.siren ? `N° d'entreprise ${c.siren}` : '', c.vat_number ? `TVA intracommunautaire ${c.vat_number}${inv.vies?.valid ? ` · VIES vérifié le ${fmtDate(inv.vies.checked_at)}` : ''}` : '', c.email ?? '']);
  y = Math.max(yA, yB) + 6;

  section('Véhicule');
  const v = inv.vehicle;
  const kv: Array<[string, string]> = [['Marque et modèle', [v.brand, v.model].filter(Boolean).join(' ') || '—'], ['VIN', v.vin ?? '—'], ['Immatriculation', v.plate ?? '—'], ['1re mise en circulation', v.first_registration ? fmtDate(v.first_registration) : '—'], ['Kilométrage', v.mileage != null ? `${Math.round(v.mileage).toLocaleString('fr-FR')} km` : '—']];
  const kw = (R - M) / 2;
  kv.forEach(([k, val], idx) => {
    const x = M + (idx % 2) * kw; if (idx % 2 === 0) ensure(6);
    font(false, 7.5, GRIS); pdf.text(safe(k), x, y);
    font(true, 8.5, TEXTE); pdf.text(safe(val), x + 40, y);
    if (idx % 2 === 1 || idx === kv.length - 1) y += 5.2;
  });
  y += 4;

  section('Désignation');
  const normal = inv.regime === 'normale';
  const X = normal ? { qty: 112, pu: 140, vat: 156, tot: R - M } : { qty: 122, pu: 152, vat: 0, tot: R - M };
  font(false, 7, GRIS_CLAIR);
  pdf.text('Qté', M + X.qty, y, { align: 'right' }); pdf.text(normal ? 'PU HT' : 'Prix unitaire', M + X.pu, y, { align: 'right' });
  if (normal) pdf.text('TVA', M + X.vat, y, { align: 'right' });
  pdf.text(normal ? 'Total HT' : 'Total', M + X.tot, y, { align: 'right' });
  y += 2; rule(y); y += 4.5;
  const labelW = normal ? 90 : 100;
  for (const l of inv.lines) {
    const total = (Number(l.qty) || 0) * (Number(l.unit_ht) || 0);
    font(false, 8.5, TEXTE);
    const ls = pdf.splitTextToSize(safe(l.label), labelW) as string[];
    ensure(ls.length * 4 + 3);
    pdf.text(ls, M, y);
    pdf.text(String(l.qty), M + X.qty, y, { align: 'right' }); pdf.text(safe(eur(l.unit_ht)), M + X.pu, y, { align: 'right' });
    if (normal) pdf.text(`${l.vat_rate ?? inv.vat_rate} %`, M + X.vat, y, { align: 'right' });
    pdf.text(safe(eur(total)), M + X.tot, y, { align: 'right' });
    y += ls.length * 4 + 2.5;
  }
  rule(y); y += 6;
  const tot = inv.totals;
  const trow = (k: string, val: string, strong = false) => { ensure(7); font(false, strong ? 9 : 8, strong ? TEXTE : GRIS); pdf.text(safe(k), M + X.tot - 40, y, { align: 'right' }); font(strong, strong ? 11 : 8.5, strong ? ENCRE : TEXTE); pdf.text(safe(val), M + X.tot, y, { align: 'right' }); y += strong ? 7 : 5.5; };
  trow('Total HT', eur(tot.ht));
  trow(normal ? `TVA ${inv.vat_rate} %` : 'TVA', normal ? eur(tot.vat) : 'néant');
  if (inv.credits) trow('Net à rembourser', eur(tot.ttc), true); else if (normal) trow('Total TTC', eur(tot.ttc), true); else trow('Net à payer', eur(tot.ttc), true);
  y += 2;

  section('TVA');
  para(REGIME_LABEL[inv.regime], 8.5, TEXTE, true);
  for (const m of regimeMentions(inv.regime, inv.issuer.vat_number, inv.client.vat_number)) para(m, 7.5, GRIS);
  if (inv.notes?.trim()) { section('Observations'); para(inv.notes.trim(), 8); }
  section('Règlement');
  if (inv.credits) para(`Cet avoir annule la facture ${inv.credits.number} du ${fmtDate(inv.credits.issue_date)}. Le montant déjà réglé est remboursé par virement ou imputé sur une prochaine facture.`, 8.5, TEXTE, true);
  else {
    if (inv.issuer.iban) para(`Virement sur le compte ${inv.issuer.name} · IBAN ${inv.issuer.iban}${inv.issuer.bic ? ` · BIC ${inv.issuer.bic}` : ''}${inv.due_date ? ` · échéance le ${fmtDate(inv.due_date)}` : ''}`, 8.5, TEXTE, true);
    for (const m of FIXED_MENTIONS) para(m, 7, GRIS_CLAIR);
  }
  footer();
  return pdf.output('blob');
}
