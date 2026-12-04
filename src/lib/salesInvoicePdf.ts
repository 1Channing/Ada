/**
 * LE PDF D'UNE FACTURE DE VENTE (04/12) — A4 portrait à la charte MC Export (même en-tête que les fiches véhicule et
 * les offres : logo, MC EXPORT, titre, date), Helvetica (ASCII : « EUR », pas de ligatures). Une page, parfois deux :
 * émetteur et client face à face, le véhicule, les lignes, les totaux, les mentions de TVA du régime, les mentions
 * fixes, le RIB. Rien n'est calculé ici : la facture arrive figée (photo du client et du véhicule, totaux posés).
 */
import jsPDF from 'jspdf';
import { regimeMentions, FIXED_MENTIONS, REGIME_LABEL, fmtDate, type InvoiceRegime, type InvoiceLine, type InvoiceClient, type InvoiceVehicle, type InvoiceIssuer, type InvoiceTotals } from './salesInvoices';

const ENCRE: [number, number, number] = [0x22, 0x34, 0x6e];
const GRIS: [number, number, number] = [0x64, 0x74, 0x8b];
const safe = (t: string) => t.replace(/€/g, 'EUR').replace(/[–—]/g, '-').replace(/[\u202f\u00a0]/g, ' ').replace(/[«»]/g, '"').replace(/[’]/g, "'").replace(/œ/g, 'oe');
const eur = (n: number) => `${n.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/[\u202f\u00a0]/g, ' ')} EUR`;

async function loadLogo(): Promise<string | null> {
  try {
    const res = await fetch('/logo-mark.png');
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string>((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result)); r.onerror = reject; r.readAsDataURL(blob); });
  } catch { return null; }
}

export interface InvoicePdfInput {
  number: string; issue_date: string; due_date: string | null; regime: InvoiceRegime; vat_rate: number;
  issuer: InvoiceIssuer; client: InvoiceClient; vehicle: InvoiceVehicle; lines: InvoiceLine[]; totals: InvoiceTotals; notes: string | null;
  vies?: { checked_at: string | null; valid: boolean | null } | null;
}

export async function buildInvoicePdf(inv: InvoicePdfInput): Promise<Blob> {
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const W = pdf.internal.pageSize.getWidth();
  const H = pdf.internal.pageSize.getHeight();
  const margin = 16;
  const logo = await loadLogo();
  let page = 1;
  let y = 0;

  const header = () => {
    if (logo) { try { pdf.addImage(logo, 'PNG', margin, 8, 14, 11); } catch { /* logo illisible */ } }
    pdf.setTextColor(...ENCRE); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(10);
    pdf.text('MC EXPORT', margin + (logo ? 17 : 0), 15);
    pdf.setFontSize(15); pdf.text(safe(`FACTURE ${inv.number}`), W / 2, 15, { align: 'center' });
    pdf.setFont('helvetica', 'normal'); pdf.setFontSize(9); pdf.setTextColor(...GRIS);
    pdf.text(safe(`Date : ${fmtDate(inv.issue_date)}${inv.due_date ? `   Échéance : ${fmtDate(inv.due_date)}` : ''}`), W / 2, 21, { align: 'center' });
    pdf.text(safe(fmtDate(inv.issue_date)), W - margin, 15, { align: 'right' });
    pdf.setDrawColor(...ENCRE); pdf.setLineWidth(0.4); pdf.line(margin, 26, W - margin, 26);
    y = 33;
  };
  const footer = () => {
    pdf.setFontSize(7.5); pdf.setTextColor(...GRIS); pdf.setFont('helvetica', 'normal');
    const i = inv.issuer;
    pdf.text(safe(`${i.name} - ${i.address}, ${i.postal_code} ${i.city}, ${i.country} - SIREN ${i.siren} - ${i.rcs}${i.capital ? ` - Capital ${i.capital}` : ''} - TVA ${i.vat_number}`), W / 2, H - 10, { align: 'center' });
    pdf.text(safe(`${i.email}${i.phone ? ` - ${i.phone}` : ''} - mc-export.com`), W / 2, H - 6, { align: 'center' });
    pdf.text(`Page ${page}`, W - margin, H - 6, { align: 'right' });
  };
  const ensure = (h: number) => { if (y + h > H - 18) { footer(); pdf.addPage(); page++; header(); } };
  const section = (title: string) => {
    ensure(12);
    pdf.setFillColor(...ENCRE); pdf.rect(margin, y, W - 2 * margin, 6.5, 'F');
    pdf.setTextColor(255, 255, 255); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(9);
    pdf.text(safe(title).toUpperCase(), margin + 3, y + 4.6);
    y += 9;
  };
  const para = (text: string, size = 8.5, color: [number, number, number] = [0x1f, 0x29, 0x37], bold = false) => {
    pdf.setFont('helvetica', bold ? 'bold' : 'normal'); pdf.setFontSize(size); pdf.setTextColor(...color);
    const lines = pdf.splitTextToSize(safe(text), W - 2 * margin) as string[];
    ensure(lines.length * (size * 0.42) + 2);
    pdf.text(lines, margin, y);
    y += lines.length * (size * 0.42) + 2;
  };

  header();
  // Émetteur et client face à face.
  const colW = (W - 2 * margin) / 2 - 4;
  const block = (x: number, title: string, rows: string[]) => {
    pdf.setFont('helvetica', 'bold'); pdf.setFontSize(8); pdf.setTextColor(...GRIS); pdf.text(safe(title).toUpperCase(), x, y);
    let yy = y + 4.5;
    pdf.setTextColor(0x1f, 0x29, 0x37);
    rows.filter(Boolean).forEach((r, i) => {
      pdf.setFont('helvetica', i === 0 ? 'bold' : 'normal'); pdf.setFontSize(i === 0 ? 10 : 9);
      const ls = pdf.splitTextToSize(safe(r), colW) as string[];
      pdf.text(ls, x, yy); yy += ls.length * 4.2;
    });
    return yy;
  };
  const i = inv.issuer; const c = inv.client;
  const yA = block(margin, 'Vendeur', [i.name, i.address, `${i.postal_code} ${i.city}, ${i.country}`, `SIREN ${i.siren} - ${i.rcs}`, `TVA intracommunautaire : ${i.vat_number}`, i.email]);
  const yB = block(margin + colW + 8, 'Client', [c.name, c.address, `${c.postal_code} ${c.city}, ${c.country}`, c.siren ? `SIREN / n° d'entreprise : ${c.siren}` : '', c.vat_number ? `TVA intracommunautaire : ${c.vat_number}${inv.vies?.valid ? ` (VIES vérifié le ${fmtDate(inv.vies.checked_at)})` : ''}` : '', c.email ?? '']);
  y = Math.max(yA, yB) + 4;

  section('Véhicule');
  const v = inv.vehicle;
  const kv: Array<[string, string]> = [['Marque / modèle', [v.brand, v.model].filter(Boolean).join(' ') || '-'], ['VIN', v.vin ?? '-'], ['Immatriculation', v.plate ?? '-'], ['1re mise en circulation', v.first_registration ? fmtDate(v.first_registration) : '-'], ['Kilométrage', v.mileage != null ? `${Math.round(v.mileage).toLocaleString('fr-FR').replace(/[\u202f\u00a0]/g, ' ')} km` : '-']];
  const kw = (W - 2 * margin) / 2;
  kv.forEach(([k, val], idx) => {
    const x = margin + (idx % 2) * kw; if (idx % 2 === 0) ensure(6);
    pdf.setFont('helvetica', 'normal'); pdf.setFontSize(8.5); pdf.setTextColor(...GRIS); pdf.text(safe(k), x, y);
    pdf.setFont('helvetica', 'bold'); pdf.setTextColor(0x1f, 0x29, 0x37); pdf.text(safe(val), x + 42, y);
    if (idx % 2 === 1 || idx === kv.length - 1) y += 5;
  });
  y += 3;

  section('Désignation');
  // Colonnes sur toute la largeur utile (178 mm) : les montants ne se chevauchent pas.
  const cols = inv.regime === 'normale' ? [['Désignation', 0], ['Qté', 98], ['PU HT', 128], ['TVA', 146], ['Total HT', 178]] as const : [['Désignation', 0], ['Qté', 110], ['PU', 144], ['Total', 178]] as const;
  pdf.setFont('helvetica', 'bold'); pdf.setFontSize(8); pdf.setTextColor(...GRIS);
  cols.forEach(([h, x]) => pdf.text(safe(h), margin + x, y, { align: x === 0 ? 'left' : 'right' }));
  y += 2; pdf.setDrawColor(0xcb, 0xd5, 0xe1); pdf.setLineWidth(0.2); pdf.line(margin, y, W - margin, y); y += 4;
  for (const l of inv.lines) {
    const total = (Number(l.qty) || 0) * (Number(l.unit_ht) || 0);
    pdf.setFont('helvetica', 'normal'); pdf.setFontSize(8.5); pdf.setTextColor(0x1f, 0x29, 0x37);
    const labelW = (inv.regime === 'normale' ? 90 : 102);
    const ls = pdf.splitTextToSize(safe(l.label), labelW) as string[];
    ensure(ls.length * 4 + 2);
    pdf.text(ls, margin, y);
    const vals = inv.regime === 'normale' ? [[String(l.qty), 98], [eur(l.unit_ht), 128], [`${l.vat_rate ?? inv.vat_rate} %`, 146], [eur(total), 178]] as const : [[String(l.qty), 110], [eur(l.unit_ht), 144], [eur(total), 178]] as const;
    vals.forEach(([t, x]) => pdf.text(safe(t), margin + x, y, { align: 'right' }));
    y += ls.length * 4 + 1.5;
  }
  pdf.line(margin, y, W - margin, y); y += 5;
  // Totaux à droite.
  const tot = inv.totals;
  const trow = (k: string, val: string, bold = false) => { ensure(6); pdf.setFont('helvetica', bold ? 'bold' : 'normal'); pdf.setFontSize(bold ? 10 : 9); pdf.setTextColor(0x1f, 0x29, 0x37); pdf.text(safe(k), margin + 146, y, { align: 'right' }); pdf.text(safe(val), margin + 178, y, { align: 'right' }); y += 5.5; };
  if (inv.regime === 'normale') { trow('Total HT', eur(tot.ht)); trow(`TVA ${inv.vat_rate} %`, eur(tot.vat)); trow('Total TTC', eur(tot.ttc), true); }
  else { trow('Total HT', eur(tot.ht)); trow('TVA', 'néant'); trow('Net à payer', eur(tot.ttc), true); }
  y += 2;

  section('TVA');
  para(REGIME_LABEL[inv.regime], 8.5, [0x1f, 0x29, 0x37], true);
  for (const m of regimeMentions(inv.regime, inv.issuer.vat_number, inv.client.vat_number)) para(m, 8);

  if (inv.notes?.trim()) { section('Observations'); para(inv.notes.trim(), 8.5); }

  section('Conditions de paiement');
  if (inv.issuer.iban) para(`Virement sur le compte MC EXPORT SAS — IBAN ${inv.issuer.iban}${inv.issuer.bic ? ` — BIC ${inv.issuer.bic}` : ''}${inv.due_date ? ` — échéance le ${fmtDate(inv.due_date)}` : ''}.`, 8.5, [0x1f, 0x29, 0x37], true);
  for (const m of FIXED_MENTIONS) para(m, 7.5, GRIS);
  footer();
  return pdf.output('blob');
}
