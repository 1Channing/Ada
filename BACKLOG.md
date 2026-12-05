# BACKLOG — chantiers différés, à ne pas oublier

Décisions actées en discussion d'architecture (juillet 2026). Chaque entrée
note pourquoi elle a été différée et ce qui la débloquera.

## CRITÈRE PERMANENT — grille d'évaluation des NOUVEAUX SITES (acté 28/08)

Décision Channing 28/08 (chantier vélocité) : avant d'intégrer un site,
vérifier et consigner deux capacités — elles conditionnent la vraie
vélocité (âge du stock) au lieu du proxy par disparition :
1. **Date de mise en ligne par annonce** : exposée où (liste / détail),
   sous quelle forme (ISO exact, jour, relatif « il y a X ») ;
2. **Tri « plus récentes d'abord »** : paramètre d'URL prouvé par URL
   humaine.
Sondes du 28/08 sur les 10 moteurs actuels (probe-dates 1/2/3, lecture
seule — pages de liste ET de détail) :
- EN LISTE : Subito `datePublished` ISO seconde ; Gaspedaal
  `data-published-date` ISO minute (attribut de chaque carte) ;
  Marktplaats `date` au jour (+ Vandaag/Gisteren, facette offeredSince) ;
  Jófogás `date` au jour ; Skelbiu relatif « prieš X val./d. » ; LBC
  relatif affiché « Publié il y a X » (exact attendu côté détail).
- AU DÉTAIL SEULEMENT : AS24 `createdTimestampWithOffset` ISO ms ;
  Bilbasen `publicationDate` ISO (+ lastUpdateDate).
- AUCUN MARQUEUR (liste ni détail) : mobile.de, Blocket → naissance =
  notre première observation (first_seen).

## -1-LIVRÉ v1 (07/09). CARTE EUROPE DU RÉSEAU — onglet « Carte »

Décisions Channing 07/09 : contacts importés du fichier « McExport Tab
MARKET NL » (11 groupes NL avec stock par marque + 7 prospects NL/DK/FR +
convoyeur), placement par dictionnaire de villes embarqué + clic sur la
carte, fond STYLISÉ sans rues (SVG maison, projection conique de Lambert,
géométrie world-atlas 50 m allégée à 247 Ko chargée à la demande), édition
sur droit explicite « carte:edition » (Équipe ; la politique RLS lit le
même droit). Migration 20260907180000 (tables network_contacts /
network_contact_models + graine). Pan/zoom souris-molette-tactile,
regroupement des épingles selon le zoom, filtres pays/rôle/relation,
recherche marque-modèle sur clés canoniques du MI, temps réel.
PHASE 2 (à décider) : croisement automatique opportunités ↔ contacts
(« à qui vendre / où acheter » dès qu'une annonce sort) ; import CSV.

## -1. CARTE EUROPE DU RÉSEAU + OUTIL D'INTÉGRATION DE SITES (proposé 18/08 — carte RÉSERVÉE par Channing 03/09 pour une session dédiée de 2 h)

**Exigence actée 03/09 pour la carte : UI magnifique et fluide, carte
interactive (pan/zoom, épingles, panneaux dépliants, filtres en direct) —
fond cartographique vectoriel (MapLibre/OSM) ou SVG maison selon la
fluidité mesurée ; rien de « tableau déguisé ».**

Deux chantiers liés, proposition détaillée envoyée le 18/08 (voir la
discussion de session) :

**A. Carte Europe interactive du réseau** — page carte (SVG maison,
pan/zoom fluide) avec les contacts Acheteur/Vendeur épinglés, leurs
marques/modèles suivis (clés canoniques partagées avec le MI et le
référentiel), lien vitrine, panneau dépliant par contact pour ne pas
surcharger. Filtre par modèle → « qui achète / qui vend ce modèle » en un
regard ; realtime Supabase. Phase ultérieure : croisement automatique
opportunités ↔ contacts (à qui vendre / où acheter dès qu'une annonce
sort). Tables additives : network_contacts + network_contact_models.
Beaucoup de vitrines vivent sur des marketplaces déjà adaptées (page
marchand mobile.de / AS24 / boutique LBC…) : leur scraping réutilise les
adaptateurs existants tel quel.

**B. Outil d'intégration assistée de nouveaux sites** (« recon
industrialisée ») — pipeline en 4 étages : photographie (reconScrape,
EXISTE) → analyse déterministe des blobs embarqués (scoring annonce-like,
inférence des chemins de champs, pagination, devise — listingScore existe
déjà) → étage LLM API Anthropic pour trancher les cas ambigus (le LLM
PROPOSE, le scrape DÉCIDE — principe 4bis inchangé ; prérequis : crédits
API Railway) → recette rejouée sur page de contrôle puis écriture d'une
CONFIG d'adaptateur générique en base (un seul code, N sites). Les
marketplaces majeures gardent leurs adaptateurs taillés main ; l'outil
vise les vitrines propres des contacts et les sites secondaires.

**Cas de test acté (Channing 18/08) : La Centrale (lacentrale.fr)** —
2ᵉ source France utile en soi ET banc d'essai de l'outil. NB : grande
marketplace derrière protection anti-bot sérieuse (famille Datadome comme
LBC) — passer par le mode navigateur Zyte dès la recon.

**CORPUS D'URLS-PREUVES COMPLET fourni par Channing le 29/08** (posées à
la main dans l'interface du site — la grammaire ci-dessous est PROUVÉE,
provenance : cette liste) :
- Base : `/listing` (nu). Modèle : `makesModelsCommercialNames=
  TOYOTA%3A%3ARAV%204` — séparateur DOUBLE deux-points `::`, modèle en
  libellé avec espace (« RAV 4 »).
- Année : `yearMin=2010` / `yearMax=2020` (deux paramètres séparés).
- Km : `mileageMin=10000` / `mileageMax=100000`.
- Puissance : `powerDINMin=200` / `powerDINMax=200` (ch DIN, min et max
  séparés — pas de piège N-max).
- Carburant `energies=` : dies, ess, elec, hyb, **plug_hyb**,
  **not_plug_hyb**, gpl, eth — le site distingue NATIVEMENT rechargeable /
  non-rechargeable : page au sous-type VRAI (à ajouter à SUBTYPE_TRUE_URL
  pour la promotion famille→phev).
- Boîte : `gearbox=AUTO` / `gearbox=MANUAL`.
- Tri : `sortBy=priceAsc` ; `sortBy=firstOnlineDateAsc` (libellé site
  « plus récents » — VÉRIFIER le sens asc/desc à la contre-épreuve). Le
  nom du champ révèle le marqueur vélocité attendu : `firstOnlineDate`
  par annonce.
- Pagination : `page=2` (`freetext_conversationid=&options=` vides =
  bruit d'UI, à ignorer).
- Détail : `/auto-occasion-annonce-{id}.html` (exemples pro 69119344883,
  particulier 66104179750).
- Finitions : `versions=gr%20sport` — PROUVÉ par test Channing 29/08
  (URL modifiée à la main, fonctionne) : valeur en MINUSCULES, espace
  encodé %20, combinable au modèle. L'UI n'offre qu'une facette à
  tokens comptés (2.5, Hybride, Dynamic, Collection…) mais le paramètre
  accepte la forme composée « gr sport » ; vocabulaire du site à
  moissonner quand même (les tokens sont la vérité des libellés).
- URL COMBO COMPLÈTE prouvée (29/08) : `/listing?energies=plug_hyb&
  gearbox=AUTO&makesModelsCommercialNames=TOYOTA%3A%3ARAV%204&
  mileageMax=150000&mileageMin=10000&powerDINMax=150&powerDINMin=150&
  versions=gr%20sport&yearMax=2023&yearMin=2020` — tous les critères
  coexistent en query plate, ordre alphabétique des paramètres posé par
  le site. Le corpus grammatical est COMPLET ; il ne reste que les
  contre-épreuves vivantes (recon durci d'abord).
**INTÉGRÉ le 29/08 (adaptateur LACENTRALE v1, commits 77882fd→302c779)** —
contre-épreuves vivantes : page RAV 4 = 23 annonces parsées en mode
unblocker brut FR (le moins cher), tri prix exact, 23/23 datées
firstOnlineDate (vélocité native au jour), structuré complet ; URL combo
de la preuve = 0 annonce CONFIRMÉ par le marqueur du site (detectEmptyState).
Savoir durci à l'autopsie : références multi-lettres (E/B/W vus) ; id du
lien détail = préfixe 2 chiffres PAR LETTRE + chiffres de la référence
(E→69, B→66, W→87 — 22 paires vérifiées), table apprise des paires de
chaque page, jamais codée en dur ; script du state ENVELOPPÉ dans un bloc
{ … } → extraction à accolades équilibrées. Dictionnaire lc:model:* appris
par moisson (lc:model:toyota « RAV 4 » déjà en base) ; lc:body moissonné
(critère carrosserie pré-câblé). Sens de sortBy CONTRE-ÉPROUVÉ par scrape (30/08 soir) :
firstOnlineDateAsc = ordre CROISSANT, les plus VIEILLES d'abord (23/23
datées, 2023-09 → 2026-02) — « Asc » est littéral, le tri fraîcheur
serait firstOnlineDateDesc (forme symétrique, non encore posée : on trie
priceAsc). powerDIN par annonce absent du hit principal (lu tolérant,
similarHits le portent) — la puissance reste un filtre d'URL.

## AUDIT 05/09 (tour complet, logs 48 h / dossiers / campagnes / snapshots) — CORRIGÉ

Trouvé et corrigé le jour même (preuves vives à chaque fois) :
- **05/12 — Dossiers de vente reliés à leur véhicule (chantier Channing : « seules 113 ventes sur 333 ont un véhicule avec une année »)**. Cause : la synchro du tableur ne posait jamais `vehicle_id` ; libellé, fin de VIN (3 caractères) et n° de facture finissaient dans les notes. Constat au 05/12 : 339 dossiers, 118 reliés (dont 7 dont la fiche ne finit pas par la fin de VIN du tableur : à vérifier, jamais touchés), 221 sans véhicule ; vehicles_admin = 142 fiches pour 116 VIN distincts (doublons jusqu'à 16 copies), 24 fiches libres ; les négociations n'ont PAS de VIN ni d'année (titre, URL, notes seulement). Sources de VIN complets retenues : fiches véhicules, inspections FYC (60 VIN avec 1re immatriculation), factures d'achat lues par l'IA, lignes bancaires rattachées au dossier (VIN extrait du libellé, 49 bien formés sur 55 — les faux comme « ACHATIGNISGE544TQ » sont écartés), factures émises dans ADA (preuve forte par le numéro). `src/lib/salesVehicleLink.ts` (pur, 25 tests `test:ventes-vehicules`) : faits des notes, VIN valide (17 caractères sans I/O/Q), marque par le WMI et par le libellé (modèle → marque, « SUZUK »), compatibilité libellé / candidat (match / conflict / unknown), décision par REF (déjà relié / relié / ambigu / introuvable / sans données) avec départage par date (45 jours) puis prix, fiche déjà reliée ailleurs jamais volée, doublons regroupés par VIN (la fiche la plus complète), année-modèle au 10e caractère seulement pour les VIN qui l'encodent (Chine, Amérique — jamais les européens, où ce caractère est un n° de série), marquée déduite. `worker/salesVehicleLink.ts` : contexte (service role), simulation → rapport dans `app_config 'sales_vehicle_link'` (aucune écriture), application après validation (fiche créée seulement sur VIN complet sûr, dossier relié sans écrasement, note tracée, n° de facture posé, cas ambigus / introuvables dans la boîte à apprendre `sheet_vehicle_unlinked`, fermés seuls une fois reliés), `linkNewSale` appelé par la synchro à chaque nouveau dossier. `salesSheetSync.ts` : `invoice_number` posé à la création et à la complétion. SQL `20261205140000_ventes_vehicules.sql` (`transactions_admin.invoice_number`, `vehicles_admin.model_year / model_year_deduced / vin_source`, `app_config 'sales_vehicle_link'`) — le worker sonde les colonnes, tout marche sans. Simulation du 05/12 16 h 30 (Railway, aucune écriture) : 339 dossiers — 118 déjà reliés, 17 à relier sûrs (15 par VIN de ligne bancaire rattachée, 1 fiche libre, 1 inspection FYC ; 16 fiches à créer, 2 seulement avec date de 1re immatriculation), 2 ambigus (YC261 / YC378 réclament le même VIN — garde « un VIN par dossier » ajoutée après la première simulation), 199 introuvables (161 sans aucun VIN complet dans ADA, 36 dont le seul VIN candidat est déjà relié à un autre dossier ou incompatible), 3 sans fin de VIN ; 185 n° de facture à poser ; 7 liens existants dont la fiche ne finit pas par la fin de VIN du tableur (PC440 en double). Conclusion : le tableur (3 caractères) ne suffit pas, 161 dossiers n'auront leur VIN que par la carte grise saisie dans le dossier. Écriture en attente du feu vert.
- **05/12 — Ventes → Inqom, et un avoir n'attend pas de paiement** (Channing : « ça met toujours une facture en attente de règlement, c'est faux » ; « ces factures ne sont pas émises sur Inqom ? » — non, seuls les achats partaient). Compteur « en attente de paiement » = factures émises hors avoirs ; l'avoir émis s'affiche « Émis ». SQL `20261205130000_ventes_inqom.sql` : kind `facture_vente_inqom` admis sans dossier dans `dossier_emails`, `sales_invoices.inqom_email_id / inqom_sent_at`, `app_config 'inqom_ventes'` {email, auto}. Réglages de facturation : « Boîte Inqom des ventes » + envoi automatique (distincte de la boîte achats `inqom_dropbox`, que le réglage achats écrase à chaque enregistrement). À l'émission d'une facture ou d'un avoir, si automatique : e-mail avec le PDF depuis la boîte de l'émetteur (`inqomSalesMailBody` : client, numéro, date, montants, régime, véhicule, facture annulée), sinon bouton « Transmettre à Inqom » ; mention « Inqom <date> » dans la liste. Adresse à renseigner par Channing (lue dans Inqom, collecte des documents).
- **05/12 — Avoirs** (Channing : « quand on clique sur annuler une facture cela crée bien une facture d'avoir ? » — non, jusqu'ici la facture passait juste « annulée »). SQL `20261205120000_avoirs.sql` : `sales_invoices.kind` (facture | avoir), `credits_invoice_id` (sur l'avoir), `credit_note_id` (sur la facture annulée). « Annuler par un avoir » (`cancelByCreditNote`) : numéro suivant de la même séquence, même client / lignes / régime, PDF « AVOIR » (« Net à rembourser », « annule la facture FAC… du … », sans échéance ni pénalités), facture passée annulée avec la trace de son avoir ; l'avoir se transmet par Super PDP (type 381, référence BG-3 à la facture annulée, pas d'échéance). Liste : étiquette « avoir », montant en négatif, « annulée par un avoir ». Pas de bouton Payée sur un avoir. Première transmission réelle (FAC00000667, bac à sable) refusée par le validateur Factur-X, plus strict que le CII de l'autotest : motif d'exonération sur les lignes retiré (extension française hors profil EN16931) ; autotest et laboratoire passent désormais par la conversion Factur-X avec un PDF minimal écrit à la main, et rangent des extraits du CII généré (compte bancaire, taxes) pour régler l'IBAN (CII-SR-470). Laboratoire (six écritures de l'IBAN en parallèle) : seul le schéma VIDE donne une Factur-X valide. Dernier refus : en bac à sable le vendeur doit être l'entreprise fictive de la session (« Tricatel », 000000001), la facture y est donc signée à son nom. **Chaîne complète vérifiée à 15 h 13** : FAC00000667 → Factur-X → validée → déposée (id Super PDP 2746880, règle B2BInt), événements « Téléversée » puis « Validée » rapatriés par la synchro et visibles sur la facture. Essai noté pour remise à zéro au passage en production. Avoir FAC00000668 : la référence à la facture annulée ne doit porter que numéro et date (le TypeCode n'est pas admis dans le profil EN16931 de la Factur-X), validé par le laboratoire (168 contrôles).
- **05/12 — Facturation : numéros FAC00000667, plus de ligne frais par défaut** (Channing : « les numéros de factures exacts sont FAC000006xx… considère que la prochaine est 667 ; enlever la case livraison par défaut, ce n'est jamais écrit sur nos factures ; bloquer l'envoi s'il manque une info importante »). SQL `20261205110000_numeros_facture_formule.sql` : `next_invoice_number()` rend préfixe + numéro sur `digits` chiffres (défaut 8), prochain numéro 667. Front : `formatInvoiceNumber`, bouton « Émettre FAC00000667 ». Le brouillon ne contient plus que la ligne véhicule (les frais du dossier ne sont jamais facturés à part). Le bouton Émettre était déjà bloqué tant qu'une mention manque (n° de TVA intracom, SIREN…) : le message dit désormais « Émission bloquée tant qu'il manque : … ».
- **05/12 — Facturation électronique par Super PDP (marche 3)** (Channing : « c'est bon je suis inscrit sur Super PDP, next ? »). MC Export (SIREN 930338116) est inscrite en production chez Super PDP, plateforme agréée : c'est elle qui achemine nos factures de vente au client (annuaire / Peppol) et fait l'e-reporting à l'administration. SQL `20261205100000_facturation_electronique.sql` : colonnes `sales_invoices.einvoice_*` (demande, id plateforme, statut, erreur, événements), `facturx_path`, `paid_reported_at`, `app_config 'superpdp'` (curseur d'événements). `src/lib/salesInvoiceEn16931.ts` (pur, 12 tests `test:facturation-electronique`) : la facture au modèle EN16931 (JSON `en_invoice` de l'OpenAPI Super PDP 1.42.0.beta) — vendeur SIREN en adresse électronique 0225, acheteur français par SIREN / étranger par n° de TVA (schémas ISO 6523 par pays), catégories de TVA par régime (normale S 20 %, intracom K + VATEX-EU-IC art. 262 ter I, export G + VATEX-EU-G art. 262 I, marge E motif art. 297 A), lignes C62 avec le VIN, virement code 30 + IBAN, notes (mentions, véhicule, B2C = note BAR), libellés des statuts api:*/fr:*/ppf:*. `worker/superPdp.ts` (poll 30 s) : jeton OAuth client_credentials gardé 30 min ; facture demandée → notre PDF + JSON convertis en Factur-X par `/invoices/convert` (déposé `factures/<numéro>.facturx.pdf`) → `/validation_reports` (schematrons ; une facture invalide ne part pas, l'erreur s'affiche) → `POST /invoices` (external_id = numéro, règle B2B / B2BInt / B2C) ; synchro `/invoice_events` par curseur, rangés sur la facture ; « Payée » dans ADA → statut Encaissée fr:212 (montant, taux, date). Identifiants Railway : `SUPERPDP_CLIENT_ID` / `SUPERPDP_CLIENT_SECRET` (production), `SUPERPDP_SANDBOX_CLIENT_ID` / `SUPERPDP_SANDBOX_CLIENT_SECRET` (bac à sable), `SUPERPDP_MODE` (défaut : bac à sable dès que ses identifiants existent, production seulement en le disant). Onglet Facturation : bouton « Transmettre (e-facture) » (confirmation, irréversible), relecture toutes les 5 s, bloc « Facturation électronique » (statut, événements, Factur-X), mention dans la liste. SQL collé, Applications et variables posées (14 h). Mise au point par l'autotest du worker (bac à sable, une facture fictive par régime convertie en CII puis passée aux schematrons, verdict dans worker_logs) : type_code entier, contact `contact_point/email_address/phone_number`, IBAN en objet `{scheme IBAN, value}`, profil BT-24 `urn:cen.eu:en16931:2017` nu, pays de livraison (BT-80) et date de livraison (BT-72, exigée en intracom BR-IC-11), notes codées AAB (escompte) / PMD (pénalités) / PMT (indemnité 40 €) exigées par BR-FR-05, une seule note TXD (BR-FR-06), cadre de facturation BT-23 = B1 vente de biens (BR-FR-08), adresse électronique de l'acheteur obligatoire (BR-FR-12) : SIREN 0225 en France, n° de TVA (schéma ISO 6523) dans l'UE, sinon e-mail (EM) — un particulier sans e-mail est refusé avant transmission. Résultat 14 h 41 : normale, intracom, export et marge VALIDES (186 à 188 contrôles) — la marge en catégorie E avec motif art. 297 A passe. Laboratoire `app_config 'superpdp_lab'` (factures déposées à la main, verdicts rangés) pour les prochains réglages sans redéploiement. Reste : première transmission complète (PDF → Factur-X → dépôt) sur une facture émise, en bac à sable (pré-contrôle d'annuaire désactivé, essais remis à zéro au passage en production).
- **04/12 — Workflow : droits « Contacts » et « Facturation », onglet Contacts** (Channing : « vérifier les onglets auxquels ils ont droit dans le Workflow… accès aux contacts sans forcément aller dans les ventes, pour modifier, accès aux docs »). `appTabs.ts` : clés `wf:contacts` et `wf:facturation` (le groupe Workflow d'Équipe passe à sept cases). Onglet Contacts (`/contacts`) = la section « Contacts enregistrés » des Ventes (fiches, documents, doublons) rendue seule (`Administrative contactsOnly`, section extraite en `contactsSection`). Facturation lit `wf:facturation` (front et SQL `20261204130000_droits_contacts_facturation.sql` : policies `sales_invoices` / `vat_checks`, `next_invoice_number`, bucket `factures/`). Un compte « tous les onglets » a les deux ; un compte à liste les reçoit quand on les coche dans Équipe. Vérifié en local : onglets Workflow = Études, Résultats, Négociations, Ventes, Contacts, Facturation, Trésorerie, Score ; /contacts montre 91 contacts sans le reste des Ventes.
- **04/12 — Leads directs dans l'Open space + facture épurée** (signalement d'Achille : « ajouter des leads dans l'Open space sans passer par la case négociation parce que ça fausse mes statistiques » ; Channing sur la facture : « pas de gros rectangle bleu grossier, de la finesse, un logo MC Export dans le fond, Montserrat Light, style épuré »). SQL `20261204120000_open_space_leads.sql` : `open_space_items.direct`, `org_scoreboard` ignore les négociations liées à un lead direct encore dans l'Open space, `take_open_space_item(item)` (la négociation passe à qui prend, date d'ouverture = maintenant, le lead quitte l'Open space). Open space : bouton « Ajouter un lead » (URL, titre, prix, mot), carte « déposée en lead par … · à prendre — ne compte pour personne », bouton « Prendre ». Facture PDF (`salesInvoicePdf.ts`) : Montserrat Light / Medium servies dans `public/fonts` (OFL, Google Fonts v31), titres de section en petites capitales grises et filets de 0,2 mm, logo en filigrane à 6 % au centre, dates sous le numéro ; Helvetica en repli. VIES : jusqu'à quatre essais sur MS_MAX_CONCURRENT_REQ / MS_UNAVAILABLE (preuve : FR89930338116 refusé au premier appel, valide au second — « SAS MC EXPORT, 88 B AV JEAN BOUTTON »). SQL facturation collé et vérifié.
- **04/12 — Facturation des ventes, marche 2 : onglet « Facturation » à côté de Ventes** (Channing : « Donc on ne peut pas avancer ? » — si : la facture MEG type n'était qu'un confort de présentation). SQL `20261204110000_factures_vente.sql` : `sales_invoices` (numéro FACnnn posé à l'ÉMISSION par `next_invoice_number()` en une écriture — prochain 666, FAC665 étant le dernier vu dans les dossiers du tableur le 02/12 —, régime de TVA, lignes, totaux, client et véhicule figés, PDF, paiement), `app_config.invoicing` (émetteur MC EXPORT SAS, SIREN 930 338 116, TVA FR89930338116, 88bis avenue Jean Boutton 49130 Les Ponts-de-Cé ; IBAN/BIC/capital à compléter dans Réglages), `vat_checks` (VIES par le worker), `factures/%` dans le storage. `src/lib/salesInvoices.ts` (pur, tests `test:factures-vente`) : quatre régimes — marge art. 297 A, intracom art. 262 ter I (les deux n° de TVA, VIES obligatoire), export art. 262 I, TVA normale — leurs mentions mot à mot, mentions fixes (L441-9/L441-10, 40 €, réserve de propriété), totaux, régime suggéré d'après le pays et la TVA récupérable, ce qui manque avant d'émettre, lignes depuis le dossier (véhicule décrit : VIN, immat, 1re MEC, km). `src/lib/salesInvoicePdf.ts` : PDF A4 à la charte (jsPDF, même en-tête que les fiches véhicule). `worker/vatChecks.ts` : VIES (REST Commission européenne) toutes les 15 s. `src/components/Invoicing.tsx` : liste et filtres, brouillon depuis un dossier de vente (client, véhicule, prix repris), édition, VIES, liste des manques, aperçu PDF, émission (irréversible : annuler, jamais effacer), envoi au client par la file du dossier (kind `facture_vente`, PDF joint), payée, réglages. Onglet Workflow « Facturation » (`/facturation`, droit wf:ventes). Vérifié en local : onglet rendu, PDF d'exemple intracom généré par le vrai module (toutes les mentions, VIES, RIB). À venir : avoirs, rapprochement bancaire automatique des factures émises, Factur-X / Super PDP (marche 3).
- **04/12 — Diffusion : décideurs nommés seulement** (Channing : « les mails envoyés dans Diffusion ne doivent concerner que les prospects, partenaires dont nous avons le contact précis — responsable VO, acheteur VO, manager — pas juste un mail général »). `directRecipient(c)` (recipients.ts) : une personne nommée, acheteur ou responsable, à une adresse non générale (info@, verkoop@ écartées, vendeurs et rôles inconnus aussi) ; l'onglet Diffusion n'en liste pas d'autres et compte le reste « n sans décideur nommé, hors diffusion ». Tests. SQL « Cherche » collé et vérifié (aller-retour sur une fiche). Offre BMW & autres : 142 acheteurs → 62 avec décideur nommé, 84 hors diffusion.
- **04/12 — Onglet « Diffusion » dans l'offre, à la place du pop-up** (Channing : « plutôt que d'ouvrir un pop-up, un onglet Diffusion directement avec la possibilité de choisir les clients, les types de clients, pays… bien trier, UI simple et propre »). `src/components/OfferDiffusion.tsx` : cinquième onglet de l'offre (après Intra, libellé = marques retenues) ; en haut « À qui diffuser » — marques de l'offre (à décocher), pays avec comptes, type de client, niveau de relation, recherche — et le compte « n destinataires sur N acheteurs, écartées, écrites cette semaine décochées » ; en dessous le composeur de la Carte EN LIGNE (`GroupMailComposer`, extrait de `GroupMailModal` qui n'est plus que le voile) : destinataires triés par pays puis nom, cochés sauf les écrites depuis < 5 jours, note « cherche BMW · Contacté · J-2 », décideur par fiche, mail Vente avec le paragraphe des véhicules des marques cochées, Dana ; les destinataires suivent les filtres en direct (fiches qui arrivent cochées, décoches gardées), « Nouvelle diffusion » après l'envoi. Le bouton « Diffuser aux acheteurs » de l'Intra est retiré. Vérifié en local : 142 acheteurs BMW/MINI, 140 cochés ; filtre Allemagne → 43.
- **04/12 — Listes de diffusion par marques : « Cherche » sur la fiche, « Diffuser aux acheteurs » dans les Offres** (Channing : « ajouter des clients à des listes de diffusion par marques… demain quand on aura des offres BMW, cela enverra à tous les acheteurs BMW »). Pas de listes à entretenir : la fiche porte `wanted_brands` (SQL `20261204100000_carte_cherche.sql` ; null = déduit de ce qu'elle vend — nom, vitrine —, [] = rien, sinon posé), éditable d'un clic sur la fiche (`WantedEditor`, enregistré aussitôt, « déduire » pour revenir au calcul) ; le filtre « Marque » de la Carte compte ce qu'elle cherche. `src/lib/network/wanted.ts` (pur, tests `test:carte-diffusion`) : `soldBrands`, `wantedBrands`, `audienceFor` (fiches qui cherchent une marque de l'offre, avec adresse de décideur ; « ne plus écrire » et adresse en erreur écartées ; écrite depuis < 5 jours → proposée décochée), `brandsOfVehicles`, `vehiclesParagraph` (une ligne par modèle : compte, années, km, énergie ; prix tus). Offres → Intra : bouton « Diffuser aux acheteurs » → la fenêtre d'envoi de la Carte (thème Vente, paragraphe véhicules après la salutation, note « cherche BMW » sous chaque fiche), un e-mail par destinataire, chaque envoi dans l'onglet Échanges. Vérifié en local : offre BMW & autres → 142 acheteurs BMW/MINI, 140 cochés (2 écrits depuis peu), paragraphe des 19 véhicules.
- **04/12 — Envoi en échec « Google refuse le jeton : internal_failure »** (Channing : « tiens le mail n'est pas parti » — une réponse à BMW Reiterer à 14:04, les trois envois précédents du même compte passés). Panne passagère de Google au jeton d'envoi. `worker/mailer.ts` : une erreur passagère (internal_failure, 5xx, réseau) remet l'e-mail en file jusqu'à trois essais espacés d'un passage, l'échec n'est posé qu'après ; un refus de droit ou d'adresse échoue toujours tout de suite. Fiche de la Carte : bouton « Renvoyer » sur un envoi en échec (remise en file, `retryDossierEmail`). Le mail de 14:04 a été remis en file à la main. Constat annexe (depuis le 03/12 au moins) : le droit `gmail.settings.basic` (signature Gmail HTML) n'est pas accordé à la délégation — l'image de signature part, pas la signature Gmail ; à ajouter dans Google Admin si on la veut.
- **04/12 — Réponse à un mail reçu : un vrai thème « Réponse », pas une relance** (Channing : « là je fais une réponse à un mail donné, ce n'est pas une relance ; il faut pouvoir décocher afin que Dana puisse faire des réponses sans penser que c'est une relance »). `MailTheme` 'reponse' (« Réponse — à son mail », proposé seulement en répondant à un mail reçu) ; la fenêtre s'ouvre dessus avec l'objet « Re: », la salutation et la formule dans la langue de la fiche, et montre le mail auquel on répond (dépliable). Dana reçoit le mail reçu (`recu` : de, objet, texte ≤ 6 000 caractères) et la consigne « c'est une réponse à un seul interlocuteur, réponds à ce qu'il écrit, sans répéter notre présentation » (`src/lib/agents/groupMail.ts`). L'onglet Échanges porte le texte des mails (`ExchangeLite.body`). Cloche vérifiée : rappel « Oostland Almelo a répondu » envoyé à Channing à 12:11, une minute après la lecture. Vérifié en local sur une fiche de test (supprimée) : titre « Réponse à … », thème Réponse choisi, objet « AW: … », mail reçu affiché.
- **04/12 — Onglet Échanges : relances attitrées** (Channing : « on doit pouvoir voir les conversations des autres commerciaux, mais les relances doivent être attitrées, chacun gère ses dossiers »). Titulaire d'un fil = celui qui a écrit en dernier (`sent_by` du dernier envoi ; auteur inconnu = à qui veut). Tout le monde voit tous les fils ; « Mes relances n » et « Relancer les n » ne comptent que les miens ; sur les dossiers des collègues, l'étiquette porte leur nom (« À relancer · J-7 · channing »), sans bouton Relancer ni Répondre, dans l'onglet comme dans la fiche (« dossier de channing ») ; la note dit combien de dossiers sont à relancer chez des collègues. Première vraie réponse lue en prod le 04/12 11:06 (Oostland Almelo → Channing) : rangée dans le fil, fiche « A répondu ».
- **04/12 — Onglet Échanges : un clic sur une fiche ouvre son fil** (Channing : « via l'onglet échanges, on clique sur une fiche, on puisse retrouver les anciens mails envoyés »). La fiche ouverte depuis l'onglet montre « Échanges par e-mail · n » en tête, tous les envois (de toute l'équipe) et les réponses dans l'ordre, le dernier e-mail déplié (`ContactDetail.focusExchanges`, `Exchanges.autoOpen`) ; ouverte depuis la liste Contacts, le fil reste en bas comme avant. Vérifié en local : Van Boven Emmen, 3 envois (27/11 Channing, 01/12 et 03/12 Antoine), le dernier déplié.
- **03/12 — Carte : onglet « Échanges », la boîte de réception de la Carte** (Channing : « un petit onglet échanges au-dessus des pays avec les mails envoyés, triés par ordre d'envoi, les relances à faire, les mails reçus, y répondre »). Bascule Contacts / Échanges en tête du panneau (le compteur rouge = fiches à relancer) ; une ligne par fiche contactée, le dernier e-mail en tête (sens, date, objet, qui), du plus récent au plus ancien ; sous-filtres Tous / À relancer / Reçus / Contactés ; « Relancer » et « Répondre » sans ouvrir la fiche (réponse : modèle `replyTemplate`, objet « Re: », l'adresse qui nous a écrit proposée en premier même hors fiche) ; « Relancer les n » = relance groupée sur le modèle Relance, chaque e-mail empilé sous le précédent de SA fiche (`GroupMailModal` : `replyFor`, `theme`). « Répondre » aussi sur chaque réponse du fil de la fiche. Les trois puces Échanges / À relancer / Ont répondu de la liste Contacts (matin) sont retirées : l'onglet les remplace. `listCarteExchanges` porte objet et expéditeur. Prod : 33 fils relus dans 3 boîtes, 33 messages vus (les nôtres), 0 réponse encore — la lecture marche. Vérifié en local : 29 fils, 12 à relancer, 17 contactés, relance « Re: » depuis l'onglet.
- **03/12 — Carte : échanges par e-mail (Contacté 3 jours → À relancer, réponses dans la fiche, hub sur la Carte)** (Channing : « les concessions contactées passent à Contacté pendant 3 jours, puis une petite relance ; un hub des mails envoyés via la carte, directement sur la carte ; dès qu'on a une réponse, la retrouver dans la carte ; toute l'équipe voit tout ; que les mails de cette semaine soient déjà dans les bonnes cases »). `src/lib/network/exchanges.ts` (pur) : l'état d'une fiche se DÉDUIT de ses e-mails — contacte (< 3 j), a_relancer (≥ 3 j sans réponse), repondu (vraie réponse), rebond, stop — rien de stocké, les envois antérieurs sont déjà classés ; `contactLink` = `/carte?contact=<id>`. SQL `20261203100000_carte_echanges.sql` : `dossier_emails.direction` ('out' défaut / 'in'), `from_email`, `from_name`, `received_at`, `classification`, `reply_to_id`, `rfc_message_id` ; accès inchangé (verrou_org donne déjà toute l'équipe sur les e-mails rattachés à une fiche). Worker `carteReplies.ts` (10 min) : relit dans la boîte de l'expéditeur (délégation domaine, droit `gmail.readonly` à accorder dans Google Admin) les fils que l'ADA a ouverts depuis 30 jours, range les réponses (reponse | absence | rebond | stop | antispam, même tri que Dana) et les envois faits à la main depuis Gmail ; vraie réponse → niveau « Discussion » + cloche de l'expéditeur (lien vers la fiche) ; `carteRelations.ts` compte ces réponses. `mailer.ts` : relance dans le fil (In-Reply-To/References, même fil Gmail quand c'est la même boîte), Message-ID conservé ; export `gmailToken`. Front : `listContactExchanges` / `listCarteExchanges` (repli sans les colonnes), `queueContactEmail({ replyToId })`, `GroupMailModal` mode relance (modèle Relance, objet « Re: »), Carte : puces « Échanges n / À relancer n / Ont répondu n », état sur chaque ligne et dans la fiche, fil chronologique des deux sens (texte déplié au clic), bouton « Relancer », lien profond. Tests `test:carte-echanges`. Vérifié en local : 28 fiches en Échanges, 12 à relancer, fil et relance « Re: », lien profond.
- **03/12 — Études : garde-fous carburant et puissance (RAV4 222 ch ressorti d'une étude PHEV ≥ 290 ch)** (Channing : « il ne respecte le filtre de puissance posé, et ce n'est pas un PHEV. Vérifie cette étude ! »). Preuve (observations MI 06:25) : La Centrale a servi les 41 RAV4 2024 de la famille hybride pour `energies=plug_hyb&powerDINMin=290&versions=gr sport` (trois paramètres ignorés) et ne porte aucune puissance structurée (400/400 à null) — le post-filtre puissance n'avait rien à lire et le carburant n'était post-filtré que sur les sites « aveugles ». `src/lib/study-core/studyFilters.ts` : `fuelContradiction` (carburant structuré contraire au critère → écartée, sur TOUS les sites ; illisible = conservée ; « Hybride » = famille), `powerFromVersionText` (puissance lue dans la version La Centrale, `powerDinText`, jamais écrite en observation). `worker/dailySearches.ts` : post-filtre carburant, puissance structurée OU texte, et `archiveOffFuelPower` (annonces déjà en boîte contredites par leur dernière observation MI → « hors critères »). Tests `test:etudes-filtres`. Aucun SQL.
- **03/12 — Mails internes d'Ada et Dana : signature avec logo + trace dans le Live** (Channing : « ajoute la trace dans ADA dans sa page d'agent… sa signature mail visuelle, il faut qu'elle soit présente dans ses mails… c'est pas ta suggestion plutôt ? »). `worker/agents/internalMail.ts` : chaque mail interne (bilan, bilan de recherche, réponse à un signalement) part avec la signature avec logo de l'agente (`public/signatures/<agente>.png`, la même que ses mails aux prospects, via `sendPlainMail` → `signatureImage`), et laisse une ligne `mail_interne` au journal de l'agente (onglet Live), avec destinataire, objet, texte et expéditeur dans `details` ; les bilans gardent leur ligne propre (`trace=false`). `src/lib/feedbackMail.ts` : accord en genre (« Ta suggestion … traitée », « Ton problème signalé … traité »). Tests `test:signalements`. Aucun SQL.
- **Rappels : le lien ouvre la négociation elle-même ; un mot d'Ada à l'auteur d'un signalement traité (02/12)** — signalement de Léopold (02/12 12:31) : « lorsqu'un mail de rappel est envoyé, le lien devrait ouvrir directement la partie Négociation, où sont les notes et le numéro du client ; on arrive sur la page des résultats ». Classe corrigée : `src/lib/negotiationLink.ts` (`/ventes?nego=<id>`, partagé navigateur / worker) ; `createReminder` et le rappel depuis l'annonce posent ce lien ; l'onglet Négociations lit `?nego=` (ligne dépliée avec les notes, amenée à l'écran, vue RDV si archivée, Open space si poussée), à l'arrivée directe comme par la cloche ; le worker des rappels (`reminderMailer.ts`) remplace l'ancien `/workflow` des rappels déjà posés par le lien de leur négociation. Vérifié dans le navigateur (arrivée directe et navigation interne). Channing : « fais un mail avec Ada à la personne qui a fait le signalement en lui disant que c'est traité » → classe : `ada_feedback.resolution` + `notified_at` (SQL `20261202100000_signalements_reponse.sql`), « Traité » demande un mot pour l'auteur, `worker/feedbackNotifier.ts` envoie le mot d'Ada depuis sa boîte (texte `src/lib/feedbackMail.ts`) à l'auteur retrouvé par son nom de compte. Tests `npm run test:signalements`.
- **EN ATTENTE — Inqom → ADA : récupération des scans par l'API Inqom (demande envoyée au support Inqom le 30/11 au soir)** — Channing : « j'aime assez le système de scan de Inqom, je ne veux pas avoir à scanner [deux fois], on peut utiliser Inqom pour récupérer les scans ? ». Oui : API Accounting Documents (swagger `https://api.inqom.com/accounting-documents/swagger/v1/swagger.json`) : `POST /api/accounting-documents/accounting-folders/{accountingFolderId}/Documents/Search` (SearchFields, Page, Size ; réponse AccountingDocumentViewModel : Id, Type Supplier / ExpenseReport…, Status, CreatedAt, CounterParty, Amount, EffectifDate, OriginalName, Checksum), `GET …/Documents/{id}/public-url` (lien de téléchargement temporaire), `GET …/documents/{id}/document-data` (lecture Inqom). Jeton : `POST https://auth.inqom.com/identity/connect/token`, grant_type=password (mode « Resource Owner », PME), client_id / client_secret à obtenir du support, scopes `openid apidata accountingdocumentsapi offline_access`, access_token 360 jours. À faire quand les identifiants arrivent : variables Railway (INQOM_CLIENT_ID, INQOM_CLIENT_SECRET, INQOM_USERNAME, INQOM_PASSWORD, INQOM_FOLDER_ID), worker `inqomSync` toutes les 10 min (pièces Supplier + ExpenseReport créées depuis la dernière synchro → téléchargement → `purchase_invoices` source 'inqom', `inqom_sent_at` posé pour ne jamais renvoyer, lecture IA, rattachement), mention « reçue d'Inqom » dans l'onglet Achats. Flux actuel (dépôt ADA → e-mail Inqom) conservé pour les collègues.
- **Facturation, marche 1 : les factures d'achat dans ADA (Trésorerie → Achats), lues par l'IA, rapprochées, transmises à Inqom (30/11)** — Channing : « on passe à la facturation », « il nous faut une main de fer sur nos finances ». Plan validé en trois marches (achats, ventes, plateforme agréée). Livré : table `purchase_invoices` + fichiers `achats/` (SQL `20261130100000_factures_achat.sql`, admin seulement), dépôt PDF / photo depuis l'onglet (plusieurs à la fois), lecture par Claude Haiku côté worker (`worker/purchaseInvoices.ts`, pièce envoyée telle quelle, schéma JSON de `src/lib/purchaseInvoices.ts` : fournisseur, n° de TVA, pays, n°, dates, HT / TVA / TTC, taux, régime marge / intra / export / normal, nature du frais, VIN, plaque, véhicule, avoir, confiance), rattachement au dossier (VIN, fin de VIN du tableur, plaque, n° de facture), rapprochement bancaire (même TTC à ± 60 jours, fournisseur départage), totaux « à payer », HT et TVA déductible du mois, éditeur de vérification / validation, transmission à Inqom par e-mail depuis la boîte de la personne (kind `facture_achat`, adresse et envoi automatique dans app_config `inqom_dropbox`). `callClaude` accepte des pièces jointes (`blocks`). Test `npm run test:factures`. Recherche du jour : GoCardless Bank Account Data fermé aux nouveaux comptes (page officielle) ; Bridge / Powens / Enable Banking sans tarif public, bac à sable libre ; proposition : Bridge pour les banques classiques, Revolut et Airwallex par leur API directe.
- **Carte : vitrine Autopark Innsbruck apprise — lecteur `pxcamm` (widget pixelconcept AMM v3) (30/11)** — Channing : « apprends cette vitrine sur la carte » (autopark.at/fahrzeugboerse). La bourse est un widget pixelconcept rendu dans le navigateur (relevé du 30/11 15:17 en échec « site vitrine non reconnu ») ; la page porte la clé publique du widget et l'adresse de son API JSON (api.pixel-base.de), que tout visiteur appelle. Nouveau lecteur dans `worker/dealerStock.ts` (`detectDealerProvider` → `pxcamm`, `pxcAmmConfig`, `parsePxcAmmPage`, `scrapePxcAmm` : 100 voitures par page, tri par prix, arrêt au total annoncé) : marque, modèle, version, prix TTC + devise, km, 1re immatriculation, énergie (groupes gasoline / diesel / elektro / hybrid + hybride rechargeable), boîte, VIN, chevaux, carrosserie, site (Innsbruck, Vomp, Wörgl, Pfaffenhofen), photo, réservation et « sur demande », fiche `?pxc-view=vehicle-details&vehicle-id=`. Lecture en direct : 756 / 756 (454 occasions et démos + 302 neuves), prix, km, énergie, VIN, photo 100 %, boîte 99 %, année 60 % (les neuves n'ont pas d'immatriculation). Test sur un échantillon réel dans `test/vitrines.test.ts` (`test/fixtures/pxcamm-autopark.json`), doc `docs/vitrines-etat.md`.
- **Offres : liste WILAR Stellantis apprise, en-têtes néerlandais reconnus (30/11)** — Channing : « apprends cette liste dans les offres » (WILAR_Stellantis.xlsx, 52 véhicules Opel / Citroën / Peugeot / Fiat, 50 liens de rapports Macadam derrière « Bekijk rapport »). Le lecteur ignorait « Merk » (la marque tombait sur « WILAR », le titre de la feuille), « Uitvoering », « 1e toelating », « Kleur », « Schadebedrag » (« schaden » seul était connu) et « Prijs » : ajoutés dans `parseSupplierFile.ts` (prijs → même règle que prix, à vérifier dans Paramètres) ; `freeLine.ts` lit « HYBRIDE 145 » (308) comme 145 ch. Offre `fa256908` « WILAR — Stellantis » créée en prod : 52 véhicules, dates, km, couleurs, dommages, prix et rapports lus.
- **Offres › Analyse : les vitrines des clients ne tombent plus en « statement timeout » (30/11)** — Channing : « a priori dans l'analyse des offres le chargement est trop long ? » (« canceling statement due to statement timeout », lecture des vitrines France pour MINI). Mesuré : 49 vitrines françaises = 63 000 voitures relevées ; une requête « contact_id in (60) + marque ou titre ilike + tri par date » balaie tout : 8,5 s, au-delà du délai de 8 s de la base. `clientShowcases.ts` `loadCountryBrandVehicles` : une requête par concession, quatre en parallèle, colonnes utiles seulement (Autosphère, 20 000 voitures : « select * » trié 4,1 s → 0,7 s) et pages par identifiant au lieu du tri par date (le tri par last_seen_at + filtre marque parcourait tout le stock de la concession : 4,7 s → 0,8 s). Vérifié en local sur l'offre MINI COOPER SE : 9 s puis 16 s au lieu de l'échec à 63 s.
- **Signature en image : prise en compte dans la minute (30/11)** — Channing : « Achille envoie des mails avec Ada, mais sa signature n'apparaît pas alors qu'il l'a ajoutée ». Preuve (worker_logs) : à 09:23 un envoi d'Achille sans image a mis « aucune » en cache pour 30 min ; il a déposé l'image à 09:24 ; ses deux tests de 09:24 et 09:26 sont partis sans ; le test de 11:48 l'avait. `worker/mailer.ts` : le cache de l'image passe de 30 min à 1 min (un téléchargement de 40 à 220 Ko par envoi) ; textes de Mon compte et du menu alignés (« dans la minute »).
- **FYC : énergie, boîte et chevaux complétés depuis la version quand le rapport se tait (30/11)** — en apprenant l'inspection DEKRA de la BMW X3 xDrive30e (WBA61DP0309T84496, lien partagé) : lue sans énergie, boîte ni chevaux alors que la version dit « 292ch M Sport BVA8 » ; même chose sur deux Captur « E-Tech full hybrid ». Ces trois champs pilotent les filtres du marché cible et du client cible. `src/lib/fycComplete.ts` (`completeFromVersion`, jamais par-dessus une valeur lue) appliqué côté navigateur (`services/fyc.ts`) et côté worker (`worker/fyc.ts`) ; la lecture de ligne libre sort dans `src/lib/offers/freeLine.ts` (sans xlsx, partageable par le worker) et accepte « BVA8 » collé. X3 → Hybride rechargeable · Automatique · 292 ch ; Captur → Hybride · Automatique · 145 ch. Les trois rapports relus en prod.
- **FYC : les prix du client cible sont convertis en euros (27/11)** — Channing : « problème dans le calcul de prix danois dans le FYC ». Le bloc « Client cible » affichait les prix de la vitrine dans la devise du site avec le signe € : Bayern AutoGroup Aarhus, « 354 900 € » pour 354 900 DKK (≈ 47 487 €), tuiles, médiane et écart vs attaque faux d'un facteur 7,5. `Fyc.tsx` : taux BCE du worker chargés avant le stock (`loadFxRates`, repli intégré), `eurOf` partout (tri, tuiles, médiane, écart), la devise d'origine affichée à côté : « 47 487 € (354 900 kr) ». Vérifié en local sur l'iX3 WBY41DU060SA31436 avec Aarhus : 47 487 € à 48 825 €. Même classe que la vitrine (ShowcaseModal) et le MCP, qui convertissaient déjà.
- **FYC : le rapport Macadam exporté en PDF image (OCR) est lu (27/11)** — Channing : « apprends à lire cette inspection dans le FYC » (ix3_n2.pdf, BMW iX3 WBY41DU060SA31436). Preuve : le PDF n'a aucune couche texte (pdf.js : 0 ligne sur 5 pages ; les blocs de texte sont des images), pas d'en-tête « Rapport de Remarketing de MACADAM » (le titre est « BMW X ») : le FYC passait par l'OCR puis par le lecteur générique, qui rendait « BMW Plaque d'immatriculation: GQ332SC » comme marque (rapport de la veille, 51d2a6d4). Classe corrigée dans `src/lib/macadamReport.ts` : la mise en page Macadam est reconnue (« Information véhicule » puis Résumé / Options / Contrôles), les libellés sont lus dans le texte joint (OCR mot à mot) et tolèrent les accents perdus (« Controles », « Cable de charge », « Arriére »), les signes lus sur les filets sont écartés (« BMW = »), la date d'une photo (certificat batterie) n'est plus prise pour la date du rapport, les dommages ne gardent que la colonne de texte (13 % de la page) et sautent les lignes nées des photos, les contrôles sont lus par libellés connus, les options en paires « libellé : Oui/Non ». Lu dans le navigateur (OCR tesseract, 53 s) : VIN, BMW iX3, 61 014 km, 25/10/2023, électrique, 4 dommages (2 à chiffrer, 2 traces d'usage), 4 pneus, 2 options, contrôles, 40 photos. Fixture = sortie réelle de l'OCR de l'app (rendu pdf.js échelle 3) : `test/fixtures/macadam-ix3-ocr-lines.json`, test `npm run test:fyc-macadam`. Les deux iX3 (26/11 et 27/11) relus en prod après déploiement.
- **Carte : e-mail de prospection depuis la fiche, et historique des envois sur la fiche (27/11)** — Channing : « pouvoir envoyer un mail de prospection directement depuis la fiche client ». Bouton « E-mail » à côté de « Vitrine » sur la fiche : la même fenêtre que la relance groupée, pour cette seule fiche (titre « E-mail à … », mail type par catégorie, langue du pays, thèmes Achat / Vente / Relance, Dana, PDF, choix du décisionnaire — `GroupMailModal` avec un seul contact). Désactivé avec explication quand la fiche n'a aucune adresse (ex. Klass Wagen). Sous la fiche, « E-mails envoyés depuis la Carte » : objet, destinataire, statut, date (`listContactEmails`, `dossier_emails` par contact_id) — ce qui manquait pour voir un envoi après avoir fermé la fenêtre. Vérifié en local : fiche Auto Toonder → bouton « Écrire à Arjan den Toonder · acheteur VO », historique avec le mail parti le matin même.
- **Site mc-export.com : carrosserie et date complète sur la fiche d'une bonne affaire (27/11, accord Channing)** — dépôt `1Channing/mc-export-auto-intl`, commit efc1236 sur main : `GoodDeal` porte `reg_date` et `body` ; `goodDealsCopy.ts` : libellé « Carrosserie » et dictionnaire des 8 carrosseries en sept langues ; `GoodDealPage.tsx` : ligne Carrosserie dans « Caractéristiques techniques » et date complète de 1re immatriculation (le mois seul si ADA ne donne que lui) ; `structured-data.ts` : `bodyType` et `dateVehicleFirstRegistered`. Effet visible dès que le SQL `20261127100000_site_carrosserie.sql` est collé (la fonction publique rend les deux champs) et qu'une carrosserie est saisie dans Offres › Intra.
- **Vitrine : pastille rouge sur l'onglet Intra quand il manque des infos pour le site (JP.cars) ; carrosserie ajoutée (27/11)** — Channing, mail de Malik (JP.cars) : ils relisent notre vitrine pour l'intégrer à leur plateforme et ont besoin par véhicule de kilométrage, marque, modèle, carburant, transmission, carrosserie, date de 1re immatriculation, puissance, photo. État mesuré sur les 11 bonnes affaires en ligne : il manquait la boîte (4), la carrosserie (11, champ inexistant), la puissance (2), la date (2), l'énergie (1), les photos (6 Swift). Livré : `src/lib/offers/showcaseCompleteness.ts` (`missingForSite`), pastille rouge avec le nombre sur l'onglet Intra (`tabButton` alert), bandeau rouge dans l'onglet listant chaque véhicule et ce qui manque avec « compléter » (ouvre l'éditeur), puce « à compléter : … » sur chaque bonne affaire ; champ Carrosserie (8 carrosseries du canon) dans l'éditeur, dans `OfferVehicle`/`IntraVehicle` (`body`), lu aussi dans les fichiers fournisseurs (colonne carrosserie / body type / karosserie…). SQL à coller : `20261127100000_site_carrosserie.sql` (la fonction publique `site_good_deals` rend `body` et `reg_date` complète). Le site mc-export.com affiche déjà date, km, énergie, boîte, puissance et couleur quand ils existent ; la carrosserie demande une petite ligne dans sa page détail (dépôt du site, sur accord).
- **SUZUKI EUROPE : 1 621 CONCESSIONS AJOUTÉES DANS 23 PAYS AVEC LEUR VITRINE, 599 RELEVÉES, 29 PROSPECTS À ACHETEUR VO CERTIFIÉ (30/11, Channing : « check aussi les concessions suzuki avec acheteur certifiés dans toute l'Europe. Ajoute les vitrines de toutes les concessions suzuki que tu trouves au passage ! »).** Six enquêtes en parallèle (FR + LU + MC ; DE + AT + CH ; IT + ES + PT ; DK, SE, NO, FI ; PL, CZ, SK, HU ; SI, HR, RO, Baltes ; NL et BE faits le 27/11). **Recensement** : 2 013 points lus sur les localisateurs ou listes officielles publiques — jamais ceux à clé ou à jeton (auto.suzuki.de, localisateurs HU / CZ / SK / HR / SI / RO, Algolia de suzuki.ch). Écartés : 230 ateliers seuls sans stock, 107 sous-agents sans vitrine ni acheteur, 20 doublons ; 32 points déjà couverts par une fiche (même ville, téléphone ou site) — 15 rattachements erronés des enquêtes corrigés (ex. Suzuki Tours, rattaché à la fiche de groupe « Emil Frey / Autosphère » de Paris : fiche propre et prospect) ; contrôle téléphone + site + nom + clé de vitrine sur toute la Carte : 3 points Bleker retirés (la vitrine du groupe les couvre). **Ajoutées : 1 621 fiches** (DE 380, FR 214, CH 192, IT 144, AT 142, ES 82, NO 77, DK 71, HU 71, SE 40, PL 40, FI 34, CZ 33, RO 29, SK 20, HR 12, PT 11, EE 9, SI 8, LU 4, LV 4, LT 3, MC 1), notes courtes (192 caractères en moyenne). **Relevé** : 599 vitrines lisibles — 14 prospects en quotidien, 585 en hebdomadaire réparti sur les sept nuits (≈ 85 par nuit) ; 1 022 fiches en « off » avec l'adresse de leur vitrine ou de leur site et la raison dans la note. **Lecteurs** (commits 3c6d273, dac67c9, 29eee07) : suzukide (Fahrzeugbörse officielle haendler.suzuki.de, API publique du site, toutes marques : 368 fiches allemandes), redsuzuki (mini-sites officiels Suzuki Espagne, 35), bdtcards (Biltorvet Web DK, 20), rsausedcar (RSA BIL NO, une fiche par agence, km du compteur et non mil, 11), bytbilap (Bytbil Accesspaket SE, km = mil × 10, 9), initialdatafi (Auto Bassadone FI, une fiche par ville, 4), kaiscars (Topauto EE, 4), infomotori (Gruppo Farina IT, 393 voitures, 4), vcardauto (Pieffe IT, 232 voitures, 3) ; plus les lecteurs existants (webspark 92 dont les 38 mini-sites officiels concessionari-suzuki.it, datamotive 19, avaggw 14, stocklisting 5, carlution 5…). Détection inchangée sur les 11 669 pages enregistrées hors ces sites. **Prospects (29)**, acheteur certifié par une page officielle à jour relue le 30/11 : Suzuki Tours et Bernier Les Ulis (FR) ; Match Biler, Karvil Odense, Henrik Christensen (DK) ; Aros Auto, Bilkompaniet Luleå et Piteå, Autoval (SE) ; RSA BIL Oslo, Kristiansand, Arendal, Ski, Romerike, Fredrikstad, Høylandet Auto, Oddvar Bjelde, Flygt Bil (NO) ; Timosen Auto (FI) ; UH CAR Hodonín et Staré Město, Auto KP Plus Liberec (CZ) ; Szabó Suzuki Kazincbarcika et Miskolc (HU) ; FSN Autozentrum Sachs (DE) ; LEGAT et Eisner Villach, Spittal, Wolfsberg (AT). Probables (une source, dans les personnes) : une soixantaine, surtout l'annuaire automoto.it (IT) et des chefs des ventes VO. **Complétée** : Autohaus Peter Nordhausen — vitrine = Fahrzeugbörse Suzuki du site (toutes marques), relevée chaque nuit ; l'accueil jamais lu reste dans la note. **Non lus, à décider par Channing** : portail officiel français concession.suzuki.fr/<localité>/occasions (111 points ; robots.txt interdit « /*/occasions », l'API demande une clé) ; suzuki.sk (robots.txt exclut ClaudeBot) ; API bytbilcms.com (robots.txt interdit tout, 10 concessions SE) ; Algolia à clé (suzuki.ch, Emil Frey CH, Tressol-Chabrier, Barre) ; R Motion (nonce). **Lecteurs à écrire** : suzuki.ch (plan de site + fiche JSON publique : 106 concessions, 341 VO), CarAds (12 DK), plateforme hongroise « /hasznaltautok » (47 sites, ≈ 190 voitures sur 4), API ojetevozy de suzuki.cz (24), portail suzuki.pl (16), sites français Legrand (1 124 VO), Polmar (479), GCA (Planet VO, 5 456), Carpole (JSON public, 586), Saint-Clair, Mozart, Jean Lain ; AT : thème « carport » AP24, widget willhaben ; SE : Swapi, Wayke ; FI : Netwheels ; sites maison IT (Sergio Tumino, TM Wagen, Patrignani, Manzotti). **Écarts des enquêtes, signalés** : 6 sites slovaques ont reçu 2 requêtes à moins de 20 s (leur robots.txt en demande 20) ; une API bytbilcms.com appelée une fois avant lecture de son robots.txt ; un certificat intermédiaire Sectigo ajouté pour concession.suzuki.fr (vérification TLS gardée). 80 recherches web.
- **PEUGEOT / CITROËN / OPEL FRANCE, 2E PASSE : 5 ACHETEURS VO CERTIFIÉS AU LIEU D'UN (30/11, Channing : « tu as trouvé qu'un seul groupe peugeot en France avec acheteur VO certifié, cela me paraît faible »).** Cause de la faiblesse : la 1re passe n'avait fait que 36 recherches sur 17 groupes, plusieurs sans recherche faute de temps, et la seule trace était souvent le Journal de l'Automobile (une source = probable). 2e passe : 42 groupes du Top 100 du Journal de l'Automobile, 50 pages « Notre équipe » de concessions (plateforme izmocars), 60 recherches, normes inchangées. **Ajoutées en prospect** : Amplitude Troyes (Fabien Lonchampt, directeur des activités VO : JA du 26/08/2026 + LinkedIn), SAC Auto Cambrai (Thomas Laurent, « Responsable VO », pages officielles relues), Turini Automobiles Nîmes (Sébastien Pascal, « Responsable VO », page officielle relue) — vitrines lues (stocklisting, datamotive), relevé quotidien. **Complétées** : Sipa Automobiles (David Rairolle, directeur métier VN / VO), Emil Frey / Autosphère (Paul Martinez ; réserve : depuis octobre 2026 côté vente VO, son ancien poste d'acheteur national sans successeur connu). Partis : Olivier Vicaire (retourné chez VGRF), Anthony Touffet (Gemy). Restent probables : Aurousseau (Stellantis &You), Vasconcelos, Ben-Attia (Cobredia), Roulleau (Lempereur) et 14 nouveaux (Manissol, Perrin, Fumanal, Borget, Elissalde, Carturan, Hzam, Barreira, Martins Dos Santos, Plard, Grégoire-Falaise, Briqué, Savarieau, Beguery). **Non examinés** (budget épuisé) : Nedelec, Maurel, Macard, Bayi, Jeker, Courtois, Midi Auto, Saga, SAGG, Grands Garages du Sud et la seconde moitié du Top 100.
- **CARTE ET RELEVÉ DE NUIT : LECTURE PAR PAGES DE 1 000, VITRINES HEBDOMADAIRES RÉPARTIES (30/11, commit 36454e6).** PostgREST ne rend jamais plus de 1 000 lignes par requête, quel que soit `.limit()` (constat : 1 000 relevés rendus sur 6 484). Avant l'ajout des concessions Suzuki, la Carte (676 fiches, `limit(5000)`), le relevé de nuit (`limit(2000)`) et les contrôles de doublons des agentes auraient perdu en silence toute fiche au-delà de la 1 000e ; les derniers relevés affichés ne couvraient que deux nuits. Tous lisent désormais par pages (`pageAll`). Les vitrines « weekly » ont chacune leur nuit (empreinte de l'identifiant, modulo 7 ; filet à 8 jours) pour que des centaines de fiches ajoutées le même jour ne soient pas toutes relevées la même nuit. **Décidé le soir même** (Channing : « je suis tes recommandations, 1 et 2 ») : (1) relevé de nuit en **3 voies parallèles**, jamais deux sur le même site (commit b768322) — le passage durait ≈ 6 h (29-30/11 : 506 relevés, 00 h 02 → 05 h 53 UTC), attendu ≈ 2 h ; (2) vitrines géantes en hebdomadaire : SIPA (27 min par nuit), Bleker (14 min), Flexicar (12 min) ; MFH / Osna-Autos l'était déjà ; Bony (58 min) et Sofibrie (20 min) gardées en quotidien parce que ce sont des partenaires dont « Vitrines de nos clients » compare le stock jour par jour.
- **ANALYSE DES VENTES ET DE LA CARTE : CE QU'IL FAUT POUR ÉTOFFER LES VENTES (04/12, Channing : « analyse les concessions enregistrées sur la carte et dis-moi ce qu'il nous faut pour étoffer réellement nos ventes »).** Ventes 2026 : 333 (292 clôturées), 14 clients seulement ; Autogroep Oostendorp 205 (62 %), Wilar 47, Mustière 20, Louwman 14 ; Pays-Bas 83 % ; modèles : Yaris Cross 58, Ignis 51, Yaris 40, Swift 31, utilitaires (Sprinter, Transit, TGE) ≈ 25, Porsche 911 10 ; marge médiane ≈ 2 000 € par voiture. Prix (corrigés le 05/12 : ce premier calcul mêlait les années 2022 à 2025, alors qu'un modèle se compare année par année ; détail dans l'entrée du 05/12) : à année égale, la Yaris Cross s'affiche aux Pays-Bas 1 300 à 2 900 € au-dessus de notre prix de vente et l'Ignis 1 600 à 4 100 € ; en France, en Espagne, en Italie et en Allemagne, le prix affiché est proche du nôtre ou en dessous. Les « 22 700 € » de la Yaris en Hongrie et les « 18 800 € » de l'Ignis au Danemark venaient de voitures plus récentes que les nôtres. Carte : 2 305 fiches, 88 % « Données » ; 165 groupes « sosies » de nos acheteurs (au moins 15 Toyota / Suzuki phares 2022+ en vitrine) : acheteur VO nommé chez 39 (dont 19 en Hongrie), 15 déjà écrits, 0 réponse ; Pays-Bas 34 groupes (4 acheteurs nommés, 3 écrits), Allemagne 48 (1 et 8). 41 concessions vendent au moins 15 utilitaires récents (Van der Wal Vans, Dutch Vans, Van Mossel, Hedin NL, MFH Osna-Autos…), aucune contactée. Prospection : 109 e-mails depuis la Carte (presque tous la semaine du 01/12), 3 réponses ; agentes : 58 messages envoyés, 43 en attente de validation de Channing. À faire (proposé) : (1) acheteurs VO certifiés des 30 premiers sosies NL / DE / DK / SE ; (2) offres chiffrées par lots (Yaris Cross, Ignis, Swift, Yaris ; utilitaires) diffusées à ces acheteurs, relances J+3 / J+7 ; (3) écrire aux 19 acheteurs Toyota hongrois déjà nommés (l'argument du prix ne tient plus à année égale : 05/12) ; (4) débloquer les messages en attente des agentes ; (5) compléter les ventes (date de transaction absente sur 224, véhicule non relié sur 220, pays faux de clients danois) pour mesurer la conversion.
- **ACHETEURS DES GROUPES SOSIES — PAYS NORDIQUES, ALLEMAGNE, PAYS-BAS (04/12, Channing : « trouve ces groupes et leurs acheteurs, on attaque ! »).** 33 groupes examinés ; chaque personne retenue est revérifiée sur la page officielle relue le 04/12 (pages gardées dans le bloc-notes) et écrite dans la Carte par le chemin de l'appli, en fusion : personnes ajoutées, aucune valeur connue remplacée, contact principal posé seulement s'il était vide et que la personne a son adresse, une adresse sur une seule fiche (les fiches sœurs ont la personne sans adresse et une note), niveau « prospect » seulement depuis « Données » ; probables (une seule source) en note. Nordiques, 11 fiches : ATbiler, Bjurkell, Haag & Carlsson, Kronobergs, Inlags, Almevik, Torvalla Sätra, Haninge, Värmdö et Albyberg ; Laholms en note. Allemagne et utilitaires néerlandais, 22 fiches : Bleker, AUTOTEWES (5), Heinen (4), Keller, Wegener (3), Renck-Weindel (2), Breitschwert, Linck, Amsl, MFH ; Van der Wal Vans et DUTCH Vans en note. Pays-Bas, 29 fiches : Mengelers (Occasion Managers Kenny Konings et John Cremers, direction, adresses publiées — sur la fiche du groupe), Kooijman (Juun et Mick Kooijman), Emil Frey (adresse d'achat cartrading@emilfrey.nl ; Robert van der Hoek et Roderik Cremers revérifiés) et Ekris (11 directeurs de site, 9 avec adresse publiée), Zeeuw & Zeeuw (2 Occasion Managers, 2 directrices), Auto Luykx (4 directeurs avec adresse), Broekhuis, Bennie Wilmink, Versteeg Buurman (Barneveld), Bochane, EJ Suzuki ; en note : Van Mossel (Richard van Eck, Used Car Manager International, et Kees Berkhof — probables), Jacob Schaap (Joost Schaap, 2019), Gert Kooijman (2019), Korstiaan Versteeg (2022). Rien de public chez Van der Boon et Auto Smeeing ; Hedin NL inchangé (Jacco Poldervaart déjà sur ses 8 fiches). La Diffusion atteint désormais un décideur à son adresse sur 13 de ces fiches : ATbiler, Haag & Carlsson, Kronobergs, Almevik, AUTOTEWES Düsseldorf et Berlin, Heinen Holzwickede, Linck, Bleker, Mengelers Groep, Kooijman Tiel, Zeeuw & Zeeuw, Auto Luykx. Trouvé en route : (1) **Diffusion, adresse d'agence prise pour celle de la personne** — quand le contact principal porte un rôle d'acheteur et que l'adresse de la fiche est celle d'une agence (nijkerk@ekris.nl, forsaljning.satra@…, verkoopsuzukiheerlen@…), la Diffusion salue la personne à l'adresse de l'agence, devant le directeur de site qui a la sienne : 68 fiches éligibles sur 270 ont une adresse lue comme non nominative (dont les 11 Ekris, et des initiales comme tp@ prises à tort pour générales) ; correctif proposé dans recipients.ts (l'adresse de la fiche n'est celle de la personne que si elle est nominative, initiales comprises), en attente du GO ; en attendant, contact principal remis à vide sur les 4 fiches Torvalla. (2) **Mémoire de l'équipe** — « ADG Groep » avait reçu trois contacts d'autres groupes (Frank Dekker de Broekhuis, Mike Stevens de Mengelers, Wim Roseboom de Bochane) parce que « groep » passait pour un mot distinctif ; la relance proposait d'office d'écrire à Mike Stevens chez Mengelers. Les trois retirés d'ADG ; « groep », « autogroep », « autobedrijven », « gruppen », « bil », « biler », « bilar »… ajoutés aux mots non distinctifs, avec un test. Les autres « contacts de l'équipe » relus (Flexicar, Hecquet, Oostendorp) sont bien du même groupe. (3) **Zeeuw & Zeeuw** — l'adresse de la fiche, j.beekhuis@zeeuwandzeeuw.nl, est sur un domaine qui n'existe pas (le site est zeeuwenzeeuw.nl) ; non corrigée, à confirmer par Channing. (4) **Mengelers Suzuki** — le contact de la fiche, Ralf Beurskens, est « Verkoopadviseur » (vendeur) sur la page officielle du 04/12.
- **DIFFUSION, CONTACT MENGELERS, MESSAGES DES AGENTES, PRIX ANNÉE PAR ANNÉE (05/12, Channing : « go pour corriger la Diffusion, remplace Ralf par Kenny Konings » ; « prix ± 1 an non, quand on calcule un modèle on le fait année par année » ; refuser les 50 messages : « oui ok » ; Débouchés et thème « Lot » : « non pas de suite, garde cela en mémoire pour plus tard, fiabilisons ce que nous avons déjà »).** (1) Diffusion (commit b504575) : l'adresse de la fiche n'est celle du contact que si c'est la sienne (son nom, prenom.nom@, ses initiales : tp@, rvdh@, kg@) ; sinon c'est une adresse générale, sans prénom ni rôle. Avant / après sur les 2 305 fiches : 270 fiches à décideur → 249 ; les 9 Ekris passent au directeur du site, à son adresse ; 21 sortent (adresse d'agence, bilsalg@, info@, adresse de service, ou adresse d'un autre que le contact : RSA Bil Oslo → tore.fjellheim@, Kristiansand → jan.erik.stiansen@) ; en relance, 72 fiches ne saluent plus un prénom à une adresse qui n'est pas la sienne et 11 changent de destinataire proposé (9 Ekris, Oostendorp → Tim Winnen, Mengelers Suzuki → Mike Stevens). Les adresses des personnes gardent leur lecture (heneri@, mikjep@ sont des abréviations légitimes). (2) Mengelers Suzuki : contact → Kenny Konings, son adresse reste sur « Mengelers Groep » (il reçoit une Diffusion une seule fois) ; Ralf Beurskens, « Verkoopadviseur » (vendeur) sur la page officielle du 04/12, retiré des personnes, trace en note. (3) Messages des agentes : les 50 du tri du 04/12 sont refusés, 49 par le chemin du bouton « Refuser » ; le brouillon (Hecquet, contact@) est soumis puis refusé, car la base interdit le passage brouillon → refusé. Refus sans motif : chaque refus motivé (8 caractères ou plus) devient un appel IA et une leçon à valider (autoLessons), et ce sont des décisions de tri, pas de rédaction. Restent 7 en attente : Sajna, Autotorino ×2, Ghedini, Ayvens, Europcar, Rent A Car. Proposé, pas fait : expiration à 14 jours, un seul message par personne, pas de note LinkedIn sans personne nommée, adresses générales manquantes (rent@, reservations@, noms de ville, …sales@), jamais à un partenaire, à une fiche en échange en cours ni à un acheteur visé. (4) Prix année par année : même modèle, même année de 1re immatriculation, par pays ; nos ventes à véhicule relié seulement (113 sur 333 ont une année) ; médianes ; vitrines du 05/12, lues avec le compte de test. Yaris Cross, nous / Pays-Bas / France / Espagne : 2022 22 100 € (10 ventes) / 24 500 (+2 400) / 22 100 (0) / 21 500 (−600) ; 2023 23 000 (11) / 25 900 (+2 900) / 22 300 (−700) / 24 000 (+1 000) ; 2024 25 700 (11) / 27 900 (+2 200) / 24 000 (−1 700) / 24 000 (−1 700) ; 2025 28 000 (3) / 29 300 (+1 300) / 24 900 (−3 100) / 22 000 (−6 000) ; Allemagne 23 000 € en 2022, 21 700 € en 2023, 27 500 € en 2025 (5 à 8 voitures ; les « 25 000 € » venaient surtout de 2026). Ignis, nous / Pays-Bas / Allemagne / France : 2021 14 700 (4) / 16 300 (+1 600) / 15 000 (+300) / 10 800 (−3 900) ; 2022 16 700 (5) / 19 000 (+2 300) / 13 600 (−3 100) / 13 500 (−3 200) ; 2023 16 700 (5) / 20 800 (+4 100) / 17 000 (+300) / 14 400 (−2 300) ; 2024 17 900 (4) / 20 900 (+3 000) / 19 800 (+1 900) / 16 000 (−1 900) ; Danemark : 6 Ignis 2023 à 17 900 €, trop peu les autres années. Yaris 2022 (3 ventes, 19 400 €) : Pays-Bas 21 000 (+1 600), Espagne 19 900 (+500), France 18 000 (−1 400) ; la Hongrie n'en a aucune de 2022 (ses 79 Yaris sont surtout de 2025 et 2026). Swift : aucune vente avec année. Limites : prix affichés TTC, BPM comprise aux Pays-Bas et taxe d'immatriculation au Danemark ; notre prix tel qu'en base ; le km varie dans une même année. (5) Gardé pour plus tard (décision de Channing) : le tableau « Débouchés », par modèle ET par année, pays par pays (prix affiché médian, nombre de concessions, sorties de vitrine en 30 jours, écart à notre prix ; alerte à chaque offre) ; le thème « Lot » de la Diffusion (objet « quantité × modèle année · km · prix net · disponibilité » dans la langue du destinataire, mention ex. btw / netto / ex. moms ou marge, mil en Suède, corps en cinq blocs, relances à J+3 et J+7 dans le même fil). Règle : un modèle se calcule année par année, jamais « année ± 1 ». (6) En attente de Channing : « Ventes à compléter » (réexpliquée le 05/12) ; l'export des factures FAC284 à FAC611 (accord donné, fichier à recevoir). (7) Données à corriger, avec son accord (on n'écrase pas une valeur par un vide) : Groupe Chopard porte l'adresse du médiateur du CNPA ; DB Autohaus Maintal une adresse Deutsche Bahn ; RSA Bil Oslo et Kristiansand l'adresse d'un autre que leur contact ; Bennie Wilmink, contact « Dalibor » sur n.pol@ ; Flexicar en double (partenaire et prospect, même adresse, « Ione rasmos » pour Ione Ramos) ; m.stevens@ sur deux fiches Mengelers ; une Hyundai Kona immatriculée en « 0024 ».
- **TCHÉQUIE : VITRINE UH CAR APPRISE (02/12, Channing : « apprends à lire cette vitrine sur la carte https://uhcar.cz/prodej-aut/autobazar/ »).** Lecteur `facetwpcars` : WordPress + FacetWP, cartes « car__container » dans la page, pages « ?_paged=N » rendues par le serveur (jamais l'API FacetWP, qui demande le jeton « nonce » de la page) ; 121 voitures sur 11 pages le 02/12 ; prix en couronnes tchèques, « Cena s DPH » = TVA récupérable, « Připravujeme » / « V transportu » = à venir. Fiches UH CAR Hodonín et Staré Město (prospects) en relevé quotidien, une lecture partagée.
- **SUÈDE : LES VITRINES APPRISES PAR LA PAGE CONCESSIONNAIRE BYTBIL.COM (01/12, commit bbae342, Channing : « apprends les vitrines en Suède, j'ai l'impression qu'on ne les apprend pas ? »).** Constat : sur 41 fiches suédoises, 32 en relevé arrêté depuis le 30/11 — jamais tentées, donc jamais dans la boîte à apprendre — et 8 des 9 hebdomadaires pas encore arrivées à leur jour. Cause : la plupart des sites chargent leur stock chez « <nom>.accesspaket.bytbilcms.com », dont le robots.txt interdit tout ; les autres passent par Swapi, Wayke, Frontspace, Nextlease ou un module maison. Lecteur `bytbilhandlare` : la page concessionnaire « www.bytbil.com/handlare/<nom>-<n°> » — le même stock, publié par la concession ; robots.txt de bytbil.com : /handlare autorisé, /api/ et /car/ interdits (jamais appelés). 24 cartes par page, prix TTC (jamais le HT « exkl. moms »), mil × 10, agence, ancienneté de l'annonce ; offres de leasing écartées et comptées ; boîte et énergie seulement quand le titre les dit. 24 fiches passées sur leur page Bytbil.com (l'adresse de leur site reste dans la note avec la raison), dont les prospects Aros Auto, Bilkompaniet Luleå et Piteå en relevé quotidien. Premiers relevés : 19 pages, 1 229 voitures (74 offres de leasing écartées), plus les 8 hebdomadaires « Accesspaket » relevées sans attendre leur jour (550 voitures). Les 4 concessions d'une seule page (JB Motor, Nymans, Almevik, TH Bilgruppen) n'étaient pas reconnues — la détection demandait les liens de pages, absents sous 25 voitures ; corrigé (titre « Handlarsida - Bytbil.com »), relues. Le 02/12 (« oui fais les 5 fiches restantes ») : `sitevehicles` (Karlskrona Bilcenter, Next.js, stock entier dans le flux de la page, types de la page seulement : 57 voitures et motos sur 250 véhicules), `kbcards` (Frontspace : Kronobergs Bilaffär 254 voitures sur 22 pages « ?page=N », Laholms Bilaffär 53), `niteacars` (Torvalla Bil : API publique de l'extension « nitea-cars-in-stock », une fiche par agence par le filtre du site « ?anlaggningar= » : Haninge 63, Sätra 92). Le 04/12 : fiches Torvalla Albyberg (53) et Värmdö (86) ajoutées ; Karlskrona : seconde vitrine /lastbilar, utilitaires légers seulement (3,5 t au plus) — ses « utilitaires » sont en fait 152 poids lourds et une trentaine de remorques et carrosseries, écartés. Non lisibles : Autoval Sundsvall (prospect : stock chez bytbilcms.com, page Bytbil.com vide « inga fordon i sitt lager »), Stenbergs Bil (site 403, page Bytbil.com vide). Blocket écarté : son robots.txt vise nommément les robots d'IA.
- **CARTE : OUVERTURE ALLÉGÉE, UNE FICHE RELUE À LA FOIS — ET CORRECTION DU CONSTAT DU 30/11 (01/12, commit da13c16, Channing : « fais le correctif que tu proposes »).** Fait : la Carte s'ouvre sans la colonne des notes (3,04 Mo au lieu de 3,9, mesuré dans Chromium sur la base réelle) ; les notes d'une fiche sont lues à son ouverture (0,4 Ko) et TOUJOURS relues avant « Modifier » (illisibles → pas de formulaire : jamais de notes réenregistrées vides) ; la recherche porte toujours sur les notes (lues toutes, une fois, à la première recherche, 1,1 Mo) ; un changement reçu fait relire la seule fiche concernée (jamais la ligne portée par l'événement, qui peut omettre un texte long inchangé), ses relevés et ses marques ; relecture complète seulement à l'ouverture et après une coupure du temps réel (au plus une par minute) ; le suivi d'un relevé en cours ne relit plus 0,7 Mo de relevés toutes les 10 s mais la liste des relevés en cours (quelques lignes), puis la seule fiche dont le relevé finit ; Vitrine fermée, épingle déplacée, fiche enregistrée : cette fiche seule. E-mails d'une fiche : le minuteur lisait la liste du premier rendu (vide) et ne relisait jamais un envoi en file — corrigé. **Correction du constat** : le 30/11, j'avais estimé « un relevé = un rechargement complet de chaque Carte ouverte, ≈ 2,3 Go par nuit et par onglet ». Mesure du 01/12 : le temps réel ne livre AUCUN changement de network_contacts — trois essais contrôlés (navigateur et Node, abonnement accepté « Subscribed to PostgreSQL », mises à jour du worker vérifiées par updated_at, 0 événement reçu ; une table hors publication est, elle, refusée). La Carte ne se rechargeait donc pas à chaque relevé — et ne se mettait pas non plus à jour en direct. Le coût réel était l'ouverture (3,9 Mo) et le suivi d'un relevé en cours (0,7 Mo toutes les 10 s, Carte ouverte pendant la nuit). Voir l'entrée suivante.
- **CARTE : LE TEMPS RÉEL DE network_contacts NE LIVRE RIEN (constat du 01/12, à vérifier dans Supabase).** Abonnement accepté, publication contenant la table (le serveur refuse une table hors publication, il accepte network_contacts), lecture autorisée à tout compte connecté ; pourtant aucun événement à la mise à jour d'une fiche par le worker (Risbergs ×2, Aros Auto), ni pendant 50 min d'écoute. À regarder dans le tableau de bord Supabase : Database → Publications → supabase_realtime (network_contacts et network_contact_models cochés ? « update » coché ?), Realtime → journaux (erreurs, retard de la réplication). Rien à changer dans l'appli : depuis da13c16, dès que les événements arriveront, la Carte relira la seule fiche changée.
- **CARTE : « RELANCE GROUPÉE » COMPTE 1 965 ADRESSES SANS FILTRE (30/11).** Le bouton écrit à toutes les fiches affichées qui ont un e-mail ; depuis l'ajout des concessions Suzuki d'Europe, ce sont surtout des concessions qui ne connaissent pas MC Export. Rien n'est envoyé sans action, mais filtrer avant toute relance (niveau Prospect ou Partenaire, pays, marque) ; piste : demander une confirmation au-delà de 200 destinataires.
- **HEDIN SLOVAQUIE : VENDEURS RETIRÉS DES 9 FICHES, VITRINES GARDÉES (30/11, Channing : « retire les vendeurs des fiches Hedin, on garde les vitrines »).** 26 personnes retirées ; restent les acheteurs : Libor Sůkal (toutes les fiches), Jozef Bakoš (Nitra). Acheteurs revérifiés sur les 30 pages officielles du groupe : aucun autre acheteur VO publié en Slovaquie ni en Hongrie (autentik.hu n'a pas de page équipe). Piste hors Hedin : Michal Múčka, « Fleet & Remarketing Manager » de Kia Sales Slovakia (importateur, page officielle).
- **PEUGEOT / CITROËN / OPEL : 16 PROSPECTS À ACHETEUR VO CERTIFIÉ DANS 6 PAYS, 11 VITRINES RELEVÉES CHAQUE NUIT (30/11, Channing : « prospect des concessions peugeot citroen opel avec acheteur VO certifié, France, allemagne, Italie, autriche, slovaquie, belgique, espagne »).** Cinq enquêtes en parallèle (France ; Allemagne + Autriche ; Italie ; Espagne ; Belgique + Slovaquie), règles communes dans le dossier de travail : seuls les groupes ou concessions dont l'acheteur VO est certifié (page officielle à jour, ou deux sources indépendantes et actuelles ; jamais un simple vendeur ; LinkedIn seulement par les moteurs) entrent dans la Carte, en « prospect » ; le contact principal est écrit pour que la Carte le classe en acheteur ou responsable VO. **Ajoutées (16)** : GEMY Automobiles (FR, 28 sites, Guilhem Itié, directeur VO BtoB), Autoclub Group Bari (IT, Giacomo Carbonara et Gianfranco Lepore), FINAL-CD Bratislava (SK, Lukáš Kandrik), Autos de Confianza Córdoba (ES, Juan Ceular et Juan José Rodríguez), 8 concessions AVAG (DE : Zschernitz, Hübner, Autohaus Dresden, Auto Center Chemnitz, Wickenhäuser, Nau ; AT : Eisner, AV NÖ — responsable ou acheteur VO de chacune sur sa page « Team »), Dello Gruppe, Autohaus Peter, Auto Bebion (DE), Autopark (AT). **Complétées** : Hedin Slovaquie Nové Zámky et Bratislava — contact principal = Libor Sůkal (acheteur VO certifié), personne retiré. **Lecteurs** (commits 495bad9, 5385d51) : bee2link (GEMY : API GraphQL publique du site, sans jeton, 3 563 voitures), ponukacms (FINAL-CD, 38), avaggw (bourse VO AVAG, 60 par page, filtre de site gardé, 2 616 voitures sur 8 fiches) ; Autoclub déjà lu par webspark (190). Premier relevé en production le 30/11 : 6 407 voitures sur 11 fiches, 5 champs à 100 % sauf FINAL-CD (boîte manuelle non écrite par le site). **Sans relevé** (raison dans la fiche) : Dello (jeton CSRF), Autopark (clé d'API), Auto Bebion (adresse signée « cHash »), Autohaus Peter (pas de stock sur son site), Autos de Confianza (chemin interdit par robots.txt). **Belgique** : aucun acheteur certifié (aucun groupe ne publie son équipe ; probables Traxxion, Garage Scheerens, Stellantis &You Belgique). **Probables sans fiche** : Car Avenue, Stellantis &You France, Amplitude, Lempereur, Emil Frey / Autosphère (FR) ; Stellantis &You Italia, Locauto Due (IT) ; Palausa / Eslauto, Caetano, Fevimar, Borjamotor, Velasco, Valgisa (ES) ; Kropf, Exner, Rosier, Ulmen, Hoppmann, ÖFAG (DE / AT). **Bloqués** (Akamai 403) : sites Stellantis &You, spoticar, localisateurs des marques. **À décider par Channing** : Autohaus Peter (acheteur affiché seulement aux sites Mercedes du groupe) ; Auto Bebion (lecture fiche par fiche par le plan de site, 716 fiches, ou l'adresse signée) ; les vendeurs encore listés dans les personnes des fiches Hedin Slovaquie (19/11), à retirer comme pour les BMW. 124 recherches web.
- **SUZUKI PAYS-BAS ET BELGIQUE : 130 FICHES AJOUTÉES AVEC LEURS VITRINES, 7 PROSPECTS À ACHETEUR CERTIFIÉ, AUCUN DOUBLON (27/11, Channing : « de la même manière ajoute les concessions suzuki avec leurs vitrines, et ajoute également en prospects les concessions pour lesquels on a les contacts acheteurs ; attention on a déjà quelques concessions suzuki, on ne fait pas de doublons ; Belgique et Pays-Bas uniquement »).** Recensement par les localisateurs officiels (API publiques de suzuki.nl et suzuki.be) : 95 points actifs NL, 69 BE. **Doublons** : 28 points NL déjà couverts par six fiches de groupe (Louwman, Mengelers, Oostendorp, Zeeuw & Zeeuw, ADG, Bennie Wilmink) ; contrôle téléphone + site + nom + clé de vitrine sur toute la Carte avant chaque ajout : 0. **Pays-Bas** : 63 fiches (62 relevées chaque nuit, 56 vitrines, 3 437 voitures au premier relevé) ; nouveau lecteur `suzukinl` (page « occasions » de chaque concession sur suzuki.nl, API publique sans clé, commit 3e84bea) pour les 47 points dont le site n'est pas lisible ; vitrines de groupe partagées (Jacob Schaap, Versteeg Buurman, Van der Boon, Reno) ; sites propres pour Luykx, Bogers, Traa, CiTO, EJ Suzuki. Fiches existantes corrigées : ADG Groep (vitrine /occasions, 510 voitures), Bennie Wilmink (relevé hebdomadaire réactivé), Mengelers Automotive (relevé arrêté : page d'accueil illisible, stock dans Mengelers Groep). **Belgique** : 67 fiches (17 relevées chaque nuit, 15 vitrines, 951 voitures) ; dix lecteurs (commit 97c56c0) — allwheels (Houman), jetcards (GSL, 451 voitures), tcresults (Vercruyssen), vehicleresult (Marvelle), datacar (M. Gent), pagepreview (Carrect), sdatacars (DAB), fwpcatalog (Fast Car), carspecs (Delfosse) et webspark élargi (Buttiens) ; les 50 autres en « off », raison écrite dans la fiche (`docs/vitrines-etat.md`). **Prospects (acheteur certifié par une page officielle à jour)** : Van Rennes Zevenaar et Oto Hendriks Doetinchem (Ronald Brugman, « hoofd inkoop »), Auto Toonder (Arjan et Jan den Toonder, « Inkoop/Verkoop »), Schuurhuis Ommen (Hilmar Schuurhuis), Van Boven Emmen (Raymon van Boven), Houman Hombeek et Rijmenam (Filip Huybrechts, Kristof Aerts : contacts « overname » désignés par le site). **Probables** (une source LinkedIn, dans les personnes, marqués) : Carlos Cuvelier et Jeffrey Hoffman (Luykx Car Trading, négoce B2B), Sébastien Lardinois (« Responsable achats VO GSL groupe ») et Michel Redouté (GSL Motors) — deux recherches de plus le 27/11 sans seconde source. **Personnes** : aucun simple vendeur ; les noms des personnes écartées ont été retirés des notes de 28 fiches NL (seuls restent les propriétaires cités comme preuve d'un groupe). **Décisions pour Channing** : AutoScout24 (9 points BE dont Bolland, Mullens, Wouters, Van Leendert ×2) ; lecteur autodata et son jeton CSRF (Toonder, De Rijk, Di Nitto ; déjà utilisé pour Krimpenerwaard) ; Dieter Vermeersch (Moyaert, « Remarketing - Cleaning - Keuringen » : préparation plutôt qu'achat, non ajouté). **Restent** : Croonen (DealerNexa, la suite de la liste par un appel Datastar : lecteur à écrire), Van den Broecke (stocklist GoCar en 403 pour le lecteur : refus respecté).
- **Relance groupée : Dana réécrit ou traduit, signé par l'expéditeur ; destinataire = le décisionnaire ; personnes avec note (27/11)** — Channing : « demander à Dana de réécrire le mail avec des notes, comme pour les campagnes, mais signé de la personne qui écrit, avec la signature image ; et pouvoir voir la traduction » ; « les adresses sélectionnées ne sont pas celles des acheteurs : sélectionner les mails des décisionnaires ; pouvoir ajouter chaque décisionnaire comme personne de contact, et laisser une note pour que les autres IA s'y retrouvent ». (1) `src/lib/agents/groupMail.ts` (prompt pur : le mail est signé par la personne, Dana n'apparaît pas, champs {prenom}… conservés, {signature} en dernière ligne, traduction française rendue ; `checkGroupMail` : {signature} remis, champs disparus, prix, chiffres inventés, lien étranger, prénom de l'agente), `worker/agents/groupMail.ts` + branche `tasks.ts` (tâche premier_mail avec params.relance_groupee, résultat dans agent_tasks.result, journal), `agents.ts` (`queueGroupMailRewrite`, `getGroupMailTask`), fenêtre : bloc « Demander à Dana » (note, « Réécrire selon ma note », « Voir la traduction en français »), traduction affichée sous le texte, alertes. L'image de signature est ajoutée à l'envoi comme avant (worker). (2) `src/lib/network/recipients.ts` : parmi l'adresse de la fiche et ses personnes, l'acheteur VO d'abord, puis le responsable, puis l'interlocuteur principal nommé, l'adresse générale en repli, jamais un vendeur d'office ; sélecteur par fiche dans la fenêtre ; {prenom} = la personne choisie. `contactRoleOf` reconnaît « achats » (les fiches de Dana écrivent « achats et ventes » : la personne tombait en rôle inconnu). (3) Personnes d'une fiche : champ note (+ added_by/added_at) dans le formulaire, affiché sur la fiche ; bouton « → En faire l'interlocuteur principal » (l'ancien passe dans les autres interlocuteurs) ; `worker/agents/team.ts` : les personnes ajoutées par l'équipe sur une fiche créée par une agente entrent dans la mémoire d'équipe, avec leur note. Test `test/agents-relance-groupee.test.ts` (npm run test:relance).
- **MINI COOPER sur La Centrale : les annonces entrent dans le MI (27/11)** — Channing : « on fait des recherches sur les Mini, le modèle n'existe pas sur La Centrale mais il y a quand même plein d'annonces, il faut qu'on puisse les avoir dans le MI ». Preuve (worker_logs du matin) : la page marque MINI de La Centrale servait 35 à 69 annonces par étude, toutes écartées « modèle structuré ≠ COOPER » — le site nomme la gamme « MINI 3 3P » / « MINI III 3P phase 2 » / « MINI 5P » et met COOPER (S, E, SE) dans la version. Classe corrigée dans `business-logic.ts` : `structuredModelIsRangePlaceholder` (un modèle structuré fait seulement de la marque, de chiffres, d'une génération ou d'un nombre de portes ne porte aucune identité) + `modelNamedInText` (le modèle d'étude en mots entiers dans titre + finition) → `structuredModelMatchesListing`, appliqué aux quatre juges : études du worker (`dailySearches.ts`), snapshot MI du worker (`scraper.ts`), snapshot MI du front (`marketData.ts`), lots des offres (`marketCheck.ts`). Un COUNTRYMAN Cooper S ou une ONE n'entrent toujours pas dans COOPER (test de parité ajouté). Effet dès la prochaine vague du matin ou un « Lancer maintenant » sur l'étude.
- **Plafond « finitions.observations » et Carte plus légère (27/11)** — Channing : « on a atteint une limite ce matin » (bandeau rouge, 4× sur TOYOTA) ; « mes collègues me disent que la carte rame un peu ». (1) Cause mesurée : la liste des finitions était demandée dès la marque saisie, sans modèle ; pour TOYOTA la RPC agrégée parcourt toute la marque (10 s mesurées, au-delà du délai de la base), échoue, et le repli lit 10 000 observations → plafond, pour une liste qui mélangeait tous les modèles. Désormais sans modèle : aucune lecture (`workflow.ts` `listKnownTrims`), et la recherche attend 400 ms après la dernière frappe (`Workflow.tsx`). Avec un modèle : 1 à 2 s. (2) Carte : la lecture complète (530 fiches, 1,2 Mo dont 475 Ko de notes) était relancée à CHAQUE changement d'une fiche (le worker en touche une par relevé fini) et à chaque événement de relevé, plus toutes les 10 s pendant un relevé — regroupée en une relecture 1,5 s après le dernier événement, et le suivi d'un relevé ne relit que les relevés ; les 530 lignes de la liste sont mémoïsées (`ContactRow`) : un geste sur la carte ou un survol ne les redessine plus ; les marques d'une fiche sont calculées une fois par objet (cache). Reste possible si besoin : ne charger `notes`/`comment`/`people` (600 Ko) que pour la fiche ouverte.
- **Relance groupée (Carte) : 8 langues, 3 thèmes, PDF joints — et page « Mon compte » (26/11)** — Channing, sur la Carte avec le Danemark coché : « on doit pouvoir écrire en danois » ; « plusieurs thèmes de mails pré-écrits : là on cherche du sourcing, pour ces concessions au Danemark c'est l'inverse, on leur propose nos véhicules » ; « ajouter un PDF aux mails » ; « les gens ne voient pas les autres ? TRÈS IMPORTANT » ; « la signature est bien mon image avec le logo ? » ; « en cliquant sur le nom en haut à droite, chaque compte accède à ses paramètres… signature visuelle avec prévisualisation… s'envoyer un mail à soi-même ». Faits vérifiés dans le code : un e-mail PAR destinataire (une seule adresse dans l'en-tête To, ni Cc ni Cci — `worker/mailer.ts` `sendOne`), expéditeur = compte connecté, vérifié par le worker (`sent_by` → adresse du compte, sinon refus) ; signature = signature Gmail du compte (HTML, lue par l'API) + image déposée dans Ada (`signatures/<adresse>.png`, celle de Channing est en place depuis le 08/11, 218 Ko), ajoutée à TOUS les e-mails de la file `dossier_emails` (Carte, Ventes/cessions, Demandes du site). Livré : `src/lib/mail/groupTemplates.ts` (fr/en/de/nl/da/sv/it/es × thèmes Achat par catégorie / Vente (lien bonnes affaires, nos énergies, leurs critères — même fond que la doctrine de Dana) / Relance ; langue proposée d'après le pays des destinataires), `GroupMailModal.tsx` (sélecteur de langue, boutons de thème, PDF joints déposés dans `relances/<batch>/` puis joints à chaque e-mail, rappel « personne ne voit les autres · expéditeur · signature »), `dossierEmails.ts` (`uploadRelanceAttachment`, `queueSelfTestEmail`, `getDossierEmailStatus`), `worker/mailer.ts` (préfixe `relances/` accepté), page `/compte` (`MonCompte.tsx`, `myAccount.ts` : prénom/nom/prénom d'affichage/téléphone/adresse, organisation et membres en lecture seule, signature prévisualisée à la taille du mail (420 px) avec dimensions, « M'envoyer un e-mail de test » par la même file), nom du bandeau cliquable (`Layout.tsx`), route (`App.tsx`). SQL à coller : `20261126100000_mon_compte_relances_pj.sql` (profiles.address ; storage `signatures/` pour tout compte connecté et `relances/` pour l'onglet Carte ; `dossier_emails` accepte le kind 'test' vers soi-même).
- **INTRA · L'ORDRE DES PHOTOS D'UNE BONNE AFFAIRE SE CHANGE PAR GLISSER-DÉPOSER (26/11, Channing : « dans les véhicules sur l'intra dans Offres, changer l'ordre des photos, glisser-déposer »).** Même geste que les photos d'une négociation (20/11) : la vignette prise s'insère à la place de celle sur laquelle on la lâche, les autres se décalent ; la première est celle de la carte sur l'Accueil et sur mc-export.com. `reorderShowcasePhotos` (`src/services/intra.ts`) n'enregistre que l'ordre, mêmes adresses, et refuse si la liste a changé entre-temps ; l'écran se met à jour tout de suite (`src/pages/Offres.tsx`). Vérifié en navigateur sur la BMW iX3 : inversée, enregistrée, remise.
- **FYC · LE LIEN DU PORTAIL MACADAM EST LU (26/11, Channing : « apprends cette offre dans le FYC », lien portal.macadam.eu/reports/remarketingV1 d'une BMW iX3 de la liste marchand).** La même fiche que le PDF du 24/11, en HTML public (signé dans l'URL) : `isMacadamPortalReport` / `parseMacadamPortalReport` (`src/lib/macadamReport.ts`) lisent « Information véhicule » (label for="Vehicle_…"), options, dommages (pièce, nature, action, zone + leurs photos légendées), pneus, contrôles, photos commerciales (légende = alt), photos en pleine taille (`?originalpicture=true`) ; un modèle tronqué (« X ») prend celui de la version (« iX3 »), aussi pour le PDF. Branché dans le worker (`fetchReport` accepte la page, lecture + téléchargement des photos dans le storage) et dans le navigateur. Les liens « Rapport MACADAM » des listes marchand (colonne lue en report_url) sont donc exploitables directement dans le FYC.
- **VENTES · LE DESTINATAIRE DES CESSIONS EST BIEN PRÉREMPLI (26/11, Channing : « dans le contact Oostendorp il y a bien le mail de Tim, mais quand j'ai voulu envoyer les cessions il n'était pas écrit »).** Deux effets se marchaient dessus à l'ouverture d'un dossier : le préremplissage posait l'adresse de l'acheteur, puis la remise à zéro « par dossier » (30/09) l'effaçait, et le préremplissage ne se rejouait pas (ses dépendances n'avaient pas changé). Selon l'ordre des rendus, le champ restait vide. La remise à zéro repose désormais tout de suite l'adresse de l'acheteur du dossier (`src/pages/Administrative.tsx`) ; ce que l'opérateur tape ensuite fait foi. Vérifié en navigateur sur CR568 (info@wilar.nl) puis C537 (tim.winnen@oostendorpgroep.nl).
- **MCP · CHERCHER UNE VOITURE DANS LES VITRINES (26/11, Channing : « mets à disposition dans le MCP l'accès aux véhicules présents sur la carte, afin que ChatGPT puisse trouver des voitures en direct dans les vitrines en Hongrie, Slovaquie, etc. »).** Serveur MCP 0.8.0, 27 outils : `search_dealer_stock` (`ada-mcp/src/index.ts`) cherche dans tout le stock relevé aujourd'hui (389 vitrines : SK 131, HU 131, NL 61, FR 24, DK 14, IT 11, DE 9, ES 9, AT 9…) par pays, marque, modèle, texte du titre, famille d'énergie (copie de `src/lib/vehicleFamilies.ts` dans `ada-mcp/src/`, resynchronisée par `prebuild` / `pretypecheck` : « Hibr.B/E külső töltő » = rechargeable, « Kombinált: benzin és elektromotor » = hybride, une « 330e » rangée « Hibrid » = rechargeable), boîte, année, km, prix en euros (les prix sont stockés dans la devise du site — forints sur .hu — et convertis aux taux BCE d'app_config « fx_rates »), arrivées récentes ; tri prix / km / année / nouveauté ; chaque voiture avec sa concession (nom, ville, pays, téléphone, e-mail, site) et le lien de l'annonce ; résumé par pays, concession, énergie. `dealer_stock` inchangé pour la fiche d'une concession. Déployé par Railway (service ada-mcp) au push ; ChatGPT voit le nouvel outil à la prochaine ouverture du connecteur.
- **VENTES · LE TABLEUR NE CLÔTURE PLUS LES DOSSIERS (26/11, Antoine via les signalements : « une fois qu'on indique une date de livraison dans le tableau sheets, les dossiers sont automatiquement clôturés ; il faudrait que ce soit nous, manuellement »).** La synchro Google Sheets (`worker/salesSheetSync.ts`) passait un dossier en « clôturée » dès que PAIEMENT et LIVRÉ étaient cochés, et le refermait après un « Rouvrir » dans ADA. Désormais elle ne touche plus au statut ni à la date de clôture : la clôture se fait dans ADA (« Clôturer »), à la main. Les dossiers déjà clôturés restent tels quels (11 depuis le 20/11, tous d'Antoine) : à rouvrir dans Ventes si besoin.
- **MESSAGERIE · UN BROUILLON DEMANDÉ APRÈS UNE RÉPONSE PARTIE EST UNE RELANCE (26/11, Channing, fil DS-CAR : « on avait déjà répondu mais j'ai voulu relancer ce matin, demander un brouillon a supprimé le dernier message »).** Rien n'était supprimé : la tâche de 09:17 était ignorée (« une réponse est déjà partie ou va partir »), parce qu'une réponse de Dana au dernier mail reçu était déjà partie — le fil est intact. Désormais (`worker/agents/reply.ts`) : demandé à la main après une réponse partie, le brouillon est une RELANCE (kind « relance », courte, 30–70 mots, qui ne redit pas ce qui a été dit, selon la note ; bloc `<relance>` dans `replyPrompt`, `src/lib/agents/reply.ts`) ; on ne s'arrête plus que si une réponse validée est en partance. Automatique (réception d'un mail), rien ne change.
- **BMW DANEMARK, SUITE : TOUTES LES VITRINES LISIBLES RELEVÉES (17 SUR 23 FICHES), ACHETEURS CROISÉS AVEC LINKEDIN, PLUS AUCUN SIMPLE VENDEUR DANS LES FICHES (26/11, Channing : « je veux que tu ajoutes des concessions BMW danoises, avec leurs vitrines, et on ajoute les coordonnées des personnes qui gèrent les achats (croisement avec LinkedIn aussi), on ajoute que les coordonnées de ces personnes, pas d'ajout d'un simple vendeur, mais on y met bien toutes les vitrines BMW »).** **Vitrines** : six lecteurs de plus (commits 3967267, 6224800) — attityde (Ejvind Nielsen, 67 : la page n'en montre que 20, la recherche du site les rend toutes), fluidcards (Arne Poulsen, 31), datavehicle (Jens Winther, 1), jetbrugte (Bilhuset Haldrup, 32 : 16 dans la page, la liste complète par l'API REST publique, prix / km / année sur les fiches), bilinfolist (Concept Biler, 41), caritem (Hyrup & Nielsen, 37, sur son vrai site hyrup-nielsen.dk ; 16 voitures en leasing seulement, sans prix de vente) ; tous relevés en production le 26/11 (« Relever maintenant » pour cinq d'entre eux : un déploiement précédent les avait tentés une minute avant l'arrivée du code). Corrigé (9f55e54) : Meiniche avait toutes ses voitures « vendues » depuis le 25/11 — dans le module Bilinfo, « SoldAge » -1 veut dire « en vente » ; relue : 18 en vente. Restent sans relevé : Autoleth (la suite de sa liste exige un jeton de sécurité du site, non utilisé), Outzen (page de stock en 403), Bilernes Hus Silkeborg (pages de toute la chaîne Nielsen Car Group), et les trois sites Jan Nygaard dont les occasions sont dans la vitrine du groupe. KOED (4 ateliers) ne vend pas de voitures ; Bayern AutoGroup Sønderborg n'a aucune voiture. **Acheteurs** (pages officielles + LinkedIn par le moteur de recherche, 56 recherches) : les 9 certifiés du 25/11 sont toujours en poste ; Mikkel Jepsen a une deuxième source (annonce NCG : « Head of Used Cars », achats VO « håndteres centralt » chez NCG Used Cars). Probables ajoutés aux personnes, marqués « probable », sans coordonnées inventées : l'équipe d'achat de NCG Used Cars (Henriette Theill Kemner, Henrik Sønderby Sørensen, Christian Pedersen) sur les 6 fiches Bayern AutoGroup, Jacob Nielsen (Esbjerg), Peder Gjørret (Sand-Jensen, sources de 2021-2022), Marko Sapina et Niels Sanders (Bilernes Hus / Nielsen Car Group) ; parti : Henrik Isaksen (NCG Used Cars, 30/10) ; Michael Dahlgren annoncé au 15 décembre (en notes). Rien chez Jan Nygaard (société sœur Jan Nygaard Intertrade : négoce import-export, interlocuteur export) ni chez les autres partenaires (seulement propriétaires, chefs des ventes ou vendeurs). **Personnes** : la consigne « pas de simple vendeur » est appliquée aux 78 fiches BMW du 25/11 (Danemark et Pays-Bas) et aux 2 fiches de groupe (Emil Frey Nederland, Hedin) : 84 personnes retirées (vendeurs, chefs des ventes, directeurs sans rôle d'achat, responsables MINI, grands comptes) ; ne restent que celles qui gèrent les achats. La fiche Procar perd l'e-mail d'un vendeur (le site ne publie que des adresses personnelles de vendeurs). L'état précédent est dans les fichiers d'insertion du 25/11.
- **BMW PAYS-BAS ET DANEMARK : 78 FICHES (55 NL, 23 DK), 48 VITRINES RELEVÉES CHAQUE NUIT, 37 FICHES AVEC UN CONTACT VO CERTIFIÉ (25/11, Channing : « Passe maintenant sur la recherche des concessions BMW aux Pays-Bas et au Danemark, on ajoute les vitrines / Puis on ajoute tous les acheteurs VO confirmés selon nos normes sur la carte »).** Recensement par le localisateur officiel BMW (API publique que bmw.nl / bmw.dk appellent, sans clé), recoupé avec les sites des groupes. **Pays-Bas** : 53 points BMW (MINI toujours à une adresse BMW) + 2 centres d'occasions de groupe = 55 fiches, en 5 groupes et 1 indépendant (champ « propriétaire » du localisateur) : Pala Group 13 + Story Next (Story, Oostland, De Maassche, NobraCars, Van Hooff, Van Laarhoven : un seul groupe), Dusseldorp 11, Van Poelgeest 10 + son centre VO, Ekris (Emil Frey Nederland) 11, Hedin 7, Kallenhard (atelier agréé qui vend des occasions). Contacts VO certifiés (page officielle à jour, ou deux sources indépendantes concordantes) : 9 « Occasion Managers » de Pala sur les pages équipe (ligne directe et e-mail ; l'offre d'emploi Pala du poste dit « strategisch inkopen van occasions »), Robbert Bijl (Manager Premium Selection, Van Poelgeest Amsterdam), Jacco Poldervaart (Director Used Cars de Hedin NL, pour ses 7 sites : JP.cars 12/01/2026 + LinkedIn), Robert van der Hoek (International Purchasing Manager d'Emil Frey Car Trading, pour les 11 Ekris) — 28 fiches en Prospect. Probables (une source) laissés en notes : Niek Tosseram (Dusseldorp Apeldoorn), Sjaco van Kalkeren (Group Occasionmanager Pala), Nic-Jan Aerts (Van Laarhoven : son poste est en recrutement), Michael Kauwen (Van Poelgeest Gouda). Dusseldorp et Van Poelgeest ne publient pas d'acheteur. Les fiches de groupe existantes « Emil Frey Nederland » et « Hedin Automotive » reçoivent leur acheteur de groupe dans « personnes » (contact de la fiche inchangé). **Danemark** : 31 points BMW → 23 fiches (Wenzel, îles Féroé, hors UE : écarté) : Bayern AutoGroup 6 (groupe Nic. Christiansen), Jan Nygaard 4 sites (une vitrine pour le groupe, à Birkerød), 13 partenaires atelier BMW qui vendent des occasions. Contacts VO certifiés sur les pages « Medarbejdere » officielles (ligne directe et e-mail publiés en clair) : Henrik V. Eriksen (Aalborg), Ulrik Justesen et Simon Barslund (Aarhus), Mikkel Nielsen (Kolding), Steffen Damm (Odense), Jesper Meiniche (Holstebro, et directeur de Meiniche A/S), Mikkel Jepsen (Group Director Used Cars de NCG, contact d'Esbjerg et dans « personnes » des 6 fiches BAG), Torben Pedersen (Indkøber, Caripo), Albert Sjølund (apprenti acheteur, Sand-Jensen) — 9 fiches en Prospect. Jan Nygaard ne publie personne (pistes LinkedIn en notes). **Vitrines** : lecteurs nouveaux ou corrigés (commits e1c7a18, c788449, e461440) — productfilter (Bayern AutoGroup), carsgrid (Caripo), nextcars (Jan Nygaard), carclicked (Sand-Jensen), bilinfo (Meiniche, Procar : format Bilinfo, module « Brugtbilsmodulet » ou tableau dans la page), sucars (Kallenhard, prix export dans le titre), et `dvapi` qui transmet maintenant le filtre de lieu de la page (« locatie[…] », « sources[…] », « plaats[…] ») : avant, la vitrine d'un site Pala lisait tout le groupe (2 200 voitures au lieu de 93). Énergie : « Benzin / El » (danois) est un hybride, plus une électrique (781524b). Relevées chaque nuit : 37 aux Pays-Bas (Dusseldorp et Van Poelgeest par `dtcvm`, Pala par `dvapi`, Story Next par `datamotive`, Kallenhard) et 11 au Danemark. **Non relevées, par choix** : les 11 Ekris et les 7 Hedin, dont les occasions sont déjà dans les vitrines nationales d'Emil Frey Nederland (1 110) et de Hedin (769 BMW, 115 MINI) — les relever compterait deux fois les mêmes voitures ; l'adresse de chaque site est sur sa fiche (« off »). Pas de deuxième vitrine « neuves + démos » : mesuré le 25/11, 16 des 73 voitures de NobraCars Uden et 28 des 73 de Dusseldorp Hoorn sont aussi dans la liste des occasions, sans VIN, et la vitrine 2 les enregistrerait une deuxième fois. Danemark sans lecteur encore (« off », adresse de la vitrine sur la fiche) : Ejvind Nielsen (65 voitures, la page n'en porte que 17, le reste vient de la recherche du site), Arne Poulsen (30, liste construite dans le navigateur), Autoleth (AJAX), Concept Biler (application Vue, 39), Bilhuset Haldrup (16, variante JetEngine), Jens Winther (1) ; illisibles : Hyrup & Nielsen (certificat TLS invalide), Outzen (site bloquant) — leur stock n'est que sur bilbasen, place de marché non lue ; Bilernes Hus : la page couvre toute la chaîne (1 196). Premier relevé en production au passage de rattrapage de 13 h 29 UTC : 46 vitrines, aucun échec, 4 311 voitures (Danemark 511, Pays-Bas 3 800), prix, km, année, énergie et boîte de 93 à 100 %. Meiniche (14) et Procar (19) : lecteur bilinfo arrivé ensuite, relevées à partir du déploiement suivant. Détail : `docs/vitrines-etat.md`.
- **LOUEURS · VÉRIFICATION DES CONTACTS « PROBABLES » : 8 CERTIFIÉS, 1 PARTI, 41 TOUJOURS PROBABLES ; 4 FICHES AJOUTÉES, 4 COMPLÉTÉES (25/11, Channing : « oui lance la passe de vérification des probables »).** Les 50 contacts « probables » du recensement repris un par un (Hertz, Avis Budget, Europcar, Enterprise ; SIXT et indépendants), à la recherche d'une deuxième source indépendante et récente : presse spécialisée (AUTOHAUS, Journal de l'Automobile, Motor-magasinet, Forbes România…), mentions légales, registres ; LinkedIn seulement par les moteurs de recherche. **Certifiés** : Stefan Hafsjold (Enterprise Danemark · Shared Mobility, « Procurement & Fleet Director », Motor-magasinet 23/11/2026), Hassan Zghaibeh (Enterprise Deutschland, remarketing : AUTOHAUS 13/11/2026 et une trace indépendante du même événement ; profil LinkedIn introuvable), Johan Madderom (Europcar Nederland, Fleetmanager), Bastian Pfaff (Europcar Deutschland, achats de flotte), Priit Ärmpalu (Avis Baltes · Ideal Auto, vente des occasions), Pasquale Piccolino (Drivalia, achats de flotte du groupe, Journal de l'Automobile 09/10/2026), Moritz Arndt (Arndt, gérant ; son rôle dans les achats ne repose que sur un post de son frère), Norbert Sabou (Klass Wagen, Roumanie, dirigeant ; revente en gros ≈ 2 000 VO par an, aussi au Portugal, en Autriche et en Allemagne). **Parti** : Armin Dorsemagen (Arndt), début octobre 2026 ; successeur probable Felix Arndt. **Fiches ajoutées** : Enterprise Danemark · Shared Mobility, Europcar Nederland (Pon), Avis Baltes · Ideal Auto, Klass Wagen ; **complétées** : Enterprise Deutschland, Europcar Deutschland, Drivalia, Arndt. Les 41 autres n'ont que LinkedIn comme trace publique (profil à jour pour la plupart, mais ni presse, ni page d'équipe) : ils restent « probables » dans `docs/loueurs-europe.md`, dont les tableaux par pays sont mis à jour. Corrigé au passage : ces 8 fiches portaient la date « 26/11 » au lieu du 25/11 dans leur commentaire ou leurs notes.
- **LOUEURS · 2ᵉ PASSE : RECENSEMENT DE TOUS LES LOUEURS DE 24 PAYS (1 431), PUIS LES CONTACTS ; 10 FICHES DE PLUS, DONT ENTERPRISE (25/11, Channing : « tu t'es focalisé sur quelques pays — Slovénie, République tchèque, Slovaquie, Hongrie etc., il en manque pas mal ; je ne vois pas d'Enterprise ; dans un premier temps tu listes tous les loueurs d'un pays donné, sur tous les pays d'Europe, puis tu cherches les contacts qui nous intéressent »).** Recensement pays par pays (registres publics, listes de membres des associations — ARAC, Renta, FENEVAL…, mentions légales des sites des marques, comparateurs, comptes publiés) : `docs/loueurs-europe.md` — exploitant de chaque marque par pays (filiale, franchisé), flotte, revente, contacts trouvés. Pays ajoutés : Pologne, Tchéquie, Slovaquie, Hongrie, Slovénie, Croatie, Roumanie, Estonie, Lettonie, Lituanie ; hors champ : Royaume-Uni, Irlande, Malte, Chypre, Grèce, Turquie, Bulgarie, Balkans hors UE, Islande. Enterprise : exploitant trouvé dans 21 pays sur 24 — inconnu au Luxembourg, en Estonie, en Lituanie (filiale en Allemagne, France, Espagne ; franchisés ailleurs : Helvetic Motion, Guerin, Benussi, LocautoRent, Czechocar, Car Hire Poland / 99RENT, Shared Mobility…). **Ajoutées (preuves relues)** : Enterprise Deutschland (Hassan Zghaibeh, Remarketing Sales Manager — une source de presse, AUTOHAUS 13/11/2026, à confirmer ; 770 M€ de VO vendus en 2024/25, surtout aux négociants), Enterprise Suisse (Marc Wyssling, Head of Fleet), Enterprise Portugal · Guerin (Nuno Maia, directeur flotte et commercial ; revente Ousados), Enterprise Croatie · Auto Benussi (Hrvoje Grancarić, vente des occasions), Europcar Deutschland (Christopher Alting, Director Fleet : achats et revente), Europcar France (Marc Aubrée, directeur de la flotte ; revente 2ndMove), SIXT Tchéquie (Radek Otevřel, Martin Sušír ; achats Alena Růžičková), Avis Pologne (Karolina Adamczyk), Kaizen Rent (Konrad Pikulski), Ayvens Belgique (Koen Mens, Remarketing & Rental Director). Fiches corrigées : Avis Portugal (portée Ibérie), Hertz espagne et Record Go (Alfonso López-Heredia passé de Hertz à Record Go), Arndt (départ signalé d'Armin Dorsemagen), Drivalia (achats probables). Les directeurs de flotte sont mis dans la Carte comme les responsables remarketing (« surtout les personnes qui gèrent les achats »). Limite : quota de recherches web (≈ 200 par tour, partagé) — beaucoup de noms restent « probables » (liste dans le document) ; une passe de vérification LinkedIn est à refaire.
- **OFFRES · TOUTES LES FEUILLES DE VÉHICULES D'UN CLASSEUR SONT LUES (25/11, Channing : liste marchand BMW « elle ne m'affiche aucun véhicule électrique alors qu'on voit clairement qu'ils en ont en stock »).** Le lecteur ne gardait que la « meilleure » feuille (règle du 03/11 : la feuille « Overview » d'un classeur Vito était un récapitulatif) ; ici la deuxième feuille « Liste véhicules avec FRE » portait 114 voitures de plus, dont les 21 électriques. `readSupplierGrid` (`src/lib/offers/parseSupplierFile.ts`) lit chaque feuille qui porte des véhicules, les fusionne par le NOM des colonnes (une colonne propre à une feuille, « Total FRE estimé », reste vide ailleurs) et ajoute une colonne « Feuille » (l'onglet d'origine, en colonne libre) ; le nom de feuille devient « A + B ». Une feuille récapitulative sans colonnes véhicule reste ignorée. Une même voiture sur deux feuilles (5 VIN sur les deux onglets) ne fait qu'une ligne, complétée par ce que la seconde feuille ajoute. Vérifié : 231 véhicules (122 + 114 − 5 doublons), 21 électriques, 43 hybrides rechargeables.
- **LOUEURS · CONTACTS REMARKETING ET ACHATS DE FLOTTE, EUROPE DE L'OUEST ET PAYS NORDIQUES — 8 FICHES AJOUTÉES, 5 COMPLÉTÉES (24/11, Channing : « je veux les contacts de toutes les rental companies qui ont un service remarketing — Enterprise, Hertz, Drivalia, OK Mobility, etc. — dans les pays d'Europe de l'Ouest, sauf Grèce, Crète, Turquie ; les pays nordiques c'est ok. Tu les enregistres sur la carte seulement lorsque tu as le contact de la personne remarketing qui pourra nous vendre les voitures, et surtout également les personnes qui gèrent les achats, car on aimerait acheter pour eux »).** Périmètre : FR, BE, NL, LU, DE, AT, CH, IT, ES, PT, DK, SE, NO, FI ; hors champ : Royaume-Uni, Irlande, Malte, Chypre (conduite à droite), Grèce, Turquie, Balkans, Islande, îles lointaines, Europe de l'Est. Six enquêtes (Hertz ; Avis Budget ; Europcar ; Enterprise et Sixt ; indépendants Espagne / Portugal / Italie et Drivalia ; indépendants du Nord), règle « certifié » = page officielle à jour ou deux sources actuelles concordantes (LinkedIn seulement par les moteurs, aucun e-mail deviné) ; chaque preuve relue avant écriture. **Limite** : le quota de recherches web de la session (200, partagé) a été épuisé au premier tiers — vérifications LinkedIn et presse pays par pays incomplètes ; une seconde passe dans une nouvelle session est à faire. **Ajoutées (type loueur, niveau Prospect)** : Avis Budget Deutschland (Monika Wüstemann « Verkaufsleitung / Head of Remarketing Germany » + 3 vendeurs aux marchands, page officielle avis.de, AUTOHAUS 28/09/2026 ; achat via MotorTrade d'Arval), Avis Portugal (Oliver Malagón, page officielle), SIXT Deutschland · Sixt Car Sales (Sebastian Schmidt, Alexander Platzer, Jörg Heidenreich, page équipe officielle ; Michael Fromm, VP Remarketing Strategy Global ; marketplace B2B SIXT carhub), SIXT Österreich (Stefan Wieland, Sixt Car Sales Wien), OK Mobility (Olivier Quilichini, EVP Automotive Division : remarketing ET achats, communiqués officiels 2026 ; espace B2B « OK Mobility Remarketing »), Drivalia (Diego Proietti, Head of Remarketing & Drivalia Future, communiqué 12/2025 ; enchères Drivalia Future), Arndt Mobility Group (Tom Schultheis, remarketing, AUTOHAUS 18/09/2026), MILES Mobility (Dag Reckhorn, sortie de flotte, et Joachim Verheugen, achats de flotte, pages officielles). **Complétées sans rien écraser** : Rent A Car France (Benoît Métais certifié chef des ventes VO), Hertz espagne (canal Hertz Car Sales : hertzbuycar.es, carsalesspain2@hertz.com ; noms probables ; Ana Guevara invérifiable), Record Go (canal B2B remarketingb2b@recordrentacar.com ; Alicia Rosmundo probable B2B Key Account Manager), Avis France (siège, canal MotorTrade), First Location Auto (Jean-Philippe Leverrier = dirigeant ; petit loueur). **Pas ajoutés — acheteur de flotte certifié sans contact remarketing** (à décider par Channing) : Europcar France (Marc Aubrée, directeur de la flotte), Europcar Allemagne (Christopher Alting, Director Fleet), Enterprise Suisse / Helvetic Motion (Marc Wyssling, Head of Fleet). **Canaux officiels sans nom** (inscription des marchands) : Hertz Car Sales FR / DE / ES / IT (hertzventespro.fr, hertzremarketing.de, hertzbuycar.es, hertzcartrader.it), Avis Car Sales Italia, Xtra-Auto (groupe ClickRent), Sicily by Car (revente de lots aux professionnels). Marché : Starcar liquidé (01/2026) ; Scandia Rent devenu MABI (Hedin) ; Leasys Rent remplacé par Drivalia ; InterRent et Keddy disparus, Buchbinder vendu ; Europcar Pays-Bas franchisé chez Pon. Les preuves (adresses des pages et dates) sont dans les notes de chaque fiche.
- **CARTE · LE FILTRE MARQUE LIT LE NOM DES FICHES, COMPTE SOUS LE PAYS, TRIE ALPHABÉTIQUEMENT (24/11, Channing : « quand je clique BMW ça m'enlève les concessions BMW ; trier la liste par ordre alphabétique »).** Le filtre ne lisait que les lignes « modèles suivis » saisies à la main (18 contacts sur 427) : « BMW (4) » comptait quatre fiches avec une ligne BMW, et les neuf BMW d'Autriche, sans ligne, disparaissaient. `brandsOfContact` (`src/pages/Carte.tsx`) = marques écrites dans le nom de la fiche (`nameBrands`, `campaignContacts.ts`, marques connues `CAR_BRANDS` : « BMW / MINI (Denzel) » → BMW, Mini) + lignes modèles ; comptes sous le filtre pays courant ; liste alphabétique. `dealerBrands` de la Campagne réutilise `nameBrands`.
- **OFFRES · DES LOTS D'ANALYSE PLUS PROCHES : PUISSANCE ET TRANCHE DE KM (24/11, Channing : « on compare potentiellement des véhicules qui n'ont rien à voir avec l'étude : 130 000 km max alors qu'on a des véhicules à 40 000 km ; il y en a qui ont 326 ch également »).** Un lot (`lotsOf`, `src/lib/offers/marketCheck.ts`) = marque + modèle + année + énergie + boîte + puissance du fichier + tranche de 30 000 km ; le km max du lot reste le plus haut du lot × 1,1 arrondi aux 10 000, la puissance mini la plus basse arrondie aux 5 ch. Vérifié sur la liste marchand : les 9 X1 hybrides rechargeables 2023 formaient un lot « ≥ 245 ch · ≤ 130 000 km » ; elles en forment cinq (245 ch ≤ 40 000 / ≤ 50 000 / ≤ 100 000 km, 326 ch ≤ 60 000 / ≤ 130 000 km). La clé du lot garde l'ancienne forme en tête ; relevés et critères enregistrés avant sous l'ancienne clé restent lisibles (`lotEntry`), un nouveau relevé s'enregistre sous la nouvelle.
- **FYC · LE PDF DU PORTAIL MACADAM EST LU (24/11, Channing : « apprends cette inspection dans le FYC », BMW X1 WBA21EF0205X87351).** Nouveau format : « Rapport de Remarketing de MACADAM » (portal.macadam.eu/reports/remarketingV1 imprimé en PDF), différent de la fiche HTML www4.macadam.eu déjà lue. `isMacadamRemarketing` / `parseMacadamRemarketing` (`src/lib/macadamReport.ts`, lignes pdf.js, mêmes dans le navigateur et le worker) : « Information véhicule » sur deux colonnes (marque, modèle, version — « Modèle : X » complété par « Version : BMW X1 » —, énergie, km, plaque, NIV, 1re immatriculation), dommages par groupes de quatre lignes (pièce, nature, action, zone ; « Acceptable » = trace d'usage), pneus par six lignes (position, saison, jante, dimension, marque, gomme), contrôles sur deux colonnes (clés, câble de charge, carte grise…) dans `raw_fields`. Sans prix (withPrices=False). Branché dans `readInspection` (navigateur, fichier déposé) et dans le worker ; photos extraites du PDF par le navigateur comme pour les autres PDF. Vérifié sur le rapport : 11 dommages de dévaluation, 2 traces d'usage, 4 pneus Bridgestone 225/55 R 18.
- **DANA · LA DOCTRINE AJUSTÉE, ET LE PROMPT DE CAMPAGNE QUI NE CONTREDIT PLUS LA DOCTRINE (24/11, Channing : « je parle pas d'ajuster le mail, mais d'ajuster Dana : plus pro, le lien des bonnes affaires car il y a trop peu de voitures, nous cherchons activement des électriques et des plug-in sans cibler de modèles, et nous aurons des thermiques à proposer »).** Sa doctrine en base était vide (texte par défaut), et le prompt ciblé portait en dur « PHEV/HEV/EV », « personnalisé par ses modèles les plus présents » : le mail à Ožvald citait X1, X3, X5. Corrigé : `DANA_DOCTRINE_DEFAULT` réécrit (électriques et plug-in recherchés activement, < 10 ans < 100 000 km, sans modèles ; des thermiques à proposer, le lien des bonnes affaires toujours donné, ses critères ; forme professionnelle et sobre, pas de « j'ai vu votre stock ») ; `carteCampaignSystem` ne dit plus que COMMENT écrire, tout le fond vient de la doctrine ; le matériel ne donne plus ses modèles (sa marque seulement, « pour la nommer si c'est naturel ») ; `DANA_FACTS` aligné. Ajuster Dana = modifier « Ce qu'elle sait › Sa doctrine » : c'est le seul texte qui compte, rien n'est plus en dur.
- **CARTE · QUATRE NIVEAUX PARLANTS ÉTABLIS PAR LES FAITS, CLASSEMENT CHAQUE NUIT, TYPE FLOTTE, RACCOURCI VERS LE FIL DE DANA ; PLUS DE VENDEUR / ACHETEUR À L'ÉCRAN (23/11, Channing : « on dégage chaud tiède… ceux avec lesquels on a fait des deals dans les ventes, on les garde en contact actif ; ensuite ceux dont les acheteurs VO sont connus ; les vitrines sans acheteurs connus / sans deals pour les data » — « des noms parlants, qu'on sache ce qu'on coche » — « en discussion, quelque chose en un seul mot, avec un raccourci vers le fil de conversation » — « on garde bien les différenciations loueur / concession / trader / fleet » ; le soir : « je veux enlever acheteur / vendeur / acheteur & vendeur, on garde juste les critères en dessous, une carte lisible, simple »).** Niveaux (`src/lib/network/relations.ts`) : **Partenaire** (au moins un deal dans les Ventes), **Discussion** (vraie réponse reçue dans un fil d'une agente rattaché à la fiche), **Prospect** (acheteur ou responsable VO connu, lu comme la Campagne), **Données** (vitrine suivie pour ses données) ; anciens mots traduits (chaud → Discussion, tiède → Prospect, froid → Données). Classement par le worker (`worker/carteRelations.ts`) 3 min après le démarrage puis chaque nuit à 2 h Paris : rapprochement Ventes ↔ Carte par n° de TVA cité dans la fiche, domaine d'e-mail (jamais une messagerie gratuite), téléphone, cœur du nom (5 lettres au moins, mots communs « auto », « B.V. »… ôtés) ; chaque transaction compte une fois, les annulées non ; MC Export lui-même écarté ; **un niveau n'est jamais abaissé** (posé à la main, il reste). Premier passage en production le 23/11 à 20:17 UTC : 414 fiches, Partenaire 6 (Oostendorp 201 deals, Mustière 20, Louwman 14, Continental 2, De Waal 1, Kamux 1), Discussion 11, Prospect 108, Données 289. Type **Flotte** ajouté (modèles de mail FR / EN). Fiche : raccourci « Fil Dana → » vers le dernier fil de l'agente. Le soir, sur demande : la légende ne garde que les quatre niveaux ; épingles, groupes d'épingles, liste et fiche à la couleur du niveau ; filtre, compteur « vendeurs / acheteurs » et champ « Rôle » retirés de l'écran — le rôle reste en base (les agentes le posent en ajoutant une fiche, le classement de nuit le tient à jour d'après les deals). Tests : `npm run test:carte`. Proposé, non décidé : écarter les fiches Partenaire des campagnes de prospection à froid de Dana.
- **CARTE · 12 CLIENTS DES VENTES AJOUTÉS EN PARTENAIRE, QUATRE VITRINES LUES CHAQUE NUIT (23/11, Channing : « ajoute les 16 clients »).** Sur 16 sociétés des Ventes absentes de la Carte : Mustière y était (nom corrigé par Channing) ; écartées, hors automobile, qui nous ont vendu leur voiture : LP Ventil (génie climatique, NAF 43.22B), Ouest Menuiserie Services (43.32A), EURL Castro Rui (maçonnerie, 43.99C) ; les particuliers aussi. Ajoutées comme dans l'appli (compte de test), niveau Partenaire, type et rôle d'après les deals : **Wilar B.V.** (marchand, Veenendaal, 42 achats ; stock réservé aux marchands connectés), **Van Ekris Mijdrecht** (concession Toyota / Lexus, 7), **Pedersen & Nielsen Sønderborg** (concession, 9), **Bellon Motorsport** (marchand, Viareggio, 5), **NENA S.r.l.** (marchand, Padoue, 2), **S.E.J. Biler** (marchand, Nørre Snede, 2), **SaleCar Nokia** (marchand, 2), **Consilcar** (marchand, Belas, nous a vendu 6), **UAB GBY** (convoyeur, Tauragė, 1), **Issoire Parc Auto** (marchand, 1), **JM Auto** (marchand, 1), **Val de Loire Lease** (leasing, 1 ; « Saintville » des Ventes = Sainville, 28700). Lecteurs écrits pour leurs vitrines : `autoit` (S.E.J. Biler ; autohus.dk, stock du groupe Pedersen & Nielsen — tout le stock en une requête, prix en couronnes, neuves en stock reconnues), `occasionload` (Van Ekris, 5 sites — énergie par le filtre « brandstof » du site), `easysite` (Consilcar — le bouton « voir plus » du site tombe en erreur après 60 voitures : total du compteur du site, puis tout le stock en une page ; énergie et boîte sur la fiche, 200 par nuit) ; « Gasóleo » et « Elétrico » reconnus. Relevés en direct : 93 / 93, 356 / 356, 534 / 534, 519 / 519. Sans vitrine lisible : Wilar (connexion marchand), NENA et Issoire Parc Auto (stock seulement sur AutoScout24), SaleCar (pas de stock publié), Bellon, JM Auto, Val de Loire Lease (pas de site), GBY (transport). Rapprochement automatique impossible (nom trop court, ni TVA ni e-mail dans les Ventes) pour NENA, S.E.J. Biler, UAB GBY, JM Auto : leur niveau Partenaire, posé à l'ajout, reste.
- **CAMPAGNE · DEMANDER UNE MODIFICATION À DANA DEPUIS RELIRE, AVEC UNE NOTE (23/11, Channing : « lorsqu'on est dans Relire, j'aimerais pouvoir demander une modification à l'agente avec une note »).** Bouton « Demander une modification à Dana » sous le mail relu : une note (« plus court ; ne pas citer ses modèles… »), la tâche (`queueRewrite` → premier_mail avec `reecrire` + `note`), et le mail se recharge seul dès que Dana l'a corrigé (relu toutes les 6 s, 3 min au plus). Worker `worker/agents/revise.ts` (`reviseDraft`) : reprend le mail sans sa signature, le dernier mail reçu du fil s'il y en a un, la doctrine ; prompt pur `src/lib/agents/revise.ts` (`reviseSystem`, `revisePrompt`, `checkRevised` : prix, chiffres qui ne viennent ni du mail d'avant ni de la note, lien étranger) ; remplace objet, texte (signature remise), traduction et alertes en place, statut « à valider », la version d'avant et la note dans `ai_notes.revisions`. Un mail parti ou en partance ne se réécrit pas. Vaut pour tout mail de l'agente (ciblé, aiguillage, réponse, premier mail). Le même bouton est sur chaque carte de message (Messagerie, Workflow, Pour vous) pour un brouillon, un mail à valider, préparé pour vous ou refusé (`MessageCard`, « mets aussi le bouton dans la Messagerie »).
- **ENVOI · UNE RÉPONSE PART TOUT DE SUITE, HORS JOURS ET HEURES D'ENVOI (23/11, Channing : « il faut que Dana envoie le mail sans attendre 24 h »).** Un lundi, la réponse validée à Autoklub Poprad attendait « mardi 00:00 » : les jours (mar–jeu + dim) et heures d'envoi de Dana s'appliquaient à tout, alors que l'en-tête d'outbox.ts promettait déjà que « les réponses à quelqu'un qui a écrit partent tout de suite ». `waitsForWindow(kind)` (`sendPolicy.ts`) : seuls les premiers contacts et les relances attendent la fenêtre ; une réponse (kind « reponse », celles de l'agente comme celles de l'équipe) part dès sa validation, dans la minute. Le worker (`outbox.ts`) et l'affichage « Hors horaires d'envoi » (`helpers.ts`) suivent la même règle.
- **VENTES · LA FICHE S'ENREGISTRE SANS GÉNÉRER UN DOCUMENT (23/11, Channing : « ça fait deux fois que j'ajoute le client Kamux sur le E860 mais le client ne s'ajoute pas »).** Preuve : E860 en base sans acheteur ni client ; reproduit en navigateur (Kamux choisi, retour à la liste : aucune requête vers la base). Cause : dans une fiche déjà créée, la seule chose qui écrivait les modifications était la génération d'un document (`handleUpdateTransaction` n'était appelé que là) ; le brouillon restait dans le navigateur. Corrigé (`src/pages/Administrative.tsx`) : bouton « Enregistrer » dans l'en-tête de la fiche (bleu tant que des modifications ne sont pas en base, « Enregistré » sinon), et « ← Ventes » enregistre d'abord ce qui a changé (reste sur la fiche en montrant l'erreur si ça échoue). Vérifié : E860 porte Kamux Oyj en acheteur et client, la liste l'affiche. Au passage : le formulaire d'ajout d'un contact n'a pas de champ pays (FR par défaut) — le préfixe du n° de TVA intracom donne le pays quand il est resté à FR (Kamux : FI).
- **MESSAGERIE · DEMANDER UN BROUILLON DE RÉPONSE À L'AGENTE, AVEC UNE NOTE (23/11, Channing : « dans le fil, pouvoir demander à l'agent d'écrire un brouillon en réponse avec une note pour l'aider, et que ce brouillon soit traduit avant l'envoi »).** Au bas d'un fil qui a reçu une vraie réponse : « Demander un brouillon à Dana » (ou Ada) ouvre une note facultative (« ce que vous voulez lui dire, dans vos mots ») et lance la tâche (`queueReplyDraft` → tâche premier_mail avec `reponse_a` + `note`, `created_by` = vous). Le worker (`draftReply`, `req.manual`) rédige dans la langue du fil avec la traduction française (dépliable « Traduction française » sous le brouillon), range le brouillon « à valider » sous le mail reçu, garde la note dans `ai_notes.note_de_channing` ; le prompt reçoit `<note_de_channing_pour_cette_reponse>` (dans ses mots, dans l'ordre, rien d'autre ; un chiffre écrit dans la note peut être repris). À la main, on refait même si un brouillon attend déjà et quelle que soit l'origine de la conversation ; jamais si une réponse est partie ou va partir. Le fil se recharge seul toutes les 8 s jusqu'à l'arrivée du brouillon (3 min au plus).
- **CONTACTS · N° DE TVA INTRACOMMUNAUTAIRE DES PROFESSIONNELS (23/11, Channing : « il faut pouvoir ajouter les numéros de TVA pour les pro », Kamux Oyj).** Colonne `contacts.vat_number` (SQL `20261123100000_contacts_tva_intra.sql` à coller), normalisée « FI12345678 » (majuscules, sans espaces, points ni tirets). Dans Ventes › Contacts : champ « N° TVA intracom. » sur l'ajout (professionnels seulement), sur la fiche en modification (après le SIREN), affiché « TVA … » dans la liste et dans le choix d'un contact d'un dossier, cherché par la recherche ; un n° de TVA suffit à classer la fiche en professionnel. Tant que le SQL n'est pas collé : la fiche s'enregistre sans la TVA et l'avis le dit (vérifié en navigateur : « ajouté, mais le n° de TVA n'est pas enregistré : colle le SQL du 23/11 »). Les cerfa (cession, déclaration d'achat) n'ont pas de case TVA : rien n'y change.
- **BMW AUTRICHE · 4 CONCESSIONS DE PLUS (RESPONSABLE VO CONFIRMÉ) ; 94 FICHES « (INDÉPENDANT) » RENOMMÉES « (SANS GROUPE) » (23/11, soir)** — Channing (23/11) : « oui ajoute les 3 autrichiens, garde les fiches, go ». Ajoutées comme dans l'appli, vitrine = bourse BMW d'Autriche filtrée sur la concession (lecteur bmwused, API v2) : BMW Reiterer Deutschlandsberg et BMW Pestuka Zistersdorf (groupe Reiterer ; Josip Jelica « Gebrauchtwagenmanager Leiter », page équipe officielle), BMW Denzel Langenrohr (Jürgen Winkler « Leitung Gebrauchtwagen », page officielle du site), BMW Mann Pressbaum (Ronald Tratberger « Schätzmeister / Gebrauchtwagenbewertung », adresse générique seulement : aiguillage). Vérifié en direct : 210 / 210, 105 / 105, 58 / 58, 52 / 52, prix, km, année, énergie, boîte 100 %. Les 10 fiches HU / SK sans acheteur certifié sont gardées telles quelles. **Constat et correction** : la Campagne range parmi les marchands indépendants (sans marque) toute fiche dont le nom contient « indépendant » ; 94 concessions officielles créées le 18-19/11 en Hongrie (38) et en Slovaquie (56) portaient « (indépendant) » au sens « sans groupe » — une campagne par marque les manquait. Renommées « (sans groupe) » comme dans l'appli (nom seulement) ; vérifié : plus aucune fiche rangée indépendante à tort. Convention gardée pour les prochaines fiches : jamais « indépendant » dans le nom d'une concession.
- **BMW · HONGRIE, SLOVAQUIE, AUTRICHE : ACHETEURS VO CERTIFIÉS ; 5 CONCESSIONS AUTRICHIENNES DANS LA CARTE, 5 FICHES SLOVAQUES CORRIGÉES (23/11)** — Channing (23/11) : « trouve les concessions BMW avec les acheteurs VO des groupes / concessions / et indépendants pour la Hongrie, la Slovaquie et l'Autriche, on alimente uniquement les groupes avec acheteur VO certifié ». « Certifié » = nom et fonction confirmés par une page officielle à jour, ou par deux sources actuelles concordantes (LinkedIn public via la recherche, sans connexion ; place de marché ; presse). Enquêtes (2, localisateur BMW public, pages équipe, LinkedIn) : **Hongrie / Slovaquie** — aucune concession BMW nouvelle depuis le 19/11 ; 14 fiches sur 24 à acheteur certifié (HU : AutoWallis, Pappas / Rack Autó, Linartech, Leier ; SK : Bavaria, Detko, Auto Palace, Dunauto) ; 5 fiches slovaques mises à jour comme dans l'appli : « bavaria bratislava » (contact vide) ← Boris Belas « Predaj a výkup jazdených vozidiel » ; Mazan, Keráčik, Bucsuházy étaient étiquetés « vendeur VO » → « responsable VO » (contacts directs pour la Campagne) ; T.O.B. ← son responsable VO Erik Domjen ; Auto Palace Bratislava déjà juste (Ožvald, fiche de Channing). Lion Car reste « probable » (la page « predaj a výkup » refuse les connexions automatiques ; lue par un autre outil, lecture non retenue). Sans acheteur certifié : Schneider ×2, importateur HU (probables), Magisz ×2, Glass, Budapest Motors, Regnum ×2, RIJA. **Autriche** — 57 points de vente BMW (8 groupes : Gady, Denzel, Unterberger, AutoFrey, BMW Wien, Reiterer / Pestuka, drive ME, Grasmann ; 16 indépendants) ; certifiés : **BMW Wien** (Martin Weber, rubrique « Ankauf Gebrauchte Automobile » de la page équipe) et **Grasmann** (Norbert Stephan, contact de la page « Fahrzeugankauf ») ; probables : Reiterer / Pestuka, Denzel Langenrohr, Mann. Fiches : 5 (BMW Wien Heiligenstadt, centre VO, Donaustadt ; Grasmann Steinbach, Bad Goisern), vitrine = bourse BMW Premium Selection d'Autriche filtrée sur la concession. Lecteur `bmwused` étendu à la bourse autrichienne (version 2 : route « /api/v2/ems/search », pas d'énergie ni de boîte dans la liste → lues par les filtres du site « engine » / « transmission »). Vérifié en direct : 41 + 200 + 1 et 24 + 34 voitures, 100 % sur les cinq champs ; tests. À décider par Channing : garder ou arrêter les 10 fiches HU / SK sans acheteur certifié ; vitrine de « bavaria bratislava » (lit aussi Trnava : https://bavariabratislava.sk/ponuka-bratislava pour Bratislava seule). Non lisibles : bmw.at (anti-robot), magisz.hu et regnum.sk (certificat au mauvais nom).
- **ITALIE · DI.BA. ET INTERGEA DANS LA CARTE APRÈS CROISEMENT AVEC LINKEDIN ; LEURS VITRINES LUES EN ENTIER (23/11)** — Channing (22/11) : « Sur les 4 autres groupes, pousse les recherches et croise avec LinkedIn » ; (23/11) : « oui ajoute Di.Ba. et Intergea, go ». Recherches (profils LinkedIn publics via la recherche, sans connexion ; presse ; sites) : **Di.Ba.** — Andrea Domenicucci, « Responsabile commerciale » depuis 09/2021, « coordonne les achats de véhicules de l'estimation au prix » depuis 2022, référent du site d'enchères B2B du groupe (e-mail et portable publiés) : acheteur certifié par deux sources ; **Intergea** — Valerio Ciro, « B2B director » d'AstaCar (InterAutoNews 09/2024) et « B2B Team Manager » d'Autoingros (LinkedIn), avec Kateryna Ruffoni qui gère AstaCar (3 700 marchands inscrits dont 800 européens) : contact B2B certifié, l'achat n'est pas écrit ; **Ceccato** — noms de l'annuaire sur des fiches de 2009-2010, Stefano Vettore aujourd'hui chez Ceccato Motors (BMW du même groupe familial), aucun acheteur côté Alfa Romeo ; **Maldarizzi** — aucun responsable VO ni acheteur sur LinkedIn, contacts « Pre-Owned » = vendeurs : non ajoutés. Fiches : Di.Ba. Pesaro (occasions + km 0), et une fiche par vitrine de société Intergea, même contact : Autoingros Torino (occasions + neuves / km 0 / société), Intergea Nord-Est Verona, DeniCar Milano (occasions + km 0), Marelli & Pozzi Varese (occasions et km 0) ; marques avant le groupe dans le nom (campagne par marque). Lecteurs : `youcan` (Di.Ba., agence You-Can.it), `ibilista` (Autoingros, éditeur IBI), `nuxtvehicles` (Intergea Nord-Est : état Nuxt 2 relu sans rien exécuter, avec VIN, plaque, date de mise en ligne), webspark (total italien « risultati trovati » lu), boîte « sequenziale » = automatique. Vérifié en direct : Di.Ba. 864 / 864 + km 0 252 / 252, Autoingros 288 + 731, Intergea Nord-Est 1 418 / 1 418, DeniCar 172 / 172, Marelli & Pozzi 42 / 42 ; prix, km, énergie, boîte 100 % sur les occasions ; tests. Reste : Di.Ba. km 0 sans énergie publiée (187 sur 252, ni carte ni fiche) ; neuves sans année ; Mocauto (usautocenter.it derrière Cloudflare, WordPress sans lecteur), Alessandria Auto (Akamai), Carvillage, Logica, Torino Auto non lues. À décider par Channing : inscrire MC Export sur AstaCar (enchères B2B d'Intergea, ouvertes aux marchands européens) ; le site d'enchères Di.Ba. demande une inscription à une chambre de commerce italienne.
- **ITALIE · ALFA ROMEO : DEUX GROUPES DANS LA CARTE, CEUX DONT L'ACHETEUR OU LE RESPONSABLE VO EST PROUVÉ — SPAZIO GROUP ET CENTROAUTO VT ; LEURS VITRINES LUES EN ENTIER (22/11)** — Channing (22/11) : « Tu cherches en Italie toutes les concessions Alfa Romeo ou groupes de concessions Alfa Romeo, mais cette fois on ajoute à la carte que ceux pour lesquels on trouve le contact "acheteur VO" […] on ne garde que le haut du panier sans polluer. On ajoute leurs vitrines complètes sur la carte. » Enquête (sources publiques ; alfaromeo.it et les sites Stellantis derrière Akamai, non contourné ; ancien localisateur FCA vide) : 168 points de vente Alfa Romeo, 91 groupes, 14 avec un responsable VO nommé. Retenus, preuve sur une page officielle à jour : **Spazio Group** (Turin, 11 sites dont 5 Alfa Romeo ; unité « Spazio B2B » qui achète des VO en Europe et les revend aux marchands — page /b2b/ et interview d'avril 2025 de Domenico Rabino et Antonio Carlisi ; plateforme B2B réservée aux revendeurs inscrits) et **Centroauto VT** (Viterbe, 4 sites ; Andrea Milioni, « Direttore commerciale usato », e-mail publié — responsable VO, l'achat n'est pas écrit). Fiches lisibles par la Campagne : marques dans le nom avant le groupe (« Spazio Torino · Alfa Romeo / Fiat / Jeep … (Spazio Group) »), contact « Nom — acheteur VO « titre » » (Spazio : aiguillage, aucun e-mail personnel publié ; Centroauto : direct). Écartés pour ne pas polluer (à confirmer par Channing, par un appel) : Ceccato (885 VO), Di.Ba. / Car Point (865), Intergea (≥ 1 642, vitrines par société), Maldarizzi (354) — noms seulement dans l'annuaire automoto.it non daté (fiches de 2011-2012) ou contacts « Pre-Owned » sans fonction ; aucune source récente ne les confirme. Lecteurs : `rswusato` étendu (cartes Spazio à détails reconnus à leur icône ; liste par type « /tipologia/usato/ » et « /tipologia/km0/ » vérifiée par l'API WordPress restreinte au type ; tri du site instable — 307 lues sur 572 dans l'ordre par défaut, 482 par date — : la liste est relue dans les autres tris du site et les lectures réunies ; numéro de voiture d'au moins 4 chiffres, car WordPress ajoute « -2 » aux adresses déjà prises : 13 voitures étaient perdues), `cardveicolo` nouveau (Centroauto, Next.js : empreinte du module CSS ignorée, chaque donnée reconnue à sa forme, neuves et km 0 marquées). Énergie « Diesel/Elettrica », « Benzina/Elettrica » = hybride (était « électrique »). Vérifié en direct : Spazio occasions 572 / 572, km 0 211 / 211, Centroauto 116 / 116 (107 VO + 9 neuves) ; prix, km, énergie, boîte 100 %, année 100 % sauf les 9 neuves non immatriculées ; tests (`test/vitrines.test.ts`), `npm run gate`, worker : build et 22 erreurs de types inchangées. Reste : lecteur webspark — total italien « risultati trovati » non lu et variante de cartes « vcard-extended » (Rosati, Ponginibbi) ; Autotorino (1 797 VO, aucun acheteur nommé) pris pour « datamotive » (11 lues).
- **DANA · PREMIERS BROUILLONS DE LA REFONTE ET DEUX FAUSSES ALERTES (22/11).** Trois brouillons réels produits sur le nouveau code (BOAT Bratislava et Auto Palace en ciblé, Porsche Zlaté Piesky en aiguillage vers M. Slobodník) : conformes au brief, 101/108/54 mots, 0,05–0,06 $ pièce. Deux fausses alertes corrigées en classe : « Chiffre absent des données : 100000 » (le chiffre vient de la doctrine, dans le système — le contrôle reçoit désormais système + matériel) et « Parle de prix » sur « Európe » (`\beur\b` : en JS, `\b` ignore les lettres accentuées ; `PRICE_WORDS` borné par `\p{L}`, partagé par les réponses et les aiguillages). Une tâche de Channing est restée pendue 24 min dans l'appel IA (aucun coût, aucune erreur ; `callClaude`) et bloquait la file : butoir dur `AbortSignal.timeout` (1,6 × le délai par essai) en plus du délai du SDK ; le worker marque de lui-même « interrompue » une tâche en cours depuis 45 min au redémarrage. Les tâches `agent_tasks` ne sont pas modifiables depuis l'app (pas de droit UPDATE pour `authenticated`) : impossible de débloquer une tâche à la main.
- **DANA · SA DOCTRINE ET LES DEUX MAILS DE CAMPAGNE (22/11, le brief de Channing : « il faut repenser la partie agent… deux types de campagnes, aiguillage et ciblée… on ne propose pas, on demande… qu'on n'ait pas besoin de préciser envoyé par IA… on travaille ça en diamant poli »).** Étapes 1 et 2 du plan validé. (1) La doctrine : un seul texte (`src/lib/agents/danaDoctrine.ts`, `DANA_DOCTRINE_DEFAULT` : objectif des deux campagnes, ce qu'on achète — PHEV/HEV/EV < 10 ans < 100 000 km toutes marques —, ce qu'on vend — rien spontanément, la boutique mc-export.com/bonnes-affaires et leurs critères —, le déroulé en une ligne seulement si demandé, les réponses, les relances J+4/J+10, la forme), visible et modifiable dans « Ce qu'elle sait › Sa doctrine » (`agent_settings.instructions`, vide = texte par défaut ; même champ que « Vos consignes » des Réglages), injectée dans tous les prompts de Dana (`agentInstructions` : campagne, aiguillage, premiers mails, réponses). `DANA_FACTS` aligné sur le brief. Réponses : si on lui demande si elle est une IA, elle ne répond ni oui ni non et met en première alerte « À prendre en main par Channing » ; les prompts ne disent plus « ne prétends pas être un être humain » mais « ne dis jamais que tu es une IA, n'affirme pas non plus le contraire ». (2) Deux mails selon le rôle lu sur la fiche (`worker/agents/carteCampaign.ts`, `contactModeOf`) : acheteur VO ou responsable VO nommé à son adresse → mail ciblé (`carteCampaignSystem(doctrine)` : ses listes, ses critères, la boutique, 60–110 mots, un seul lien admis — celui de la boutique, signalé s'il manque —, plus de « nos véhicules » dans le matériel) ; tout le reste → mail d'aiguillage (`routingSystem('dana', doctrine)` + `routingPrompt`, 35–80 mots, qui cherche « la personne qui a la main sur le stock VO », en nommant la cible quand on la connaît sans la joindre : Slobodník sur info@) ; `ai_notes.campagne.mode/role` et `ai_notes.aiguillage` (la réponse qui donne un contact est reconnue par reply.ts). Suite (étape 3) : créer le contact direct sur la fiche depuis un aiguillage réussi et enchaîner le mail ciblé ; relances J+4/J+10 ; listes transférées à achille@/antoine@/channing@ ; « Tout envoyer » ; signature image.
- **ÉQUIPE · L'ORGANISATION D'UN COMPTE NE TENAIT PAS (22/11, Channing : « j'avais passé Valentin de Segré vers Thouaré, cela n'avait pas tenu, il a fallu que je le refasse ; je ne dois pas avoir à y revenir »).** Preuve : `admin_set_organisation(Valentin, Thouaré)` répondait sans erreur et la ligne restait « Segré » ; l'écran, optimiste, affichait Thouaré. Cause : le RPC fait `insert … on conflict do update set organisation = excluded.organisation`, et le trigger BEFORE INSERT de naissance du profil fait primer l'organisation de la ligne d'inscription de l'adresse (v.barbot → Segré) — `excluded` porte la valeur après le trigger. Corrigé : Valentin et sa ligne d'inscription passés à Thouaré en base ; `saveOrganisation` (`src/pages/Equipe.tsx`) fait un UPDATE direct (le trigger ne retouche pas un UPDATE), aligne la ligne d'inscription exacte, RELIT la ligne et affiche l'écart si la base dit autre chose ; SQL `20261122100000_organisation_admin_prime.sql` à coller : le RPC fait UPDATE puis INSERT seulement si la ligne manque, et aligne la liste d'inscription.
- **CAMPAGNE · LE RÔLE DÉCIDE DIRECT OU AIGUILLAGE (22/11, Channing : « les vendeurs VO ne connaissent pas les règles cross-border ; les acheteurs VO ont la main sur les stocks, c'est notre priorité ; sinon le responsable VO ; les vendeurs en tout dernier recours pour l'aiguillage, jamais en contact direct »).** Helpers purs déplacés dans `src/lib/agents/campaignContacts.ts` (`contactRoleOf` lit le libellé écrit par Dana après le nom : acheteur / responsable / vendeur / inconnu, dans les langues vues ; `contactModeOf` : direct = acheteur VO ou responsable VO nommé à son adresse à lui, tout le reste en aiguillage ; `isIndependent`, `dealerBrands`). Tri de la liste : acheteurs VO, responsables VO, puis les autres ; badge « direct · acheteur VO » / « aiguillage · vendeur VO » avec l'explication au survol ; plus de « marque ? » (une marque déduite du stock est certaine). Vérifié sur les 137 contacts slovaques : 2 directs (Sajna, Zbyvateľ), 60 vendeurs VO en aiguillage, Slobodník (acheteur VO connu mais joignable seulement via info@) en aiguillage. Doctrine de Dana écrite (`src/lib/agents/danaDoctrine.ts`, pas encore branchée) ; le champ consignes de la campagne devient facultatif, propre à la campagne. `splitContactName` lit aussi le format des fiches plus anciennes « Tomáš Ožvald (výkup / acheteur VO) · chef VO : … » (rôle entre parenthèses, second nom après le point médian) : Ožvald passe en direct.
- **CAMPAGNE · UNE MARQUE = LES CONCESSIONS DE LA MARQUE, LES INDÉPENDANTS À PART (22/11, Channing : « quand je clique sur Alfa Romeo, je veux des concessions Alfa Romeo, pas des concessions qui ont des Alfa Romeo en vente, ce sont des reprises ; et trier les indépendants à part, où là c'est en fonction de leur stock »).** `isIndependent` (« (indépendant) » dans le nom, négociant) et `dealerBrands` (`src/components/agents/Campagne.tsx`) : les marques d'une concession = celles de son nom avant la parenthèse (le groupe entre parenthèses n'est pas une marque), plus celles qui pèsent au moins un quart de son stock (≥ 5 voitures — IMPA, Todos, Araver sans marque dans le nom). Une marque cochée garde les concessions de la marque et les indépendants qui en ont en stock ; boutons « Tous / Concessions de la marque (n) / Indépendants (n) » ; les chips ne comptent plus les reprises ; colonne « Marque · stock » avec la marque de la concession ou « indépendant ». Vérifié en Slovaquie : Alfa Romeo disparaît des chips (2 reprises avant), Fiat → 1 indépendant, Škoda → 59 dont 25 indépendants, les concessions d'abord.
- **CAMPAGNE · CONTACTS DIRECTS OU AIGUILLAGE (22/11, Channing : « trier entre les contacts directs acheteurs VO des groupes, et les autres à qui on fait de l'aiguillage »).** Dans Choisir, trois boutons « Tous / Contacts directs (n) / Aiguillage (n) » et un badge par ligne. Direct = une personne nommée ET son adresse à elle (règle d'adresse de Dana `addressKind` : « prenom.nom@ », pas info@ / predaj@ / contact@) ; tout le reste part en aiguillage (`contactModeOf`, `src/components/agents/Campagne.tsx`). Le mode choisi voyage dans les paramètres de la campagne (`Campaign.mode`), prêt pour le prompt d'aiguillage de la refonte Dana. Vérifié sur les 138 contacts slovaques avec e-mail : 47 directs (Ožvald, Hronský, Kopecký…), 91 aiguillages (predaj@, info@, weltauto@ même avec un nom connu).
- **VITRINES · ÉNERGIE LUE AUSSI DANS LE TITRE ; CAMPAGNE · ÉCHANGES ET DERNIER À PARLER, BOUTON VITRINE (22/11, Channing).** (1) « Hybride rechargeable n'affiche aucun PHEV alors qu'il en existe, prendre en compte le titre » : `vehicleFuelFamily(fuel, title)` (`src/lib/vehicleFamilies.ts`) — la colonne du site, corrigée par le titre quand elle dit « hybride » et que le titre dit rechargeable ; codes BMW / Mercedes / Volvo (« 330e », « xDrive30e », « 225xe », « 300 de », « A 250 e », « Twin Engine »), électriques sans le mot (« e-208 », « ë-C4 », « i4 », « iX1 », « eDrive20 », Renault « E-Tech 220 / EV60 »), « eTSI » = essence ; appliqué à la vitrine, à la comparaison de stock et aux vitrines clients. Vérifié : Škoda Schiller, filtre rechargeable → 8 en stock (0 avant). (2) Suivi de campagne : « 4 échanges · dernier : eux (date) » avec la pastille « à vous de répondre » quand le dernier mail est le leur, « on attend leur retour » sinon ; le compteur du haut dit « dont N à vous de répondre » (`exchanges` dans `listCampaignMessages`). (3) Onglet Choisir : bouton « Vitrine (n) » par contact, qui ouvre la vitrine de la Carte par-dessus la campagne sans rien quitter (pays, marques et cases conservés).
- **CARTE · ESPACE H (BMW / MINI, HOENHEIM-STRASBOURG) ET LECTEUR « ESTORIK » (21/11, Channing : « ajoute dans la carte ce revendeur avec un scrappe quotidien de la vitrine : https://espaceh.fr/fr/vehicules/occasion avec pagination »).** La liste est un contrôleur Stimulus « vo-listing » vide, rempli par l'API JSON `/cms/front/request/products` (plateforme Estorik) : marque, modèle, version, prix, km, année, énergie, boîte, châssis, photos, carrosserie, tout y est. Lecteur `scrapeEstorik` (`worker/dealerStock.ts`, provider `estorik`, détection `data-controller="…--vo-listing"` + `data-detail-page`) : pages de 100, fiche `<detail>/<marque>/<url>/<id>`, date de mise en ligne par le `<lastmod>` du plan du site. Lecture réelle : 401 / 401 véhicules, prix, km, année, énergie, VIN et carrosserie à 100 %, 395 datés. Contact ajouté sur la Carte avec Pierre Weiss (acheteur VO, pierre.weiss@espaceh.fr, 03 88 75 37 53), relevé quotidien.
- **INTRA · PHOTOS D'INSPECTION : INSPECTIONS ARCHIVÉES, SINGLE UNITS, PDF LU DANS LE NAVIGATEUR (21/11, Channing : « il ne trouve pas les photos, sur les Captur non plus alors que les PDF sont bien là »).** Causes : les inspections Captur venaient d'être archivées (la recherche par VIN les écartait) ; une single unit n'a pas de ligne d'inspection, ses photos ne vivent que dans son dossier PDF (bucket public fyc-fiches). Livré (`src/services/intraPhotos.ts`) : la recherche par VIN prend les archivées (la mieux dotée en photos d'abord) et la ligne « unité:<VIN> » ; sans inspection ou sans photo, le PDF lié au véhicule (dossier ou fiche MC Export, ou rapport fournisseur en PDF si son hébergeur laisse lire) est ouvert dans le navigateur et ses photos extraites (`extractPdfPhotos`) et proposées telles quelles. Vérifié sur la Yaris Cross réelle : 16 photos proposées depuis son dossier, sans publier.
- **INTRA · TVA SUR MARGE PUBLIÉE COMME TELLE (21/11, Channing : « je viens de mettre la single unit en TVA sur marge, mais elle s'affiche toujours en prix HT »).** Cause : la bonne affaire est une photographie du véhicule à la publication, et le régime de la marge réglé dans les Paramètres de l'offre (base « Marge ») n'y était pas copié (vat_recoverable null → « HT »). Livré : à la publication, `vat_recoverable` = false dès que le véhicule est en régime de marge (Paramètres ou véhicule, `isMarginScheme`) ; l'Intra et l'Accueil affichent « TTC · TVA sur marge » et le verdict de marché n'ajoute plus la TVA (`verdictOf(…, marginScheme)`) ; le SQL du 21/11 (`site_inspection.sql`, à coller) rend `vat_margin` au site ; patch du site (local, non poussé) : libellé « TTC, TVA sur marge » en 7 langues, pas d'estimation TTC ni de TVA ajoutée dans la comparaison. Une bonne affaire déjà publiée se met à jour en la republiant (case « Bonne affaire » décochée puis recochée) ou par « Modifier les caractéristiques » → TVA « Régime de la marge ».
- **INTRA · PHOTOS DE L'INSPECTION À LA PUBLICATION, ET INSPECTION SUR LE SITE (21/11, Channing : « notre vitrine va être scrappée par JP Cars… il faudrait que sur le site il y ait l'inspection de jointe ; quand je publie via l'Intra, il faudrait que ça uploade automatiquement les photos disponibles sur l'inspection ou le PDF, et qu'on puisse choisir celles qui apparaissent »).** Livré côté ADA : (1) `src/services/intraPhotos.ts` — l'inspection d'une bonne affaire retrouvée par VIN, sinon par le lien du rapport (fyc_inspections.source_url) ; ses photos (et les photos de dommages DEKRA, décochées par défaut) proposées ; les photos choisies copiées dans le bucket public intra-photos (addShowcasePhotos) ; si le worker a lu le PDF sans extraire les photos, le navigateur le fait à ce moment-là (attachPhotos). (2) `src/components/IntraPhotoPicker.tsx` — la fenêtre de choix, ouverte d'elle-même après « Publier » dans l'Intra (tous les véhicules publiés d'un coup) et depuis le menu ⋯ d'une bonne affaire (« Photos de l'inspection… »). Vérifié sur la Captur réelle (17 vignettes, 9 cochées) sans publier. (3) SQL `20261121100000_site_inspection.sql` À COLLER : `site_good_deals()` rend `inspection_url` = la fiche MC Export (bucket fyc-fiches) du véhicule publié — jamais un rapport fournisseur (il nommerait le fournisseur) : « Fiches MC Export » (onglet Export) en fait une fiche à nous. (4) Site mc-export.com (dépôt mc-export-auto-intl) : patch préparé en local, non poussé (`scratchpad/site_inspection.diff`) — lien « Rapport d'inspection (PDF) » sur la fiche (React et HTML serveur pour les robots), 7 langues ; à pousser sur accord de Channing. Non fait : lire les photos d'un PDF fournisseur sans inspection (CORS des hébergeurs) — passer par « Fiches MC Export » ou déposer le PDF dans FYC.
- **OFFRES · CORRIGER LE MODÈLE DANS LA FENÊTRE D'UN MODÈLE (21/11, Channing, sur une single unit : « dès que j'ajoute une lettre ça quitte la modif »).** Cause : la fenêtre d'un modèle ne garde que les véhicules dont marque + modèle égalent sa clé ; à la première lettre changée, le véhicule en quittait la liste et son éditeur disparaissait. Livré (`src/pages/Offres.tsx`) : le véhicule en cours de correction reste dans la fenêtre quoi qu'on tape ; à la fermeture du crayon, la fenêtre suit le véhicule vers son nouveau modèle. Vérifié dans l'app sur une offre de test (FORMENTOR → FORMENTOR VZ), offre supprimée.
- **OFFRES · CATALOGUE ESPAGNE À FOURCHETTES (20/11, Channing : « apprends cette liste dans les offres » — Catalogue_Offres_Espagne_MC_Export.xlsx, 65 lignes, une ligne = une version/plage).** Appris dans `src/lib/offers/parseSupplierFile.ts` : (1) colonnes « Km min / Km max », « Prix min / Prix max » → borne basse dans le champ, fourchette en extras « Fourchette km / prix » (même convention que les lots « de … à … » du 09/11, visible dans l'export Excel) ; (2) l'énergie de la colonne (« Gasolina », « Electrico ») réconciliée avec la désignation (`reconcileFuel`) : HEV, full hybrid, E-Tech, e-Power → HYBRIDE ; Recharge, PHEV, Hyper Hybrid, « 180 e-EAT8 », T8 → HYBRIDE RECHARGEABLE ; hybridation légère (MHEV, 48V, « Hybrid 136/145 e-DCS6 ») reste essence/diesel ; (3) puissance devant la boîte Stellantis (« 2008 180 e-EAT8 ») ; (4) modèle connu écrit sans tiret ni espace (« Xtrail » = X-TRAIL, « C4X » = C4 X) ; (5) sans référentiel, le modèle s'arrête avant HEV / E-POWER / 1.6T / 2.5L / 130T / 7PL / SP / une puissance nue, « Evolution » est une finition ; (6) les « _italiques_ » des équipements nettoyées. Vérifié dans l'app réelle (import, 65 véhicules, modèles C4 X / LEON / KONA / TUCSON / X-TRAIL / 2008…), offre de test supprimée ; les cinq listes précédentes relues sans changement de marque/modèle/énergie.
- **TROIS DEMANDES DE L'ÉQUIPE (20/11, via Channing).** 1. **Pastille « Demandes »** dans le bandeau : le nombre de demandes du site non traitées (statut « nouvelle »), relu toutes les 60 s, à chaque navigation, au retour sur l'onglet et dès qu'une demande change de statut (`useNewLeadsCount`, `src/components/Layout.tsx` ; `countNewLeads`, `src/services/siteLeads.ts`) — pour les comptes qui ont le droit « demandes ». 2. **Glisser-déposer des photos** d'une négociation (`src/components/NegotiationPhotos.tsx`) : la photo prise est insérée à la place de celle sur laquelle on la lâche, les autres se décalent ; les flèches restent. Vérifié sur une annonce de l'Open space (ordre inversé puis remis). 3. **Déclaration d'achat côté vente** (« MC Export vend ») : le cerfa 13751 porte MC Export imprimé en dur en déclarant ; côté vente, le bloc est blanchi et l'acheteur (client) est écrit par-dessus — nom, SIREN en cases, adresse découpée (n°, extension, type, voie), code postal en cases, commune — et MC Export reste dans le certificat de vente (vendeur de la transaction) ; positions mesurées sur le modèle (`drawBuyerAsDeclarant`, `src/lib/renderers/renderDeclarationAchat.ts`) ; le document figure dans la liste côté vente (`DOCS_BY_DIRECTION.sale`) et l'aperçu des champs montre le déclarant. Lettres hors Helvetica (ł, ő…) retirées, texte en capitales.
- **MESSAGERIE · BOUTON « VITRINE » SUR LE FIL (19/11, Channing, sur la première réponse d'une campagne — DS-CAR Dunajská Streda, six T-Cross neufs proposés : « j'aimerais pouvoir avoir accès à leur vitrine via un petit bouton à côté des mails »).** Livré : dans l'en-tête d'un fil (Ada comme Dana), « Vitrine (n) » ouvre la vitrine de la Carte (`ShowcaseModal` : stock, par modèle, best-sellers) du contact rattaché au fil, sinon de la fiche qui porte l'adresse du correspondant, sinon de son domaine (`contactOfThread`, `src/services/agents.ts`). Lecture en « * » : les colonnes du 09/11 (`showcase_unreadable`) manquent encore en prod.
- **VITRINES · UNE CONNEXION COUPÉE EST RÉESSAYÉE (19/11, matin)** — Mission de Channing (13/11) : « lues en entier ». Constat en production : au passage de rattrapage qui a suivi le déploiement des lecteurs slovaques, 7 pages vendeur autobazar.eu en échec « fetch failed » — le site coupe les connexions après une série de requêtes rapprochées ; la lecture des pages ne réessayait que les réponses 429 / 502 / 503 / 504, une connexion coupée arrêtait le relevé. Fait : une erreur de connexion (coupée, refusée, délai dépassé) est réessayée avec les mêmes pauses qu'un 503 (5 reprises, de 5 s à 80 s) ; une page bloquée par Cloudflare et les vraies réponses (404) ne le sont pas. Vérifié : `test/vitrines.test.ts` (connexions coupées sur la première page et la page 2 : 10 voitures sur 10 ; code d'avant : relevé arrêté) ; en production au passage de rattrapage suivant.
- **SLOVAQUIE · SIX LECTEURS : STOCK NEUF ŠKODA, KIA NEUVES, AUTOBAZAR.EU, HEDIN, KIA OCCASIONS, TODOS ; 105 FICHES LUES CHAQUE NUIT (19/11, matin)** — Channing (18/11) : « une fois chaque vitrine ajoutée, il faut apprendre à la lire pour commencer les scrapp quotidiens ». Cause : 102 des 139 fiches slovaques en relevé « off » faute de lecteur. Fait : 6 lecteurs (source que la page utilise elle-même, sans clé ni compte ; filtre de la concession exigé et vérifié voiture par voiture — un identifiant inconnu rend la liste du pays chez Škoda : refus ; total annoncé déclaré), placés avant la règle JSON-LD générique (autobazar.eu était pris pour « datamotive », 0 voiture) ; cœur : date de mise en ligne lisible sur une fiche détail (autobazar.eu), même VIN sur les deux vitrines d'une fiche compté une fois, plafond de fiches par lecteur et arrêt au premier 429 / 503 d'un site. Fiches mises à jour comme dans l'appli (106) : vitrine lisible en premier (ŠkodaPlus, non lisible tant que son certificat est incomplet, passe en vitrine 2), aucune vitrine déjà relevée changée (pas de fausse vente) ; 105 en relevé quotidien, la fiche Toyota Todos Ružomberok en « off » (même site et mêmes voitures que la fiche Todos Ružomberok). Vérifié en direct : autobazar.eu 30 / 30, stock Škoda 29 / 29, Hedin 499 / 499, Todos 97 / 97, Kia neuves 37 / 37, Kia occasions 15 / 15 (enquête : 1 959 Škoda, 765 Kia, 2 593 autobazar.eu, 1 754 Hedin, tous lus en entier) ; tests ; seules les pages de ces plateformes changent de lecteur sur 3 363 pages enregistrées. Restent non lisibles : 7 concessions sans vitrine (stock Škoda vide, page 404), sites propres sans lecteur (araver.sk, katalogaut.sk et 11 autres), ŠkodaPlus (certificat), mercedes-benz.sk (Akamai).
- **VITRINES · DEUX RELEVÉS CROISÉS NE FONT PLUS DE FAUSSES VENTES (19/11, matin)** — Mission de Channing (13/11) : « Ne jamais écraser une valeur connue en base » et pas de faux disparus. Constat en production (4 h 53 UTC) : après un déploiement, le passage de rattrapage du worker et mes « Relever maintenant » des nouvelles fiches ont lu en même temps 7 fiches ; pour BMW Lion Car, partis à la même seconde, le second relevé a marqué disparues les 92 voitures qu'il venait de voir — la règle « vue avant le départ de ce relevé » ne tient pas quand l'autre relevé, parti une seconde plus tôt, réécrit « vue le » avec son heure juste après. Fait : une voiture n'est marquée disparue que si son numéro n'est pas dans CE relevé (mise à jour par fiche et numéro, la clé unique de la table) ; une voiture vue mais réécrite par l'autre relevé reste en stock, le bilan le dit. Réparé par le chemin normal : nouveau relevé de Lion Car après le déploiement, 92 voitures de nouveau en stock (aucune écriture à la main). Vérifié : `test/vitrines.test.ts` reproduit le croisement (code d'avant : 4 sorties sur 4 ; maintenant : seule la vraie absente). Leçon gardée : après un déploiement, les fiches jamais relevées le jour même sont lues par le passage de rattrapage — ne pas les relancer à la main en même temps.
- **VITRINES · RELEVÉ DE NUIT DU 19/11 : BONY, SIPA, SOFIBRIE LUS JUSQU'AU BOUT ; BOÎTE DE 1 767 VOITURES ; ANNÉE DES KIA NEUVES ; NEUVES BMW « NEUE KLASSE » (19/11, matin)** — Mission de Channing (13/11) : « toutes les vitrines sont lues, et lues en entier ». Constats de l'audit de production (3 h 32 UTC) : (1) Bony arrêtée à la page 40 (596 voitures sur 3 385) et SIPA à 1 377 sur 1 650 — la lecture s'arrêtait dès qu'une page apportait moins de voitures NOUVELLES que la première, or le stock bouge pendant la demi-heure de lecture ; (2) Sofibrie arrêtée sur un HTTP 502 passager à la page 41 (520 sur 1 316) ; (3) 1 767 voitures webspark sans boîte, dont la version dit souvent la boîte (« TCT7 », « S tronic », « Geartronic », « BVR6 », « AT8 », « e-DCS6 », « i-MMD », « Hybrid+ », hybride rechargeable) et 138 électriques ; (4) Kia neuves de Hongrie : année 0 % ; (5) sites BMW : les neuves « …-neue-klasse » se recouvraient sous le seul numéro « klasse » (MD-Bavaria 144 lues sur 158). Fait : fin de liste = nombre de CARTES de la page (trois pages sans nouveauté = arrêt signalé) ; 502 et 504 réessayés comme 429 et 503 ; ces mots de version = automatique, électrique sans boîte = automatique ; année-modèle du 10e caractère du VIN (Kia ; contrôlé sur 662 Kia d'autres vitrines : même année 486, un an de plus 121) ; numéro de la carte (« car-id ») quand la fin de l'adresse n'a pas de chiffre, sans changer les numéros déjà en base. Vérifié : `test/vitrines.test.ts` (page reprenant une carte, 502 passager, 12 versions réelles, VIN, deux iX3), en direct MD-Bavaria 158 / 158, Auto Palace 50 / 50 et bavaria bratislava 182 / 182 avec tous leurs numéros. Fait aussi : section 7 de `docs/vitrines-etat.md` (production du 19/11 : 52 fiches complètes sur 95 contre 34 le 13/11 ; trois listes à jour). À constater au relevé du 20/11.
- **SLOVAQUIE · 139 CONCESSIONS VW / AUDI / ŠKODA / BMW / MERCEDES / TOYOTA / KIA DANS LA CARTE, AVEC LEUR GROUPE ET LEUR ACHETEUR ; 37 LUES CHAQUE NUIT DÈS AUJOURD'HUI (19/11, matin)** — Channing (18/11) : « Commence par la Hongrie, si tu es lancé et que tu n'as pas besoin de moi, tu peux enchaîner avec la Slovaquie ». Enquêtes (2, sources : localisateurs Porsche Holding / Škoda, BMW, Toyota Europe, Kia — JSON publics sans clé ; mentions légales, registre, pages équipe) : 77 concessions VW / Audi / Škoda (+ 6 ateliers écartés), 64 BMW / Mercedes / Toyota / Kia (+ 6) ; Auto Palace et Bavaria déjà dans la Carte (fiches de Channing, non modifiées). Fiches : nom « Concession (Groupe) », vitrine réelle de la concession, acheteur VO dans le contact (fonction slovaque traduite, original entre guillemets ; acheteur du groupe propagé), autres interlocuteurs, preuves et sources dans les notes, badge IA, créées comme dans l'appli (compte de test). 37 relevées chaque nuit dès maintenant (Das WeltAuto 13, place de marché VW 3, sites BMW 10, Toyota 14 — occasions + neuves), 102 en relevé « off » jusqu'à leur lecteur (ŠkodaPlus 23, autobazar.eu 17, stock neuf Škoda 14, Hedin 9, Kia 6, Todos 3, sites propres 26 ; lecteurs Škoda, autobazar.eu, Hedin, Kia, Todos en cours). Lecteurs adaptés à la Slovaquie : `dasweltauto` (page de GROUPE : « dealerGroupId + dealerPageId » — Porsche Inter Auto 168/168 au lieu de 0 ; boîte « 6G » / « 7DSG » de la version), `vwgmarket` (au-delà de 100 voitures, découpe par les filtres du site stock / démonstration puis gamme ; page de groupe ; concession sans page = renvoi HTTP 202 refusé ; « 6-st. », « S-tronic », CUPRA, utilitaires « LNF »), `autopalace` (cartes promotionnelles écartées : 55 → 50 / 50 chez Auto Palace ; « Rezervované », « Predané » ; lieu), `bmwused` (bezcakania.bmw.sk : 58/58, 49/49), `pewneauto` (usedcars.toyota.sk 53/53, nove.toyota.sk 48/48, gabarit récent, « Odpočet DPH » = TVA récupérable), énergie « Hybr.B/E ext.nab. » = hybride rechargeable. Vérifié en direct sur les sites réels, tests (`test/vitrines.test.ts`), `npm run gate`. Non lisibles : mercedes-benz.sk (Akamai 403), bmw.sk, slovakiaauto.sk (429), 16 sites derrière un pare-feu d'hébergeur (HTTP 466) ; ŠkodaPlus : chaîne de certificats incomplète côté serveur (Node refuse) — à compléter par l'intermédiaire public DigiCert (décision de Channing : variable NODE_EXTRA_CA_CERTS sur Railway ou certificat dans le code ; jamais de vérification désactivée). À décider : l'adresse de la fiche « bavaria bratislava » lit Bratislava + Trnava (la fiche Trnava est « off » d'ici là).
- **HONGRIE · SEPT LECTEURS DE GROUPES (JP AUTO, AUTENTIK, MBM, DUNA, SCHILLER, PETRÁNYI, LEIER) ; 14 FICHES REMISES SUR LEUR VRAIE VITRINE (19/11, matin)** — Channing (18/11) : « une fois chaque vitrine ajoutée, il faut apprendre à la lire pour commencer les scrapp quotidiens ». Cause : 9 fiches Mercedes en relevé « off » faute de lecteur pour le site de leur groupe, et des fiches limitées à la plateforme de la marque, moins complète (Kia JP Budapest : 0 voiture sur la plateforme Kia, 36 sur le site ; Leier Győr : 22 sur la plateforme BMW, 84 sur le site). Fait : 7 lecteurs (source que la page utilise elle-même, sans clé ni compte : tableau export hasznaltauto, JSON dans la page, appels AJAX / tRPC publics), fiche « export hasznaltauto » pour le km et la boîte qui manquent, garde-fous (page de groupe sans site, lieu inconnu, filtre non appliqué = refus, jamais un stock vide), TVA récupérable « ÁFA-s / Nettó / + ÁFA » ; 14 fiches mises à jour comme dans l'appli : JP Auto ×4, Autentik ×3, MBM, Duna ×2, Schiller, Leier Győr (21 des 22 voitures retrouvées sous leur nouveau numéro, aucune fausse vente), Kia JP Budapest ; Árendás Solymár sans vitrine propre (l'adresse était le stock Mercedes de tout JP Auto, retirée). Vérifié en direct : JP Auto 26/26 et 19/19, Autentik 30/30, MBM 106/106, Duna 64/64, Schiller 163/163 (+ neuves Škoda 31/31), Petrányi 43/43, Leier 84/84 ; tests ; sur 3 251 pages enregistrées, seules celles de ces sites changent de lecteur. À décider par Channing : 7 fiches Kia gardent la plateforme Kia (VIN, mais moins complète à Jászberény, Eger, Petrányi, Hedin) — passer à la liste du site ferait sortir une fois leurs voitures déjà relevées (fausses ventes).
- **HONGRIE · 145 CONCESSIONS BMW / AUDI / VW / ŠKODA / KIA / TOYOTA / MERCEDES DANS LA CARTE, AVEC LEUR GROUPE ET LEUR ACHETEUR ; 6 LECTEURS NOUVEAUX (19/11, nuit)** — Channing (18/11) : « tu cibles toutes les concessions BMW / Audi / Volkswagen / Skoda / kia / Toyota / Mercedes, pour chaque concession tu ajoutes dans la carte la vitrine (le lien réel), dans le nom entre parenthèses le groupe ; pour chaque concession l'acheteur du groupe, sinon de la concession ; apprendre à la lire pour les relevés quotidiens ; toutes les informations sur les voitures, les dates de mise en ligne ». Enquêtes (4, sources : localisateurs officiels Porsche Holding v3, BMW c2b, Toyota Europe, Kia — JSON publics sans clé ; mentions légales, registre, pages équipe) : 32 VW / Audi, 17 Škoda (18 autres déjà présentes par le même site), 36 Toyota, 14 BMW (dont l'importateur, MINI), 27 Kia, 19 Mercedes. Fiches : nom « Concession (Groupe) » ou « (indépendant) », vitrine réelle filtrée sur la concession, acheteur VO dans le contact (fonction hongroise traduite, original entre guillemets ; acheteur du GROUPE propagé d'une marque à l'autre : AutoWallis, Pappas — Schottner Szabolcs « Használtautó felvásárló » —, Schneider, JP Auto, Autófókusz), autres interlocuteurs, preuves et sources dans les notes, badge IA (source « dana »), créées comme dans l'appli (compte de test, droit « carte:edition » contrôlé par la base). Lecteurs : `dasweltauto` (occasions de tout le groupe VW), `vwgmarket` (neuves et démos VW / Audi / VWH / Škoda, turbo-stream React Router), `pewneauto` (Toyota occasions, neuves, Lexus), `bmwused` (occasions BMW / MINI avec DATE DE MISE EN LIGNE et VIN), `kiaosp` (neuves Kia, liste nationale lue une fois, filtrée par concession), `pappas` (Mercedes / Kia du groupe Pappas) ; énergies hongroises classées (Dízel, Gázolaj, hybrides). Vérifié en direct puis en production le 19/11 : groupe VW 1 046 occasions sur 25 vitrines + 88 Škoda (centre de l'importateur 401), Toyota 1 580 voitures sur 36 fiches, BMW 44 / 31 / 0, Kia 36 / 4 / 0, Pappas 147 / 2 / 0 ; prix, km, année, énergie 100 %, boîte 62 à 100 % (le reste par les fiches détail) ; tests ; aucune page déjà enregistrée reconnue par les nouveaux lecteurs. Non lisibles : hasznaltauto.hu (Cloudflare 403 — jamais mis en vitrine : sa page de blocage ferait partir le relevé sur Zyte, payant) — 18 concessions VW / Škoda n'y ont que leurs occasions (leurs neuves / démos sont lues) ; tout mercedes-benz.hu (Akamai) ; Hovány (3) et Mobil Péter : aucune vitrine lisible. En cours : sites de groupe JP Auto, Autentik, MBM, Duna, Schiller, Petrányi, Leier (fiches « arrêtées » d'ici là) ; puis la Slovaquie.
- **HONGRIE · OCCASIONS DU GROUPE VW LUES : LECTEUR DAS WELTAUTO ; ÉNERGIES HONGROISES ET SLOVAQUES (19/11, nuit)** — Channing (18/11) : « tu cibles toutes les concessions BMW / Audi / Volkswagen / Skoda / Kia / Toyota / Mercedes […] une fois chaque vitrine ajoutée, il faut apprendre à la lire pour commencer les scrapp quotidiens ». Cause : en Hongrie, les occasions de toutes les concessions VW, Audi, Škoda, SEAT, CUPRA passent par Das WeltAuto (Porsche Holding) — aucun site de concession n'a sa propre liste — et aucun lecteur ne reconnaissait cette plateforme ; les écrans ne classaient pas « Dízel », « Nafta », « Hibr.B/E külső töltő » et lisaient « Benzin/elektromos » comme électrique. Fait : lecteur `dasweltauto` (API publique que la page appelle, sans clé, filtrée par n° de concession ; prix TTC en forints ; km, 1re immatriculation, énergie, boîte, VIN, puissance, couleur, ex-flotte, garantie, réservé, agence ; TVA récupérable par le filtre du site ; « en ligne au moins depuis » = plus ancien prix de l'historique) ; piège de l'API traité : sans résultat, elle « élargit » la recherche et rend d'autres voitures (toutes celles de Porsche Buda sortaient « TVA récupérable ») → réponse élargie = 0, seules les voitures de la concession gardées ; mots hongrois et slovaques classés. Vérifié en direct le 18/11 : Porsche Buda 80/80, centre Das WeltAuto de l'importateur 401/401, groupe Walter 25/25, page vide 0/0 ; prix, km, année, énergie 100 %, boîte 97 à 100 % ; aucune des 1 668 pages déjà enregistrées reconnue ; `test/vitrines.test.ts` ; `npm run gate`. Suite : les fiches hongroises dans la Carte (enquêtes en cours).
- **VITRINES · POLITESSE : PAS PLUS D'UNE REQUÊTE TOUTES LES 350 MS PAR SITE, POUR TOUS LES LECTEURS ; ÉTAT DES 95 VITRINES ÉCRIT (18/11, soir)** — Mission de Channing (13/11) : « pas plus d'une requête toutes les 350 ms par site » et « ce qui ne peut vraiment pas être lu est listé, avec la raison ». Cause : les lecteurs comptaient leur pause après la réponse, 250 ms pour la plupart, et certains appels suivaient une page sans pause (compteurs du moteur de recherche autrado, formulaire wpcarsync). Fait : plancher commun dans la lecture des pages — chaque requête réserve un créneau par hôte, au moins 350 ms après le départ de la précédente vers le même hôte, fiches détail comprises ; et `docs/vitrines-etat.md` : les 95 fiches dans une seule liste chacune (64 lues en entier, 14 en partie avec ce qui manque et pourquoi, 17 non lisibles avec la raison), avant / après, adresses à changer, fréquences à réactiver, décisions. Vérifié : `test/vitrines.test.ts` (créneaux 0 / 350 / 600 ms, trois requêtes de suite ≥ 700 ms) ; en direct, durées inchangées (Le Bon Plan Auto, Škoda Nantes : 8 s) ; classement des 95 fiches contrôlé par script. À constater : relevé de nuit du 19/11, section 7 du document.
- **VITRINES · BOÎTE DES NEUVES SIPA, SOFIBRIE, EDEN, BONY : LA VERSION PRIME SUR LE JSON-LD (18/11, soir)** — Mission de Channing (13/11) : « pour chaque voiture relevée on a prix, km, année, énergie et boîte ». Cause : le JSON-LD de ces vitrines webspark, devenu ce soir la source de leur boîte, met « Manuelle » par défaut — sur 148 voitures enregistrées, 14 dont la version dit l'inverse (Clio et Symbioz « full hybrid E-Tech 160 », Espace E-Tech 200, Sandero « Eco-G 120 auto »). Fait : boîte = étiquette de la carte, sinon la version, sinon le JSON-LD ; la version lit aussi « full hybrid », « E-Tech », « e-Power » et une puissance suivie de « auto » (jamais « Clim Auto ») — vaut aussi pour Vikings (openflex) et DMD (catalogpager). Vérifié : la page Bony du 18/11 servie au lecteur du dépôt, 15 / 15 automatiques au lieu de « Manuelle » ; aucun cas inverse sur les 148 ; `test/vitrines.test.ts`. Reste : 2 Dacia « hybrid 155 » restent « Manuelle » (« hybrid + nombre » ne dit pas la boîte d'une marque à l'autre).
- **VITRINES · ALLEMAGNE : AUTEXX, MFH, VOETS, BLEKER, BIERSCHNEIDER LUS EN ENTIER ; UNE VITRINE QUI CHANGE TOUS SES NUMÉROS NE FAIT PLUS DE FAUSSES VENTES (18/11)** — Mission de Channing (13/11) : « toutes les vitrines sont lues, et lues en entier ». Constats sur les sites réels : (1) `autrado` — Autexx : année 0 %, km 78 % (ni immatriculation ni km 0 sur la carte) ; MFH : tout à 0 % (aucun picto sur ses cartes, prix « 12.290,&ndash; € » non lu) et relevé coupé à 3 785 voitures sur 17 726 annoncées → lecture jusqu'au total annoncé (page incomplète relue, jamais d'arrêt), prix de la donnée structurée de la carte, énergie / boîte / année / km par le moteur de recherche du site (formulaire public, compte par valeur, liste relue filtre par filtre, plus grosse valeur déduite et contrôlée) ; (2) `wpcarsync` — Voets lu à 20 voitures sur 2 261 (le paramètre de page est « wpcsp ») et énergie fausse (la dernière carte lisait le formulaire de filtres) → pagination jusqu'au total, énergie par le filtre du site ; (3) `shopware` — Bleker : 305 voitures sur 3 438 (tri du site instable, 12 par page) → 100 par page, deux tris réunis, état « Lagerwagen » gardé ; (4) Bierschneider a refait son site le 18/11 (l'ancienne adresse redirige vers une page 404) → lecteur `cfdnext` (API publique de la page, sans clé), détecté avant la règle JSON-LD générique ; (5) le nouveau site numérote autrement : aucun numéro commun avec les 6 318 voitures en base — le premier relevé aurait compté ≈ 6 300 fausses ventes. Règle de classe dans le relevé : quand moins de 5 % des voitures connues sont revues sous leur numéro (relevé complet), chacune est cherchée sans ambiguïté par VIN, puis marque + km + année (occasions), puis titre + prix ; retrouvée, elle garde sa ligne, sa première vue et son historique de prix sous le nouveau numéro. (6) Écrans : « Autogas » (MFH) et « Etanol » classés. Vérifié en direct le 18/11 avec le code du dépôt : Autexx 714/714 (km, année, énergie, boîte 100 % ; 714 des 734 numéros en base retrouvés) ; MFH, échantillon Toyota 228/228, les 5 champs 100 % (complet par l'enquête : 17 726 / 17 726) ; Voets 2 261/2 261 (prix, km, énergie 100 %, boîte 99 %, année 79 % = neuves non immatriculées) ; Bleker 3 438/3 438 (prix, km, énergie, boîte 100 %, année 88 % = Lagerwagen neuves ; 302 des 305 numéros retrouvés) ; Bierschneider, nouvelle adresse, 6 416/6 416 (prix, énergie, boîte 100 %, VIN 97 %, km et année 84 % = neuves) et, contre la base en lecture seule, 5 631 des 6 318 voitures retrouvées sous leur nouveau numéro (687 sorties au lieu de 6 318) ; `test/vitrines.test.ts` (reprise simulée) ; `npm run gate` passe. Non lu, à décider par Channing : le prix d'Autexx (« Nach Login » à l'écran, présent dans le code de la fiche). Reste à Channing : adresse de Bierschneider → https://www.bierschneider.de/fahrzeuge/ ; MFH dure désormais ≈ 40 min par relevé (hebdomadaire conseillé) ; MFH range ses 8 397 neuves sans immatriculation dans l'année en cours, comme son moteur de recherche — elles prennent cette année.
- **VITRINES · ALLEMAGNE, ESPAGNE, PAYS-BAS, BELGIQUE : J.W. HANDELSGESELLSCHAFT, AUTOHAUS KELLER, OCASIONPLUS ×3, BESTELBUS / KLEYN, VAN MOSSEL DENDERMONDE LUS (18/11)** — Mission de Channing (13/11) : « un lecteur pour chaque site qui est réellement une vitrine de stock », et pour les autres la raison. Cause : 13 fiches jamais relevées (« site vitrine non reconnu », ou adresse qui ne mène pas au stock). Fait : 5 lecteurs, chacun sur la source que la page utilise elle-même, sans clé ni compte, 350 ms entre deux requêtes : `audaris` (J.W. : API publique du widget audaris), `carlution` (Keller : JSON du CMS avec le cookie de session de la page ; tris réunis, 346/347 avec un seul), `ocasionplus` (flux RSC Next.js, une concession à la fois, prix comptant ; tris réunis), `kleynvans` (Bestelbus : cartes + JSON « load-more-results », énergie par le filtre du site), `autralis` (Van Mossel Dendermonde : GraphQL public du site de stock, trois agences). Vérifié en direct le 18/11 avec le code du dépôt : J.W. 765/765, Keller 347/347, OcasionPlus La Maquinista 205/205, Las Rozas 216/216, Séville 140/140, Van Mossel Dendermonde 391/391 — les 5 champs à 100 % ; Bestelbus 625/625 (km 99 %, énergie 99 %, boîte 98 % : arrivages pas encore inspectés et remorques, rien sur la fiche non plus ; prix hors TVA, dit dans le bilan) ; aucune des 1 668 pages enregistrées d'autres sites n'est captée. Non lisibles, avec preuve du 18/11 : Gw-Deutschland (portail réservé aux revendeurs, connexion obligatoire), DB Autohaus Maintal (moteur Elastic dont la clé est dans la page : interdite par la règle de la mission), DOSCH (mobile.de répond 403 et pas de site propre ; sa page AutoScout24 se lit, 163 voitures — plateforme, à décider), AUTO1 España (plateforme réservée aux professionnels), MEKRE (aucune adresse). Reste à Channing : changer les adresses — Bestelbus.nl et Kleyn Vans (même entreprise, même stock ; kleynvans.nl en erreur 522) → https://www.bestelbus.nl/nl/voorraad ; OcasionPlus Las Rozas → https://www.ocasionplus.com/concesionarios/las-rozas-madrid ; OcasionPlus Sevilla Centro → https://www.ocasionplus.com/concesionarios/sevilla (seul centre dans la ville, à confirmer) ; Van Mossel Dendermonde → https://stock.vanmossel-mertens.be/nl/aanbod-wagens/.
- **VITRINES · RELEVÉS ARRÊTÉS : DOMINGO ALONSO, AYVENS, SONAUTO, BENNIE WILMINK DEVIENNENT LISIBLES ; 9 CONTACTS QUI NE SONT PAS DES VITRINES (18/11)** — Mission de Channing (13/11) : « un lecteur pour chaque site qui est réellement une vitrine de stock », et pour les autres la raison. Cause : 14 contacts de la Carte avaient un relevé arrêté, faute de lecteur ou de page de stock. Constat sur les sites réels : 9 ne vendent pas de stock en ligne (AUTOLITY, Internal cars, Avis France : plateformes réservées aux professionnels ; Ribes : export aux seuls professionnels ; Fleetcom : services, aucune annonce ; Agilauto : LLD / LOA seulement ; Rent A Car, First Location, FlexiFleet : loueurs) ; 5 en vendent, sur 4 sites. Fait : `acaicms` (Domingo Alonso ×2, même stock : la page n'en montre que 21 et le « Ver más » exige un jeton, non utilisé ; le site applique les filtres prix / km de l'adresse et affiche leur compte → lecture par tranches) ; `carmarketb2c` (Ayvens France : le catalogue grand public embarque toute la réponse de son API dans la page, une requête, sans clé) ; `vgrf` (Sonauto, 93 concessions : reconnu mais 0 voiture lue — classes avant « ListeNewVoiture », liens relatifs, ordre instable → découpe et liens corrigés, relecture triée par prix puis par km, réunies) ; `dtcvm` variante « vm-next » (Bennie Wilmink : page vide, API à clé non utilisée → plan du site + JSON-LD de chaque fiche ; seulement sans `initialHits`, les sites dtcvm déjà lus ne changent pas). Vérifié en direct le 18/11 avec le code du dépôt : Ayvens 402/402, Škoda Nantes (non-régression vgrf) 120/120 ; par l'enquête, même code, même jour : Domingo Alonso 1 872/1 872, Sonauto 5 759/5 760, Bennie Wilmink 241 occasions (377 fiches au plan du site, toutes lues) ; aucune des 1 668 pages enregistrées d'autres sites n'est captée. Reste à Channing : saisir les adresses dans la Carte (domingoalonsoocasion.com/coches/ pour les deux fiches Domingo Alonso, sonauto.fr/voitures-occasions?limit=96 pour VGRF, used-cars.ayvens.com/fr-fr/catalog?financetype=cash pour Ayvens) et réactiver la fréquence des 5 fiches (hebdomadaire conseillé pour Sonauto et Bennie Wilmink : 5 à 6 min par relevé).
- **VITRINES · 5 VITRINES FRANÇAISES JAMAIS LUES ENFIN LUES : AUTOSPHÈRE, AUTO BRASS, SELLENS, DE WILLERMIN, SCALA, LE BON PLAN AUTO (18/11)** — Mission de Channing (13/11) : « un lecteur pour chaque site qui est réellement une vitrine de stock ». Cinq lecteurs nouveaux, chacun sur la source que la page utilise elle-même, sans clé ni jeton : `autosphere` (API du site /api/stock/vehicles ; les paramètres de l'adresse décident du périmètre — /recherche = tout le réseau Autosphère, 16 758 voitures, ?dealer_brand=Mercedes = les concessions Mercedes, 912), `carsearchwp` (Auto Brass : API REST de l'extension car-search-plugin), `stocklisting` (Sellens, De Willermin : cartes ASP.NET + fiche détail pour la boîte de De Willermin), `sfxlisting` (SCALA : lecture par le prix, l'AJAX à nonce n'est pas utilisé), `infinit` (Le Bon Plan Auto : API publique de l'éditeur). Vérifié en direct le 18/11 avec le code du dépôt : Le Bon Plan Auto 515/515, Sellens 1 590/1 590 (1 218 voitures et utilitaires avec ?segments=1&segments=2), De Willermin 885/885, SCALA 1 107/1 107, Auto Brass 1 724/1 724, Autosphère Mercedes 912/912 ; aucune des 1 401 pages déjà enregistrées d'autres sites n'est captée. Non lisibles sans clé (règle de la mission) : HESS et Groupe Chopard (Algolia, clé dans la page), CARIZY (Algolia ou GraphQL à jeton signé).
- **VITRINES · FRANCE : SIPA, SOFIBRIE, EDEN, BONY, VIKINGS, ŠKODA NANTES, HECQUET LUS EN ENTIER (18/11)** — Mission de Channing (13/11) : « toutes les vitrines sont lues, et lues en entier ». Constats sur les sites réels : (1) `webspark` (SIPA, Sofibrie, Eden, Bony) : boîte 0 % — leurs cartes « compactes » n'ont pas l'étiquette (Cobredia, carte complète, était à 100 %), mais chaque page porte un JSON-LD une voiture par carte (boîte, énergie, km, année, prix, VIN) ; et Sofibrie était lu à 286 / 1 316 (liens « &amp;page= » non lus), Bony plafonné à 150 pages (1 950 / 3 193) → total annoncé lu, pagination jusqu'au total ; (2) `openflex` (Vikings) : énergie 62 %, boîte 75 % — ligne lue par position (« 2026 / Essence » des neuves, « Essence / Electrique » des hybrides) → lecture par forme, boîte sur la fiche détail ; (3) `vgrf` (Škoda Nantes) : « Rob double embray » non lue (boîte 32 %) ; (4) `yooflex` (Hecquet) : la liste change d'ordre à chaque requête — 194 voitures lues sur 286, 72 faux disparus → lecture par tranches de prix / km tenant sur une page ; (5) DMD : « A Var Continu » = automatique, « Creative » n'est plus un « EAT » ; (6) une électrique annoncée « Manuelle » est comparée comme une automatique. Vérifié en direct le 18/11 avec le code du dépôt : Eden 49/49, Škoda Nantes 120/120, Hecquet 286/286, tous les champs à 100 % ; Vikings 1 784/1 784, énergie 100 %, boîte 76 % (le reste par les fiches, 200 par nuit) ; page 1 de SIPA, Sofibrie, Bony : boîte 13/13, 13/13, 15/15, totaux 1 650 / 1 316 / 3 385. Coût : Bony ≈ 226 pages, Sofibrie ≈ 102 (MotorK espace ses réponses) — relevé de nuit plus long. `test/vitrines.test.ts`.
- **VITRINES · PAYS-BAS : LOUWMAN, CENTURY, EMIL FREY, PON LUS EN ENTIER ; PRIX VAN MOSSEL ; PLUS DE FAUX DISPARUS (18/11)** — Mission de Channing (13/11) : « toutes les vitrines sont lues, et pour chaque voiture on a prix, km, année, énergie et boîte ». Constats sur les sites réels : (1) Louwman (`cmsms`, boîte 0 % sur 3 873) : la carte ne la porte pas, mais le formulaire filtre par « Transmissie » et ces filtres partagent tout le stock → une passe par boîte, aucune fiche ; (2) Century, Emil Frey (`datamotive`) et Pon (`dmapi`) : km, année, énergie, boîte à 0 % — l'API publique Datamotive (sans clé) ne les rend qu'avec `attributes[]` ; pire, le tri instable du site coupait les relevés : Emil Frey lu à 153, 541, 1 562 voitures sur ≈ 4 500 (des milliers de faux « disparus »), Century 702 / 1 176 le 15/11 → `scrapeDatamotiveApi` : lecture complète par l'API, une page sans voiture nouvelle n'arrête plus, un second tri complète, identifiants inchangés ; (3) Van Mossel : la règle de carte du 13/11 prenait la REMISE pour le prix (171 voitures de 2022+ à moins de 10 000 €, ID.7 à 7 610 € au lieu de 52 990 €) → prix structuré de la charge Nuxt de la page, remise et prix barré ôtés ; (4) dans le relevé, pour tous les lecteurs : moins de 95 % du total annoncé lu → aucune voiture marquée disparue ; un prix qui fait plus que tripler d'un relevé à l'autre = l'ancien était faux, il sort de l'historique. Vérifié en direct le 18/11 avec le code du dépôt : Pon 664/664, Century 1 164/1 164, Louwman 3 852/3 868 (écart = lignes répétées par le site), tous les champs à 100 %, identifiants en base retrouvés (645/658, 1 126/1 131, 3 784/3 832 — le reste = ventes du jour) ; Van Mossel page du jour 22 prix sur 22 ; `test/vitrines.test.ts`. À constater au relevé de nuit : Emil Frey ≈ 4 500 voitures, les faux disparus reviennent en stock.
- **VITRINES · ITALIE ET PAYS-BAS : ANNÉE, ÉNERGIE, KM, NEUVES EXPLIQUÉES (18/11)** — Mission de Channing (13/11) : « toutes les vitrines inscrites dans la Carte du réseau sont lues, et pour chaque voiture relevée on a prix, km, année, énergie et boîte ; ce qui ne peut vraiment pas être lu est listé, avec la raison ». Constats sur les pages réelles (13/11 et 18/11) et corrections, une par lecteur : (1) Jazzoni Appia / Romana Auto (`datamotive`, année 0 %) : le JSON-LD de la liste porte `dateVehicleFirstRegistered`, non lu → `ldCarYear` (adresse, puis 1re immatriculation, puis modelDate) : 42/42 et 11/11, aucune année changée chez Century / Emil Frey ; (2) DUTCH Vans (`dutchvans`, énergie 0 %) : la carte n'a pas l'énergie, le JSON-LD de la même page oui → `ldFuelByUrl` : 24/24 le 18/11, 362/362 le 13/11 ; (3) Gruppo Bossoni (`vehiclelistapi`, km 48 %, année 55 %) : pas une lecture ratée — 45 % du stock est neuf (« nuovo », non immatriculé : le site masque km et année) et des « km 0 » n'ont pas de km publié ; les voitures « Veicolo in arrivo » passent en « attendue » et le bilan du relevé dit ce que le site ne publie pas ; (4) Gruppo Ghedini (`rswusato`, km 62 %) : « Km Zero » écrit à la place du nombre → 0 ; et 4 voitures n'apparaissaient sur aucune page (tri par prix sans départage) → liste complétée par l'API WordPress publique du site (sans clé), absentes lues sur leur fiche : 230/230 ; (5) Auto Centrum Krimpenerwaard (`autodata`, énergie et boîte 0 %) : la fiche détail les porte → `readAutodataDetail` dans les fiches détail (200 par relevé, le reste au suivant) ; (6) Auto Smeeing (`dvnl`, prix 66 %) : les voitures sans prix affichent « Op aanvraag » (JSON-LD `price: 0.00`) — absents sur le site, dit dans le bilan. Vérifié sous tsx avec le code du dépôt sur les pages du 18/11, `test/vitrines.test.ts` (extraits réels), tsc du worker sans erreur ajoutée. À constater : relevé de nuit (Krimpenerwaard complet en deux nuits).
- **VITRINES · LES ÉCRANS LISENT LES ÉNERGIES ET BOÎTES ESPAGNOLES, ITALIENNES, ALLEMANDES (14/11 nuit)** — Mission de Channing : « toutes les vitrines inscrites dans la Carte du réseau sont lues, et pour chaque voiture relevée on a prix, km, année, énergie et boîte ». Constat de l'audit (valeurs réelles en base, voitures en stock) : 11 428 voitures avaient une énergie que les comparaisons ne savaient pas classer — Flexicar « Híbrido no enchufable » ×8 297, « Híbrido enchufable » ×1 831, « Electra » ×630, « GLP » ×357 ; « Ibrida » ×155, « Erdgas », « Metano », « Hibrido », « E85 » — et 55 boîtes (« Autom. 7-Gang », « A Var Continu », « Rob Double / Simple Embray »). Ces voitures n'entraient dans aucune comparaison de « Vitrines de nos clients ». `fuelFamily` / `gearboxFamily` sortent dans `src/lib/vehicleFamilies.ts` (pur, testable, réexportés) et lisent ces mots. Vérifié : les 20 énergies et 8 boîtes réelles classées dans `test/vitrines.test.ts` ; `npm run gate` passe.
- **VITRINES · FICHES DÉTAIL POUR TOUS LES LECTEURS, AUCUNE VALEUR CONNUE EFFACÉE (14/11 nuit)** — Même mission. Cause : la lecture de la fiche détail (13/11) ne servait qu'à la boîte du groupe DMD, et seule la boîte était protégée — une liste qui ne donne pas l'énergie, le km, l'année ou le prix effaçait la valeur connue en base. Fait : `DETAIL_READERS` (par lecteur : les champs que sa fiche rend et sa lecture), nouveaux véhicules d'abord, 200 fiches par relevé, 350 ms entre deux, une à la fois, jamais par Zyte, une valeur de la liste jamais remplacée, une ligne `[DEALER_STOCK] fiches détail : n lue(s)…` par relevé et un avertissement dans le relevé quand il en reste ; vitrine 2 relue avec son propre lecteur ; à l'enregistrement, boîte, énergie, km, année et prix gardent la valeur connue quand la liste ne les donne pas (un prix « sur demande » / « bientôt » reste absent). Vérifié : `test/vitrines.test.ts` (base et fiches simulées : valeurs gardées, nouveaux lus d'abord, fiche 404 sans échec du relevé, vrai changement de prix enregistré) ; tsc du worker : les 6 erreurs préexistantes de `dealerStock.ts`, aucune ajoutée ; déployé à 0 h 33, avant le relevé de nuit.
- **DANA · CAMPAGNE DEPUIS LA CARTE (19/11, Channing : « dans DANA, j'aimerais qu'on puisse contacter les concessions de ces groupes, et qu'on ait juste les e-mails à appuyer "envoyer", pour chaque e-mail bien cibler le contact, la marque… contacter à grande échelle, chaque e-mail adapté, on appuie sur envoyer à la chaîne et on attend les retours ; qu'on choisisse par pays et par marque » ; « les envois doivent se faire manuellement, on enchaîne les mails, on relit avec la traduction à côté, et on envoie ; pas d'appel à un call, juste une ouverture à la discussion »).** Livré : onglet « Campagne » de Dana (`src/components/agents/Campagne.tsx`) en trois temps — 1. Choisir : pays, marques (lues sur les vitrines relevées, `brandsOfContacts`), contacts de la Carte avec e-mail (ceux déjà en discussion signalés et décochés), consignes à Dana, « Préparer N brouillons » (`queueCampaign` : tâches « premier_mail » de 5 contacts avec `params.campagne {id, pays, marques, consignes}`) ; 2. Relire et envoyer : un mail après l'autre, texte corrigeable dans la langue du pays et traduction française côte à côte, points à vérifier, « Envoyer » (= validé → boîte d'envoi : horaires, écart, plafond du jour), « Passer », « Refuser » ; 3. Suivi : état de chaque mail et retour reçu (répondu + intention, rebond, absence, stop, sans réponse depuis n j), par campagne, « ouvrir le fil ». Worker : `worker/agents/carteCampaign.ts` (`draftContactMail` : fiche `network_contacts`, marques et modèles en stock, marques visées en tête, nos véhicules des mêmes marques sans prix, nom/fonction séparés, langue par pays — HU/SK/CZ/PL/PT/RO ajoutés à `LANG_OF_COUNTRY` —, `callClaude` Opus + `checkCampaignMail` (garde-fous de Dana + « propose un appel ou un rendez-vous »), fil rattaché au contact + message « à valider » avec `ai_notes.campagne`) ; prompt pur `CARTE_CAMPAIGN_SYSTEM` / `carteCampaignPrompt` (`src/lib/agents/firstMail.ts`) : les deux sens (fournir, reprendre pour la France), une question d'ouverture, ni appel ni rendez-vous. Ignorés : sans e-mail, « ne plus contacter », fil déjà ouvert avec l'adresse ou le contact. Plafond de Dana passé à 40/jour (Réglages). Pas de migration : la tâche réutilise le kind « premier_mail ». À suivre : relances automatiques des sans-réponse (non demandé) ; les jours d'envoi de Dana (mardi–jeudi et dimanche) sont ceux des Réglages.
- **CARTE · AUTO PALACE : DATE DE MISE EN LIGNE PAR LE PLAN DU SITE (18/11, suite)** — Channing : « on n'a pas les dates de mise en ligne dans le scrape ? ». Ni la carte ni la fiche ne la donnent (les seules dates de la fiche sont des avis clients et « ponuka platí do ») ; le plan du site (sitemap.xml) porte un <lastmod> par fiche véhicule, réparti de septembre à aujourd'hui (pas une régénération uniforme) : c'est une dernière modification, donc « en ligne au moins depuis ». Prise comme mise en ligne quand elle est dans le passé (jamais la date du jour), l'âge n'est jamais surestimé ; sinon première vue par ADA. Vérifié en direct : 30 fiches datées sur 55 (les 25 autres modifiées aujourd'hui).
- **CARTE · VITRINE AUTO PALACE BRATISLAVA (SK) LUE (18/11)** — Channing : « apprends cette vitrine dans la carte avec la pagination ». Lecteur `autopalace` (CMS maison « locator version2 », reconnu par `data-domain-code` + cartes « cell slice-N item » + tag VIN) : lien /ponuka-vozidiel/<slug>-<vin>-<id>, prix « Zvýhodnená cena » (sinon cenníková), tags registration (« 12/2025 » ou « nové vozidlo »), mileage, fuel, power (« 285 kW (388 PS) »), VIN ; « Počet záznamov », 15 par page, pages « /page:N » par `paginate` ; marque et modèle par le dataLayer de la carte (« BMW radu 3 » = Série 3), repli sur le titre (neufs sans dataLayer, « unknown » pour MINI / VW), codes BMW « 218d / 530e / M135i » ramenés à leur Série ; boîte sur la fiche (« Prevodovka: Automatická ») via DETAIL_READERS. Vérifié en direct : 55 véhicules sur 5 pages (50 annoncés + l'offre du popup), prix / km / énergie / ch / VIN sur 100 %, année sur les 50 immatriculés, boîte lue sur une fiche. La liste « jazdené » du site mêle neufs, démos et occasions (tag « nové vozidlo » = année vide). Recherche groupe : Auto Palace Bratislava s.r.o. appartient au néerlandais AutoBinck (La Haye, 1907) ; groupe Auto Palace = Prague (3 sites), Brno, Bratislava (2 agences : Vajnorská BMW/MINI et Panónska toutes marques, « Auto Palace Panónska s.r.o. », stock sur autopalace.sk — autre plateforme, non lue). Acheteur occasion (výkup) Vajnorská : Tomáš Ožvald ; Panónska : Rudolf Angermayer ; chef VO Vajnorská : Vladimír Soták ; Panónska : Peter Keseli.
- **OFFRES · « MODIFIER POUR TOUS » SOUS FILTRES (18/11, suite)** — Channing : « modifier pour tous, mais uniquement ceux qui correspondent aux filtres, donc les 10 et non les 86 ». La correction d'un critère pour un modèle (`correctModel`) ne touche plus que les véhicules qui passent les filtres de sélection ; le bouton devient « Modifier les n filtrés » quand un filtre réduit le modèle, « Modifier pour tous (N) » sinon.
- **OFFRES · FILTRES AUSSI DANS LA FENÊTRE D'UN MODÈLE (18/11, suite)** — Channing : « j'ai filtré par électrique mais encore plein de modèles qui ne le sont pas » : la fenêtre ouverte en cliquant un modèle (« X1 ») listait tous ses véhicules, filtres ignorés. Elle suit désormais les mêmes filtres que les cartes, avec la mention « filtres actifs : n sur N » ; « Tout retenir / Aucun » y agissent sur les filtrés ; « Modifier pour tous » reste sur le modèle entier et l'affiche.
- **OFFRES · FILTRES DANS LA SÉLECTION (18/11)** — Channing : « dans la sélection, ajoute la possibilité de choisir filtres : carburant, année, km, etc. ». Ligne de filtres sous la barre de l'onglet Sélection : carburant et boîte (valeurs présentes dans l'offre), année min / max, km max, prix max (dans la base d'affichage de l'offre), TVA récupérable ou sur marge. Ils s'appliquent aux deux vues (par modèle, liste complète) et bornent les actions de masse : « Tout retenir » devient « Retenir les N filtrés », « Aucun » devient « Aucun des filtrés », la case d'un modèle ou d'une marque ne touche que ses véhicules filtrés ; compteur « N / total · n retenus » et « Effacer » ; filtres remis à zéro en ouvrant une autre offre. Vérifié dans l'app réelle sur l'offre BMW (344 véhicules).
- **OFFRES · LISTE MARCHAND BMW / MINI LUE (18/11)** — Channing : « apprends cette liste » (344 véhicules d'un groupe BMW alsacien : Site, Immatriculation, Date de MEC, VIN, Marque, Modèle, Version, Énergie, Boîte, Km, Couleur, Garantie, Provenance, TVA récupérable, FRE estimé / réel, Prix de vente TTC, SOH). La lecture passait déjà (en-têtes français), mais : « Diesel/Micro-Hybride » et « Essence/Micro-Hybride » sortaient HYBRIDE (72 véhicules) — l'hybridation légère annoncée avec son carburant donne désormais le carburant de base ; une ligne BMW sans modèle (« 316D 122ch Berline ») donne « SERIE 3 » ; « MINI Mini 5 Portes » perdait son modèle (la marque retirée en tête du modèle alors qu'elle EST un modèle) ; « iX » devenait « iX1 » par la résolution des codes — réservée désormais aux vrais codes (quatre lettres, « 2SER », ou en-tête « code » / MODL). Couleurs : « métal » et « metalisee » lus comme métallisé, chiffres romains gardés (« Melting Silver III » → « Argent Melting III »). Vérifié sous tsx : 344 lignes, 13 sans prix (prix à 0 dans le fichier, laissées vides), TVA oui/non lue (290 / 54, prix TTC sur marge pris tel quel), boîtes 330 auto / 14 manuelles, « Alpinweiss » → « Blanc Alpin », « Saphirschwarz métal » → « Noir Saphir métallisé » ; listes SY, loueur et ID. Buzz inchangées. Laissé tel quel : « Total FRE réel » reste en extras (le FRE estimé est pris en dommages).
- **OFFRES · COULEURS ENTIÈRES ET BITONS (18/11)** — Channing (liste ID. Buzz) : « les couleurs ne sont pas entières » : « Bitono Blanco Candy / Bay Leaf Green » sortait « Blanc ». La traduction réduisait toute couleur à sa famille (premier segment avant la barre, un mot de couleur reconnu → « Blanc », « Bleu métallisé »). Réécrite : le NOM COMMERCIAL est gardé, seuls les mots de couleur et de finition sont traduits et mis en tête (« GRIS PLATINIUM MÉTALLISÉ » → « Gris Platinium métallisé », « Starlight Blue » → « Bleu Starlight », « SAPHIRSCHWARZ MÉTALLISÉ » → « Noir Saphir métallisé ») ; un biton (bitono, bicolor, two-tone, zweifarbig…) garde ses deux teintes, chacune traduite, « bicolore » / « two-tone » en fin ; l'intérieur après la virgule reste exclu, une couleur inconnue reste telle quelle. Vérifié sous tsx sur 21 libellés réels des listes de ces dernières semaines (espagnols, suédois, allemands, anglais) et sur les 16 ID. Buzz : « Blanc Candy / Vert Bay Leaf bicolore », « Blanc Candy / Rouge Cereza bicolore », « Blanc Candy / Bleu Starlight bicolore ».
- **OFFRES · LISTE ID. BUZZ (MARQUE RÉPÉTÉE DANS LE MODÈLE) LUE (18/11)** — Channing : « apprends cette liste sur ADA » (16 ID. Buzz neufs, colonnes Make / Model / Variant / EQ / Colour / Price net / Quantity, VIN, km, date, lieu et dommages vides). Le modèle sortait « VOLKSWAGEN ID. » : la colonne Model porte toute la désignation marque comprise (« Volkswagen ID. Buzz e-Motion 7 plazas Batalla Corta 79 kWh ») et la marque n'était retirée que lorsqu'elle manquait en colonne. Correction de classe : marque en colonne ET répétée en tête du modèle ou de la version → retirée des deux (via `splitBrand`, alias « VW » compris). Vérifié sous tsx : 16 véhicules, modèle « ID. BUZZ » (avec et sans référentiel), électrique, automatique, prix HT 38 900–41 100 €, couleurs bitons ; listes SY et loueur toujours lues (173 et 8 lignes, zéro avertissement). Absents du fichier, donc vides : VIN, kilométrage, date, lieu, dommages — ce sont des neufs.
- **OFFRES · EN-TÊTES EN CODES DE L'EXPORT LOUEUR RÉEL (18/11, suite)** — Channing : « les modèles sont mal appris, on a le carburant » (BMW « 216 », « XDRIVE30E », Citroën « PURETECH »…). Preuve en base : le fichier importé dans l'app (« Sélection Stock VO Enterprise.xlsx », 738 véhicules) n'est pas la version nettoyée reçue le matin — ses en-têtes sont des codes : IMMAT, YR-P, MAKE, MODL, F, VERSION, OPTIONAL EQUIP, EXT COLOUR, KM, TTC, LIVRAISON, PARCS. MODL, F, YR-P, LIVRAISON et PARCS tombaient en « ignoré », le modèle était donc deviné dans la version. En-têtes ajoutés : MODL / MDL = modèle, F / CARB / NRJ = énergie, YR-P / YR = millésime-période, LIVRAISON / DELIVERY = frais, PARCS / COMPOUND = lieu. La correspondance enregistrée de l'offre existante (colonnes « ignorées ») cède à la nouvelle lecture au « Relire le fichier » (règle du 22/09), sans rien recréer. Vérifié sous tsx sur un fichier reconstitué à l'identique depuis les échantillons enregistrés : 8 lignes, Série 2, X3 rechargeable, C3, Transit Custom diesel, Daily, Sportage, Qashqai, Clio — modèles, énergies, millésimes, frais et lieux lus.
- **OFFRES · LISTE LOUEUR « MC EXPORT » EN CODES LUE (18/11)** — Channing : « apprends cette liste pour les offres » (22 véhicules, tout en codes). Avant : « Immatriculation » prise pour une date (plaques « HD-145-RR » vides), « Modèle (code) » pris pour la version (la vraie colonne Version partait en extras), marques en codes (CITR, HYUN, IVEC, MAZD, NISN) et modèles en codes (2SER, TRCU, TRNS, DUCA, TUCS, DAIL, SPOR, QASH, SPST) gardés tels quels, « Période (code) » « 25-2 » ignorée, énergie « P » non lue, « xDrive30e » lu essence. Corrections de classe : un en-tête « Immatriculation » seul est tranché par ses valeurs (plaques → plaque) ; « Modèle (code) » = le modèle ; `resolveBrandCode` (code de 3-4 lettres → marque connue qui commence par le code, table de secours, puis sous-suite : NISN → NISSAN) ; `resolveModelCode` (« 2SER » → Série 2 ; sinon modèle connu de la marque dont le nom compact commence par le code — TUCS → Tucson — sinon sous-suite la plus courte — TRCU → Transit Custom, SPST → Space Star) ; « Période » « 25-2 » / « 2025-Q2 » → millésime, période gardée en extras ; code énergie P = essence, D = diesel quoi que dise la ligne (EcoBlue MHEV) ; « xDrive30e », « 330e », « 300 de » = rechargeables (jamais devant un tiret) ; chevaux après EcoBlue, T-GDI, CRDi, Power, DIG-T, MIVEC ; « AT » seul = automatique ; options séparées par « ^ » rendues lisibles. Vérifié sous tsx avec un référentiel de test : 22 véhicules, marques et modèles résolus, X3 30e en rechargeable, Transit Custom diesel ; liste SY d'hier toujours à 173 lignes sans avertissement. À confirmer dans l'app : la résolution des codes modèle s'appuie sur le référentiel réel (libellés « Serie 2 », « Transit Custom », « Space Star »).
- **OFFRES · LISTE ESPAGNOLE « SY » LUE EN ENTIER (17/11)** — Channing : « apprends à lire cette liste » (173 Citroën / Peugeot / Opel, même fournisseur que Vigo). Les en-têtes passaient déjà grâce aux règles du 16/11, mais : colonne « Energy » en CODES d'une lettre (D, E, Q, M) gardés tels quels ; puissance jamais lue (« BlueHDi 130 », « Hybrid 145 », « Gasolina 100 » sans unité) ; boîte absente sur « 6v », « 6 Vel. MAN », « ë-DSC6 » (faute pour e-DCS6), « eDCT6 » ; « C4 X » ramené à « C4 » (le X pris pour une génération). Corrections de classe : `fuelOfCell` (un code d'une lettre cède à la ligne libre, sinon table D diesel / E-G essence / Q électrique / M-H hybride) ; chevaux lus après la famille moteur (BlueHDi, PureTech, Hybrid, Gasolina, TCe, TDI… jamais devant un kWh) ; boîtes manuelles « 6v » / « 6 Vel. MAN », automatiques e-DSC / eDCT ; « X » n'est plus un marqueur de génération (C4 X, Grandland X, Mokka X). Vérifié sous tsx sur les 173 lignes : 100 % énergie, 165/173 puissance (les 12 électriques sans chiffre restent vides), 100 % boîte. Point laissé tel quel : « DAÑO CON IVA » = dommages TTC alors que le prix est HT — ADA garde le chiffrage du fournisseur à l'identique, à savoir en lisant l'offre.
- **OFFRES · VERSION DANS LE PDF PAR DÉFAUT (17/11)** — Channing : « dans Export j'ai bien la version, mais le PDF exporté ne l'a pas ». Cause : la mise en page historique du PDF (sans colonnes réglées) n'avait pas de colonne Version, seulement Motorisation — vide pour une électrique (« ë-Berlingo Talla M eléctrico 50 kWh »), donc retirée ; Excel et l'aperçu avaient la version. Colonne « Version » ajoutée au PDF par défaut, même règle que l'Excel (`versionOf` : seulement quand la ligne dit plus que le modèle), largeur adaptative comme les autres. Vérifié avec l'exporteur réel (navigateur) sur l'offre Berlingo : colonne Version présente sur les cinq lignes.
- **VITRINES · BEST-SELLERS, À RÉASSORTIR, VITE VENDU (16/11)** — Channing : « trier de manière à trouver leurs best-sellers, les modèles qu'ils ne refuseront pas » ; plan de calibrage validé. Module pur `showcaseRanking.ts` : fenêtre d'observation (du premier relevé au dernier, nombre de relevés), ventes par mois = disparus × 30 ÷ jours observés, couverture = en stock ÷ ventes par mois (mois), jours en stock sur la COHORTE ENTRANTE (entrées après le premier relevé ou datées par le site), part des ventes avec baisse de prix sur toutes les disparues au prix connu. Trois tris dans l'onglet Analyse (« Trier : Volume · Best-sellers · À réassortir · Vite vendu, prix tenu ») : best-sellers = top 10 % des modèles (≥ 3) à ≥ 3 disparus ; à réassortir = ventes/mois ≥ médiane des modèles vendus (≥ 1) et couverture ≤ 1,5 mois, ruptures en tête ; vite vendu = cohorte ≥ 3 ventes, jours ≤ 30 et ≤ médiane de la vitrine, baisses ≤ 25 %. « Calibrage en cours » (mesures sans badge) sous 14 jours ou 3 relevés. Colonnes ajoutées : Ventes / mois, Couverture, Baisses ; badge vert sur la ligne ; bouton « Comparer » qui ouvre l'onglet Comparer filtré sur le modèle. Vérifié dans l'app réelle sur Dewaal (1 429 en stock, 306 disparus, 20 j / 15 relevés) : best-sellers T-Roc 27/mois, ID.Buzz Cargo 24, Golf 22,5, Kodiaq 22,5 ; à réassortir : Caddy Maxi en rupture, Caddy Kombi 0,3 mois, Terramar 0,5 mois ; vite vendu : ID.7 Tourer 20 j à 0 % de baisses. Limite connue : disparu ≠ vendu (retraits, transferts entre agences), écrit dans l'aide.
- **OFFRES · RÉGIME DE LA TVA SUR MARGE (16/11)** — Channing (liste « ELECTRICOS & HYBRID REBU ») : « ajoute la possibilité de mettre des prix margin, ce sont des prix sous le régime de la TVA sur marge » — confirmé : REBU = régimen especial de bienes usados. Les paramètres n'offraient que Comme lus / TTC / HT, et l'alerte disait « ne dit pas clairement HT ou TTC ». Nouveau mode `supplierBasis: 'margin'` : le prix du fichier est notre coût tel quel (rien à retirer), nos prix sont eux aussi des prix TVA sur marge — un seul montant, aucune TVA ajoutée à l'affichage (`toShown`/`fromShown`), à l'export (libellés « Prix de vente TVA sur marge (€) », « PRIX TVA SUR MARGE / MARGIN SCHEME PRICES », colonne TVA récupérable « non »), ni dans l'analyse marché (`verdictOf(…, marginScheme)` et panneau vitrines clients : notre TTC = notre prix). Détection à l'import : un en-tête de prix qui dit REBU / marge / margen / margin / Differenz règle l'offre en « marge » avec un fait (plus de doute HT/TTC) ; en mode marge la TVA du fournisseur et le choix HT/TTC de l'affichage sont remplacés par une note. Fusion : une offre de base en marge reçoit les autres véhicules en TTC non récupérable. Vérifié dans les modules réels (navigateur) sur le fichier REBU : base détectée « margin », DS 7 17 400 € → coût 17 400 €, prix MC Export 18 400 € affiché 18 400 € même en affichage TTC (avant : 22 264 € dans le verdict), libellés d'export et verdict corrects, fusion vérifiée.
- **OFFRES · SUPPRESSION OUVERTE À TOUTE L'ÉQUIPE (16/11)** — Channing : « ajoute la possibilité de supprimer les listes » (le menu ⋯ des listes C3 Vigo et REBU n'avait qu'Archiver et Fusionner). Cause : le bouton Supprimer n'était affiché que sur ses propres offres (`o.user_id === userId`), ces deux listes sont d'Achille ; le serveur, lui, autorise déjà toute l'équipe (politique `supplier_offers_team`). Le bouton est désormais toujours là ; la confirmation précise « créée par un autre membre de l'équipe » quand ce n'est pas la nôtre, et dit que véhicules, fichiers et réglages seront perdus. `deleteOffer(id, files)` retire aussi les fichiers bruts du bucket admin-documents (la fusion, qui transfère ses fichiers à l'offre fusionnée, ne les passe pas). Vérifié dans l'app réelle (navigateur) : le menu de la liste C3 d'Achille montre Archiver / Fusionner / Supprimer, la confirmation s'ouvre, annulée — rien supprimé.
- **OFFRES · LISTES ESPAGNOLES VIGO (ë-C3) ET REBU LUES (16/11)** — Channing : « apprends à lire ces deux listes pour les offres ». Avant : Vigo (19 ë-C3) sans date, sans prix (« Precio final sin IVA » pris pour une colonne TVA), « daños sin IVA » idem, « Vehicle type » (VP) pris pour la version, lien DEKRA « Link Tasaciones » ignoré, énergie vide ; REBU (18 électriques / rechargeables) : « Matrícula » (plaque) prise pour la date, « Fecha de registro » ignorée, « Daños neto » lu comme prix HT, « PRECIO VENTA REBU » ignoré, « N 2008 » lu comme modèle. Corrections de classe dans le lecteur : en-têtes « registration date / fecha de registro » = date, « matrícula » seule = plaque, « vehicle type » = extra, « daños » = dommages, « sin IVA » = HT, « precio » = prix, « link / tasación / enlace » = lien de rapport, « campa » = lieu ; numéro de série Excel accepté comme date ; ligne libre : « Eléctrico / Híbrido / Gasolina », noms de gamme Stellantis (« ë-C3 / ë-C4 / Combo-e / Mokka-e » électriques ; « E-Tense 225 / Hybrid 180-360 / Hybrid4 / e-EAT8 » rechargeables, « E-Tense » seul électrique), boîte « eEAT8 » collée, mot « Nuevo / N » retiré pour la lecture du modèle seulement. RÉGIME DE LA MARGE dit dans l'en-tête du prix (REBU = régimen especial de bienes usados ; « marge », « margen », « Differenz ») : prix TTC non récupérable — et en mode « auto » ce prix est désormais notre coût tel quel (`supplierHtWith` le laissait vide alors que le mode TTC le prenait déjà). Vérifié sous tsx sur les deux fichiers : 19 + 18 véhicules, zéro avertissement, toutes les colonnes affectées, dates, prix, dommages, énergies et lieux lus. Non lu (absent des fichiers) : puissance des ë-C3 et de la 308 PHEV, boîte de la DS 7.
- **VITRINES CLIENTS · RECHARGEABLES STELLANTIS ET « AUCUNE ÉQUIVALENTE » EXPLIQUÉ (15/11)** — Channing (408 PHEV GT 2025, Pays-Bas) : « on ne trouve aucune 408 dans les vitrines aux Pays-Bas, j'ai comme un doute ». Vérifié en base : 8 clients NL ont 96 Peugeot 408 relevées (74 en stock), dont 30 de 2025 et 8 rechargeables 2025 — toutes quasi neuves (15 à 11 843 km) face à nos 37 000–41 000 km : aucune équivalente, c'était juste. Deux corrections de classe : (1) `fuelFamily` (désormais dans `vehicleFamilies.ts`) lisait « 1.6 HYbrid 225 EAT8 » comme hybride légère ; chez Peugeot / Citroën / DS / Opel, « Hybrid 180 / 195 / 225 / 300 / 360 », « Hybrid4 », « E-Tense 225/300/360 » et la boîte « e-EAT8 » ne désignent que les rechargeables (« Hybrid 136 / 145 » reste légère) ; chiffre déplacé (« HYbrid Allure Pack 225 EAT8 ») ou collé (« 225PK ») accepté sur un titre Stellantis seulement — vaut aussi pour la comparaison vitrine ↔ offre ; (2) quand aucun client n'a d'équivalent, le panneau dit désormais combien de clients ont combien de voitures du même modèle (en stock / vendues) et liste les six plus proches avec la raison qui les écarte (`sameModelSummary` / `mismatchReasons`, même règle que `matchOne`). Vérifié dans les modules réels (navigateur) sur les 96 lignes NL : 0 équivalente à 40 835 km avec les raisons lisibles ; contre-épreuve à 9 000 km : les 8 rechargeables 2025 passent (Van Mossel 4, Broekhuis 2 en stock + 2 vendues).
- **ÉTUDE MI · COCHES.NET RELU (13/11 nuit)** — Channing : « je lance une recherche MI pour bz4x et les bz4x espagnols ne ressortent pas alors qu'il y en a ». Preuve en base : événement COCHES du 13/11 23:01 à `totalCount 18, listingCount 0, blocked false` ; relevés COCHES à 0 depuis le 08/11 (KONA, KUGA, MACH-E, IONIQ 5) alors que jusqu'au 04/11 les pages donnaient 30 annonces. Cause : coches.net a changé le format de sa page — les données ne sont plus sous `window.__INITIAL_PROPS__` mais sous `window.__staticRouterHydrationData` (React Router), `loaderData[<route>]` portant les MÊMES clés (initialResults.items, totalResults, listFiltersOptions.vehicles, initialSearch). Le total était encore lu par la regex générique du worker, les annonces jamais. Correction de classe : lecteur unique `extractCochesProps` (deux formats, repli de l'un sur l'autre) partagé par l'adaptateur étude (annonces, total, vide confirmé, catalogue marques/modèles) et par la preuve carburant du worker (`fuelEvidence.ts`) ; `detectBlocked` accepte les deux marqueurs. Vérifié sous tsx sur la page réelle BZ4X 2025 électrique (18 annonces lues, 168 marques × modèles moissonnées, URL BZ4X reconstruite avec le bon id 1478) et sur un gabarit à l'ancien format (vide confirmé toujours lu). AutoScout ES, lui, n'avait vraiment que 2 BZ4X (écartés : échantillon < 3). Reste à constater : Channing relance l'étude ES ; les relevés COCHES doivent repasser au-dessus de 0 au prochain DAILY.
- **VITRINES · FICHES DÉTAIL DMD : PREUVE ET RÉGLAGE (13/11 soir)** — Relevé Mustière de 22:47 après déploiement : « boîtes lues sur 120 fiche(s) détail sur 120 », boîtes connues 177 → 257 (48 manuelles). « Rob Double Embray » (robotisée double embrayage) désormais lue comme automatique ; 200 fiches par relevé au lieu de 120, le parc restant (≈ 540 sans boîte) se complète en trois relevés.
- **VITRINES · BOÎTE ET PRIX MIEUX RELEVÉS ; PANNEAU CLIENTS PLUS LISIBLE (13/11)** — Channing : « Mustière (DMD), Ada dit ne pas connaître les boîtes, elles sont affichées sur le site ; pareil Oostendorp ; Van Mossel, les prix de vente n'ont pas été enregistrés ; mieux différencier les listes de véhicules et de vitrines ». Vérifié en base et sur les sites : (1) Oostendorp (hexon) : la carte n'affiche le 4e segment que pour les automatiques (« … | Hybride | Automaat ») ; une carte à trois segments est une manuelle (filtre du site : Automaat 911 / Handgeschakeld 247) → `parseHexonCards` pose « Manuelle » ; (2) Van Mossel (datamotive) : le JSON-LD n'a pas d'offre, le prix est dans la carte (« Kopen € 24.740 ») → `cardPricesByHref` découpe la page au premier lien de chaque véhicule et lit le montant (22 cartes, 22 prix) ; (3) Mustière (catalogpager, groupe-dmd.fr) : la liste ne dit pas la boîte, la fiche détail si (« Boîte de vitesse : Manuelle / Auto Séquent. ») → lecture de la fiche pour les véhicules sans boîte connue, nouveaux d'abord, 120 par relevé (le parc existant se complète en quelques relevés) ; une boîte connue en base n'est plus écrasée par une liste qui ne la donne pas. Panneau « Vitrines de nos clients » : lignes clients blanches, nom en gras, séparées par un trait ; véhicules en lignes grises avec une bande bleue à gauche. Vérifié sous tsx sur les pages réelles (21 cartes Oostendorp avec boîte, 22 prix Van Mossel, fiche DMD « Auto Séquent. ») ; la lecture des fiches DMD se vérifiera au prochain relevé (journal « boîtes lues sur n fiche(s) détail »).
- **VITRINES DE NOS CLIENTS · ÉQUIVALENCE CORRIGÉE (ÉNERGIE, BOÎTE), AFFICHAGE SOBRE, DÉTAIL ALIGNÉ (13/11)** — Channing : « pour des Suzuki Ignis cela ne me propose que Louwman, vérifie ; la première annonce est une boîte manuelle alors que nous avons des automatiques ; le graphique des prix en petits points je ne suis pas fan, on garde celui de gauche ; moins de couleurs, plus uniforme ; quand on clique la durée en stock dans la bonne colonne, les baisses de prix plus claires ». Vérifié en base : Oostendorp (6), Mengelers (2) et Hedin (1) avaient des Ignis 2023 dans la fenêtre de km mais leur vitrine dit « Benzine » pour une « Smart Hybrid » (hybride léger) alors que notre ligne dit HYBRIDE → écartées. Désormais le titre prime quand il dit hybride / rechargeable / électrique, et hybride ↔ essence sont compatibles ; la boîte (colonne « Automaat / Handgeschakeld » ou titre) bloque quand elle est connue des deux côtés, « boîte ? » quand la vitrine ne la dit pas. Résultat Ignis NL : Louwman 8 en stock, Oostendorp 4 en stock + 2 vendus, Mengelers tout vendu (1) ; les manuelles de Hedin et Mengelers écartées. Affichage : un seul graphique (barres en stock / vendus, bleu ADA + ambre validés), tuiles neutres dans un cadre unique, tableau encadré ; le détail d'un client s'ouvre en lignes alignées sous les colonnes (véhicule, statut, prix, jours de stock, premier prix vu, baisse en € et %, disparu le). Vérifié dans le navigateur.
- **VITRINE BOCHANE · UN BIGSTER « DISPARU » MAIS EN LIGNE (13/11)** — Channing : « Ada pense que ce Bigster est vendu alors qu'il est affiché en vitrine, légitime ? ». Vérifié sur le site : la vitrine relevée est la liste « occasion » (2 203 voitures, lues intégralement : 2 183 uniques, 0 doublon, 20 perdues sur 2 pages coupées par le site) ; le Bigster KKX-12-T n'y est plus, il est passé dans la liste « demo » (359 voitures, drapeau demo_voertuig = 1, trouvé page 20). Le relevé a donc raison pour la liste qu'il lit : « disparu » = sorti de la liste occasion, pas vendu. Piste proposée : ajouter `&soort[]=demo` à l'adresse de la vitrine pour relever occasion + demo.
- **OFFRES · ANALYSE : VITRINES DE NOS CLIENTS FACE À UN MODÈLE (13/11)** — Channing : « sous les relevés marché, une analyse par rapport aux vitrines de nos clients : un pays, un des modèles sélectionnés ; les clients du pays qui en ont (combien, à quels prix, jours de stock), combien ils en ont vendu, stock moyen, évolution du prix jusqu'à la vente ; équivalent = marque, modèle, carburant, année exacte, km ± 15 000, finition si possible ; proposer aussi ceux qui ont tout vendu ; des graphiques ». Panneau « Vitrines de nos clients » sous la carte Analyse (`src/components/ClientShowcasesPanel.tsx`, service `src/services/clientShowcases.ts` : chargement ciblé des relevés des contacts du pays pour la marque du lot, analyse pure `analyzeClients`). Équivalence : marque + modèle normalisé, année exacte, km ± 15 000, énergie quand connue des deux côtés, puissance à 10 % ; finition comparée sans bloquer (marquée « finition ≠ »). Par client : équivalents en stock (prix mini / médian, jours de stock médians), vendus = disparus de la vitrine (dernier prix avant disparition, écart au premier prix vu, délai de vente), stock moyen aux relevés des 90 derniers jours, « même modèle » sans condition ; badge « tout vendu — à proposer » ; bouton Vitrine (fenêtre de la vitrine). Graphiques recharts : barres en stock / vendus par client, nuage des prix (en stock = prix affiché, vendus = dernier prix) avec trait de notre TTC du pays ; palette ocean / ambre validée (contraste, daltonisme). Vérifié dans le navigateur (offre Tesla Model 3, Pays-Bas : Broekhuis Groep 1 en stock à 31 900 €, 2 vendus à 28 900 € en 34 j, Zeeuw & Zeeuw 1 en stock).
- **VITRINES · COMPARER AVEC UNE OFFRE PRÉCISE, FACE-À-FACE (13/11)** — Channing : « comparer avec une offre qu'on sélectionnerait de manière précise, Ada présente les modèles du stock en face de l'offre, seulement ceux qui matchent, un UI propre ». Onglet Comparer d'une vitrine, mode Offres fournisseurs : liste déroulante « Offre » (toutes nos offres, ou une offre précise — ses véhicules retenus, tous s'il n'y en a aucun de retenu). Avec une offre choisie : vue face-à-face (`FaceToFace`, `groupByOurs` dans StockCompareModal) — un bloc par véhicule de l'offre qui a au moins un équivalent chez le partenaire (même modèle, année, km ± 15 000, énergie / finition / puissance quand connues), notre prix TTC du pays et achat HT à droite, leurs voitures dessous du meilleur écart au moins bon avec lien, prix, écart et bouton « Marché » ; les jumeaux de l'offre (même libellé, année, prix, mêmes voitures en face) sont regroupés « × n » avec l'étendue de km ; les véhicules sans équivalent sont comptés, pas listés ; « Modèles en commun » masqué dans ce mode ; seuil et « au-dessus du seuil seulement » valent toujours. Vérifié dans le navigateur (vitrine Bochane Groep × offre Stock Export 051126 : 11 Bigster en 2 blocs face aux 4 Bigster de Bochane).
- **DEMANDES · RÉPONSE ENVOYÉE = DEMANDE TRAITÉE (13/11)** — Channing : « quand un mail est envoyé via ADA, dans l'onglet Demandes, cela range la demande dans traitée directement ». Dès que la réponse est mise en file (le worker l'envoie), une demande « nouvelle » passe « traitée » (même chemin que le bouton : statut en base, rappel de la cloche coché, liste mise à jour) ; une demande « écartée » garde son statut. Vérifié par compilation et gate.
- **ÉQUIPE · DROIT « DEMANDES DU SITE » (13/11)** — Channing : « ajoute la case pour l'onglet Demandes afin que je puisse l'ajouter pour les gars ». Nouvelle clé `demandes` sur autorisation explicite (`src/lib/appTabs.ts`) : case dans la page Équipe, bandeau et garde de page (`Layout`, `navChoices`, `App`, page Demandes) ouverts aux comptes qui l'ont, admins compris. SQL `20261113100000_demandes_droit.sql` : la fonction serveur `ada_user_can_see_tab` traite `demandes` en opt-in ; la politique `verrou_org` des e-mails rattachés à une demande passe de « admin » à « droit demandes ». Testé sur cluster jetable (sans droit enregistré → non, liste avec « demandes » → oui, admin → oui ; rejouable).
- **FICHE PDF · PLUS DE BLOC « VOTRE CONTACT MC EXPORT » (12/11)** — Channing : « enlever cette case dans nos inspections MC Export pour les prochaines ». Le bloc nom / e-mail / web / date est retiré de la fiche ; l'en-tête (MC EXPORT, date) et le pied de page (mc-export.com) restent. Les fiches déjà publiées ne changent pas, les prochaines sortent sans le bloc. Vérifié par compilation et gate.
- **OFFRES · FICHES MC EXPORT : CHOIX DES FICHES À (RE)FAIRE (12/11)** — Channing : « pouvoir sélectionner les fiches à refaire plutôt que de toutes les refaire à chaque fois ». Dans la fenêtre « Fiches MC Export », une case par véhicule : au départ seuls les véhicules sans fiche sont cochés ; boutons « Tout », « Aucune », « À faire seulement » et case d'en-tête ; l'état dit « déjà remplacé (gardé) » pour les non cochés ; « Créer les fiches (n) » ne traite que les cochés (`start(vehicles, lang, reread, ids)`). Vérifié par compilation et gate.
- **OFFRES / FYC · NOS PROPRES FICHES NE SONT JAMAIS UN RAPPORT À LIRE (12/11)** — Channing : « j'essaie de créer la fiche de deux Captur mais cela ne fonctionne pas, Ada n'a pas su les lire ». Cause : les Captur venaient du FYC (transfert), leur lien était déjà notre fiche ; « Fiches MC Export » a gardé ce lien comme « Rapport fournisseur » et créé deux inspections depuis notre propre PDF (« Renault Model Captur », énergie « - Transmission - »). Désormais (`src/lib/fycLinks.ts`) : une adresse du bucket fyc-fiches n'est jamais une source — refusée par `ensureInspection`, par les liens collés dans le FYC et par le worker ; le rapport à lire est le lien de la ligne s'il est externe (posé ou corrigé au crayon), sinon le lien d'origine de la colonne libre ; le transfert FYC → Offres garde le lien du rapport d'origine en colonne libre « Rapport fournisseur ». Réparé en base : les deux lignes Captur portent leur lien DEKRA d'origine en colonne libre et une fiche valide en lien ; les deux inspections parasites restent dans les archives du FYC (à supprimer à la main).
- **OFFRES · LIEN DU RAPPORT MODIFIABLE AU CRAYON (12/11)** — Channing : « dans les modifications, pouvoir changer le lien de l'inspection au besoin ». Champ « Lien du rapport / inspection » dans le formulaire de correction d'un véhicule (Sélection, Export, Intra) et dans « Modifier pour tous » (« Lien du rapport ») ; la valeur alimente la colonne Rapport de l'offre, vide = pas de lien. Vérifié par compilation et gate.
- **OFFRES · LA RÈGLE DE PRIX GARDE LES PRIX SAISIS ; MARGE SUR UNE SÉLECTION (12/11)** — Channing : « je viens d'appliquer 600 € de marge à tous mais 3 véhicules viennent de perdre leurs prix », « pouvoir sélectionner les véhicules sur lesquels on veut ajouter de la marge plutôt que d'appliquer à tous ». Cause : « Appliquer à tous » recalculait prix fournisseur HT + marge pour chaque véhicule ; sans prix fournisseur (véhicules venus du FYC, single units), le résultat était vide et effaçait le prix MC Export saisi à la main. Désormais un véhicule que la règle ne peut pas recalculer garde son prix (`applyPriceRule`, marge propre idem). Portée de la marge : « à tous les véhicules » ou « aux véhicules cochés dans l'aperçu » (cases dans l'aperçu Export, case d'en-tête pour tout cocher) ; « Appliquer aux n cochés » pose le montant comme marge propre et recalcule leur prix, les autres ne bougent pas. Vérifié dans le navigateur (offre de deux unités jetable, effacée ensuite) et par règle pure (19 100 € saisi gardé avec 600 € forcés).
- **OFFRES · CO₂ MODIFIABLE ; CRAYON DANS L'ONGLET EXPORT (12/11)** — Channing : « pouvoir modifier le CO2 dans les sélections, je viens d'ajouter la colonne CO2 mais je ne peux pas la remplir ; on ajoute des colonnes dans Export mais on modifie dans Sélection, il faut aussi pouvoir modifier dans Export, de la même manière ». Champ « CO₂ (g/km) » dans le crayon d'un véhicule et dans « Modifier pour tous » ; le même crayon (même formulaire, mêmes corrections rejouées) sur chaque ligne de l'aperçu de l'offre dans Export et dans la liste des véhicules d'Intra. Vérifié dans le navigateur sur l'offre fusionnée : CO₂ saisi depuis Export, visible dans la colonne CO₂, puis remis à vide.
- **OFFRES · FUSION : LES FICHIERS BRUTS SONT GARDÉS (12/11)** — Channing : « je viens de fusionner deux listes mais j'ai perdu le fichier brut d'une des listes, il faut qu'on puisse avoir accès aux fichiers bruts en dessous comme avant (l'équivalent du fichier Excel) ». Un fichier Excel déposé n'existait que comme grille dans son offre (source_grid) ; la fusion ne gardait que la grille de l'offre de base. Désormais la grille de chaque autre offre est réécrite en .xlsx (`src/lib/offers/gridXlsx.ts`) et rangée dans admin-documents (offres/…), listée sous « Fichier d'origine, brut » avec les PDF déposés ; un dépôt qui échoue annule la fusion (rien n'est supprimé). Le viewer lit un fichier tableur du stockage en grille (« Afficher ici »), un PDF reste en aperçu. Réparation : le fichier LIST MCEXPORT 121126.xlsx d'origine remis sur l'offre fusionnée « Renault - Suzuki - Mitsubishi — 12/11/2026 ». Vérifié dans le navigateur : la grille (53 lignes) s'affiche sous l'offre.
- **FYC · SINGLE UNIT ; OFFRES · MENU ⋯ (ARCHIVER, SUPPRIMER, FUSIONNER) (12/11)** — Channing : « ajouter des single units dans le FYC, de la même manière que dans les offres », « à droite des noms des offres, trois petits points qui ouvrent les options : archives, suppression, fusion de plusieurs listes — on clique le bouton de fusion, on sélectionne, et ça fusionne (on renomme à ce moment-là) », « attention de normaliser les options si les critères et paramètres sont différents de l'une à l'autre ». FYC : bouton « Unité » à côté de « Déposer un fichier », même fenêtre que dans Offres (mode fyc) ; l'inspection est créée tout de suite (`createUnitInspection`) avec les critères du bloc, les options en équipements, les défauts en points à prévoir, les photos de l'album ; aucun prix ; fenêtre refermable, bannière d'avancement. Offres : menu ⋯ par offre (Archiver = statut « clôturée », masquée sauf le bouton « Archives · n » en bas de liste ; Remettre en cours ; Fusionner avec d'autres… ; Supprimer). Fusion (`src/lib/offers/mergeOffers.ts`, pur) : l'offre de base garde ses réglages (HT/TTC, TVA, devise, affichage, langue, règle de prix, colonnes) ; les véhicules des autres offres sont ramenés à ces réglages — prix fournisseur recalculé en euros HT avec les réglages de LEUR offre puis réécrit dans la devise et la base de l'offre de base, dommages convertis, TVA par véhicule retirée, corrections manuelles de prix purgées ; prix MC Export et marges propres gardés ; colonnes libres rapprochées par libellé ; lots, critères, pays, fichiers sources et notes regroupés sans écraser la base ; identifiants en double suffixés ; les autres offres sont supprimées après enregistrement ; le nom est demandé à la fusion. Vérifié dans le navigateur : fusion de trois offres fictives (HT EUR, TTC 19 %, SEK) → 11 900 TTC = 10 000 HT, 110 000 SEK = 10 000 €, colonne « Rapport fournisseur » unique ; fusion réelle de deux offres unités par le menu, archive, vue Archives ; unité créée dans le FYC fenêtre fermée (21 photos, sans prix) ; essais effacés.
- **FYC · LE VIN TESLA L'EMPORTE SUR L'ÉTIQUETTE ; FICHE SANS PRIX ; SINGLE UNIT = DOSSIER PHOTOS TEL QUEL (12/11)** — Channing : « sur l'inspection il y a marqué Model Y alors que c'est une Model 3, vérifie ! », « on enlève la ligne prix, comme on a dit », « je veux juste joindre le dossier de photos en PDF tel qu'il est quand on le dépose, juste les photos qui défilent sans rien d'autre ». (1) Le rapport Macadam de la LRW3E7EB4NC573682 l'étiquetait « TESLA MODEL Y » ; son VIN (4e caractère « 3 »), sa carrosserie « Berline » et ses pneus 235/40 R19 disent Model 3 : `src/lib/vinModel.ts` (pur) déduit le modèle Tesla du VIN et corrige l'étiquette, appliqué par le worker et par le navigateur après chaque lecture ; les deux lignes concernées (« MODEL Y », « 3 ») corrigées en base — refaire la fiche depuis l'offre pour que le lien montre Model 3. (2) La fiche n'imprime plus aucun prix (ni cartouche en tête, ni bloc « Notre prix »). (3) Single unit : plus d'inspection ni de fiche ; le dossier déposé est publié tel quel dans fyc-fiches (units/<VIN>/) et devient le lien « inspection » de la ligne ; plusieurs fichiers (PDF, images) sont assemblés en un PDF, une photo par page, sans texte (`src/services/unitPhotos.ts`, pdf-lib) ; les options vont en colonne libre « Options ». Vérifié dans le navigateur : album Ignis publié tel quel (même fichier, 4,4 Mo, lien public ouvert), assemblage PDF + image = 22 pages sans texte, fiche sans prix ; essai effacé.
- **FICHE PDF · PAS DE PRIX SUR LES UNITÉS, PHOTOS À LEURS PROPORTIONS (12/11)** — Channing : « je ne veux pas les prix sur les inspections, et les photos sont un peu écrasées ». L'inspection d'une single unit n'a plus de prix d'attaque (le prix reste dans la ligne de l'offre) ; la fiche n'imprime le cartouche et le bloc « Notre prix » que lorsqu'un prix d'attaque est saisi. Photos (grilles et photos de dommages) dessinées à leurs proportions, centrées dans leur case, hauteur de chaque rangée ajustée à ses photos (plafond 4:3) : une vue large 1200×615 n'est plus étirée ni suivie d'une bande blanche. Vérifié dans le navigateur avec l'album Ignis (21 photos, 2 pages).
- **OFFRES · SINGLE UNIT, FENÊTRE REFERMABLE PENDANT LE TRAVAIL (12/11)** — Channing : « quand on ajoute une unité, il faut pouvoir fermer cette fenêtre le temps que ça charge ». La fenêtre se ferme à tout moment (croix, « Fermer », clic à côté) ; elle reste montée en arrière-plan (bloc et photos conservés), une bannière bleue en haut de la page montre l'étape en cours (photos, inspection, traduction, publication) avec « Voir » pour la rouvrir ; le résultat s'affiche dans le message de la page à la fin.
- **OFFRES · SINGLE UNITS + INSPECTION FAÇON MC EXPORT (12/11)** — Channing : « ajouter des single units sur nos listes, et en même temps créer l'inspection façon MC Export. Les options on les met dans l'inspection, et les critères (1st reg, VIN…) dans la liste ». Bouton « Unité » à côté de « Nouvelle offre » : le bloc texte de l'unité collé tel quel (`src/lib/offers/singleUnit.ts`, lecteur pur : titre → marque / modèle / version, 1re immat. jj/mm/aaaa ou mm/aaaa, km, CO2 g/km, VIN, options une par ligne, « Service history… », « Default… », prix « 14 000 netto delivered » ; plusieurs unités à la suite séparées par leur prix), photos déposées à côté (album PDF → photos extraites dans le navigateur, images → JPEG), aperçu de ce qui est reconnu. Ajout : ligne dans l'offre ouverte (ou nouvelle offre « Single units — date ») avec les critères, le prix saisi comme prix MC Export, entretien / défauts / conditions en colonnes libres ; inspection `fyc_inspections` créée « read » tout de suite (`createUnitInspection`, même VIN = même ligne mise à jour) avec options en équipements, défauts en points à prévoir, CO2 et entretien en lignes de la fiche, prix = prix d'attaque ; fiche MC Export publiée (langue au choix, anglais par défaut) et mise en lien dans l'offre ; l'inspection reste visible dans le FYC. Fiche : plus de « n° - » quand il n'y a pas de numéro de rapport. Vérifié dans le navigateur avec le bloc Suzuki Ignis et l'album PDF de 21 photos (ligne, inspection 21 photos, fiche EN avec le prix) ; essai effacé ensuite.
- **FICHE PDF · TITRE ; OFFRES · REFAIRE LES INSPECTIONS (12/11)** — Channing : « Vehicle sheet, je veux le supprimer, ça se chevauche, et il faut que je puisse refaire les inspections des Tesla ». En-tête de la fiche : la voiture seule, police réduite jusqu'à tenir entre « MC EXPORT » et la date. Offres : le bouton « Fiches MC Export » repart du lien fournisseur d'origine (colonne libre « Rapport fournisseur ») même quand une fiche l'a déjà remplacé — il prenait notre propre fiche pour un rapport ; case « Refaire les inspections (relire les rapports) » : le worker retélécharge et relit chaque rapport avant de refaire la fiche.
- **OFFRES · FICHES MC EXPORT À LA PLACE DES RAPPORTS FOURNISSEUR (12/11)** — Channing : « ajouter la possibilité dans les offres de transformer les inspections par nos inspections PDF MC Export, en anglais de série ». Bouton « Fiches MC Export » dans l'aperçu de l'offre (`src/components/OfferFiches.tsx`) : pour chaque véhicule retenu avec un lien de rapport, l'inspection est créée ou retrouvée dans le FYC (`ensureInspection`), lue par le worker (`waitInspectionRead`, 10 min au plus), traductions demandées d'avance, fiche construite dans la langue choisie (anglais par défaut, 8 langues) et publiée dans fyc-fiches ; son adresse remplace le lien dans l'offre, le lien d'origine va dans la colonne libre « Rapport fournisseur », les dommages chiffrés remplissent « Dommages » si vide ; l'inspection est archivée dans le FYC. Travail porté par la page Offres (bannière, fenêtre refermable, échecs comptés par véhicule). Vérifié par compilation ; le rapport Macadam Tesla GH-417-EL (Report17Pdf_OLD) lu par le lecteur (VIN, 2022, Berline, électrique, 4 pneus Hankook, 59 photos).
- **OFFRES · LISTE DRIVALIA ; FYC · RAPPORTS MACADAM (12/11)** — Channing : « apprends cette liste pour les offres » (LIST_MCEXPORT_121126.xlsx : entité, immat, marque, modèle, version, date MEC, VIN, kms, lien macadam, prix TTC, lieu de stockage). La liste se lisait déjà (52 véhicules) ; comblé : « AUTO » seul = automatique, « P300e » = hybride rechargeable, « Flex Fuel » = essence, Tesla / Polestar = électrique + automatique avec la version (« Long Range Dual Motor ») en motorisation. Les 52 liens sont des rapports Macadam : lecteur `src/lib/macadamReport.ts` sur la page AppraisalWebview (identifiants de blocs stables, libellés français) — VIN, 1re immat., compteur, carrosserie, boîte, énergie, couleur, portes, places, options (20), pneus par roue avec usure, dommages chiffrés (« Acceptable » = usage, « Coût total hors TVA » = remise en état), photos de dommages par dommage ; photos générales lues sur la page Report17Pdf_OLD, pleine taille 2048 px (redirection Azure). Le worker reconnaît tout lien Macadam par son assessmentFileId. Export : photos > 1 280 px réduites (fiche de 20 photos sous 4 Mo). Vérifié sur le Discovery Sport (5 dommages, 4 pneus, 9 photos de dommages) et le Kuga (25 photos). Traduction : Claude (les pages Macadam traduites n'ont pas les dommages).
- **WORKER · pdf.js EN DÉPENDANCE EXTERNE (12/11)** — en prod, la lecture des PDF côté worker échouait : « Cannot find module '/app/worker/dist/pdf.worker.mjs' » (pdf.js embarqué dans le bundle cherche son worker à côté) et, embarqué, pdf.js plante au chargement hors navigateur (« DOMMatrix is not defined »). Désormais `pdfjs-dist` est une dépendance du worker (`worker/package.json`, `--external:pdfjs-dist`), chargée depuis node_modules comme Supabase ou Express — vérifié avec un bundle aux mêmes options : Audi Q5 lue en Node (197 équipements). pdf.js 5 exige Node ≥ 22.13 : `engines.node` posé pour Railway, version de Node écrite au démarrage (« [BOOT] Node … ») dans worker_logs. Si Node est trop ancien, la lecture retombe sur « fetched » et le navigateur lit, comme avant.
- **FYC · TRADUCTION CLAUDE TRONQUÉE (12/11)** — log « traduction nl en échec : réponse incomplète (max_tokens) » sur l'Audi Q5 VTI (197 équipements) : plafond de sortie passé de 6 000 à 16 000 jetons. Note pour les relances : le worker n'inscrit que ses `console.warn` dans worker_logs ; le repère d'un redémarrage est « [DAILY] ordonnanceur actif », pas la ligne FYC (console.log).
- **FYC · FLEETBOX ALFA TONALE, LIENS « &amp; » (12/11)** — Channing : « apprends celle-ci, l'inspection ne marche pas ; le lien vient des offres, pourquoi a-t-il été modifié ? ». Cause : le fichier fournisseur (« NEW offer MC Export 10.11.xlsx », « Current stock CQS 04.11.26.xlsx ») écrit ses liens avec « &amp; » (export web mal échappé) ; Ada les gardait tels quels, le site DEKRA rend alors un fichier vide. Rétabli en « & » à la lecture des fichiers d'offres (`parseSupplierFile`), au dépôt dans le FYC et au téléchargement par le worker ; les quatre offres en base réparées (41 liens). Lecteur fleetbox : modèle sur deux lignes (« ALFA TONALE IBRIDA PLUG- » + « IN MY25 Q4 280CV » → Tonale, version complète, hybride rechargeable, 280 ch), « ALFA » = Alfa Romeo, pneus en grille 2 × 2 (« Goodyear 235/50/18 V Estate 6.0 » + « mm »), date « 01/01/1900 » et « Inconnu » = absents, dommage sans position ignoré.
- **FYC · LECTURE DES CHAMPS PAR LE WORKER (12/11)** — Channing : « pourquoi si on sait les lire Ada ne sait pas les lire ? » : six rapports VTI en échec chez Achille avec « undefined is not a function (near '…i of t…') », formulation de Safari — le worker téléchargeait bien, la lecture se faisait dans le navigateur et pdf.js 5 ne tourne pas dans ce Safari. Désormais le worker lit les champs dès le téléchargement (mêmes lecteurs : VTI / VWFS générique, fleetbox, DEKRA HTML ; `pdfLinesOf`) et passe la ligne à « read » ; le navigateur n'ajoute plus que les photos des PDF (`attachPhotos`, une fois, marque `_photos` dans raw_fields, jamais bloquant). Repli : si le worker ne lit pas, « fetched » et le navigateur essaie comme avant. Polyfill `Promise.withResolvers` dans main.tsx pour Safari < 17.4. Les six lignes relancées en file après le redémarrage du worker.
- **FYC · VTI SANS EN-TÊTE D'ÉQUIPEMENTS (12/11)** — Channing : « apprends à lire cette inspection » (Audi Q5 VTI 11247824). Tout était lu sauf les équipements : ce rapport enchaîne la liste sur deux colonnes juste après « Documents & Maintenance », sans « » Vehicle Equipment ». `parseFycReport` ouvre la section sur une ligne à deux morceaux sans « : » à cet endroit (197 équipements). Au passage, « Wing trim » n'est plus compté comme une jante dans le résumé (mot entier). Régression Born / VWFS Q3 inchangée.
- **CARTE · SECONDE VITRINE PAR CONTACT ; FYC · REMISE EN COURS EN LOT (12/11)** — Channing : « inscrire une seconde vitrine quand les concessions en ont plusieurs, ici des utilitaires » (Wensink) et « relancer en inspection en cours des véhicules qui sont dans les archives ». Colonne `network_contacts.website2` (SQL `20261112100000`) ; formulaire de la fiche (second champ sous la vitrine), lien « Vitrine 2 » dans la fiche et dans la fenêtre Vitrine ; le worker (`runDealerStock`) lit la seconde vitrine après la première et cumule ses véhicules dans le même stock (identifiant déjà pris → préfixé par l'hôte, pages et total déclaré additionnés, avertissements préfixés « vitrine 2 ») ; si elle ne se lit pas, ses véhicules du relevé précédent ne sont pas marqués disparus (hôte exclu du marquage). `saveContact` fail-open tant que le SQL n'est pas collé. FYC : dans la barre de sélection, « Remettre en cours (N) » dans les archives, « Archiver (N) » dans les inspections en cours.
- **FYC · CRAYON SUR LA LIGNE, BANDE DE PRIX LISIBLE (11/11)** — Channing : « ajuster les infos de la voiture si l'inspection est inexacte » et « améliorer le visuel du graphique, couleurs d'Ada, plus clair, plus lisible ». Un crayon sur chaque ligne lue ouvre le dossier avec la correction champ par champ dépliée (le bouton « Corriger les données » du dossier reste). `PriceStrip` : une annonce = un trait fin encre, bande P25–P75 en océan clair, médiane en trait, P25 / médiane / P75 écrits au-dessus, min et max aux bouts, notre prix en repère encre étiqueté, proposition du MI en pointillé quand un prix saisi en diffère, nombre d'annonces avec prix ; rien n'est porté par la couleur seule.
- **FYC · MÊMES CHIFFRES QUE LE MI (11/11)** — Channing (Audi Q4 DK) : « le MI ne colle pas avec ce qu'on a dans le FYC ». Cause : le FYC appliquait une règle cachée en plus des filtres (année ±1 et km ±30 % autour de l'inspection) et calculait le prix d'attaque sur ce sous-ensemble, alors que le MI travaille sur les annonces filtrées, annonces disparues écartées. Désormais le FYC prend exactement le jeu du MI : `filterObservations` + dernière observation par annonce + `pruneVanishedListings` (scans chargés une fois par session), même règle de prix d'attaque ; tuile « Annonces · pays · mêmes filtres que le MI », les 5 moins chères sont celles du MI ; les comparables, ce sont les filtres affichés (année exacte, km ≤ 1,5 ×, modifiables).
- **OFFRES · PDF AUX COLONNES ADAPTÉES AU CONTENU ; FYC · RAPPORTS DEKRA « FLEETBOX » (PDF) (11/11)** — Channing : « des PDF d'offres plus uniformes, des espaces entre colonnes qui s'adaptent » et « apprends à lire ces inspections » (fleetbox.dekra-automotivesolutions.com, PDF). (1) `exportOfferPdf.ts` : chaque colonne reçoit la largeur de son texte le plus long (en-tête comprise), la place restante est répartie à parts égales ; s'il en manque, les colonnes longues passent sur deux lignes puis tout rétrécit d'un même facteur — même règle avec ou sans colonnes réglées (plus de trou de 60 mm derrière « Dacia Bigster »). Vérifié en navigateur sur la liste Bigster (8 colonnes) et une variante à 11 colonnes. (2) `src/lib/fleetboxReport.ts` : lecteur pur sur lignes pdf.js (libellés it/fr/en/de/es/nl/pt, VIN, 1re immat., couleur, marque, plaque, compteur, modèle « 408 - Hybrid 225 e-EAT8 GT » → modèle 408 + motorisation, énergie / puissance / boîte déduites de cette ligne et dites telles, état, pré-dommage et montant, lieu, dommages extérieurs par rangées de deux, pneus « PneumaticoPS… » avec positions traduites) ; détection dans `readInspection` ; vignettes 200×150 acceptées (`minWidth` 180, logos écartés par proportion) ; fiche : 3 photos par ligne quand il y en a plus de 12 ; worker : traduction par le même PDF en `l=<langue>` (7 langues), pdf.js embarqué côté worker (`src/lib/pdfLines.ts` pur), Claude en repli. Vérifié sur la Peugeot 408 VR3F3DGY6SY577168 dans les 7 langues (3 dommages, 4 pneus, 23 photos).
- **FYC → OFFRES · MOTORISATION (11/11)** — Channing : « ajouter les motorisations sur le PDF de l'offre : la colonne indique non exportée ». Cause : le transfert laissait le champ moteur vide (les rapports DEKRA donnent cylindrée, énergie et puissance séparément, jamais une ligne « motorisation ») et la colonne Motorisation de l'offre ne se remplit pas depuis la version. `engineOfInspection` : ligne du rapport si elle existe, sinon « 1.8 Gasolina hybrid 156 ch » composée (cylindrée 1793 → 1.8, énergie, puissance), null si rien. La liste « Dacia Bigster — 11/11/2026 » déjà créée a été complétée en base.
- **FYC · TRANSFERT EN ARRIÈRE-PLAN, CORRECTION CHAMP PAR CHAMP (11/11)** — Channing : « cette page est très longue, il faudrait pouvoir la quitter sans interrompre » et « modifier les infos dans le FYC ligne par ligne, critère par critère ». (1) Le transfert vers Offres est porté par la vue FYC (gardée montée) et non par la fenêtre : on la ferme, on change d'onglet, ça continue ; bannière d'avancement (n / N fiches, étape en cours), « Ouvrir la liste » à la fin, erreurs affichées ; les traductions manquantes sont demandées toutes d'avance (`prefetchTranslations`, le worker en traite 3 par 20 s) au lieu d'être attendues une à une (10 véhicules : ~1 min 30 au lieu de ~15 min) ; `translationFor` relit la ligne avant de redemander. (2) Bouton « Corriger les données » dans le dossier : 18 champs du rapport (marque, modèle, version, VIN, 1re immat., année, km, énergie, boîte, puissance, carrosserie, couleur, portes, places, dommages estimés, prix demandé, n° et date du rapport), enregistrés à la sortie du champ, ouvert d'office quand le modèle manque. Liens des fiches : l'adresse Supabase publique n'expose rien de secret (identifiant de projet déjà dans l'application, lecture seule du seul PDF, chemin non devinable) ; un domaine propre demanderait un serveur devant le stockage.
- **FYC · RAPPORTS DEKRA INCOMPLETS : CAUSE ET RELECTURE (11/11)** — Channing : « vérifier pourquoi les informations relevées sont incomplètes et les relancer toi-même ». Cause 1 : les 10 Bigster (es-ES) ont été lues à 9 h 50 avec le lecteur français seul (version espagnole poussée à 11 h) → rien d'autre que VIN et dommages. Cause 2 : 4 de ces pages DEKRA sortent avec des libellés FAUX (« SOH (%) » devant la sellerie, « Descargar fotografías » devant l'énergie, « Informe de inspección de campo firmado » devant la carrosserie — bug du gabarit DEKRA) → repli par POSITION dans le bloc description (`FIELD_ORDER`, ordre identique dans tous les rapports vus). Cause 3 : 3 pages n'ont pas de modèle du tout (titre vide) → complétées à la main d'après leurs sœurs (même code VIN UU1DJF01, même moteur 1793 cm³ / 115 kW) et marque / modèle désormais corrigeables en cliquant le titre du dossier. Les 12 lignes ont été relues côté serveur (script sur les pages rangées dans le storage, mêmes champs que le navigateur) : immat., km, énergie, boîte, 156 ch, carrosserie, pneus partout.
- **FYC → OFFRES · TRANSFERT D'INSPECTIONS EN NOUVELLE LISTE (11/11)** — Channing : « sélectionner chacune des lignes d'inspection et les transférer dans Offres : marque, modèle, 1re immatriculation, kilométrage, dommages estimés (vide s'il n'y en a pas), VIN, prix de revente (demandé avant l'envoi), puis le lien de l'inspection version PDF MC Export ; chaque envoi = nouvelle liste avec titre et prix ». Cases à cocher sur les lignes (en cours et archives), barre d'actions (« Transférer dans Offres », « Relire les rapports » en lot), fenêtre : titre (client comparé + date proposés), prix de revente par véhicule (prix d'attaque proposé), progression par ligne ; la fiche PDF de chaque véhicule est construite (`src/services/fycFiche.ts` : photos, dommages, traduction attendue ≤ 90 s, partagé avec le bouton du dossier) puis PUBLIÉE dans le bucket public `fyc-fiches` (SQL `20261111120000`) pour un lien ouvrable sans compte ; l'offre est créée (`saveOffer`, colonnes véhicule · 1re immat. · km · dommages · VIN · prix · rapport) et s'ouvre dans Offres (relecture de la liste à l'arrivée par l'URL). Les pages Offres / MI-FYC sont gardées montées : la sélection survit à l'aller-retour.
- **FYC · TRADUCTION DES RAPPORTS DEKRA PAR DEKRA (11/11)** — Channing : « souvent dans les inspections il y a les liens pour traduction dans les langues, s'en servir ». Le sélecteur de langue de la page pointe sur l'API DEKRA (`inspection-report?reportId=…&language=xx-YY`), qui répond sans jeton en fr/en/de/nl/it/es/pt ; `dekraLanguageUrls`, `dekraTranslationFrom` (dommages alignés par rang dans le tableau, la liste dévaluation / usage restant celle de la source ; pneus rang à rang ; null si structure différente). Le worker essaie d'abord cette voie, Claude ne sert qu'en repli (danois, suédois, VTI, VWFS). « Acceptable » reconnu dans les 7 langues (« Ter info », « akzeptabel »…). Vérifié Captur fr → nl : 7 dommages et 4 pneus alignés.
- **FYC · DEKRA EN ESPAGNOL ET AUTRES LANGUES (11/11)** — Channing : « apprends à lire cette inspection » (Dacia Bigster, rapport es-ES). Lecteur `dekraReport.ts` : libellés fr / en / es / de / nl / it / pt comparés sans accents ; champs supplémentaires quand le rapport les porte (carrosserie, boîte, énergie, puissance « 115 KW » → 156 ch, cylindrée, sellerie, portes) ; modèle coupé au premier mot moteur (« Bigster hybrid 155 » → Bigster, le libellé complet en version) ; énergie « essence » d'un modèle nommé hybrid → hybride ; sous-libellé d'un dommage (« Pintado : No ») gardé en note sans casser la légende de sa photo ; position à plusieurs segments (« Manecillas de puerta / Manetas / Delantero Derecho ») conservée. `fuelTokenOf` reconnaît « híbrido ». Les deux rapports (fr, es) relus : 7 dommages chacun, 12 et 15 photos.
- **FYC · STOCK DU CLIENT AUX MÊMES CRITÈRES QUE LE MARCHÉ (11/11)** — Channing : « il ne faut pas comparer un 2015 avec un 2026 : prendre en compte au moins le kilométrage et l'année, plus si on peut ». Les filtres MI du marché cible (années, km max, énergie, boîte, carrosserie, puissance, finition) s'appliquent au stock relevé du client (énergie par `fuelTokenOf`, boîte et carrosserie canonisées, une donnée absente n'écarte pas la voiture) ; case « Mêmes critères que le marché cible » cochée par défaut, tuile « comparables » avec le total du modèle en rappel, colonne Ch, message quand rien ne passe. Bochane · Captur : 177 en stock → les 2026 ≤ 22 000 km seulement.
- **FYC · RAPPORTS DEKRA (PAGE HTML PARTAGÉE), TOUTES LES PHOTOS, PHOTOS DES DOMMAGES (11/11)** — Channing : « je n'ai qu'une seule photo, j'aimerais toutes les photos du fichier de base et les photos des défauts ; apprends à lire cette inspection DEKRA ». Lecteur pur `src/lib/dekraReport.ts` (marque, modèle, VIN, immatriculation, 1re immat., compteur, dates et lieu d'inspection, contrôles, tableau « Dommages et corrections » → dévaluation / usage (« Acceptable »), éléments amovibles, pneus, galerie légendée) ; le worker range la page (`fyc/<id>.html`) et télécharge ses photos (hébergeur sans CORS) : voiture → `photos`, dommages → `defect_photos` {path, caption, list, idx} ; fiche PDF : photos de dommages en grille légendée (traduite) sous l'état constaté, toutes les photos du PDF (40 au plus, plus 8) ; PNG/WebP ré-encodés en JPEG à l'export. Vérifié sur le rapport Renault Captur (7 dommages, 8 + 4 photos). Limite dite : l'export .docx GIS@WEB (VWFS) ne référence qu'une photo (les suivantes n'existent pas sur l'hébergeur : 404) et le site est derrière login + MFA. SQL : colonne `defect_photos` ajoutée au bloc 20261111100000.
- **FYC · PHOTOS, TRADUCTION DES VALEURS, ARCHIVES COMPACTES, COMPARABLES ALIGNÉS SUR LE MI (11/11)** — Channing, six retouches sur la fiche PDF néerlandaise de l'Audi Q3. (1) Colonne « Ch » (puissance) dans le tableau des inspections. (2) Photos : du PDF (pdf.js, `src/lib/pdfImages.ts` — images ≥ 500 px, logo écarté, 8 au plus, JPEG) ou des adresses de la page du .docx VWFS (`photoUrlsOfHtml`, hôte public), rangées dans `admin-documents/fyc/<id>/photo_N.jpg` (colonne `photos`) ; miniatures dans le dossier ; fiche PDF : deux en tête, les autres en fin ; bouton « Relire le rapport » pour les dossiers lus avant. (3) Traduction des VALEURS du rapport (énergie, boîte, carrosserie, couleur, équipements, pneus, constats) dans la langue du pays cible : `translate_to` posé par l'export, le worker (`worker/fyc.ts`, Claude Haiku, schéma JSON, listes de même longueur exigées) range `translations[lang]` ; l'export attend jusqu'à 90 s, sinon fiche avec les valeurs d'origine et le dit. Correction au passage du « 62 /427 km » (regex des espaces insécables cassée par le nettoyage du 10/11). (4) MI : le sélecteur Carburant garde la valeur venue du FYC même si aucune annonce en base ne la porte (« Hybride » s'affichait « Tous »). (5) Archives : liste compacte (véhicule, année · km, prix d'achat, prix d'attaque, client comparé, date), le clic rouvre le dossier. (6) Comparables : même filtrage que le MI (`filterObservations` : identité modèle unifiée, énergie/boîte/carrosserie canonisées, accidentées écartées) au lieu d'une règle maison ; annonces relues au retour du MI et sur bouton ; message qui distingue « rien en base » de « rien ne passe les filtres ». SQL : `20261111100000_fyc_photos_traductions.sql` (photos, translations, translate_to).
- **MARKET INTELLIGENCE · FYC, FIND YOUR CUSTOMER** (10/11) — Channing : « un outil d'analyse dans le MI (switch MI | FYC) : on colle un lien d'inspection ou une liste, Ada lit le rapport, on compare notre prix d'attaque au marché (recherche MI dans le pays cible, tous les filtres modifiables) et au stock d'un client (vitrine lue) ; prix d'achat et prix d'attaque saisis ; pas de marge automatique ; export PDF façon MC Export ». Fait : table `fyc_inspections` (SQL `20261110100000_fyc_inspections.sql`, à coller) ; `worker/fyc.ts` télécharge le PDF du rapport depuis le lien partagé (visionneuse VTI / Macadam : `/api/reportviewer?reportType=&reportId=` ; sinon tout lien qui répond un PDF) et le range dans le storage (`fyc/<id>.pdf`, statut queued → fetched) ; le navigateur en lit les champs (`src/lib/fycReport.ts`, pur, testé sur le rapport Cupra Born n° 11145241 : marque, modèle, VIN, 1re immat., km, énergie, boîte, puissance, couleur, portes, places, repeinte, dommages de dévaluation et d'usage ; intitulés FR et EN) → statut read. Page `src/pages/Fyc.tsx` derrière le switch de `MarketIntelligence.tsx` (les deux vues restent montées) : (1) inspections (liens, tableau, pastilles d'état, réessayer, supprimer) ; (2) prix d'achat, prix d'attaque, notes ; (3) marché cible : tous les filtres MI (pays, site, marque, modèle, finition, carburant, boîte, carrosserie, années, km, puissance) pré-remplis depuis le rapport (année ± 1, km × 1,5) et gardés sur l'inspection, chiffres des annonces déjà en base (nombre, médiane, P25–P75, comparables année ± 1 / km ± 30 %, position de notre prix, barre, 5 moins chères), « Voir dans le MI (lance la recherche) » = étude unique posée + mise à jour lancée côté MI ; (4) client cible : contacts de la Carte à vitrine lue (ni échec ni non lisible, ceux qui vendent la marque en tête), exemplaires comparables en stock, prix min / médiane, écart ligne à ligne, verdict ; export PDF A4 à la charte (`src/lib/fycPdf.ts` : logo, voiture, état, nos prix, marché, client). Suite 10/11 soir (Channing, 5 retouches) : plus de numéros d'étapes ; années min/max = l'année exacte de la voiture ; tuiles marché réduites à « Comparables » (nombre, fourchette, P25–P75) et « Notre prix d'attaque » (position parmi les comparables, barre et 5 moins chères sur les comparables ; toutes les annonces si aucun comparable) — plus de compteur d'annonces ni de médiane ; le PDF devient la FICHE CLIENT façon inspection avec nos visuels, dans la langue du pays cible (fr, en, nl, de, da, sv, es, it) : données, équipements (section à deux colonnes séparée par les abscisses pdfjs, 145 entrées sur la Born), pneus montés, état (points à prévoir / traces d'usage, repeinte), notre prix d'attaque, nos coordonnées — jamais le prix d'achat ni les notes ; les constats restent dans la langue du rapport (anglais chez VTI) ; onglet « Archives » (colonne `archived_at`, bouton archiver / remettre en cours), un clic sur une ligne rouvre tout le dossier. Prix d'attaque « en fonction du MI, aux deux endroits » (Channing, même soir) : la règle du MI (`attackPrice`, médiane de la tranche basse) appliquée aux comparables donne le prix proposé ; tant que rien n'est saisi, les tuiles marché ET client l'affichent (« Prix d'attaque proposé par le MI »), la position et la barre se calculent dessus ; le champ de saisie le montre en placeholder avec un bouton « ← MI 23 750 € » pour le reprendre ; un prix saisi prime, la tuile rappelle alors ce que le MI proposerait. Pas fait : photos du rapport dans la fiche (images incluses dans le PDF de l'inspecteur, non extraites) ; rapport en français depuis l'API VTI ; autres visionneuses d'inspection (au cas par cas) ; GIS@WEB (usedcars.vwfs.com) : fiche derrière une connexion avec MFA, non lue par lien → DÉPÔT DE FICHIER (10/11 soir, Channing : « il faut qu'on puisse ajouter un docx à la place d'une URL ») : bouton « Déposer un fichier (PDF, DOCX) », fichier rangé dans le storage (`fyc/<id>.docx|pdf`), ligne « fetched » lue aussitôt par le navigateur, sans worker ; `src/lib/docxText.ts` lit un .docx sans bibliothèque (répertoire central du zip, DecompressionStream) — Word classique (document.xml) ou « docx conteneur » MHT des exports VWFS (quoted-printable → HTML → une ligne par cellule) ; parseur enrichi des libellés VWFS (N° d'identification, Couleur du fabricant, Puissance CV DIN, Kilométrage selon le compteur, Nb. portes / places, 1ère MEC, Année modèle, Options VO, tableau de pneus à une valeur par ligne, modèle court « Q3 Sportback » depuis le libellé long, boîte déduite de « S tronic »), + `asking_price` (« Prix de vente » de la plateforme, affiché « prix demandé par la plateforme » et proposé comme prix d'achat si vide) et `repair_cost` (« Frais remise en état »). Testé sur l'export 2024790787 (Audi Q3 Sportback 2024, 62 427 km, 244 ch, 25 820 €, remise en état 1 587 €, 166 équipements, 4 pneus) ; le rapport VTI reste lu pareil.
- **CARTE · SIGNAL « VITRINE NON LISIBLE » SUR LA FICHE** (09/11 soir) — Channing : « mettre un petit signal sur la fiche du contact lorsqu'on ne peut pas apprendre une vitrine ». Fait : `network_contacts.showcase_unreadable` (la raison en clair ; SQL `20261109120000_vitrine_non_lisible.sql`, à coller — il marque aussi les 18 vitrines déjà jugées illisibles : Bennie Wilmink, Hess, Sellens, Carizy, Scala, OcasionPlus ×3, Keller, DB Autohaus, Chopard, JWHG, Le Bon Plan Auto, Autosphère, Gw-Deutschland, Dosch, Auto Brass, Kleyn, Bestelbus, Van Mossel, et passe leur relevé automatique en arrêté). Affichage : pastille orange « ⚠ vitrine non lisible » dans la liste de la Carte (raison au survol), ligne « Vitrine : non lisible par Ada — raison » sur la fiche, mention dans l'en-tête de la fenêtre Vitrine. Dans la fenêtre Vitrine, onglet Relevés : « Marquer non lisible » avec la raison (arrête aussi le relevé automatique) ou « Retirer le signal » (droit Carte · édition).
- **VITRINE · AUTOBEDRIJF WIJNNE (105, gatsbyvehicles)** (09/11 soir) — Channing : « apprends cette vitrine » (non lue depuis le 04/11 : liste chargée en GraphQL). Fait : site Gatsby « gatsby-theme-vehicles » (Strapi derrière) ; la liste se charge dans le navigateur, mais chaque fiche est générée à la construction du site → lecture SANS clé par le plan de site (`sitemap-0.xml`, fiches `/occasions/<slug>/<id>/`, hors `/aanvraag/`) puis `/page-data/<fiche>/page-data.json` (voiture entière : marque, modèle, type, prix le plus bas, km, année, énergie, boîte, puissance, plaque, VIN, carrosserie, photo) : 105 / 105 complets. Le stock suit les reconstructions du site. Pas fait : Bennie Wilmink (même jour) — liste servie par une API tierce à clé (esp.dtcmediainternet.nl), abandonnée comme Hess/Algolia.
- **VITRINE · KOOIJMAN AUTOGROEP (1 408, dtcvm « next »)** (09/11 soir) — Channing : « apprends cette liste ». La page `/occasion-voorraad/` est la version « next » du plugin voorraad (Powerkraut, même plateforme que Bochane) : rendue par Vue dans `#nextVoorraad`, sans `initialHits`, donc vitrine non reconnue. Fait : détection sur `id="nextVoorraad"` + `window.dtcVm.seoListingFilters`, et le lecteur dtcvm relit la page classique `/voorraad/` avec les mêmes filtres (`soort[]=occasion`), puis pagine comme d'habitude (pas des liens, tri du site conservé) : 1 408 / 1 408 en 141 pages, tous avec km, année, énergie, boîte, plaque ; 5 sans prix (sur demande). Même mécanisme pour toute vitrine « next » de cette plateforme.
- **WORKFLOW · SCORE POUR TOUS, RECHERCHE DE LEADS, ONGLET RENDEZ-VOUS PRIS** (09/11) — Channing, « demandé par les comptes de prospection » : (1) « tout le monde a accès au Score et voit les scores de tout le monde » : onglet Score affiché à tous (plus de condition MC Export/admin) ; RPC `org_scoreboard` recréée (SQL `20261109100000_score_pour_tous.sql`, à coller) : sans organisation = toutes les organisations pour tout compte connecté, colonne organisation ; le filtre par organisation reste (« Toutes les organisations » par défaut). (2) Leads de prospection (comptes hors MC Export, manager compris) : barre de recherche sur les titres des leads à prendre ; dès 2 caractères, une liste unique de toutes les veilles, chaque lead avec le logo de sa plateforme (pastille lbc orange / LC rouge, AutoScout24, mobile.de, sinon initiales du site) et le nom de sa veille, mêmes boutons Prendre / Rejeter ; « Revenir aux veilles » ou vider le champ. Cherche dans les leads encore à prendre (pas les pris ni les rejetés). (3) Négociations : sélecteur « En cours · N | Rendez-vous pris · N » ; la liste des rendez-vous pris (`src/components/RdvList.tsx`) = négociations archivées « Rendez-vous pris ! » de l'organisation, les miennes en entier (annonce, vendeur cliquable, prix demandé / négocié, photos, journal des notes daté, « Remettre en cours ») et celles des collègues (titre, annonce, numéro, notes, qui) ; recherche libre. Suite 09/11 soir : (a) Channing : « en tapant t roc je trouve une Aygo » (« t » dans Toyota, « roc » dans irréprochable) → `src/lib/leadSearch.ts` (pur, testé) : chaque mot tapé doit commencer un mot du titre, et la requête collée (« troc ») est cherchée au début d'une suite de mots (« t roc » = « t-roc » = « troc », « c4x » = « C4 X ») ; (b) Channing : « dans Équipe, pour chaque compte, sélectionner ceux dont les scores s'affichent » → `profiles.score_visible` (vrai par défaut, même SQL du 09/11), carte « Score (apparaît dans l'onglet Score) » à côté du rôle manager dans Admin, la RPC exclut les comptes à faux. (c) Channing : « un podium de rendez-vous en haut, juste le nombre de rdv pris ; une option monthly remise à jour tous les mois, et une option All time » → podium livré puis RETIRÉ le soir même (Channing : « j'aime pas le podium, enlève-le, mais garde le tri mensuel ou all time ») ; sélecteur « Ce mois-ci » (mois civil en cours, heure de Paris, par défaut, retenu sur le navigateur) / « Depuis toujours » ; la RPC prend `p_since` (leads par date de prise, négociations par date d'ouverture, rendez-vous par date de validation ; même SQL du 09/11, fonction recréée en (text, timestamptz) ; l'ancienne signature est encore lue en repli). Pas fait : date/heure du rendez-vous lui-même (la fiche n'en a pas : la date affichée est celle de la validation) — à ajouter si les commerciaux la notent.
- **VITRINES · BOCHANE (2 143) ET REGGE AUTOGROEP · LISTE « TABLEAU_VEHICULES »** (09/11) — Channing : « le stock de Bochane Groep affiche 60 véhicules alors qu'ils en ont 2 000+ » + deux signalements de la boîte à apprendre. Fait : (1) **dtcvm / Bochane** : l'URL de la vitrine trie « au hasard » (`orderby=random`, chaque page remélange) et le site convertit `from` en page × 10 alors que ses liens avancent de 12 → doublons et arrêt à 60. Le lecteur pagine sur la date d'ajout (`created-desc`) avec le pas des liens de pagination de la vitrine, et s'arrête si le site renvoie deux fois la même position : 2 142 / 2 143 lus en 215 pages (testé). (2) **jetlisting / Regge Autogroep** (WordPress Elementor JetEngine) : `/page/N/` rend toujours les 6 mêmes voitures et l'AJAX JetEngine refuse (« Invalid query signature ») → lecture par l'API REST WordPress du site (156 fiches, marque/modèle/énergie/boîte/carrosserie en classes) puis chaque fiche pour km, année et prix : 156 / 156 complets. (3) **Parseur d'offres** : en-têtes à 3-4 colonnes acceptés quand toutes sont reconnues (`Marque / Modèle / Kilométrage / Prix`) ; lots à fourchette « 51.049km hasta 76.659km », « 13.250€ hasta 14.400€ » → borne basse retenue, fourchette gardée en colonnes « Fourchette km / prix », avertissement ; points de milliers (« 13.250 ») ; millésime en tête de la désignation (« 2025 C4X HYBRID… ») lu comme année et retiré du modèle : 65 / 65 lignes avec année, km, prix, énergie, boîte. Les deux signalements sont cochés.
- **E-MAILS · SIGNATURE EN IMAGE PAR COMPTE** (08/11) — Channing : « ma signature mail en image n'est toujours pas intégrée, voici l'image de base à intégrer dans le mail » (le droit Gmail `settings.basic` n'étant pas accordé, worker_logs : « délégation domaine non accordée »). Fait : une image par compte dans le storage (`admin-documents/signatures/<adresse>.png|jpg`, chemin déduit de l'adresse, rien à coller), déposée depuis Admin → « Ma signature e-mail » (aperçu, remplacer, retirer ; aussi dans le petit menu du bandeau des comptes sans page Admin) ; le worker l'envoie EN LIGNE dans le message (multipart/related, `cid:`), affichée sous le texte sans URL externe ni téléchargement (`worker/mailMime.ts`, structure testée). L'image de Channing est déjà déposée. La signature HTML Gmail, si le droit est un jour accordé, s'ajoute au-dessus de l'image. Gardée 30 min par adresse côté worker.
- **E-MAILS · SIGNATURE GMAIL DE L'EXPÉDITEUR** (07/11) — Channing : « ma signature qui est enregistrée [dans Gmail]… c'est possible de l'intégrer ? ». Fait : le worker lit la signature enregistrée dans les paramètres Gmail de l'expéditeur (API `sendAs`, droit `gmail.settings.basic` à ajouter à la délégation domaine, à côté de `gmail.send` ; gardée 30 min par adresse) et l'ajoute sous le texte des e-mails envoyés en son nom depuis Ada (dossiers, relances Carte, réponses aux demandes du site) : message en texte + HTML (`worker/mailMime.ts`, partie pure testée), comme un envoi depuis Gmail. Sans le droit ou sans signature : envoi en texte seul comme avant, un avertissement par adresse dans worker_logs. Les mails types n'écrivent plus que « nom, MC Export » dans `{signature}`. Pas concernés : rappels et messages internes d'Ada (texte seul).
- **DEMANDES DU SITE · ONGLET ADMIN ET RÉPONSE PAR E-MAIL** (07/11) — Channing : « traiter les demandes du site directement sur Ada, un onglet dispo uniquement pour les administrateurs, avec la possibilité d'envoyer des mails pour les personnes connectées ». Fait : onglet « Demandes » (`/demandes`, bandeau et garde de route : administrateurs seulement, masquable dans « Mes onglets ») ; liste des formulaires de mc-export.com (`site_leads`) par statut (à traiter / traitée / écartée) et par profil, fiche complète (contact cliquable tel/mailto, voiture, détails, provenance, message), notes enregistrées au blur, boutons Traitée / Écarter / Remettre à traiter (cochent aussi le rappel `site_lead:<id>` de la cloche) ; réponse par e-mail avec mail type dans la langue de la demande (`src/lib/leadMail.ts` : « Offre de rachat » avec montant obligatoire, « Demande de compléments », « Prise de contact pro » ; fr/en/it/es/de/nl, danois → anglais), aperçu, envoi par la file `dossier_emails` (`kind = reponse_site`, `lead_id`) au nom du compte connecté, journal des envois par demande avec statut. Migration `20261107110000_demandes_site_emails.sql` (à coller ; elle reprend celle de la relance groupée Carte) : `lead_id`, contrainte « dossier, contact ou demande », verrou d'organisation ouvert aux admins pour ces lignes. Suite 07/11 (Channing : « avoir la traduction à droite lorsque c'est dans une autre langue ») : pour une demande non francophone, le même mail type en français s'affiche à droite de l'éditeur, champs remplis ; si le texte étranger est retouché, la traduction suit le modèle, pas les retouches (dit à l'écran). Pas fait : traduction vivante du texte retouché (passerait par le worker, comme les agents) ; pièces jointes ; pas d'alerte quand une demande arrive pendant qu'on est sur l'onglet (bouton Recharger).
- **CARTE · CATÉGORIES, MARQUES ET RELANCE GROUPÉE** (07/11) — Channing : « trier par catégorie directement en plus des pays, dissocier loueur et leasing… puis envoyer un mail à plusieurs personnes sans qu'eux puissent voir tous les mails associés, les cc ». Fait : (1) nouvelle catégorie « Leasing » (`leasing`) distincte de « Loueur » ; Agilauto, Ayvens France et FlexiFleet reclassés en leasing, Flexicar en concession (Hertz, Avis, Rent A Car, Record Go, First Location restent loueurs) ; (2) sous les pays, des pastilles par catégorie (effectifs sous le pays courant) et un sélecteur « Marque » (marques vendues ou cherchées, avec effectifs) ; « tout afficher » les remet à zéro ; (3) bouton « Relance groupée (N) » à côté de « Relevé groupé » : fenêtre avec les contacts filtrés ayant une adresse (cochables), objet, texte avec champs `{prenom}` `{societe}` `{ville}` `{pays}`, aperçu, brouillon gardé sur le navigateur, « Copier les adresses (Cci) ». L'envoi dépose UNE ligne par destinataire dans la file `dossier_emails` (`kind = relance_contact`, `contact_id`, `batch_id` commun) : le worker envoie un e-mail séparé par personne, au nom du compte connecté (adresse Google Workspace obligatoire), et la fenêtre suit l'état de chaque envoi. Migration `20261107100000_relance_contacts.sql` (à coller) : `transaction_id` facultatif, colonnes `contact_id` / `batch_id`, contrainte « dossier ou contact », verrou d'organisation accepte l'onglet Carte pour ces lignes. Suite 07/11 (Channing : « quand je clique, rien ne se passe ; il faut un mail type pour chaque catégorie, en anglais pour les loueurs ») : la fenêtre n'était rendue que fiche ouverte (bouton dans la liste) → rendue au niveau de la page ; un onglet par catégorie présente, chacun pré-rempli avec son mail type (loueurs : anglais, demande des listes à jour ; leasing / concession / trader / convoyeur : français pour les pays francophones, anglais sinon, boutons FR/EN pour re-remplir), champ `{signature}` (nom, MC Export, adresse) ; chaque destinataire reçoit le texte de sa catégorie. Pas fait : pièces jointes et mise en forme (texte brut).
- **OFFRES · LISTE « STOCK EXPORT » (ES, 06/11, Channing) APPRISE — LIVRÉ.** Colonnes : MFG → marque (CUPRA, DACIA… plutôt que la marque du VIN, qui disait SEAT pour une Cupra), LICENSE → plaque, LICREG → 1re immatriculation (série Excel), TRIM MODEL → désignation, NET PRICE → HT, Dekra → rapport. Deux règles de classe : la colonne « MODEL » qui porte un code de flotte (« CW41 », « DV19 ») laisse le modèle à la désignation quand celle-ci commence par un modèle connu de la marque ; deux colonnes couleur (« GRA » puis « Gris Graphene ») : la plus parlante gagne. Accents retirés dans la reconnaissance des modèles (« León » = LEON). 305 véhicules lus.
- **LEADS DE PROSPECTION · UN ADMIN VOYAIT TOUTES LES AGENCES (06/11, Channing : « avec mon compte je vois les recherches de Thouaré et de Segré alors que je ne suis pas le manager ») — CORRIGÉ (SQL à coller).** Preuve : son profil est admin et non manager ; le SQL du 05/11 a mis la lecture des études partagées et des veilles sur ada_manager_orgs(), qui rend toutes les organisations à un admin (règle faite pour les Statistiques). Migration 20261106100000_leads_perimetre_sans_admin.sql : nouveau périmètre ada_lead_orgs() = sa propre organisation + celles qu'il gère s'il est manager, sans cas admin ; les quatre règles de lecture / modification passent dessus. Testé sur cluster jetable : admin MC Export non manager → MC Export seulement ; le même compte manager de Thouaré → les deux. ada_manager_orgs() reste pour les Statistiques et l'attribution des leads.
- **MANAGER MULTI-ORGANISATIONS · ÉTUDES ET VEILLES DE L'AUTRE AGENCE INVISIBLES (05/11, Channing : « segre@… manager aussi de Thouaré ne voit pas les résultats ni les études quotidiennes de Thouaré ») — CORRIGÉ (SQL à coller).** Preuve : le profil porte bien managed_orgs = {Thouaré} et is_manager, mais les règles de lecture du 30/10 (ada_shared_search_visible, ada_watch_visible, policies daily_searches_org_shared_select / prospect_watches_org_select, et celles du 01/11 entre managers) comparaient à my_organisation(), une seule organisation, au lieu du périmètre ada_manager_orgs(). Hier, la correction ne portait que sur la page Admin (les pastilles qui sautaient). Migration 20261105100000_manager_visibilite_multi_org.sql : toutes ces règles passent sur « = any(ada_manager_orgs()) » ; testée sur cluster jetable (étude et veille de Thouaré visibles depuis le périmètre Segré, rejouable).
- **VEILLES · FAUX « DOUBLON » ENTRE PLATEFORMES (05/11, Channing, Segré : « un T-Roc La Centrale en doublon avec un GLA Leboncoin ») — CORRIGÉ.** Cause de classe : la règle « même voiture » entre veilles (01/11) ne comparait que l'année, le kilométrage (± 2 %) et le prix (± 3 %), jamais le titre. Désormais la marque, le modèle (clé du référentiel, lus dans le titre : nouveau module vehicleIdentity) et l'énergie doivent concorder quand ils sont connus des deux côtés ; un modèle qui commence l'autre reste compatible (« GLA » / « GLA 200 »), « T-Roc » / « GLA », « 308 » / « 3008 », « Tucson » / « Sportage » ne le sont plus. Titre sans marque reconnue en tête : on ne tranche pas, les chiffres décident comme avant.
- **VITRINE · VPN AUTOS PAR AGENCE (05/11, Channing : « cette vitrine ne marche toujours pas », fiche VPN Angers) — CORRIGÉ.** Deux causes : le relevé de 11 h 52 tournait encore sur l'ancien worker (déployé à 11 h 53) ; et la liste filtrée par agence n'est stable dans aucun tri (ex æquo qui changent de page : 194 lues sur 294). Désormais Ada lit la liste deux fois (prix croissant puis décroissant, date en troisième si besoin) et réunit les cartes : Angers 294 / 294 en 33 s, réseau entier 1 464 / 1 461. Le paramètre « page » est remis en dernier dans l'adresse (« ?page=2&pdv_name=… » rendait la page 1). Le lieu de chaque carte est conservé.
- **VITRINE · VPN AUTOS APPRISE (05/11, Channing) — LIVRÉ.** Lecteur « eveho » (Nuxt rendu serveur, cartes « component-single-vehicle » : marque, modèle, version, prix, km, année, énergie, boîte, lieu, photo), 23 par page, 64 pages. Le tri par prix de l'URL n'est pas stable entre pages (1 393 lues sur 1 461, doublons) : tri par date de publication imposé → 1 461 / 1 461 en 23 s.
- **VITRINES · PASSAGE DE 1 H « RIEN À RELEVER » (05/11, Channing : « les relevés quotidiens ne se sont pas faits ? ») — CORRIGÉ.** Preuve : le passage de 01 h 01 a tourné et a tout ignoré, car la règle « relevée il y a moins de 22 h = déjà faite » comptait le rattrapage d'hier 10 h. Règle de classe désormais : une vitrine est due si son dernier relevé n'a pas commencé le jour même (jour civil de Paris) ; le passage de 1 h relit donc tout chaque nuit, et un redémarrage en journée ne relit pas ce qui a déjà été fait ce jour-là. Au déploiement, le rattrapage lit toutes les vitrines du jour.
- **VITRINE · COMPARER NE VOYAIT QUE 89 VENTES SUR 305 + MODÈLES EN COMMUN (04/11, Channing : « ils ont plein de Toyota, on a sûrement des ventes qui auraient correspondu ; ils ont une Suzuki Ignis, on aurait pu leur proposer ce genre de modèles ») — CORRIGÉ / LIVRÉ.** Preuve en base : 216 ventes sur 305 n'ont pas de dossier véhicule (le tableur des ventes ne porte que le libellé « Véhicule : SUZUK IGNIS », « YARIS CROSS TRAIL »…, ni année ni km) : Comparer les ignorait. Désormais leur marque et leur modèle sont lus dans le libellé grâce aux modèles connus (SUZUK → SUZUKI, YARIS CROSS → TOYOTA), le km dans la ligne « [Négociation] … 44 200 km » quand elle existe ; sans année, elles restent hors appariement strict (tuile « dont N sans année ou km ») mais entrent dans le nouveau bloc « Modèles en commun » : par marque et modèle, ce qu'ils ont en stock (effectif, prix mini) face à nos ventes et à nos offres (effectif, achat HT mini), sans condition d'année ni de km. Le rapprochement strict (même année, km ± 15 000, énergie/finition/puissance) est inchangé : les 16 Yaris / Yaris Cross appariées chez Zeeuw & Zeeuw étaient simplement en dessous du seuil de prix. Pour un appariement précis de ces 216 ventes, il faudrait l'année et le km dans le tableur ou un dossier véhicule lié.
- **OFFRES · FICHIER CUPRA RAVAL (21/10) LU (04/11, Channing) — CORRIGÉ.** Cause de classe : les valeurs du fichier étaient stockées en texte (« 50 », « 01-12-26 », « 1 »), chaque ligne de voiture passait pour une ligne d'en-têtes → lecture « par blocs », 0 véhicule. Une ligne d'en-têtes doit maintenant avoir au moins 5 intitulés texte, aucun qui ressemble à une valeur, et au moins 3 colonnes reconnues. 20 Cupra Raval lues ; le fichier ne porte AUCUN prix (colonne « Price net » vide), signalé en avertissement.
- **OFFRES · QUATRE LISTES « CARLINE » APPRISES (04/11, Channing : stock, kia.stell, mis, toyota) — LIVRÉ.** Même fournisseur, même gabarit : « Carline » = modèle + version (« Byd Atto 3 Comfort », « Ev9 Rwd Earth… »), « Date Imm. » = 1re immatriculation (numéro de série Excel), « Facturation » = régime de TVA ligne par ligne : « TVA Récupérable - Prix HT » reste en HT, « Régime de la marge - Prix TTC » bascule la colonne « Prix HT / TTC » en TTC non récupérable (218 HT / 217 TTC sur la liste mis). Au passage : « Ceed_sw » lu comme CEED SW, « Nuova / Nuovo » sautés devant le modèle comme « Nouveau / New ». Lu : 305, 43, 435 et 271 véhicules.
- **VITRINE · GRUPPO GHEDINI APPRISE + 13 FICHES SANS VITRINE ARRÊTÉES (04/11, Channing) — LIVRÉ.** Lecteur « rswusato » (WordPress thème rswstarter : cartes vehicle, marque/modèle/version, date, km, énergie, boîte, prix, pages /page/N/) : 223 voitures en 15 pages, testé en direct. Les 13 fiches qui ne sont pas des vitrines de stock (Autolity, Fleetcom, Ribes, Internal cars, Agilauto, Ayvens, Rent A Car, Avis, First Location, FlexiFleet, VGRF, Domingo Alonso ×2) passées en relevé « Arrêté ».
- **VITRINE · GRUPPO BOSSONI APPRISE (04/11, Channing) — LIVRÉ.** Lecteur « vehiclelistapi » : la liste est rendue côté client (Vue) mais l'API du site « /api/filtered-vehicle-list » livre tout avec les filtres de l'URL de la fiche, par pages de 500. Test en direct : 4 017 / 4 017 voitures en 11 s (neuf, km 0, usato, aziendale ; 215 réservées marquées ; les neuves sans année ni km, c'est normal).
- **VITRINE · OFFRE CLIQUABLE DEPUIS « COMPARER » (04/11, Channing) — LIVRÉ.** Dans la colonne « Notre offre », le nom du lot (ex. « BMW & AUTRES — OFFRE MC EXPORT · stock 03.11 ») ouvre Offres directement sur ce lot (lien interne /offres?offer=…&view=analyse). Retour : la Carte reste montée avec sa fenêtre Vitrine, ses onglets et ses filtres (keep-alive des pages visitées) ; un clic sur « Carte » dans le menu ramène exactement là où on s'est arrêté.
- **ÉQUIPE · « MANAGER AUSSI DE… » QUI SAUTAIT (04/11, Channing : « le compte Segré est aussi manager de Thouaré, mais ça saute de temps en temps ») — CORRIGÉ.** Cause de classe : la page Admin ne relisait pas la colonne managed_orgs au rechargement (la RPC des comptes ne la porte pas, et la lecture d'appoint ne la demandait pas), donc après un rechargement la page croyait la liste vide ; au clic suivant sur une pastille, elle enregistrait cette seule organisation et l'autre disparaissait. Désormais : colonne relue au chargement (repli si le SQL du 30/10 manque), liste repartant de la base avant chaque clic, et vérification après enregistrement avec message si la base diffère de l'écran. Rien n'est perdu en base : il suffit de recocher Thouaré une fois.
- **OFFRES · LISTE « 14 x VITO KASTEN MET GUTACHTEN » APPRISE (04/11, Channing) — LIVRÉ.** Colonnes allemandes reconnues : Modellname → désignation, Modellgruppe → modèle (« Vito Kasten » rapproché de VITO), Fahrgestellnummer → VIN (la marque vient du VIN, W1V = Mercedes), Gutachten → rapport (lien). Bogue de classe corrigé : les liens de cellule étaient décalés quand la feuille ne commence pas en A1 (plage B2:M16, liens en colonne M perdus). 14 véhicules lus, prix lus en TTC (colonne « Preis » sans mention brutto/netto). Ligne de la boîte à apprendre passée en « traité ».
- **VITRINES · 49 ÉCHECS DU RATTRAPAGE TRAITÉS (04/11, Channing : « apprends les 49 vitrines qui ont échoué, et remets les bons URL si besoin ») — LIVRÉ (partiel, raisons données).** Dix lecteurs ajoutés au worker, chacun testé en direct : webspark compact (Bony 230 pages, Sofibrie 286, Edenauto Anglet 43, SIPA 119 pages — trois variantes de carte, 10 s par page car l'hébergeur MotorK répond 429), flexicar (API publique services.flexicar.es, 12 par page ; l'URL de la fiche choisit la concession, la province ou tout le réseau : Murcia 174, Madrid 4 928, Oviedo 167…), interstrip (12), shopware/Bleker (2 590 en 250 pages), wpcarsync/Voets (20 : seule la première page est servie, la pagination est en JavaScript), divivoertuig/Van Dijk (7), carwp/C.A.R (169 sur 5 pages de marque), regeljelease/Van der Wal Vans (426), vgrf/Škoda Nantes (115), yooflex/Groupe Hecquet (173 pour 220 annoncés, ordre instable entre pages), dutchvans (359). URL corrigées sur 19 fiches (page de stock au lieu de l'accueil ; les sept fiches Flexicar pointent chacune sur leur province ou concession, sinon elles partageaient le même relevé). Non lus, et pourquoi : Scala et Sellens (pagination AJAX avec jeton / pare-feu), OcasionPlus (API introuvable), Hess (recherche Algolia à clé), Wijnne, Keller, DB Autohaus, Chopard, JWHG, Le Bon Plan Auto (listes chargées par une API non publique), Autosphere (réseau national de 15 000 voitures, pas une concession), Gw-Deutschland (connexion requise), Dosch (page mobile.de bloquée), Auto Brass et Kleyn Vans (sites injoignables), Bestelbus (Cloudflare). Pas des vitrines de stock : Autolity, Fleetcom, Ribes, Internal cars, Agilauto, Ayvens, Rent A Car, Avis, First Location, FlexiFleet, VGRF (groupe), Domingo Alonso (groupe).
- **VITRINE · GROUPE DMD / MUSTIÈTE APPRISE (04/11, Channing : « apprends cette vitrine ») — LIVRÉ.** Lecteur « catalogpager » : site Symfony maison (groupe-dmd.fr), cartes « fiche_vehicule », pages servies en POST sur /ajax/search?flag=html avec filters[page]=N (96 pages de 12). Test en direct : 1 143 / 1 143 véhicules annoncés en 4 min, marque/modèle via splitTitle (« Land-rover » déplié), puissance lue dans la version.
- **VITRINE · RELEVÉ NOCTURNE JAMAIS PARTI (04/11, Channing : « la mise à jour de relevé ne s'est pas faite ? ») — CORRIGÉ.** Preuve en base : aucun message de l'ordonnanceur entre 23 h et 7 h, aucun relevé automatique depuis sa mise en place (11/10). Cause : l'heure de Paris était lue en fr-FR, qui écrit « 01 h » → NaN, donc jamais égale à 1 (même bogue que dailySearches le 27/07, corrigé de la même façon : chiffres seuls, repli UTC). Ajout d'un rattrapage : au redémarrage, si le créneau est passé et que rien n'est parti ce jour, le passage part tout de suite (vitrines relevées depuis moins de 22 h ignorées).
- **VITRINE · GRAPHIQUE V4 + 3 VITRINES APPRISES (04/11, Channing : « des traits au milieu qu'on ne comprend pas, couleurs pas bonnes, voit ce qui se fait en ligne ») — LIVRÉ.** Distribution des prix refaite à la manière des outils de référence : tuiles (effectif, min, quart bas, médiane, quart haut, max, médiane des disparus avec l'écart en %), légende à deux séries (bleu = sélection, orange = disparus sous les mêmes filtres, palette validée daltonisme), barres fines à coins arrondis, grille horizontale discrète, plus aucun trait dans le tracé, infobulle au survol d'une tranche (effectifs et parts), vue tableau en un clic ; tranches fixes de 10 000 € et queue « et + » conservées. Trois lecteurs de vitrine ajoutés au worker (les 5 relevés échoués du 03/11 soir) : openflex (Vikings Auto, 1 823 véhicules en 50 pages, occasions ET neufs), autopolis.sk (109 en 2 pages de 100) et webspark/dealerk (Cobredia-AUTOSTYLE, 204 en 14 pages ; l'origine MotorK répond 429 après deux pages hors cache rapprochées → une page toutes les 10 s et reprise 5/10/20/40 s). Restent non lus : Van Mossel Mertens (stock Gatsby sur GraphQL sans introspection) et Carizy (API GraphQL à requêtes signées).
- **VITRINE · GRAPHIQUE V3 + AIDE ROTATION (03/11 soir, Channing) — LIVRÉ.** Distribution des prix : deux barres côte à côte par tranche (bleu = sélection, ambre = disparus sous les mêmes filtres), légende en tête avec effectifs et médianes, traits pleins pour les deux médianes, plus de pointillés ni de texte superposé. Tableau par modèle : « i » avec infobulle sur Rotation (disparus ÷ (en stock + disparus) depuis le premier relevé) et sur Jours en stock (de la mise en ligne ou première vue à la disparition ; deux relevés seulement = toutes les durées égales à leur écart).
- **VITRINE · TRI DU STOCK (03/11, Channing) — LIVRÉ.** Menu « Trier par » dans l'onglet Stock : date d'ajout ↓ (défaut) / ↑ (date de départ dans la vue Disparus), alphabétique, prix ↑ / ↓ (en euros, sans prix en fin), kilométrage ↑, année ↓.
- **VITRINE : UNE SEULE FENÊTRE (03/11, Channing « okay go » sur la proposition de fusion) — LIVRÉ.** `ShowcaseModal` remplace « Stock relevé » + « Comparer » : un bouton « Vitrine » sur chaque fiche de la carte (même sans adresse : la fenêtre le dit et propose de la renseigner). Quatre onglets qui partagent filtres (marque, modèle, carburant, années, finition), recherche et la colonne « Marché en direct » : Stock (en stock / nouveaux / disparus / prix bougés, distribution des prix, colonne « Chez nous » = écart de la meilleure correspondance + bouton Marché), Comparer (ventes / offres, seuils, tri, une ligne par voiture, KPI), Analyse (vélocité, baisses avant départ, distribution, tableau par modèle : en stock, médianes, disparus, jours en stock, rotation ; clic = filtre le Stock), Relevés (historique complet avec durée, lecteur, nouveaux/disparus/prix, auteur, notes ; réglage quotidien/hebdomadaire/arrêté enregistré en base via `setStockFrequency`, fail-open ; « Relever maintenant » avec progression). Les deux anciens composants restent comme bibliothèque de pièces (lignes, histogramme, KPI).
- **DISTRIBUTION DES PRIX, V2 (03/11 soir, Channing : « indigeste, écrasé, tranches de 10 000 € ») — LIVRÉ.** Tranches FIXES de 10 000 € (la queue au-delà du 99e centile regroupée en « et + », grisée), axes tracés avec graduations, libellé par tranche (« 20 k€–30 k€ »), compte au-dessus de chaque barre, médiane de la sélection et des disparus en repères nommés, disparus superposés en pointillés ambre par tranche ; fenêtre « Stock relevé » en quasi plein écran (96 vw × 92 vh), graphique jusqu'à 320 px de haut.
- **VITRINE PARTAGÉE (03/11, Channing : « partage le relevé entre les fiches avec la même vitrine ») — LIVRÉ.** Constat : quatre fiches BYMYCAR (Villeneuve-Loubet, Noisy-le-Sec, Paris, Toulon), un seul site du groupe ; rien n'avait été perdu (Paris et Toulon n'ont jamais eu d'adresse). `showcaseKey(url)` = hôte sans www + chemin sans barre finale + paramètres, en minuscules. `runDealerStock` lit le site UNE fois puis recopie le relevé (enregistrement et diff par fiche, run « · vitrine partagée », avertissement qui nomme les fiches sœurs) sur toutes les fiches de même clé ; l'ordonnanceur nocturne ne lance qu'une fiche par vitrine. Vaut aussi pour « Relever maintenant » depuis n'importe quelle fiche sœur.
- **VITRINES : RELEVÉ NOCTURNE DE TOUTES, FILTRES ET DISTRIBUTION DES PRIX (03/11, décision Channing : « si cela ne coûte rien, on le lance sur l'ensemble des vitrines ; créneau 1 h tous les jours ; hebdomadaire ou quotidien, quotidien par défaut ; GO ») — LIVRÉ, SQL 20261103100000 à coller.** Chiffrage prouvé : 14 vitrines lues en 30 j, 30 756 véhicules, 28 min de worker par passage, 0 relevé via Zyte, 46 534 lignes en base → 0 € externe. (1) Ordonnanceur : 1 h Paris chaque nuit, TOUTES les vitrines enregistrées (même jamais lues : l'échec part dans la boîte à apprendre pour être corrigé le lendemain), `stock_frequency` daily (défaut) / weekly (> 6 j) / off, jamais deux fois le même jour, Zyte toujours exclu ; fail-open sans la colonne. (2) Fiche contact : « Relevé auto » (quotidien / hebdomadaire / arrêté) à côté de l'URL, affiché dans le détail ; enregistrement fail-open. (3) Fenêtre « Stock relevé » : filtres marque, modèle, carburant (famille lue dans la colonne ou le titre), année min, année max, finition (lue dans le titre), appliqués aux quatre vues + recherche ; bouton « Distribution des prix » : histogramme SVG de la sélection, min / quart bas / médiane / quart haut / max, et la médiane des DISPARUS sous les mêmes filtres (ce qui se vend face à ce qui reste). Migration testée deux fois sur cluster jetable (idempotente).
- **STOCK CONCESSION : RELEVÉS LONGS (03/11, constat Channing : « la lecture de BYMYCAR tourne depuis plusieurs minutes ») — LIVRÉ.** Preuve : le relevé n'était pas bloqué, il était long — BYMYCAR liste désormais tout le groupe (6 734 voitures, 281 pages de 24, pages servies en 3,5 s) : 12 min, terminé seul à 20 h 13, sans aucune progression visible. Trois corrections de classe : (1) datamotive lit ses pages par lots de 4 en parallèle (le premier trou arrête comme avant) ; (2) le worker écrit pages et véhicules lus dans la ligne du relevé toutes les 5 s, la fenêtre « Stock relevé » affiche « page N, X véhicules déjà lus (M min) » ; (3) au démarrage du worker, tout relevé « en cours » depuis plus de 2 h est marqué interrompu (un redémarrage tuait la lecture et la ligne restait « running » pour toujours — BYMYCAR 16/10).
- **OFFRE VITO MIXTO, PRIX DE LOT PAR UNITÉ HT (03/11, Channing : « apprends Ada à lire cette liste en divisant le prix pour chaque unité, hors taxe ») — LIVRÉ.** Quatre corrections de CLASSE dans le parseur : (1) la BONNE FEUILLE — la première (« Overview ») n'était qu'un récapitulatif, Ada prend la feuille dont une ligne d'en-têtes reconnaît le plus de colonnes véhicule avec des lignes dessous ; (2) LIENS des cellules lus (« Open report » → adresse du rapport Dekra) ; (3) PRIX DE LOT : une colonne de prix nommée special / deal / lot / combi / bundle / package est le prix par unité du lot = notre prix d'achat HT, les autres prix (« Offer price ») restent en extras ; (4) ligne « Total » ignorée ; « Damage report » reconnu comme rapport, pas comme montant. Preuve : 9 Vito 116 CDI (W1V → Mercedes), 30 900 € HT chacun (= 278 100 / 9), dommages Dekra par voiture, 1re immat 2025, lien rapport ; fichier CQS toujours 315 lignes.
- **COMPARER : GEL DE LA PAGE CORRIGÉ (03/11, constat Channing : « la page Comparer crash à chaque fois ») — CORRIGÉ.** Cause : depuis la normalisation des modèles (02/11 soir), `normalizeModel` tournait DANS la boucle des paires (4 706 voitures Kamux × 1 988 véhicules d'offres ≈ 9 millions de rapprochements sur les listes de modèles) → onglet figé. Désormais : normalisation mise en cache par (marque, modèle), nos véhicules indexés par (marque, modèle normalisé, année), chaque voiture du contact ne rencontre que les candidats de son segment. Preuve : comparaison Kamux complète en 27 ms, mêmes résultats (143 voitures appariées, 407 paires).
- **LEBONCOIN : MARQUES APPRISES (02/11, constat Channing : « j'ai ingéré un lien MG HS, Ada se trompe encore : marque et modèle non choisis ») — CORRIGÉ.** Preuve : l'ingestion avait bien appris le code marque « MG/MG MOTOR » et le code modèle « MG/MG MOTOR_HS » (dictionnaire + mémoire validée), mais l'adaptateur Leboncoin n'apprenait QUE les modèles (u_car_model) et écrivait la marque telle quelle (« u_car_brand=MG ») → le site ignorait marque et modèle. Désormais : marques apprises (u_car_brand, indexées par libellé et par chaque morceau « MG », « MG MOTOR »), marque dérivée du préfixe du code modèle appris, et marque encodée dans l'URL (u_car_brand=MG%2FMG%20MOTOR comme l'URL humaine validée). Test : MG HS → `u_car_brand=MG%2FMG%20MOTOR&u_car_model=MG%2FMG%20MOTOR_HS` ; Toyota RAV4 et Mercedes Classe GLA inchangés. Rappel : le dictionnaire appris se recharge toutes les 10 min dans un onglet déjà ouvert.
- **COMPARER · MODÈLE NORMALISÉ (02/11, constat Channing : « le comparateur ne trouve rien sur Leboncoin et La Centrale, alors que les liens des études en trouvent ») — CORRIGÉ.** Cause prouvée : Kamux écrit « EQC 400 » dans son champ modèle ; le marché en direct partait avec ce modèle, que Leboncoin/La Centrale ne savent pas poser (0 annonce), alors qu'« EQC » donne 7 annonces avec les mêmes filtres. `normalizeModel` (référentiel + livres des sites, même source que l'onglet Offres) : le plus long modèle connu qui commence le libellé gagne (« EQC 400 » → EQC, « ID.4 GTX » → ID.4, inconnu gardé tel quel) ; appliqué au pré-remplissage du marché en direct ET à l'appariement (leur modèle et le nôtre). Vérifié : La Centrale a bien appris « EQC » (code eqc, livre du 02/11 21 h 29) et Leboncoin l'a depuis juillet.
- **COMPARER · FILTRE ÉNERGIE (02/11, Channing) — LIVRÉ.** Menu « Énergie » (toutes / essence / diesel / hybride / hybride rechargeable / électrique / gaz) à côté du tri, sur l'énergie de leur voiture, dans la vue correspondances et dans la vue stock complet.
- **COMPARER · PRIX DES OFFRES EN DEVISE (02/11, constat Channing : « des véhicules à plus de 100 000 € via mes offres alors que ce ne sont pas ces prix ») — CORRIGÉ.** Cause prouvée : 425 prix > 80 000 dans les fichiers, dont 424 des deux offres suédoises « Mixed Brands » et « Export Okt » en couronnes (SEK, 1 € = 11,2 kr) — `loadOurOffers` prenait price_ht brut pour des euros. Désormais `supplierHtWith(v, resolveSettings(o.settings))`, le calcul exact de l'onglet Offres (devise et taux figé à l'import, base HT/TTC, TVA fournisseur) : 169 500 kr → 15 239 €.
- **COMPARER · TOUT LEUR STOCK (02/11, Channing : « comparer leurs autres stocks même sans correspondance, en cliquant sur la tuile “Leur stock en vente” ») — LIVRÉ.** La tuile est un bouton : vue « stock complet » = toutes leurs voitures en vente (prix connu, converti en €), la meilleure correspondance quand elle existe, sinon « aucune correspondance chez nous », bouton « Marché » sur chacune (la colonne de droite accepte une voiture sans correspondance : `LivePick`). Même recherche et même tri ; filtre « au-dessus du seuil » désactivé dans cette vue ; tranches de 300 lignes. Re-cliquer la tuile revient aux correspondances.
- **COMPARER · NOTRE PRIX EN TTC DU PAYS (02/11, Channing : « à gauche des TTC finlandais à 25,5 %, à droite notre HT : normaliser nos prix en TTC selon le pays ») — LIVRÉ.** `compareStock(…, vat)` : notre prix (vente ou achat, HT) × (1 + TVA du pays du contact) avant l'écart ; colonne « Notre vente / achat TTC FI » avec le HT en dessous ; textes et marché en direct alignés. Table TVA complétée : FI 25,5 %, NO, PL, CZ, AT, PT, CH, IE, GB, LU, EE, LV ; pays sans taux = 20 % et dit dans l'en-tête.
- **COMPARER · MARCHÉ EN DIRECT (02/11, Channing : « agrandir le menu ; à droite une colonne réduite par défaut pour comparer en direct avec un marché : filtres pré-sélectionnés depuis la ligne choisie, modifiables, les mêmes que le MI, puis un scrape en direct dans un pays au choix ») — LIVRÉ.** Fenêtre en quasi plein écran (96 vw × 92 vh). Colonne `LiveMarketColumn` repliée (bandeau vertical « Marché en direct »), bouton « Marché » sur chaque ligne : filtres pré-remplis depuis leur voiture (marque, modèle, finition, énergie canon, boîte, année de/à = l'année, km max = km + 15 000 arrondi, puissance mini = 90 % arrondie aux 5 ch), pays par défaut = celui du contact s'il est vendu par l'équipe (sinon France), tous modifiables. « Relever en <pays> » : même mécanique que l'Analyse des offres (`lotTargets` → une URL par site du pays, `startLotJob`/`awaitLotJob` en parallèle, `mergeCountry`) ; résultat : prix d'attaque, médiane, nombre d'annonces, leur prix et notre prix en % de l'attaque, détail par site avec lien de la recherche et erreurs dites. Changer de ligne garde le pays et repart à zéro.
- **COMPARER · SEUILS MODIFIABLES (02/11, Channing : « modifier les seuils en gardant 5 000 € et 7 000 € par défaut ») — LIVRÉ.** Champ « Seuil » à côté des onglets (pas de 500 €), un seuil par onglet, mémorisés dans le navigateur (localStorage `ada_compare_thresholds`), lien « défauts » quand ils s'en écartent ; onglets et phrase d'explication suivent la valeur.
- **COMPARER · TRI + PUISSANCE (02/11, Channing : « trier par motorisation, marque, modèle… ; regarder si les vitrines donnent la puissance et lier les puissances équivalentes ») — LIVRÉ, SQL 20261102100000 à coller.** Tri : menu « Trier par » (écart, marque, modèle, motorisation, année, km, leur prix, puissance) + sens. Puissance : constat sur 10 000 véhicules de vitrines, 20 % des titres portent une puissance (« 145 AT8 », « 132kW », « 150 pk », « 130 hv ») ; structurée chez Kamux (kW), Autodata (PS/kW), dvnl (attribut vermogen). Colonne `power_ch` sur network_stock_vehicles (fail-open tant que le SQL n'est pas collé), remplie par l'adaptateur sinon par `powerFromText` (src/lib/powerText.ts, partagé front/worker ; kW → ch, kWh ignoré, nombre nu devant un code de boîte). Comparateur : puissance équivalente à 10 % près (10 ch mini) quand connue des deux côtés, « puissance ✓ / non comparée » sur la ligne, affichée en ch. Preuve Kamux/offres : 1 293 titres Kamux lisibles avant colonne (4 707 après relevé), offres 1 386/1 988 avec puissance ; 150 → 143 voitures appariées (59 ≥ 7 000 €), 35 avec puissance comparée.
- **COMPARER · UNE LIGNE PAR VOITURE DU CONTACT (02/11, Channing : « le même modèle comparé 20 fois : prendre la meilleure de nos offres en face ») — LIVRÉ.** `compareStock` regroupe par voiture du contact : en face, la meilleure des nôtres (plus grand écart ; à égalité, celle comparée sur énergie et finition), les autres dans `others`, dépliables sur la ligne (« voir N autres correspondances »). Tuiles : « Leurs voitures appariées » (avec le total de paires) et « Au-dessus du seuil ».
- **COMPARER · ÉNERGIE ET FINITION (02/11, Channing : « ajouter le fuel en correspondance (essence, hybride, diesel) et la finition lorsque c'est possible ») — LIVRÉ.** `fuelFamily` (phev / hybride / électrique / diesel / essence / gaz, lue dans toutes les langues des sites : Kamux « Hybride rechargeable essence », dvnl « Benzine », Bilbasen « el », offres « HYBRIDE RECHARGEABLE », ventes « RAV4 PLUG IN », « 130H ») et `trimOf` (finitions composées d'abord : GR SPORT, M SPORT, S LINE, GT LINE…, puis TRIM_WORDS du parseur d'offres). Règle : comparées dès qu'elles sont connues DES DEUX CÔTÉS (différentes = pas de correspondance), sinon « non comparée » dit sur la ligne. Côté ventes, la fiche véhicule n'a pas d'énergie : lue dans le libellé du dossier (« Véhicule : … ») et le nom commercial. Preuve Kamux : énergie connue 4 704/4 706, finition 2 687 ; offres : 630 → 445 correspondances (177 ≥ 7 000 €), 373 avec énergie comparée, 43 avec finition comparée (ex. BMW X1 M Sport ↔ X1 18i M Sport +16 400 €) ; ventes : 20 → 9 (3 ≥ 5 000 €), le RAV4 PLUG IN n'est plus apparié aux RAV4 hybrides simples.
- **CARTE · COMPARER LE STOCK D'UN CONTACT (02/11, Channing : « un onglet Comparer : leur vitrine face à nos ventes passées (ça passe si notre prix de vente ≤ leur prix − 5 000 €) ou à nos offres (leur prix − notre achat ≥ 7 000 €) ; marque/modèle équivalents, année stricte, km ± 15 000 ») — LIVRÉ.** Bouton « Comparer » sur la fiche de tout contact (même sans vitrine : la fenêtre propose alors de relever le stock). Fenêtre `StockCompareModal` : deux onglets (Ventes MC Export · seuil 5 000 € / Offres fournisseurs · seuil 7 000 €), 4 tuiles (leur stock, nos véhicules, correspondances, leurs voitures concernées), filtre « au-dessus du seuil seulement » (par défaut), recherche, tableau leur voiture ↔ la nôtre avec écart en pastille (vert ≥ seuil, ambre positif, gris négatif), lien annonce. Service `stockCompare.ts` : stock en vente (network_stock_vehicles non disparues, prix convertis en € par devise), ventes (transactions_admin ⋈ vehicles_admin : prix de vente, 1re immat → année, km, plaque), offres (supplier_offers.vehicles, prix HT = notre achat). Clés brandKey/refModelKey (VW = Volkswagen). Preuve : test unitaire (année différente et 15 001 km exclus, 25 000 km inclus, DKK converti) ; données réelles Kamux : 17 correspondances ventes dont 6 ≥ 5 000 €, 629 correspondances offres dont 257 ≥ 7 000 €.
- **STOCK KAMUX (02/11, Channing : « apprends le stock de Kamux ») — LIVRÉ.** Nouveau fournisseur `kamux` du lecteur de stock (worker/dealerStock.ts) : site Next.js reconnu à « outletPhoneNumberMap », liste servie par `/api/search` (JSON complet par voiture : productId, plaque = URL /cars/<plaque>, VIN, marque/modèle/version, année, km, prix, carburant kamuxFuelType → libellé, boîte, kW, photos, date d'entrée en stock, enchère). Particularité prouvée : `top` plafonné à 100 mais skip ≥ top livre tout le lot filtré → lecture par marque (facette manufacturer, top=100&skip=100), compte par marque vérifié. Preuve : 4 707/4 707 véhicules en 29 s, 55 appels, 0 avertissement, 4 704 VIN distincts. Vaut aussi pour kamux.se / kamux.de (locale déduite de l'hôte).
- **GASPEDAAL : APPARIEMENT AUTOMATIQUE À LA SOURCE (01/11, décision Channing « solution mixte » : toutes les données Gaspedaal gardées, lien de la jumelle AutoScout24 NL / Marktplaats, sinon le lien de l'étude) — LIVRÉ.** Worker `pairGaspedaalListings` (scraper.ts), appelé avant qu'un scrape Gaspedaal ne rende ses annonces : pour chaque lien `api.gaspedaal.nl/redirect` (bloqué pour tout le monde, Akamai), lecture des relevés AutoScout24 NL / Marktplaats des 45 derniers jours (même marque/modèle par brand_key/model_key, par lots de 10 clauses année + bande km ± 2 % + bande prix ± 3 %), et remplacement par le lien de la jumelle ; l'ancien lien gardé en `gaspedaalUrl`. Preuve : 37/39 annonces Yaris Cross du 31/10 appariées en 2,1 s, 0 scrape. Non appariée = lien inchangé → repli front existant (page de recherche de l'étude ancrée sur l'annonce). Constat annexe : la page Gaspedaal ne donne que le NOM du portail, jamais l'identifiant de l'annonce source.
- **CAMPAGNES ≤ 100 000 KM + RELANCE DES OPPORTUNITÉS (01/11, Channing : « pour chaque recherche en campagne 100 000 km maximum ; une option pour relancer en campagne toutes les opportunités sélectionnées ») — LIVRÉ.** Toute recherche de campagne porte désormais la borne km (`CAMPAIGN_MAX_KM`, posée dans les critères et dans la génération d'URL — la page 1 triée prix croissant se remplissait de voitures à gros kilométrage). Panneau Opportunités : bouton « Relancer en campagne (N) » sur la liste filtrée (comptes avec l'Atelier) : deux études par opportunité (site du pays bas, site du pays haut, même marque/modèle/carburant/millésime), drapeau `force` qui contourne le saut de fraîcheur de 3 jours, confirmation, suivi dans l'Atelier ; les tableaux sont recalculés à la fin de la campagne.
- **OPPORTUNITÉS AIGUISÉES : ≤ 100 000 KM, 5 ANNONCES MINIMUM (01/11, Channing : « sans kilométrage max cela fausse les résultats ») — LIVRÉ, SQL 20261101150000 à coller.** Preuve en base : sur 30 jours, 16 054 observations > 100 000 km et ~1 000 sans km entraient dans les prix d'attaque du radar. Règles v4 (`mi_refresh_dashboards` + repli `mi_cheap_medians_json`) : km connu et ≤ 100 000, prix d'attaque = médiane d'au moins 5 annonces (8 au-delà de 100), toujours ≥ 5 annonces distinctes par pays ; tableaux recalculés par le SQL lui-même. Front : « Inspecter » et « créer une étude » posent 100 000 km max, texte des critères mis à jour. Test cluster jetable : annonces à 200 000 km et sans km écartées, pays à 4 annonces exclu.
- **OFFRES : MARGE PROPRE PAR VÉHICULE (01/11, Channing : « des marges différentes suivant les véhicules ») — LIVRÉ.** Champ `margin` sur le véhicule (null = marge commune). Onglet Sélection, colonne « Marge » (règle « HT + marge » seulement) : vide = marge commune (en filigrane), un montant = marge propre (fond ambre), le prix MC Export se recalcule aussitôt ; vider la case = retour à la marge commune. Onglet Export : « Appliquer à tous » garde les marges propres (N véhicules signalés, lien « tout remettre à X € ») ; l'aperçu marque « marge X € » à côté du prix. Relecture du fichier et changement de devise/TVA conservent les marges propres. Preuve : test arithmétique (commune 900 → 10 900, propre 1 500 → 11 500, remise à zéro → 10 900).
- **OFFRES · ANALYSE : LIGNES BRUTES D'UN LOT (01/11, Channing : « un petit bouton qui affiche les lignes brutes des véhicules concernés ») — LIVRÉ.** Sous « N véhicules de l'offre », lien « voir les N lignes » : la ligne du fichier conservé pour chaque véhicule du lot (retrouvée par VIN sous la ligne d'en-têtes), en-tête par en-tête, telle quelle ; sans tableur conservé (PDF) ou VIN absent, la ligne lue (VIN, version, année, km, énergie, boîte, ch, couleur, prix, lieu). Preuve : lot Tonale du stock CQS, 4 lignes retrouvées.
- **STOCK CQS (01/11, Channing : « apprends Ada à lire cette liste ») — LIVRÉ.** Fichier « Current stock CQS » (316 lignes, 21 marques, en-têtes anglais VIN/brand/model/KW/mileage/reg. Date/gearbox/fuel/colour/co2/heritage/price (net)/pick up location/report) : déjà lu à 100 % par le parseur (kW d'en-tête → ch, prix net → HT, lieu, rapport Dekra). Trois corrections de CLASSE : faute « Autmatic » tolérée (boîte), le modèle deviné s'arrête à la cylindrée « 1,6 » (virgule), au code moteur Volvo (B4/B5/T8) et aux mots de FINITION (Shine, Edition, Elegance, Comfort…), et « Mokka-e » / « e-C4 » rapprochés du modèle connu « Mokka » / « C4 ». Preuve : 315 véhicules, 0 champ vide sur VIN/marque/prix/km/date, boîte 296 auto + 19 manuelles.
- **TRUTH CENTER : LIVRE COMPLET (01/11, Channing : « je veux le livre complet des marques et modèles connus pour chaque site ») — LIVRÉ.** Cause : la case « Recherche active seulement » (SiteLibrary) était cochée par défaut, donc le livre ne montrait que les marques/modèles des études quotidiennes actives. Désormais le livre complet (référentiel ∪ dictionnaire moissonné, tous les modèles appris) s'affiche par défaut ; la case reste disponible comme filtre.
- **SUPPRIMER UN COMPTE (01/11, Channing : « Hugolin ne fait plus partie de
  Weecars »)**. Bouton rouge « Supprimer le compte » sur la carte (jamais sur
  soi ni sur un admin), confirmation par l'adresse tapée ; RPC
  `admin_delete_account` (SQL 20261101140000, admins seuls, refus de soi et
  d'un admin) : profil puis auth.users, cascade sur ce qui est à lui
  (études, négociations personnelles, rappels, veilles), leads pris gardés
  (taken_by remis à null), bonnes affaires publiées gardées, adresse retirée
  de la liste autorisée. Testé : non-admin refusé, auto-suppression refusée,
  compte supprimé avec profil et adresse autorisée.
- **DOUBLONS ENTRE PLATEFORMES DANS LES LEADS (01/11, Channing : « une Volvo
  XC40 D3 sur Leboncoin ET La Centrale : un signal « doublon La Centrale »,
  et dire si le lead est disponible ou pris par X »)**. Règle `sameVehicle`
  (même année, kilométrage à 2 % ou 500 km près, prix à 3 % près quand les
  deux sont connus ; 7 cas testés) appliquée entre veilles différentes de
  l'organisation sur les annonces des 45 derniers jours (`listTwinCandidates`,
  statuts à prendre / pris / rejeté, prénom de qui a pris). Pastille sur le
  lead : « Doublon lacentrale · lead disponible » (bleu), « · pris par
  Prénom » (ambre), « · rejeté par Prénom » (gris) ; cliquable vers
  l'annonce jumelle, détails au survol.
- **RAPPELS PERSONNELS (01/11, Channing : « attention que MC Export ne reçoive
  pas les rappels des autres organisations ; les rappels sont tous
  personnels »)**. Preuve : les e-mails partaient déjà de la personne à
  elle-même (jamais à MC Export) ; en revanche les policies du 02/10
  laissaient un admin lire et modifier TOUTES les lignes de user_tasks, donc
  aussi les rappels personnels des agences (liste « Tâches confiées »).
  Classe corrigée (SQL 20261101130000) : un rappel qu'on se pose soi-même
  (created_by = assignee_id) n'est visible que par soi ; un admin ne voit et
  ne gère que les tâches confiées à autrui — testé (admin : la tâche
  confiée seulement ; C1 : les deux ; C2 : rien). E-mail à l'échéance pour
  TOUTES les organisations : de soi à soi pour le domaine, sinon depuis la
  boîte d'Ada à la personne seule (en-tête interne). Texte de la cloche
  corrigé (« tes rappels sont personnels : tu reçois un e-mail, toi seul »).
- **LEADS : LIBELLÉ DES 24 H, VEILLES SANS RÉSULTAT AFFICHÉES, MÉNAGE DES LEADS DE
  PLUS DE DEUX SEMAINES (01/11, Channing)**. (1) En-tête de jour : « Leads du
  01/11 (aujourd'hui) · annonces mises en ligne dans les 24 h précédant le
  passage », « — encore à traiter » pour les jours passés. (2) Toutes les
  veilles de l'organisation ont leur bloc dans Résultats, même sans lead
  (« Veille en place : au dernier passage, aucune annonce nouvelle (bilan) »
  / « premier passage à venir »), via `listOrgWatches` (lecture bornée par la
  base) ; en pause signalé. (3) Après chaque passage d'une veille, le worker
  vérifie jusqu'à 40 leads encore « à prendre » vus pour la première fois il
  y a ≥ 14 jours : page rechargée (Zyte), disparue (404/410, « annonce
  désactivée / n'est plus disponible / supprimée », `listingGone`, 5 cas
  testés) → statut 'expired', hors des leads pour tous, mémoire gardée ;
  page illisible ou bloquée → rien décidé, revérifiée au passage suivant ;
  bilan dans worker_logs (`[VEILLE] … vérifié(s) — retiré(s)…`).
- **VEILLES PARTAGÉES ENTRE MANAGERS + PREMIER PASSAGE = MÉMOIRE VIDE + LA CENTRALE
  (01/11, Channing)**. (1) « Deux managers d'une même organisation voient les
  veilles des uns et des autres et les corrigent » : la liste des veilles
  montre toutes celles de l'organisation (lecture déjà bornée par la base),
  avec « veille de <auteur> » ; policies d'écriture pour les managers de
  l'organisation cible (SQL 20261101120000 : update + delete,
  `ada_is_manager()`), l'auteur reste l'auteur (user_id non réécrit à la
  modification), un commercial ne peut rien changer (testé). (2) Incident
  Segré : un lancement coupé par un redéploiement avait laissé une trace de
  passage sans mémoire → le passage suivant s'est cru « suivant » et a fait
  913 leads de tout le stock Leboncoin ; règle corrigée (premier passage =
  mémoire vide), SQL de nettoyage donné à Channing. (3) La Centrale : le
  tri « plus récentes » collé par le manager est respecté tel quel (un tri
  n'est posé que s'il manque) ; le bilan nomme le site par l'hôte quand le
  diagnostic dit UNKNOWN, et l'adresse réellement lue est tracée. (4) Leads
  : groupes repliables (choix retenu), « ma veille » retiré, date du
  passage dans l'en-tête.
- **MAILS DE BIENVENUE VISIBLES DANS LA MESSAGERIE D'ADA (01/11, Channing :
  « dans la boîte d'envoi d'Ada je ne vois pas les mails envoyés »)**. Preuve :
  6 mails partis entre 14:43 et 14:48 UTC (worker_logs), mais envoyés avec
  l'en-tête interne, que la synchro Gmail ignore par construction (comme les
  bilans). Classe corrigée : le worker crée lui-même le fil (agent_threads,
  identifiant Gmail du fil, destinataire) et le message « envoyé »
  (agent_messages, author systeme, kind reponse — hors plafond) → onglet
  Envoyés ; la réponse du destinataire rejoindra ce fil. Les 6 déjà partis
  sont rattrapés au démarrage (fil sans identifiant Gmail). SQL
  20261101110000 (`welcome_mails.thread_id`).
- **MAIL DE BIENVENUE À LA CRÉATION D'UN COMPTE (01/11, Channing : « envoyer un
  e-mail à la personne depuis la boîte d'Ada avec sa signature : identifiants,
  mot de passe en clair avec la possibilité de le changer, lien ; je choisis
  les onglets à la création et je visualise le mail ; les réponses vont à
  Ada »)**. Admin → « Créer un compte » : cases des onglets du compte
  (défaut : tous les ordinaires ; « prospection seule » ou une organisation
  de prospection les réduit à Résultats, Négociations, Archives), posés par
  `admin_set_allowed_tabs` dès la création (`adminCreateAccount({ tabs })`) ;
  case « Envoyer le mail de bienvenue » (cochée) et « Voir le mail » :
  aperçu exact (`src/lib/welcomeMail.ts`, pur : objet, corps, paragraphe
  « ce que vous trouverez » déduit des onglets donnés + Score hors MC Export
  + Statistiques pour un manager). À la création, le texte de l'aperçu est
  déposé dans `welcome_mails` (SQL 20261101100000, RLS admins seuls) ; le
  worker (`worker/welcomeMails.ts`, sondage 30 s) l'envoie depuis la boîte
  d'Ada (`sendInternal`, délégation Gmail, signature texte d'Ada ajoutée,
  en-tête interne), marque envoyé / échec avec la raison exacte ; jamais
  rejoué d'office. La carte du compte affiche l'état (en file / envoyé le… /
  en échec : raison), relu toutes les 15 s tant qu'il est en file. Testé :
  RLS (admin dépose et lit, non-admin rien), rendu du mail pour un compte
  de prospection et un compte MC Export manager.
- **OFFRES : EXPORT ENCHÈRES LEASING (export_80.xlsx, 30/10, Channing :
  « apprends Ada à lire cette liste »)**. Grille ag-grid de 1 000 lignes
  dont 16 Skoda Enyaq ; 36 colonnes. Avant : modèle « SKODA ENYAQ » (deux
  colonnes « Modèle », la première gagnait), version « 2025 » (« Année
  modèle » pris pour la version), VIN perdu (« Numéro d'identification du
  véhicule »), prix catalogue VN pris pour un prix TTC, kW lus comme des
  ch. Classes corrigées dans parseSupplierFile : deux colonnes « Modèle » →
  celle aux valeurs les plus longues est la ligne libre ; « Année modèle »
  = année ; « identification du véhicule » = VIN ; « catalogue / prix neuf
  / VN / list price » = ignoré (extras) ; « Puissance (kW) » dans
  l'en-tête → ch (× 1,36) ; « Type de taxation » = régime de TVA lu en
  toutes lettres (« TVA récupérable (h.t.) » → récupérable, et le prix
  devient HT ; « marge » → non récupérable) ; « Ville » = lieu. Résultat :
  ENYAQ, VIN, 36 330 € HT, TVA récupérable, 286 ch, Dijon…, expertise VO
  en lien, aucun avertissement ; listes Delta inchangées.
- **SCORE, STATISTIQUES MULTI-ORGANISATIONS, ARCHIVES EN ICÔNE, LEADS PAR JOUR DE
  RÉCEPTION (30/10 soir, Channing)**. (1) Onglet Workflow « Score » (organisations
  hors MC Export, et les admins avec choix d'organisation) : par commercial,
  leads pris (veilles + études partagées, `taken_by`), négociations lancées,
  rendez-vous pris, taux de conversion = RDV / négociations lancées ;
  médailles, ligne « moi », total ; RPC `org_scoreboard` bornée à MON
  organisation côté base. (2) Statistiques : option « Toutes mes
  organisations » pour un manager de plusieurs agences (une lecture par
  organisation du périmètre, recollées), colonne « Conversion » par
  commercial, tuile « Leads non traités » (veilles + études partagées
  ciblées, le plus ancien, détail par organisation ; RPC
  `manager_open_leads`, périmètre manager). SQL 20261030130000, testé sur
  cluster jetable. (3) Onglet Archives : icône seule, tout à droite
  (`iconOnly`, `right` → ml-auto, libellé en info-bulle). (4) Leads de
  prospection triés par jour de RÉCEPTION (first_seen_at), les plus
  récents d'abord, un en-tête par jour — « Reçus hier — encore à traiter »
  en ambre pour les jours passés ; dans un jour, par mise en ligne.
- **VEILLES : ORGANISATION CIBLE TOUJOURS VISIBLE, REJET D'UN LEAD, TRI PAR MISE
  EN LIGNE (30/10, Channing)**. Le choix « Leads pour » du formulaire de
  veille n'apparaissait qu'avec plusieurs organisations (le compte test
  manager Segré n'a pas encore Thouaré attribué : `managed_orgs` null) → il
  est toujours affiché, avec la marche à suivre quand une seule organisation
  est disponible (Admin → « Manager aussi de… », puis reconnexion). Rejet :
  bouton ✕ sur un lead de veille → statut 'rejected' à son nom, disparaît
  pour toute l'organisation, mémoire gardée (policy de prise élargie à
  rejected, SQL 20261030120000, testé). Leads triés par date de mise en
  ligne décroissante (sans date : première vue). Précision sur la mémoire :
  elle est PAR VEILLE (clé veille + adresse) — « 253 déjà connues » = les
  annonces plus anciennes que 24 h croisées au premier passage de CETTE
  veille, jamais celles d'une autre organisation.
- **VEILLES : L'ÉTAT DU LANCEMENT S'AFFICHE (30/10, Channing, compte test
  manager Thouaré : « quand je lance, il ne se passe rien »)**. Preuve : le
  worker avait pris « test 1 » à 13:35:06, premier passage terminé à 13:37:30
  (280 annonces, 8 pages, 20 leads des dernières 24 h, 253 en mémoire) ;
  seul l'écran restait muet. Désormais la ligne de la veille dit « lancement
  demandé — le worker la prend dès qu'il est disponible » (drapeau
  force_requested_at), puis « passage en cours — lecture des pages… » (le
  worker pose `last_summary = 'passage en cours…'` au départ), puis le
  bilan ; relecture toutes les 10 s tant qu'une veille est demandée ou en
  cours ; le bouton Lancer est inactif pendant ce temps (le second clic de
  Channing avait relancé un passage d'une page, 0 nouveauté).
- **RENOMMER UNE ORGANISATION + FORMULAIRE « CRÉER UN COMPTE » ALIGNÉ (30/10,
  Channing)**. Crayon sur la pastille d'une organisation (Admin) : nouveau
  nom demandé, RPC `admin_rename_organisation` (admins seuls, « MC Export »
  intouchable, doublon refusé) qui change la clé et toutes ses recopies
  d'un bloc — profils, managers (`managed_orgs`), adresses autorisées,
  cibles des leads des études et des veilles. SQL 20261030110000, testé sur
  cluster jetable (refus non-admin / MC Export / doublon ; Thouaré →
  « MAA Thouaré » suivi partout). Formulaire de création de compte : le
  libellé « Prospection seule (…) » passait sur deux lignes et décalait la
  rangée → libellé court sur une ligne, détail en petit, info-bulle.
- **MANAGER DE PLUSIEURS ORGANISATIONS (30/10, Channing : « segre@… gère les
  études de Mon agence automobile Segré ET Thouaré ; dans Admin je choisis
  de quelles organisations il est manager ; Statistiques sur tous ses
  commerciaux ; dans ses études il attribue les leads à telle ou telle
  organisation »)**. `profiles.managed_orgs` (posé par l'admin seul : RPC
  `admin_set_managed_orgs`, trigger de protection étendu et recréé) ;
  périmètre `ada_manager_orgs()` = sa propre organisation + gérées (admin :
  toutes). Admin → carte d'un compte manager : pastilles « Manager aussi
  de… » (une par autre organisation). Statistiques : sélecteur
  d'organisation pour un manager à plusieurs agences ; `manager_scope_org`
  accepte toute organisation du périmètre (hors périmètre → la sienne).
  Cible des leads : `daily_searches.lead_org` et `prospect_watches.lead_org`
  (null = organisation de l'auteur), choisie dans le formulaire d'étude
  (quand « Partager en leads » est coché) et de veille (« Leads pour »), la
  liste des veilles l'affiche ; trigger `protect_lead_org` refuse une
  organisation hors périmètre ; visibilité des leads
  (`ada_shared_search_visible`, `ada_watch_visible`, policies de lecture)
  sur l'organisation CIBLE. SQL 20261030100000, testé sur cluster jetable :
  auto-attribution refusée, étude et veille hors périmètre refusées, admin
  attribue (organisation inconnue ignorée), T1 (Thouaré) voit la veille
  « pour Thouaré » et son lead, C1 (Agence) ne les voit pas, stats Thouaré
  ouvertes au manager, Weecars retombe sur la sienne. Fail-open : colonnes
  absentes → enregistrement pour sa propre organisation, en le disant.
- **ORDRE DES BONNES AFFAIRES (29/10 soir, Channing : « modifier l'ordre
  des véhicules présents sur la liste »)**. Flèches monter/descendre et rang
  sur chaque ligne de « Ce que l'Accueil montre aujourd'hui » (Offres) ;
  chaque déplacement réécrit l'ordre entier (position 1..n,
  `reorderShowcase`). Même ordre partout : Accueil d'ADA (`listShowcase` :
  position croissante, non rangés après, plus récentes d'abord) et
  mc-export.com (`site_good_deals` réécrite avec cet order by). SQL
  20261029140000 (colonne `intra_showcase.position`, fonction du site) ;
  colonne absente → ordre d'avant et message explicite. Testé sur cluster
  jetable : A rangée 1 passe devant les plus récentes.
- **VEILLES DE PROSPECTION PAR ADRESSE (29/10 soir, Channing : « les managers
  des organisations de prospection lancent des études quotidiennes à partir
  d'une URL pour trouver les dernières voitures mises en vente par des
  particuliers sur leur secteur ; premier passage = les véhicules des
  dernières 24 h, puis chaque jour les nouveaux sans reprendre ceux déjà
  ajoutés ; ce mode ne doit pas interférer avec les études MC Export »)**.
  Tout à part : tables `prospect_watches` (adresse, nom, heure, active,
  auteur, force_requested_at, last_summary) et `prospect_watch_hits`
  (annonces vues ; 'seed' = mémoire du premier passage jamais montrée,
  'inbox' = lead, 'saved' + taken_by = pris), SQL 20261029120000 (RLS :
  l'auteur gère sa veille ; l'organisation lit et ne peut que PRENDRE un
  lead inbox → saved à son nom). Worker `prospectWatches.ts` : ordonnanceur
  propre (tick 10 min dès run_hour heure Paris, une fois par jour ; forçage
  sondé 30 s) ; un passage = page par page (scrapeSearch 'fast' = une page,
  `buildPaginatedUrl` du site ; Leboncoin : `sort=time` ajouté si l'adresse
  n'a pas de tri) JUSQU'AU DÉJÀ-VU (Channing, 29/10 soir : « continuer la
  pagination jusqu'à trouver des annonces déjà scrapées la veille ; le
  premier jour, toutes les annonces de J-1 ») — premier passage : on tourne
  tant qu'une page apporte des annonces publiées < 24 h (leads), les plus
  anciennes croisées en seed (sans date lisible : seed) ; passages
  suivants : on tourne tant qu'une page apporte des inconnues (leads), une
  page entièrement connue arrête ; plafond 30 pages ; connue revue =
  last_seen_at (prix suivi) ;
  bilan lisible dans `last_summary`. Front : `src/services/prospectWatches.ts`,
  `components/ProspectWatches.tsx` (WatchesSection : créer, lancer, pause,
  modifier, supprimer ; WatchLeadsSection : leads groupés par veille,
  « Prendre en négociation »). Onglet Études quotidiennes : un manager hors
  MC Export (`isManager && !isMcExport`) ne voit QUE les veilles ; les
  admins voient les études classiques puis les veilles ; les comptes MC
  Export ne voient rien de nouveau. Onglet Résultats : « Leads de
  prospection » en tête (toute l'organisation, veilles du manager
  comprises). Adresses acceptées : sites dont Ada lit les pages de recherche
  (Leboncoin, La Centrale, AutoScout24, Marktplaats, Gaspedaal, mobile.de,
  Bilbasen, Subito). Testé sur cluster jetable : lecture et prise par un
  commercial, veille non modifiable par lui (0 ligne), seed invisible,
  MC Export isolé, migration rejouable. Exemple Weecars : Leboncoin,
  particuliers, Les Ponts-de-Cé 30 km, après 2006, < 200 000 km.
- **LEADS DES COMPTES DE PROSPECTION (29/10, Channing : « deux agences
  signées ; dans le Workflow de la prospection, un onglet Leads à côté de
  Négociations ; le manager a en plus les Études quotidiennes ; ce que ses
  études trouvent tombe dans les Leads de tous ses commerciaux ; dès qu'un
  commercial prend un lead en négociation, il disparaît pour tout le monde »)**.
  Mécanique : le manager coche « Partager en leads avec mon organisation »
  sur une étude (`daily_searches.shared_leads`, case visible des managers et
  admins) ; ses annonces « à traiter » (inbox, hors seed) deviennent les leads
  de l'organisation. Onglet Workflow « Leads » (droit `wf:leads`, sur
  autorisation explicite ; ajouté à PROSPECTING_TABS) : groupés par étude,
  prix croissant, bouton « Prendre en négociation » ; la prise = statut
  saved + `taken_by` à mon nom, SEULEMENT si l'annonce est encore inbox (le
  second au même instant apprend « déjà pris par un collègue ») ; ma
  négociation est créée ensuite. Rien d'autre ne retire un lead (pas
  d'écart, pas de « traitée » par un commercial). SQL 20261029100000 :
  colonnes, fonction `ada_shared_search_visible`, policies de lecture
  (études partagées de MON organisation et leurs annonces) et de prise
  (inbox → saved à mon nom, with check), onglet Leads ajouté aux
  organisations « prospection seule » et à leurs comptes, `wf:etudes` à
  leurs managers. Testé sur cluster jetable : C1 prend le lead 1, C2 ne le
  voit plus et sa tentative ne touche 0 ligne, C2 ne peut pas écarter, un
  compte MC Export ne voit rien ; migration rejouable. Pages personnelles
  (Études, Résultats, Accueil) filtrées sur `user_id` pour ne pas y mêler
  les études partagées rendues visibles par la base.
  Suite (29/10 soir, Channing : « pas d'onglet Leads à part, les deux font
  la même chose : on utilise Résultats, pour la prospection aussi ») :
  l'onglet Leads est retiré, la section « Leads de l'organisation » vit en
  tête de Résultats (`LeadsSection` : études partagées d'un COLLÈGUE ; mes
  propres études partagées restent dans mes groupes avec leur menu). Le
  droit `wf:leads` disparaît (clé éphémère développée en `wf:resultats`
  par normalizeTabs) ; PROSPECTING_TABS = Résultats, Négociations,
  Archives ; le SQL remplace `wf:leads` par `wf:resultats` partout. /leads
  mène à Résultats.
- **VITRINE DE WAAL AUTOGROEP (26/10, Channing : « apprends Ada à lire cette
  vitrine, n'oublie pas la pagination »)**. Déjà reconnue : la page porte
  `data-update-url="/voorraad-api/vehiclelist/1/vehicles.json…"`, famille
  `dvapi` (Hedin, 01/10). Preuve : 1 425 voitures lues en 16 pages de 100,
  sans avertissement, années 2017–2027, prix, km, plaque, image, date. Deux
  classes corrigées dans scrapeDvApi : (1) ORDRE STABLE — le tri de la page
  vitrine (`?sort=price_asc`) est repris par l'API, sinon `created_at_asc`,
  un tri refusé est abandonné ; sans tri, une voiture pouvait glisser d'une
  page à l'autre entre deux appels ; (2) l'écart compteur/servi est DIT :
  le site annonce 1 547 mais ses pages de 100 n'en livrent que 87 à 97 (il
  écarte des voitures après la pagination, même sur sa propre page 1 : 9
  sur 10) — 1 425 est tout ce que le site montre, le bilan l'explique au
  lieu de laisser croire à un relevé tronqué. Fiche « Dewaal autogroep »
  (a0000000-…-011) : l'adresse pointait avant sur Vallei Auto Groep
  (Cloudflare, 3 relevés en échec) ; relevé lancé après déploiement.
- **MES ONGLETS : CHACUN CHOISIT SON BANDEAU (23/10, Channing : « me permettre,
  même en compte administrateur, d'enlever ou d'ajouter des onglets ; j'en ai
  trop, je veux activer ou désactiver selon mon bon vouloir »)**. Bouton
  « Mes onglets » (curseurs, à droite du bandeau, pastille = nombre de
  masqués) : une case par entrée du bandeau à laquelle le compte a droit ;
  décochée = retirée de SON bandeau (PC et mobile), pour lui seul.
  Préférence, pas un droit : les droits de la page Équipe ne bougent pas, un
  onglet masqué s'ouvre toujours par son adresse, et l'onglet de la page en
  cours reste affiché. Enregistré dans `profiles.hidden_tabs` (SQL
  20261023100000, sa propre ligne via profiles_update_own) ; tant que la
  colonne manque, ce navigateur garde la liste (localStorage) et le réglage
  le dit. `src/services/hiddenTabs.ts`, `Layout.TabsChooser`, `useAuth.hiddenTabs`.
  Suite (23/10 soir, Channing : « ajoute ce bouton de paramètres dans le menu
  Équipe, que je veux renommer Admin ») : la page Équipe s'appelle Admin
  (bouton du bandeau, titre ; route /equipe inchangée) et porte en tête une
  section repliable « Mes onglets » (`MyTabsPanel`, `useMyTabChoices`) ; le
  petit menu du bandeau ne reste que pour les comptes non admin, qui n'ont
  pas cette page.
- **OFFRES : LISTE ESPAGNOLE DELTA URBAN (200 Polo DSG, 22/10, Channing :
  « apprends Ada à lire cette liste »)**. En-têtes « VIN / MODELO / AÑO / KM /
  COMBUSTIBLE / CAMBIO / LOADING / NET Price » : AÑO, COMBUSTIBLE, MODELO et
  LOADING n'étaient pas reconnus (196 lignes « marque introuvable »), et les
  énergies accentuées (« Gasolina », « Diésel », « Híbrido », « Eléctrico »)
  ne tombaient dans aucune classe. Classe corrigée dans parseSupplierFile :
  synonymes espagnols (ano → année, combustible/brandstof → énergie, modelo →
  ligne libre, loading/ubicacion → lieu d'enlèvement) et lecture des énergies
  sans accents (gasolin, hibrid). Résultat : 196 Polo 1.0 TSI Life DSG 2023,
  essence, automatique, Belgique, 10 000 € HT, VIN pour identifiant, aucun
  avertissement. Suite (stockbook multimarque Delta, même fournisseur,
  Channing : « Ada ne lit pas les années ») : « F. matriculación » n'était
  pas reconnu comme date de mise en circulation (l'année en découle) —
  règle « matricul » ; « Modelo » est la colonne modèle quand « Versión »
  existe à côté (et toute la désignation quand elle est seule) ;
  « Automático » gardait son accent au lieu de devenir AUTOMATIQUE — la
  ligne libre est lue sans accents.
- **MARKET INTELLIGENCE : « l'annonce Gaspedaal manque » (22/10, Yaris Cross
  NL 22 945 €)** — pas une perte : l'observation Gaspedaal est en base
  (21:31, 92 ch). À l'affichage, `collapseMirroredListings` (règle du 06/10,
  Elroq) replie les miroirs d'une même voiture (année + km + prix + puissance)
  sur le site première source (AutoScout NL) ; Gaspedaal, agrégateur, n'est
  montré que s'il est seul. Marktplaats restait visible car sans puissance
  (clé différente). Rien à corriger ; expliqué à Channing.
- **ANNONCES GASPEDAAL : TOUTES LES VOIES VERS LE REDIRECT SONT FERMÉES (22/10,
  Channing : « je veux vraiment les liens des annonces spécifiquement »)**.
  Preuves par le résolveur du worker, tracées dans worker_logs
  (`[RESOLVE_LINK]`) : fetch direct depuis Railway → 403 ; Zyte brut sans
  suivre la redirection, géolocalisé NL puis sans → 520 « Website Ban » ;
  session navigateur Zyte ouverte sur gaspedaal.nl (cookies anti-bot posés,
  la page de résultats passe) puis navigation en page vers le redirect →
  page « Access Denied » (Akamai) ; rendu navigateur direct → 520. Dans la
  page de résultats, le lien `api.gaspedaal.nl/redirect/vehicle/<n>` n'existe
  QUE dans les données du flux Next (klikUrl, 479 occurrences sur une page
  Polo), jamais comme lien cliquable : les cartes naviguent par script, le
  clic sur la carte ne peut donc pas être reproduit par sélecteur. Le lien
  de l'annonce chez le vendeur n'est donc atteignable par aucun automate ;
  reste à prouver si un navigateur humain l'ouvre encore depuis gaspedaal.nl
  (test demandé à Channing). Le résolveur reste en place (fail-open, chaque
  voie tracée) : si Gaspedaal rouvre une voie, la fiche vendeur revient
  sans rien changer. `resolve_link` accepte `search_url` (page de départ de
  la session). Le repli (page de résultats) s'ancre sur la carte quand le
  lien enregistré porte l'identifiant (#oc<id>) ; porter cet identifiant sur
  les liens de portail changerait l'identité des annonces (dédoublonnage des
  études, tableaux MI distinct on listing_url) — non fait, à décider.
- **ANNONCES GASPEDAAL : REPLI SUR LA PAGE DE RÉSULTATS (21/10, suite)**.
  Constat après la livraison du résolveur : Gaspedaal (Akamai) refuse aussi
  bien le conteneur que Zyte (« 520 Website Ban ») sur api.gaspedaal.nl, donc
  la résolution par le worker n'est pas garantie. Classe corrigée : quand le
  lien de l'annonce est un redirect bloqué, l'application ouvre la page de
  résultats Gaspedaal où l'annonce figure (même marque, même année, carburant,
  kilométrage arrondi aux 5 000 km supérieurs, tri pertinence) — depuis
  cette page, le clic sur la carte mène chez le vendeur (Gaspedaal accepte
  ses propres clics). Deux clics au lieu d'un, jamais « Access Denied ».
  Côté navigateur le dictionnaire des slugs modèle est vide : le modèle
  passe par la barre de recherche du site (`trefw=`, grammaire prouvée)
  plutôt qu'un slug deviné (404 possible). `gaspedaalSearchFallback`
  (src/services/listingLink.ts), prop `fallback` de `ListingLink` ; Workflow
  (boîte avec les critères de l'étude, archives avec marque/modèle du
  groupe). Le lien affiché est le repli ; sans marque connue, l'ancien
  chemin (résolveur worker, puis lien d'origine) reste.
- **ANNONCES GASPEDAAL : LE LIEN S'OUVRE À NOUVEAU (21/10, Channing : « je ne
  peux plus accéder à aucune annonce Gaspedaal que me fournit Ada »)**.
  Constat : une annonce Gaspedaal n'a pas de fiche sur gaspedaal.nl, seulement
  un lien « api.gaspedaal.nl/redirect/vehicle/<n> » vers la fiche du vendeur
  (le flux Next ne porte que klikUrl / naam / portaalType) ; depuis le 21/10
  ce lien répond « Access Denied » (Akamai) à un navigateur qui l'ouvre
  directement — les liens enregistrés par les études (daily_search_hits,
  annuaire) sont tous de cette forme. Classe corrigée : le worker suit le
  lien à la place de l'utilisateur (mode `resolve_link` de ingest-url :
  redirection 3xx en direct, sinon URL finale par Zyte ; mémoire 7 jours ;
  fail-open → null). Côté application, `ListingLink` (Workflow : boîte,
  archives, fiche, bouton Ouvrir) et `openListing` (point du graphique MI) :
  l'onglet s'ouvre tout de suite, puis reçoit la fiche chez le vendeur, ou le
  lien d'origine si rien n'est résolu ; « Envoyer en négociation » enregistre
  l'adresse résolue quand elle existe. Les autres sites ne changent pas.
  À vérifier après déploiement : la résolution depuis Railway / Zyte (le
  conteneur de développement est bloqué par Akamai, test impossible ici).
- **PANNE DU 21/10 : CRÉDIT DISQUE DE LA BASE ÉPUISÉ (Ada blanche, Channing :
  « la page de Ada reste blanche »)**. Constat : Supabase « Database
  unhealthy », connexion TCP en timeout, Disk IO à 97-100 % sur une machine
  NANO (la plus petite). Rétabli par Channing en passant à Micro (inclus dans
  le plan Pro) : base revenue en 0,7 s. Cause côté nous, mesurée : (1) les
  tableaux du Market Intelligence recalculés ~30 fois par jour (garde
  horaire + vagues), chaque recalcul relisant 600 000 observations (960 000
  avec l'archive) pour tout réécrire, nuit comprise sans donnée nouvelle ;
  (2) l'annuaire des agentes (10 813 garages, 3 025 lots, 3 013 prix) vidé
  et réécrit toutes les 3 h et 5 min après chaque découverte, 31 s à plein
  régime. Classe corrigée dans le worker : la garde horaire des tableaux ne
  recalcule que s'il y a ≥ 200 observations nouvelles depuis le dernier
  recalcul réussi (les recalculs demandés après une vague passent dès qu'il
  y a du nouveau) ; l'annuaire toutes les 6 h seulement si une annonce ou un
  garage a bougé depuis `agent_index_meta.computed_at`, et au plus un
  recalcul par quart d'heure après une découverte. Fail-open : contrôle en
  échec → on recalcule. À surveiller : Disk IO dans Settings → Infrastructure
  sur les prochains jours ; s'il remonte vers 100 %, passer à Small (~15 $).
- **OFFRES : UN CRITÈRE POUR TOUTE LA LISTE D'UN MODÈLE (20/10, Channing :
  « changer les noms pour tous les modèles en une seule fois… un critère
  commun à toute une liste d'un modèle donné, sur cette page uniquement »)**.
  Dans la fenêtre d'un modèle (clic sur son nom dans le choix des modèles),
  bouton « Modifier pour tous (N) » : un champ (marque, modèle, version,
  motorisation, énergie, boîte, ch, couleur, TVA, dommages, année), une
  valeur pré-remplie avec celle du premier véhicule, « Appliquer à tous » ou
  Entrée. Les N véhicules reçoivent la même correction, gardée dans
  `manual` comme celle du crayon (relecture du fichier et export la
  conservent) ; les autres colonnes ne bougent pas. Marque ou modèle
  renommés (« NV 3008 » → « 3008 ») : la fenêtre suit la liste sous son
  nouveau nom. Rien n'est écrit tant qu'on n'applique pas.
- **AGENTS : L'ÉCHELLE D'UN GROUPE — PÔLE ACHATS ET DIRECTEURS DE CONCESSION
  (20/10, Channing : « des directeurs VO dans un groupe il peut y en avoir
  un paquet, autant que de concessions… il y a bien souvent un pôle achat
  (qui peut aussi faire vente B2B négociant), et chaque concession possède
  son manager / directeur VO… les mettre dans leur propre catégorie ; s'il
  n'y a pas de pôle achat B2B, contacter les directeurs VO / de plaque de
  chaque concession »)**. Dans la recherche LinkedIn par poste, pour un
  groupe (nature « groupe », plusieurs sites ou nom de groupe) : les
  intitulés de NIVEAU GROUPE d'abord (Ada : « pôle achats VO »,
  « responsable achats VO groupe » ; Dana : « responsable ventes B2B
  groupe », « plateforme VO professionnels »), puis ceux de NIVEAU
  CONCESSION (« directeur VO », « directeur de plaque », « chef des ventes
  VO »), par langue (fr, nl, de, en). Chaque personne trouvée porte son
  périmètre (groupe / site / inconnu) et sa concession (people[].site) ;
  jusqu'à 8 directeurs de concession par passage, un titre qui nomme un
  site sans le dire = site. Contact retenu quand la fiche n'en a pas : le
  pôle d'abord (qui traite, sinon qui décide) ; sans pôle, le premier
  directeur de concession et la fiche dit « les autres sont à contacter un
  par un (N sur la fiche) ». Fiche (Contacts) : deux blocs à part, « Niveau
  groupe — pôle achats / ventes B2B » et « Par concession — directeurs VO /
  de plaque (N) », avec la règle écrite. Tests : agents-linkedin étendu
  (groupe, périmètres, contact retenu, plafond).
- **AGENTS : LINKEDIN CHERCHÉ POUR DE BON — PAR POSTE, PUIS PAR NOM (20/10,
  Channing, le profil de Florent Jabouille sous les yeux : « tu avais dit
  que Jabouille n'était pas sur LinkedIn, il y est et sa position est
  clairement notée… fais en sorte de pouvoir les trouver » ; puis « pour
  99 % nous n'avons pas le nom du contact… il faut bien chercher sur
  LinkedIn en fonction du poste »)**. Constat : la recherche approfondie ne
  gardait un profil que s'il tombait par hasard dans ses 8 résultats, et les
  contacts connus de l'équipe (carte, Workflow) entraient sur la fiche APRÈS
  la recherche sans jamais être cherchés — « pas de profil LinkedIn vu » ne
  voulait pas dire « pas de profil ». Classe corrigée, deux étapes à part
  après la recherche approfondie (src/lib/agents/linkedinLookup.ts,
  worker/agents/linkedin.ts) : (1) PAR POSTE, sans nom — un appel Haiku, 4
  recherches « intitulé » entreprise linkedin avec les intitulés de la
  langue du pays d'abord (« commercial VO marchands », « directeur VO »…,
  l'anglais seulement s'il reste de la place) ; les profils vus dans les
  résultats entrent sur la fiche avec nom, titre, niveau (qui traite / qui
  décide), source « LinkedIn (recherche par poste) » — jamais un ancien
  (« ex- »), ni une autre entreprise, ni un profil non vu, ni un doublon ;
  (2) PAR NOM — pour 4 personnes au plus sans profil (l'équipe d'abord, puis
  le meilleur contact, ceux qui décident), une recherche « Prénom Nom »
  entreprise linkedin ; un contact de l'équipe sans fonction reçoit la
  fonction lue sur LinkedIn, marquée « (LinkedIn) ». Même règle d'acceptation
  qu'avant (vu dans un résultat + adresse qui porte le nom). Dans tous les
  cas la fiche garde la TRACE : « cherché sur LinkedIn le … : profil trouvé
  (« titre ») / rien trouvé » (nouveau champ people[].linkedin_recherche,
  affiché dans Contacts), et personne n'est recherché deux fois. Le meilleur
  contact hérite du profil trouvé ; plafond du jour atteint → fiche
  enregistrée telle quelle. Coût : ~0,01 $ par recherche web. Tests :
  test/agents-linkedin.test.ts (20 cas), agents-approfondie adapté (repère
  l'appel grand compte par son contenu, vérifie les deux étapes).
- **MCP : L'ONGLET AGENTS EN LECTURE (18/10, Channing : « ajoute la lecture
  de l'onglet Agents au MCP »)**. Serveur MCP 0.7.0, 26 outils. Neuf
  nouveaux, lecture seule, un par onglet de la page Agents :
  `agents_overview` (Live + Réglages : statut, boîte connectée, compteurs du
  jour, dépense IA, tâches en cours), `agents_mailbox` (Messagerie par
  dossier, même rangement que src/lib/agents/mailbox.ts), `agents_thread`
  (un fil entier avec notes IA et fiche liée), `agents_queue` (À valider et
  « pour vous »), `agents_prospects` (fiches qualifiées, fiche complète par
  id), `agents_directory` (annuaire, RPC agents_dealer_directory),
  `agents_lots` (Sourcing de Dana, RPC agents_dealer_lots),
  `agents_accounts` (Recherche), `agents_journal` (journal / tâches /
  appels IA). Rien n'est validé ni envoyé par le MCP. Requêtes vérifiées
  sur la base avec le compte admin de test.
- **Blocket** : complétude année/km tombée de 80 % à 37 % — la légende de
  carte suit un carrousel de 4 000 à 11 300 caractères, la fenêtre de
  lecture faisait 6 000. Fenêtre = jusqu'à la carte suivante. 18/19 lus.
- **AutoScout24 hybride rechargeable** : le constructeur natif posait
  kwd=PHEV → 0 annonce (Sportage NL 2024 GT line : PHEV 0, plug-in 9,
  famille hybride seule 25). Mot-clé « plug-in » sur les deux voies
  (natif + mémoire), relecture kwd→finition nettoyée.
- **Truth Center « médiane aberrante »** : 21 dossiers à 80/100 nés d'une
  comparaison toutes années confondues (Golf 2024 vs 1.9 TDI 1999). Signal
  recalculé à année égale (migration 20260905160000), dossiers refermés.
- **Totaux AutoScout24/LBC** : 9 relevés sur 10 sans total (profondeur MI
  et Truth Center à l'aveugle) — lecture structurée numberOfResults /
  searchData.total avant les motifs texte.
- **Veille légale** : 16 échecs/jour « credit balance too low » → pause 24 h
  automatique, un seul message. À recharger côté Anthropic.
- **Bruit de logs** : 23 faux conflits taxonomie (accents), conflits d'enum
  répétés à chaque vague → une fois par clé.
Décisions Channing 05/09 (après-midi) :
- **Zyte 520** → DAILY_CONCURRENCY par défaut 2 (vérifier qu'aucune variable
  Railway ne force 3). **RE-CONTRÔLE samedi 12/09 au matin** (rappel programmé
  08 h 40 Paris) : compter les 520 par heure/site sur 7 j, vérifier N/N
  études passées, verdict garder 2 / revenir à 3 / étaler les heures.
- **97 mappings « pending » (import CSV de mai)** : à supprimer — ils ne
  servent qu'au Scout comme hypothèses à tester (memoryHypotheses), jamais
  au registre ni à la génération. SQL donné à Channing (delete … where
  validation_status = 'pending' and source = 'csv_import').
- **Contact assisté** LIVRÉ : menu ⋯ d'une annonce (Résultats) et d'une
  négociation → message dans la langue du pays copié + annonce ouverte ;
  trace « Contacté le … » dans les notes de la négo. Texte validé Channing,
  10 langues (services/contactSeller). Jamais d'envoi automatique.
- **Filtres à ajouter aux études** (demande 05/09) : kilométrage MINI,
  puissance MAX, nombre de portes — grammaire par site à prouver (URLs
  humaines), post-filtre dur comme boîte/carrosserie/puissance.
- **mobile.de filtre pays** : PROUVÉ et LIVRÉ — cn=DE (Toyota 2024 tri
  prix : sans cn 22 DE + 1 FR + 1 IT, avec cn=DE 25 DE, 0 étranger). Posé par
  la politique de site du registre (grammar MOBILE_DE, à chaque passage).
- **La Centrale versions=** : PROUVÉ et LIVRÉ — Sportage 2024 : « gt line »
  2, « gt-line » 71, sans filtre 186, « gt » seul 2 ; pas de multi-valeur
  (virgule/underscore → 0, paramètre répété → ignoré). L'orthographe dépend
  de la finition (« gr sport » Toyota AVEC espace). Étude : si la forme
  demandée rend < 5, essai de l'autre (espace ↔ tiret), on garde celle qui
  répond (log [DAILY] « réécrite à la manière du site »). Le total du site
  est lu dans l'état de recherche ("total":N,"nextTotal", à 46 % de la page).
- **LBC u_car_model à virgules = total 0** (constat Channing 05/09, MI FR
  Corolla Cross à 0) : sans code appris, l'adaptateur envoyait SIX devinettes
  à virgules ; LBC rend 0 dès qu'un membre est invalide (toutes les lignes
  « No ads array (total=0) » du journal). Découverte = UN candidat
  « MARQUE_Forme du site » (Titre pour les mots, MAJUSCULES pour sigles et
  codes chiffrés, i minuscule BMW, « Classe X » Mercedes — lu sur 292 codes
  appris) ; politique de site du registre : une liste héritée (152 URLs
  mémoire validées) est réduite à son meilleur membre, en place.
- **Lenteur LBC dans les mises à jour MI** : les sites d'une mise à jour
  tournent déjà en parallèle (un job par site) ; ce qui dure, c'est LBC en
  mode navigateur (5 pages séquentielles × 15-40 s) et les retries sur
  Zyte 520 (8/16/24 s) — et La Centrale/Datadome, qui était le site
  manquant du « 2/3 ». LIVRÉ : pages 2..N par paires en parallèle
  (recollées dans l'ordre, bornées par le total du site) — LBC 5 pages
  passe d'environ 5×T à 3×T. Mode brut SONDÉ 05/09 (3 pages) : quand il
  répond entier c'est 3× plus vite (X3 : 5 s vs 15 s, 35 annonces des deux
  côtés) mais 2 fois sur 3 il rend une page tronquée (476-605 Ko sans le
  tableau d'annonces) → pas de bascule ; à re-sonder sur 10 pages un jour
  calme avant toute décision (une page tronquée en pagination = profondeur
  perdue en silence).
- **Sites en parallèle** (question Channing 05/09 « un site puis l'autre ? ») :
  une étude quotidienne scrape désormais TOUS ses sites en même temps, et
  ses deux pays ensemble (source + cible) ; les mises à jour MI l'étaient
  déjà (un job par site). Régulation à la source : plafond global de
  requêtes Zyte en vol (ZYTE_MAX_PARALLEL, défaut 6, env Railway) — au-delà,
  les requêtes attendent leur tour. Vague : 2 études × 6 sites × pages par
  paires → jamais plus de 6 rendus Zyte à la fois. Re-contrôle 520 le 12/09.
- **La Centrale lente en MI** (constat Channing 05/09 soir, Elroq : MP et
  Bilbasen en 15 s, La Centrale 3 min après 3 × Zyte 520 à ~60 s chacun ;
  sur 24 h le brut passe Datadome ~1 fois sur 2) : COURSE DE PROFILS —
  brut et navigateur lancés ensemble au premier essai, la première page
  exploitable gagne, l'autre est annulée (adaptateur hedgeFirstAttempt,
  pages suivantes comprises). Coût : une requête de plus par page, sur ce
  seul site. Attendu : 20-30 s au lieu de 1 à 4 min.
Vague du 07/09 (vérification Channing « 3 modèles seulement ») — volume
NORMAL (3, 4, 11, 8 nouveautés sur les quatre dernières vagues, critères
étroits), mais trois défauts trouvés et corrigés :
- **La Centrale « RAV 4 » ≠ RAV4** : 115 annonces jetées par le filtre de
  modèle structuré (clé à jetons triés « 4rav »). Forme compacte ajoutée.
- **iX3 sur La Centrale** : pas de modèle iX3 chez le site → page marque,
  iX1/iX2 servies ; l'étude les écartait mais le snapshot MI les prenait
  (69 observations « IX3 »). Le worker vérifie désormais le modèle structuré
  avant d'écrire, et la contradiction de titre reconnaît les frères à
  chiffres (iX1 ≠ iX3, i20 ≠ i30, Q3 ≠ Q5).
- **AutoScout24 rechargeable** : mot-clé lié à la langue (FR : famille 57,
  PHEV 8, plug-in 0 ; NL : plug-in 9, PHEV 0) → plus de mot-clé ; famille
  hybride scrapée, l'étude ne garde que les annonces qui PROUVENT la
  recharge dans leur texte (refineFuelToken), uniquement sur les sites
  dont l'URL ne distingue pas HYBRIDE de PLUG_IN_HYBRID (mesuré sur l'URL).
- À VÉRIFIER avec Channing : deux études « HYUNDAI TUCSON » et une « YARIS
  CROSS GR » à 0 sur les six sites, sans médiane — critères à relire (les
  « Liens » de la carte).
- **ALERTES DE CAPACITÉ** (règle Channing 07/09 : « pose des alertes visibles
  si ce genre de limites sont atteintes ») : mécanisme, pas cas par cas.
  Table capacity_alerts (migration 20260907100000) + RPC capacity_hit ;
  helper `capped(rows, limite, clé, message)` côté front (services/capacity)
  et worker (dashboards) ; bandeau ROUGE sur toutes les pages tant que non
  acquittée (« Traité », admin ; se rouvre seule si le plafond est de
  nouveau touché) ; reprise dans « Ce matin ». Plafonds instrumentés :
  Résultats 40 000 annonces, Télémétrie 60 000 événements, badge 2 000
  segments, finitions 4 000/2 000, re-scan 5 000 exclusions, Campagne
  10 000/1 000 mappings, Truth Center 300 dossiers, études (worker) 4 000
  observations / 10 000 annonces mémoire / 5 000 négos, digest 3 000 logs.
  RÈGLE : toute nouvelle `.limit(N)` significative passe par `capped`.
  PREMIÈRE ALERTE (07/09 13:55, campagne.marques : 3 238 mappings validés,
  1 000 lus) → lecteur paginé partagé `readAllPages` (src/lib) appliqué aux
  trois lectures de la mémoire (puces marques, lacunes résolues, planificateur
  de campagne) ; plafond garde-fou 100 000. RÈGLE affinée : une lecture qui
  sert à DÉRIVER (distinct, index, clés) se pagine jusqu'au bout, le plafond
  n'est qu'un garde-fou ; `.limit(N)` reste légitime pour « les N derniers ».
  ACQUITTEMENT QUI TIENT (07/09, « j'ai toujours l'alerte ») : un onglet
  encore sur l'ancien build retouchait la clé au rechargement et rouvrait
  l'alerte. Migration 20260907140000 : `capacity_hit` reçoit le build
  (front : __BUILD_TIME__ vite ; worker : démarrage du processus) ; « Traité »
  couvre tout code construit avant lui, seule une touche d'un build
  POSTÉRIEUR rouvre. Le bouton est optimiste et l'écriture vérifiée (motif
  affiché si la base refuse).
- **LOGS 24 h relus le 07/09 après-midi** (1 581 lignes, 121 erreurs) :
  AbortError × 110 = course de profils La Centrale AVANT le filtre poussé
  le matin (à re-vérifier demain : doit être 0) ; PayloadTooLarge 08:05 =
  avant express 10 Mo ; Zyte 520 × 9 à 05 h (rappel samedi) ; RECON AS24 FR
  × 171 lignes en 3 min à 08:14 (rafale unique, lancement re-scan).
  Corrigé : MERCEDES « GLE-CLASS » vs « GLE » structuré (mots de famille
  class/classe/klasse/clase neutres dans structuredModelMatches — 13 à 55
  annonces jetées par site, aucun snapshot GLA/GLE/GLS/SL) ; TAXONOMY
  « 357 apprises » à chaque scrape = lecture du dictionnaire plafonnée à
  1 000 (readAllPages) ; MOBILEDE_OBS flight (209/j) hors base.
  RAV4 2023 FR→NL à 2 949 € : critères année/carburant bien posés (LBC
  regdate, LC yearMin) ; cause = Marktplaats, année et km dans le fragment
  « # » jamais lu par le serveur (0bis) → RAV4 de 2001 dans la médiane.
  Corrigé : post-filtres DURS année et kilométrage dans les études (comme
  la boîte ; valeur absente = conservée). Reste à élucider : le lien AS24 FR
  affiché par « Liens » sans fregfrom ni fuel (registre testé sain sur cette
  URL ; aucun dossier url_incomplete côté worker) — re-vérifier après
  rechargement, sinon lire la ligne mémoire AS24 FR TOYOTA RAV4.
- **AUTOSCOUT24 : REDIRECTION QUI PERD LES FILTRES** (analyse vague 09/09,
  « pas tant de résultats ») : le slug `/rav-4` (table de l'adaptateur)
  renvoie en 308 vers `/rav4` en JETANT fregfrom/fregto/fuel (.fr, .nl, .de,
  preuve curl) → page toutes années, 110 annonces au lieu de 15, les 3-5
  pages les moins chères = RAV4 de 2000 ; le post-filtre année (07/09)
  écartait ensuite 370 (FR) + 590 (NL) annonces par vague. Corrigé : slug
  `rav4` ; CLASSE : le scraper compare l'URL finale de Zyte à l'URL demandée,
  et si le chemin change en perdant des paramètres, REJOUE sur le chemin
  final avec la requête d'origine + dossier « url_redirigee » (Truth Center).
  Mercedes `c-class` → 308 `classe-c` sur .fr (localisé, déjà géré).
- **OFFRES FOURNISSEUR — V0 LIVRÉE (14/09 soir, GO Channing « lance le code
  seulement si tu es confiant que c'est LA solution »)**. Onglet « Offres »
  (/offres) sur AUTORISATION EXPLICITE (clé `offres`, OPT_IN, page Équipe).
  Import de n'importe quel Excel fournisseur (parseSupplierFile.ts,
  déterministe et visible) : tableau plat OU blocs par marque avec en-tête
  répétée et variable, colonnes reconnues par synonymes FR/EN/DE et
  corrigeables à l'écran, ligne libre « MODELE » décomposée (puissance,
  boîte, énergie) et modèle rapproché du référentiel ADA, énergies
  canonisées, TVA récupérable / import / dommages lus, colonnes inconnues
  gardées en extras. Éprouvé sur les deux fichiers réels du 14/09 (27 et 52
  véhicules, 0 avertissement). Règle de prix (HT fournisseur + marge, TTC
  → HT si TVA récupérable), sélection, prix modifiables, pays à relever,
  export Excel (deux feuilles, comme le livrable validé) et PDF paysage à
  la charte (logo-mark, encre/océan, liens rapports) — générés depuis les
  données, jamais rédigés. Table supplier_offers (document d'équipe, SQL
  20260914230000). Enregistrement automatique (1,2 s), liste à gauche /
  offre à droite, en-têtes reconnus par contenu (3e fichier FCM, 240 véh.).
  **ÉTAGE « OÙ VENDRE » LIVRÉ (14/09 nuit, demande Channing « lancer des
  scrapings ciblés, vérifier les recherches, confronter les pays aux
  besoins »)** : `lib/offers/marketCheck.ts` — véhicules retenus regroupés
  en LOTS (marque, modèle, année, énergie, boîte ; km maxi = max × 1,1),
  une URL par site des pays cochés générée par le MÊME générateur que les
  études (mémoire + taxonomie), VISIBLE et cliquable avant tout relevé
  (« Voir les recherches »), relevé lot par lot dans la file du worker
  (edge ingest-url, criteria → snapshot MI au passage), stats sur les
  annonces reconnues du modèle (même identité que le snapshot serveur ;
  page MARQUE → le titre doit nommer le modèle, total du site ignoré),
  médiane TTC → HT avec la TVA du pays face à notre HT moyen du lot :
  bon ≥ 15 %, juste 5–15 %, trop cher en dessous. Danemark : taxe
  d'immatriculation comprise, dit à l'écran (⚠), jamais caché. Résultat
  enregistré dans l'offre (colonne `market`, SQL 20260915000000 — fail-open
  sans elle). Preuves 14/09 : lots/identité/verdict/URLs FR-NL-DK en script
  Node. **RETOUR TERRAIN 17/09 : 4 ventes grâce à l'outil.** Première
  limite (Channing) : « ASTRA L » cherché tel quel → page introuvable, lot
  faussé. Trois corrections livrées le 17/09 : (1) modèles connus = référentiel
  des études + TAXONOMIE moissonnée (AS24/mobile.de/Marktplaats,
  `lib/offers/knownModels.ts`, 92 marques) — le référentiel seul ignorait
  Astra (aucune étude) ; marqueur de GÉNÉRATION retiré (Astra L, Corsa F,
  Golf VIII, Clio V) sauf préfixes de gamme (Classe A, Model 3, Série 1,
  DS 7, ID 3) et modèles connus tels quels (Grandland X, C4 X) ; (2) CRITÈRES
  DE RECHERCHE RÉGLABLES PAR LOT (marque, modèle avec liste, années de/à,
  km maxi, énergie, boîte — colonne `lot_criteria`) : un réglage efface le
  relevé du lot et régénère les URLs, l'offre exportée ne change pas ;
  (3) la GRILLE du fichier est conservée dans l'offre (`source_grid`) : la
  correspondance des colonnes reste modifiable après réouverture (elle
  était figée : « rien ne se passe »), sélection et prix saisis gardés.
  SQL 20260917100000. RESTE : suivi envoyée/vendue → prix réel contre
  médiane prédite ; seuil de marge réglable par pays ; relevé profondeur
  réduite (aujourd'hui même profondeur que le MI, ≈ 1–3 min par site).
  Jeux d'essai : les trois fichiers du 14/09.
- **ÉTUDES QUOTIDIENNES — ACTIVATION VISIBLE (18/09, demande Channing :
  « garder les études en mémoire sans tout scraper tout le temps, limiter le
  coût Zyte »)**. La pause existait (colonne `active`, respectée par la vague
  du worker et par `truth_active_studies()` — étalon compris) mais vivait
  dans le menu ⋮ de chaque carte : invisible. Livré : bascule Active / En
  pause sur chaque carte, bascule de GROUPE marque·modèle dans l'en-tête de
  l'accordéon (tout en pause ↔ tout actif, un seul update), compteur global
  « n actives pour le prochain passage · m en pause » avec « Tout mettre en
  pause » / « Tout réactiver » (`setDailySearchesActive(ids, active)`).
  Une étude en pause garde résultats, annonces et historique ; « Lancer
  maintenant » marche toujours (forçage hors drapeau). Pas de SQL.
- **VENTES SOUS RÉFÉRENCE — ANTI-DOUBLON NÉGO ↔ TABLEUR (18/09, demande
  Channing : « plein de doublons qui polluent »)**. Cause : « Ajouter aux
  ventes » créait un dossier SANS référence ; la synchro du tableur (clé =
  REF) ne pouvait pas le reconnaître et recréait la même vente. Livré :
  (1) fenêtre « Référence de la vente » au passage en vente (REF du tableau,
  lettres + chiffres, obligatoire) ; (2) `pushNegotiationToSale(n, ref)` :
  si la REF existe déjà (tableur ou collègue) la négociation est RATTACHÉE
  au dossier existant et le complète (prix d'achat, notes) — jamais un
  deuxième dossier ; (3) worker/salesSheetSync : une REF connue n'est plus
  ignorée mais COMPLÉTÉE sans écrasement (champs vides seulement, bloc
  « [Tableur] » ajouté une fois, dossier « achat » → « vente » dès qu'un
  prix de vente arrive, clôture quand paiement + livré). Pas de SQL.
  RESTE : nettoyage des doublons DÉJÀ créés (dossiers sans REF issus des
  négociations à côté de leur jumeau tableur) — à la main dans Ventes, ou
  outil « fusionner » si Channing le demande ; index unique sur la REF une
  fois le stock assaini.
- **MODÈLES DU FORMULAIRE D'ÉTUDE = RÉFÉRENTIEL ∪ SITES (21/09, constat
  Achille : « Aygo X dans le MI, pas dans le Workflow »)**. Le formulaire ne
  proposait que le référentiel Teoalida, qui range l'Aygo X sous « Aygo 3e
  génération » ; les sites (AutoScout `aygo-x`, Marktplaats, Leboncoin) et
  le MI le connaissent comme modèle à part. Le menu Modèle ajoute désormais
  un groupe « Vus sur les sites (hors référentiel) » tiré de la taxonomie
  moissonnée (`loadLearnedModelsByBrand`, 111 modèles Toyota), facettes
  « autres » écartées, libellés de marque du référentiel intacts (ŠKODA).
  Le pipeline n'utilise pas les fenêtres du référentiel : une étude AYGO X
  passe comme une étude MI (snapshots des 6 sites prouvés le 21/09).
- **LEBONCOIN SANS MODÈLE (21/09, journal : `u_car_model=SKODA_` → total 0)**.
  Une recherche « toute la marque » envoyait un paramètre modèle vide et
  Leboncoin ne rendait rien. Sans modèle, le paramètre est retiré (preuve
  script : `u_car_brand=SKODA&regdate=…`). L'accent de « ŠKODA » n'a jamais
  gêné : chaque adaptateur retire les diacritiques (Enyaq 2025 FR→DK ce
  matin : LBC 11 · La Centrale 7 · AS24 2 · Bilbasen 76).
- **RENOMMER UNE CATÉGORIE D'ÉTUDES (21/09, groupe « SKODA » chez
  Achille)**. La catégorie de l'accordéon = marque + modèle des études ; un
  groupe nommé par la marque seule = étude créée sans modèle. Crayon dans
  l'en-tête du groupe → fenêtre marque (référentiel) + modèle (référentiel
  ∪ sites), appliquée à toutes les études du groupe
  (`renameDailySearches`) ; la recherche du lendemain suit.
- **RÈGLE « URL REDIRIGÉE » CORRIGÉE POUR AUTOSCOUT (21/09, GO Channing
  « prends la règle pour les RAV4 »)**. AutoScout24 réécrit désormais ses
  filtres dans le chemin (`kw_`, `re_AAAA`, `ft_`, `tr_`). Preuve en direct :
  `/re_2023` = 71 annonces = `fregfrom=2023&fregto=2023` (71) alors que
  `fregfrom=2023` seul = 168 → la facette est « année exacte », rien n'est
  perdu. worker/scraper `lostQueryParams` reconnaît ces segments (plus de
  rejeu inutile, plus de dossier) ; truthDiagnose R-REDIR clôt les dossiers
  dont les paramètres « perdus » sont dans le chemin, et ceux dont la
  redirection n'est plus observée depuis 3 j (rav-4 → rav4 corrigé le
  14/09). Effet attendu : scores « à surveiller » du RAV4 remontent après le
  prochain diagnostic (≤ 20 h). Reste : le dossier « profondeur en
  variation » Marktplaats RAV4 (historique 432 pollué par l'ancienne URL
  large) se résorbera avec l'historique.
- **BLOCKET : PUISSANCE, LÉGENDE, LEASING (21/09, URLs-preuves Channing
  Cupra Born ≥ 200 ch : `engine_effect_from=200`, `engine_effect_to=300`)**.
  L'URL savait déjà poser la puissance (registre grammaire + voie native,
  prouvé sur les deux voies) mais `supportsParam` disait non et surtout le
  LECTEUR ne lisait jamais la puissance (0 %) → la confirmation jetait le
  critère et l'URL n'était pas mémorisée. Page réelle analysée (34 cartes) :
  (1) puissance lue dans la description JSON-LD (« 59 kWh 204 hk »), 72 % ;
  (2) légende relue jeton par jeton — neuve sans « mil » (« 2026 ∙ El ∙
  Automatisk ») et électrique avec autonomie à la place de la boîte
  (« 2025 ∙ 4 588 mil ∙ El ∙ 425 km räckvidd ») rendaient tout vide, ou la
  légende de la carte SUIVANTE (id passé en `search-ad-<id>`) — c'était le
  dossier « complétude en chute 74→20 % » : année 69→100 %, énergie
  69→100 %, boîte 100 % (électrique = automatique, fait physique) ;
  (3) LEASING : 10 cartes « kr/månad » + 5 leasing sans libellé (4 198 kr)
  en tête du tri prix croissant entraient dans la médiane MI —
  `price_type` per-month / unknown (< 15 000 kr), et le snapshot MI applique
  désormais le PREMIER FILTRE des études (≤ 2 000 €, mensualité, accidenté),
  même règle sur tous les sites. Médiane Born 2025 : 359 900 kr au lieu de
  3 280. `engine_effect_to` (puissance maxi) : registre à faire avec la
  taxonomie km mini / puissance max / places (backlog).
- **PASTILLE « NOUVEAUTÉS OPEN SPACE » PARTOUT (21/09, demande Channing)**.
  Le badge existait sur le bouton Open space mais ne vivait que sur l'onglet
  Négociations : invisible ailleurs. Store module `hooks/useOpenSpaceUnseen`
  (compteur = annonces poussées ou notes écrites par les AUTRES depuis ma
  dernière visite ; rafraîchi toutes les 60 s, au retour sur l'onglet du
  navigateur et à chaque navigation interne ; remis à zéro à l'ouverture de
  l'Open space) lu par trois endroits : entrée Workflow du bandeau (PC et
  mobile), onglet Négociations, bouton Open space. Pas de SQL.
- **BYD INVISIBLE (21/09, constat Channing « ajouté du BYD dans l'atelier,
  pas dans le MI ni le workflow »)**. Deux classes. (1) MI : l'ingestion
  Leboncoin Dolphin Surf a lu 16 annonces, modèle confirmé 16/16, mais la
  MARQUE rejetée « 0/16 annonces = byd » → aucun relevé. Preuve par un
  scrape de diagnostic : Leboncoin range BYD sous « Autres » dans l'attribut
  générique `brand` des annonces, alors que `u_car_brand` dit BYD ; le
  lecteur lisait `brand` en premier. Désormais u_car_brand d'abord, un
  libellé « Autres » cède la place au code puis à la clé suivante
  (parsers/leboncoin `brandFromAttributes`). (2) Workflow : Teoalida ne
  liste PAS BYD (aucune ligne) → marque impossible à choisir. Le menu Marque
  ajoute « Vues sur les sites (hors référentiel) » ; la taxonomie lue
  s'étend à Leboncoin (u_car_brand / u_car_model « BYD_Dolphin Surf ») et
  garde les marques sans modèle appris (BYD sur AutoScout) : 321 marques,
  BYD = Atto 2, Dolphin Surf, Seal, Seal 6. Preuves Node. À surveiller :
  d'autres marques récentes que Leboncoin range sous « Autres » (MG, Leapmotor,
  Xpeng…) suivent la même règle.
- **MUSTANG MACH-E : 7 ANNONCES ADA vs 11 HUMAIN, PROFONDEUR 6 (21/09,
  constat Channing)**. Journal d'ingestion : l'URL d'ADA était identique à
  l'URL humaine et lisait bien 11 annonces, mais le MODÈLE était rejeté
  « 9/11 titres contiennent MUSTANG MACH-E (82 % < 90 %) » — deux vendeurs
  écrivent « FORD MACH E… » / « Ford mach e electric… » sans « Mustang ».
  Relevé non enregistré → le MI ne voyait Leboncoin qu'à travers le scan
  marque+modèle sans critères (1 annonce sur les 100 lues passait le filtre)
  → 3 + 3 + 1 = 7 annonces, profondeur 3 + 3 = 6. Classe corrigée : (1) le
  lecteur Leboncoin lit le MODÈLE STRUCTURÉ de l'annonce (u_car_model, comme
  la marque) ; (2) la confirmation du modèle juge sur le structuré quand les
  annonces le portent (≥ 3), le titre ne sert que sans structure — preuve
  sur les 11 titres réels : texte 9/11 rejeté, structuré 11/11 confirmé ;
  (3) profondeur MI = par site, max(total conforme, annonces lues) — un total
  ne peut pas être inférieur à ce qu'on a lu ; site sans scan conforme mais
  avec annonces lues compté par ses annonces. Pas de SQL.
  **Portée (question Channing « pour tous les sites ? »)** : la règle de
  confirmation est commune ; elle s'applique dès que le lecteur du site
  pose le modèle structuré sur l'annonce. Après le 21/09 : Leboncoin
  (u_car_model), AutoScout ×6 (vehicle.model, ajouté), mobile.de et
  Bilbasen (lecteur Next-data générique, `model` ajouté), Marktplaats
  (attribut model LRP), Blocket, Gaspedaal, La Centrale, Subito, Jofogas
  (déjà). Reste au titre : Skelbiu (aucun champ structuré par carte).
- **COCHES.NET (ES) — RECONNAISSANCE 21/09 (URLs Channing : sans filtre,
  Toyota RAV4 `MakeIds[0]=46&ModelIds[0]=131&fi=Price&or=1`)**. Tout est
  dans `window.__INITIAL_PROPS__` (JSON, ~1 Mo) : `initialResults.items`
  30 annonces/page, `totalResults` (273 642 au total, 1 204 RAV4),
  `totalPages`, pagination `pg=N`. Par annonce : prix, km, année, carburant
  (id + libellé), marque/modèle STRUCTURÉS avec ids, hp (43 %), bodyTypeId
  (43 %), isProfessional + `seller` (nom, note), `photos[]` (URLs pleine
  taille) + `imgUrl`, `publicationDate` et `creationDate`, `priceDrop`
  {originalPrice, percentage, daysSinceUpdate}, offerType (Ocasión / Nuevo /
  Km0 / Demostración), province/région, téléphone, includesTaxes/taxTypeId
  (IVA/IGIC), hasWarranty, isCertified. PAS de boîte ni de finition par
  annonce (titre = marque + modèle + version quand le vendeur la donne).
  TAXONOMIE COMPLÈTE en une page : `listFiltersOptions.vehicles` = 165
  marques × modèles avec ids. GRAMMAIRE D'URL prouvée par le code du site
  (table FILTER_NAMES du bundle) puis en direct : `MinYear`/`MaxYear`,
  `MinKms`/`MaxKms`, `PowerHpFrom`/`PowerHpTo`, `MinPrice`/`MaxPrice`,
  `Fueltype2List=N` (scalaire ; 1 Diésel, 2 Gasolina, 3 Eléctrico,
  4 Híbrido, 5 Híbrido enchufable, 6 GLP, 7 GNC ; multi-valeur : ni virgule
  ni répétition), `st` (1 pro, 2 particulier), `TransmissionTypeId`
  (1 = automatique — 114 RAV4 ≥ 2023 tous eCVT ; 2 = manuelle), `OfferType`
  (0 Ocasión, 1 Nuevo, 2 Km0), `hasPriceDrop=true`, `KeyWords=` (texte),
  `ArrBodyType`, `arrProvince`, tri `fi=Price|SortDate|Kilometers|Year` +
  `or=1|-1`. ZYTE : mode navigateur avec `geolocation: 'ES'` OBLIGATOIRE
  (1,4 Mo lus) ; mode brut (`httpResponseBody`) → 520 systématique ; accès
  direct depuis le conteneur : ouvert. Prochaine étape : adaptateur v1
  (lecteur __INITIAL_PROPS__, grammaire, taxonomie moissonnée, pro/privé,
  baisses de prix, dates) — pays ES, 3e site après AutoScout ES.
- **COCHES.NET — ADAPTATEUR V1 LIVRÉ (21/09 soir, GO Channing + 8 URLs
  humaines : boîte `TransmissionTypeId=1`, carrosseries `ArrBodyType=1..8`
  sur Mercedes Clase C)**. `marketplaces/coches.ts` (clé COCHES, ES, 17e
  site) : lecteur JSON __INITIAL_PROPS__ (30 annonces/page — année, km,
  carburant, marque/modèle structurés, hp 43 %, carrosserie 43 %, pro/
  particulier 100 %, date de mise en ligne 100 %, baisse de prix et nombre de
  photos dans la description), catalogue COMPLET moissonné à chaque scrape
  (cn:make 165 marques, cn:model:<makeId> 1 687 modèles, cn:fuel, cn:body)
  et injecté dans l'adaptateur (ids marque/modèle, BYD Dolphin Surf posé
  après une seule page), grammaire entière (registre + détecteurs +
  matrice du gate), prefill/segments d'ingestion, marché vide prouvé
  (totalResults 0), total pour le worker (`"totalPages":N,"totalResults":N`),
  profil Zyte navigateur ES. Famille Mercedes : « CLASSE C » ADA ↔ « Clase C »
  site ↔ « C-Class » ramenés à la lettre. Libellés boîte non lus dans le
  bundle (traductions chargées à part) : 1 = automatique prouvé par le
  compte (RAV4 ≥ 2023 tous eCVT, 3 028/4 122 Clase C). Non porté par le
  modèle d'annonce ADA : photos (URLs disponibles) et prix d'origine avant
  baisse (disponible) — champs à ajouter à ScrapedListing si on veut les
  exploiter. Preuves Node sur la page réelle + gate + build worker. Pas de
  SQL. Effet : les études FR→ES / ES→x et le MI Espagne scrutent AutoScout
  ES + Coches.net dès le prochain passage.
- **PREMIER TEST CHANNING SUR COCHES.NET (21/09 soir, Mach-E électrique
  2023 ≥ 320 ch) — deux classes corrigées**. (1) L'onglet MI générait une
  URL SANS marque ni modèle alors que l'Atelier pré-remplissait Ford /
  Mach-E depuis la même URL : le dictionnaire des sites était chargé « une
  fois par session » d'onglet, donc figé dans une copie antérieure à
  l'apprentissage de Coches.net. Désormais : rechargé au-delà de 10 min, et
  rechargé puis regénéré UNE fois quand une URL sort « sans id / code / slug
  / libellé appris » avec un dictionnaire de plus d'une minute
  (`ensureLearnedTaxonomy(maxAge)`, `learnedTaxonomyAgeMs`, generator).
  (2) Le relevé MI (URL correcte, 6 annonces) jetait le modèle « 5/6 = 83 %
  < 90 % » : le site lui-même écrit « Mustang MachE » sur une annonce et
  « Mustang Mach-E » sur les cinq autres, même modelId 1326. Deux remèdes :
  le lecteur Coches.net pose le libellé du CATALOGUE par id (l'id fait foi,
  plus l'orthographe de l'annonce) ; et sur tout champ STRUCTURÉ, un seul
  écart sur ≥ 4 annonces est toléré (la barre des 90 % reprend d'elle-même à
  10). Preuves sur la page réelle : 6/6 confirmés ; 1 écart/6 confirmé,
  2 écarts/6 rejeté.
- **TERRITOIRES HORS TVA UE EXCLUS (21/09, décision Channing « on enlève
  dès maintenant tout ce qui vient des Canaries »)**. Champ
  `fiscalTerritory` sur l'annonce, posé par le parseur quand le site donne
  la localisation, et règle commune `fiscalTerritoryOf(pays, code postal)`
  (ES 35/38 Canaries IGIC, 51/52 Ceuta / Melilla IPSI ; FR 97x/98x DOM-COM ;
  DE Heligoland, Büsingen ; IT Livigno, Campione). Exclusion partout où un
  prix compte : `shouldFilterListing` (études, leads, snapshot MI worker),
  `isRetailPrice` (snapshot front), `listingIsLot` (« Où vendre »). Sites
  câblés : coches.net (`taxTypeId` 2 = IGIC fait foi, province en repli),
  AutoScout tous pays (`location.zip` + `countryCode`), Leboncoin
  (`location.zipcode`, fail-open si absent). Preuves : coches RAV4 page
  test 7/30 Canarias (18/60 sur les deux pages sauvées), AutoScout ES
  38626 Arona sur la page la moins chère — tous marqués et écartés par le
  parseur réel ; FR 35000 (Rennes) n'est pas confondu avec ES 35000.
  worker_logs trace « n/N annonce(s) écartée(s) — hors territoire TVA UE ».
  Reste : les observations déjà en base d'aujourd'hui (Mach-E ES, RAV4 ES
  via coches) gardent leurs Canariens jusqu'au prochain passage ; aucun
  autre site du réseau ne donne la localisation dans ce que nous lisons
  (Marktplaats, mobile.de, Bilbasen, Blocket, Subito… : pas de territoire
  hors TVA notable de toute façon).
- **OPPORTUNITÉS À CONTRÔLER : FILTRES ET TRI (21/09, demande Channing)**.
  Le panneau (Accueil + MI) se filtre par pays source, pays cible, marque,
  modèle et carburant, et se trie (priorité écart × volume, écart, marque /
  modèle, pays source, pays cible). Les menus ne proposent que les valeurs
  présentes dans la liste chargée (et se restreignent au reste de la
  sélection : le modèle suit la marque) ; compteur « n / N » dès qu'un
  filtre est actif, « Afficher plus » et l'état vide portent sur la liste
  filtrée, bouton « Effacer ». Purement local : rien ne change au calcul
  serveur ni aux acquittements.
- **MOKKA ÉLECTRIQUE 2026 : ES « rien trouvé », NL « pas mis à jour »
  (21/09, test Channing)**. (1) ES : l'URL coches.net générée par ADA
  (MakeIds 32 / ModelIds 1036 / 2026 / Fueltype2List 3) rend bien les 3
  annonces vues par Channing (vérifié en direct) ; le job coches a été TUÉ
  par le redémarrage du worker à 18 h 38 (déploiement lancé sur « worker
  silencieux » : les jobs d'ingestion ne laissaient aucune trace dans
  worker_logs avant leur premier warn), et le MI traitait le 404 du job
  perdu comme un scrape terminé, sans un mot. Corrigé : warn « job
  démarré » à chaque ingestion (battement de cœur, le script de push
  attend 240 s de silence), et le MI dit « scrape interrompu par un
  redémarrage du worker — relance ». (2) NL : AutoScout NL, Marktplaats et
  Gaspedaal ont rendu 0 aux deux passages (AutoScout NL vérifié en direct :
  0 Mokka électrique 2026, 0 en 2025-2026) ; un scan à 0 n'écrivait aucun
  snapshot et le tableau montrait les 21 annonces du 24/08 sans date.
  Corrigé : vide PROUVÉ par le site (total 0 lu, ou marqueur de vide) →
  snapshot profondeur 0 daté du jour ; le tableau de comparaison affiche
  « relevé le jj/mm » sous chaque étude et « 0 annonce au dernier relevé »
  quand tous les sites relevés depuis 14 j ont rendu 0. Gaspedaal (total
  illisible) n'écrit rien : vide non prouvé.
- **JUMEAU ÉLECTRIQUE D'UN MODÈLE (21/09, constat Channing : Mokka
  électrique NL « 0 » alors que Gaspedaal montre 46 « Mokka-e »)**. Les
  sites rangent la version électrique sous un modèle À PART : AutoScout
  (Mokka-E 75751 ≠ Mokka 20148, NL : 0 + 35), Marktplaats (mokka-e 443363),
  mobile.de (Mokka-e 49 ≠ Mokka 37 — et les vendeurs se répartissent : 27 +
  24 = 51), coches.net (Mokka-e 1333), Gaspedaal (mokka-e), Bilbasen,
  Blocket. Règle commune (business-logic) : `electricSiblingLabels` (graphies
  du jumeau cherchées dans le DICTIONNAIRE de chaque site, jamais devinées),
  `modelFamilyKey` (marqueurs électriques neutres : Mokka-e ≡ Mokka, e-208 ≡
  208, 500e ≡ 500, Kona Electric ≡ Kona ; Mach-E ≠ Mustang, EV6 ≠ EV9,
  Classe E ≠ Classe C), `wantsElectricSibling` (électrique ou sans
  carburant). URLs d'UNION prouvées site par site : AutoScout `/lst?mmvmk0
  &mmvmd0&mmvmk1&mmvmd1` (35), coches `MakeIds[1]/ModelIds[1]` index-alignés
  (3 ; les formes « 1036,1333 » ou ModelIds[1] seul FONT TOMBER le filtre :
  20 Opel), Marktplaats `/f/mokka+mokka-e+elektrisch/` (20), mobile.de
  `ms=…;37&ms=…;49` (51). Sites à un seul modèle par URL (Gaspedaal,
  Bilbasen, Blocket) : sur une étude ÉLECTRIQUE, le jumeau appris prend le
  chemin (Gaspedaal prouvé 0 → 46 ; Bilbasen/Blocket non prouvés en
  volume, slugs/codes du site eux-mêmes). Le générateur préfère la voie
  native à une URL apprise quand elle pose le jumeau. Confirmation : la clé
  de famille juge le modèle structuré (« Mokka-e » confirme MOKKA) dans
  l'ingestion, le snapshot MI et les scores des adaptateurs. Reste :
  Leboncoin / La Centrale / Subito / Jófogás / Skelbiu n'ont pas de jumeau
  dans leur dictionnaire (électrique sous le modèle de base).
- **PREUVE DE MARCHÉ « MODÈLE × CARBURANT » (21/09, décision Channing :
  campagne électrique FR/DK qui étudiait BMW 2-Series Gran Coupé, Gran
  Tourer, SL en électrique)**. Le référentiel constructeur ne connaît pas
  les carburants ; deux sites exposent, pour un carburant et une marque, la
  liste des modèles AVEC leur volume : coches.net (agrégations `makeId` puis
  `model` — 64 marques, 218 modèles, 4 456 annonces électriques 2023+ ES ;
  Opel : Corsa-e 25, Mokka-e 23, Frontera Electric 29…) et Marktplaats (API
  LRP, facette `model` avec histogramCount par marque — 61 marques, 218
  modèles, 11 835 annonces NL). Bilbasen (13 415 électriques DK) et
  Leboncoin n'exposent pas de facette lisible dans ce qu'on lit : à
  sonder autrement. AutoScout : catalogue non filtré, pas de compte.
  Livré : table `vehicle_fuel_evidence` (migration 20260921200000,
  additive, upsert par site × carburant × marque × id modèle du site,
  jamais de suppression), moissonneur worker `fuelEvidence.ts` (première
  moisson dès que la table existe, rafraîchissement mensuel, déclenchement
  manuel `mode: fuel_evidence_harvest` via l'edge), lecture front
  `marketFuelEvidence.ts` (verdict prouvé / absent / improbable / inconnu,
  clé marque × famille de modèle : Mokka-e ≡ Mokka), planificateur de
  campagne : au ciblage carburant forcé, un modèle absent du carburant sur
  ≥ 2 sites où la marque est couverte n'est plus planifié (tracé
  `[CAMPAIGN_PLAN]`), un modèle prouvé passe devant le verdict EEA, un seul
  site → dépriorisé. Seuil « validé » : ≥ 3 annonces sur un site ou présence
  sur deux sites. Première moisson faite depuis le bac à sable le 21/09 :
  302 familles, 258 validées, 128 vues sur les deux sites — en base dès que
  la migration est collée (le worker moissonne seul dans les 30 min).
- **OÙ VENDRE : FINITION ET PUISSANCE MINI PAR LOT (22/09, demande
  Channing : EV6 GT AWD 325 ch)**. Deux critères de plus dans l'éditeur du
  lot : finition (« GT ») et puissance minimale en ch, pré-remplie depuis
  le fichier (la plus faible du lot, arrondie aux 5 ch). Posés dans l'URL
  par le registre de grammaire quand le site sait (kwd=/trefw=/free=,
  powerfrom=/vmin=/hpfrom=/PowerHpFrom…), et TOUJOURS vérifiés sur les
  annonces lues : chaque mot de la finition dans le titre ou la version
  (« GT » écarte les GT-Line), puissance connue sous le seuil écartée,
  puissance inconnue conservée (fail-open, l'URL a déjà filtré quand le
  site le permet). Libellé du lot : « KIA EV6 · GT · 2024 · ELECTRIQUE ·
  ≥ 325 ch · ≤ 50 000 km ». Stocké dans lot_criteria comme les autres
  réglages (colonne existante, aucun SQL). Même jour, constat Channing :
  Suède « méd. 579 900 € · +1144 % sous le marché » — les prix Blocket
  (SEK) et Jófogás (HUF) entraient sans conversion dans le relevé des lots
  (Bilbasen arrive déjà en euros). Corrigé : conversion en euros avec la
  table de change du MI avant médiane et seuil des 1 000 €. Puis décision
  Channing (« on veut des données brutes ») : plus AUCUN calcul de taxe
  dans le verdict — ni TVA retirée, ni estimation de taxe d'immatriculation
  danoise. Le verdict compare notre HT au prix affiché médian, en euros,
  tel quel ; la note Danemark reste informative (affiché taxe comprise).
- **OFFRES : MOTORISATION SUR LA LISTE RÉÉDITÉE (22/09, constat Channing sur
  « OPEL AUTRES OFFRE MC EXPORT 22_09 »)**. Le fichier fournisseur porte
  une colonne Engine (« 1.2 Turbo. 96 kW (130 PS). S/S »), ADA la lisait
  bien (champ engine, puissance 130 ch dérivée) mais le PDF n'imprimait que
  « Opel ASTRA L · Break · Grey » et l'Excel la reléguait en feuille 2.
  Corrigé : colonne « Motorisation » (Engine tel quel, sinon la ligne
  version d'origine, jamais rédigée) et « Énergie » dans le PDF, en feuille
  1 de l'Excel et dans le tableau à l'écran.
- **EXPORTS OFFRES : COLONNES SELON LES DONNÉES, TEXTE ENTIER, SORENTO
  (22/09, deux retours Channing)**. (1) PDF Opel : « 1.2 MHEV 100 kW (136 »
  coupé, « Hybride r », en-têtes « C O » et « Dommages () », tirets vides —
  la police Helvetica de jsPDF n'a ni €, ni ₂, ni le tiret cadratin, et
  chaque cellule tenait sur une ligne. Corrigé : libellés ASCII (CO2, EUR),
  vide = « - », cellules véhicule / motorisation / énergie sur deux lignes,
  hauteur de ligne et pagination calculées. (2) Sorento Flexivan : « 1st
  Reg. » non reconnu comme date de première immatriculation (règle
  ajoutée : « 1st reg », « reg »), marque devenue « SORENTO » faute de
  colonne marque (la marque est désormais celle du modèle connu d'une seule
  marque : KIA), « SORENTO F/L » → SORENTO (suffixe F/L, FL, FACELIFT, MYxx
  retiré). (3) Décision : PDF et Excel n'impriment plus les colonnes vides
  pour tous les véhicules (puissance, boîte, CO₂, dommages, rapport… selon
  le fichier) ; véhicule et prix toujours. Suite (22/09, « il manque
  toujours la première mise en circulation ») : l'offre Sorento avait été
  importée AVANT la règle « 1st Reg. » et sa correspondance des colonnes,
  enregistrée avec l'offre, gardait « ignoré » — la relecture la respectait
  à la lettre. Classe corrigée : un « ignoré » hérité d'une lecture
  automatique cède la place à la règle du jour quand elle reconnaît la
  colonne et qu'aucune autre ne porte le champ (un choix explicite vers un
  autre champ reste respecté) ; le panneau affiche le champ réellement lu ;
  bouton « Relire le fichier avec les règles du jour » (sélection et prix
  MC Export conservés). Vérifié : Sorento 20/20 dates, marque KIA, même
  avec l'ancienne correspondance figée.
- **SENTINELLE DES PARSEURS ET DES RELEVÉS (22/09, idée Channing « droid
  factory » — retenue sous forme de RÈGLES, pas d'un agent qui juge)**. Le
  besoin : un site change sa page et le parseur rend 0 ou du faux sans
  bruit ; une donnée absurde entre dans une médiane (Suède en couronnes,
  Canaries) ; une régression introduite dans un parseur n'est vue qu'en
  production. Trois étages déterministes, à faire dans cet ordre :
  (1) TESTS SUR PAGES GELÉES AU GATE — pages réelles déjà sauvegardées
  (coches, AutoScout, Leboncoin, Bilbasen…) + `truth_golden` ; chaque
  parseur rejoué à chaque push avec résultat attendu (nombre d'annonces,
  prix, année, modèle structuré, devise). Zéro Zyte, attrape les
  régressions avant déploiement. (2) PLAUSIBILITÉ DE CHAQUE RELEVÉ à
  l'écriture — médiane qui bouge de plus de 40 % d'un passage à l'autre,
  prix hors fourchette du segment, années hors fenêtre du référentiel, deux
  sites du même pays qui divergent de moitié : rien n'est bloqué, le relevé
  est marqué et un dossier Truth Center s'ouvre avec la preuve. (3) CANARIS
  VIVANTS quotidiens — une URL de référence par site, ordre de grandeur
  connu (RAV4 ES, Mokka NL…) ; invariants : ≥ N annonces, champs présents
  ≥ 90 %, devise cohérente, total lisible, modèle structuré posé ; 17
  appels Zyte par jour ; en échec, dossier « site cassé » et études du site
  en « douteux » jusqu'à réparation. Le modèle de langage n'intervient
  qu'en bout de chaîne pour le résumé du matin (crédits Anthropic à
  recharger). Ordre proposé : étage 1, puis 2 (touche l'argent), puis 3.
- **TÉLÉMÉTRIE : TEMPS PAR JOUR AU CLIC SUR UNE SEMAINE (23/09, demande
  Channing)**. En-têtes de semaine et cases du tableau cliquables : un
  second tableau s'ouvre dessous, un jour par colonne (lun. → dim., dates),
  temps et nombre de sessions par personne, total de la semaine. Même
  découpage en sessions (événements espacés de moins de 15 min), chaque
  session comptée au jour de son début, heure locale. Jours à venir grisés.
- **NÉGOCIATIONS : PHOTOS PLUS NETTES (23/09, demande Channing « un peu
  flou », PDF de 24 photos = 2,4 Mo)**. Diagnostic sur les photos stockées :
  le PDF embarque les octets tels quels (pdf-lib, une page = l'image), la
  perte est à la SOURCE — beaucoup de dossiers en 613 × 460 ou 575 × 383,
  50 à 65 Ko par photo. Sondes par site (23/09) : Marktplaats — l'extracteur
  ne connaissait que l'ancien hôte eBay et retombait sur la couverture
  (og:image) ; l'hôte actuel images.marktplaats.com sert l'ORIGINAL 1 918 ×
  1 439 (766 Ko) avec la règle `$_#` (%23), $_57 idem, $_86 = 1 024 px →
  corrigé. Blocket — 7 classes (default = 575 × 383 … 1600w = 1 280 × 853)
  → classe 1600w. Plafond du ré-encodage client (ajouts manuels, webp) relevé
  de 1 600 à 2 400 px. Leboncoin (sonde 23/09 sur une annonce réelle) :
  `rule=ad-image` = 613 × 460 (54 Ko), `rule=ad-large` = 1 067 × 800 (139 Ko),
  ad-original / sans règle = 404 / 400 → ad-large demandée, ad-image en
  repli côté worker. La Centrale : URLs SIGNÉES, la plus grande servie est
  déjà src1_5x = 1 096 × 829 (webp) — changer size= casse la signature (403),
  rien à gagner. AutoScout déjà à 1 440 × 1 080. Restent à sonder : Bilbasen
  (`?class=S960X960` → S1200 ? recon bloquée « not a robot » sans profil),
  Subito (page robot sans galerie), Gaspedaal. Le poids du PDF suivra la
  source : 24 photos Marktplaats à l'original ≈ 18 Mo, Leboncoin ≈ 3,3 Mo.
- **OFFRES : « INVALID DATE » SUR LES PREMIÈRES IMMATRICULATIONS (25/09,
  fichier Opel Astra / Grandland)**. Le fichier mêle 23 vraies dates Excel
  et 24 cellules TEXTE au format américain « 6/16/2025 » ; le parseur lisait
  jour/mois à l'européenne → « 2025-16-06 » → « Invalid Date » à l'écran et
  dans le PDF. Corrigé : ordre jour/mois décidé sur tout le fichier (une
  cellule tranche seule quand une part dépasse 12, les ambiguës suivent
  l'ordre du fichier, Europe par défaut), mois/jour hors bornes → vide ; les
  afficheurs (écran, PDF, Excel) rendent « — » au lieu d'« Invalid Date ».
  Vérifié : 42/42 dates sur le fichier du 25/09.
- **NÉGOCIATIONS : NOM LIBRE DU PDF PHOTOS (26/09, demande Channing)**. Champ
  « Nom du PDF » dans la modale photos, valeur de départ = titre de la
  ligne, sans jamais la renommer. Enregistré dans `negotiations.pdf_title`
  (migration 20260926100000, additive) ; tant que le SQL n'est pas collé, ou
  pour la négociation d'un collègue (Open space), le nom reste sur le
  navigateur (repli local, dit à l'écran). Le PDF photos n'a pas de texte :
  le nom est celui du fichier téléchargé.
- **CONTACTS : PRO / PARTICULIER, DOUBLONS, DOCUMENTS DES PROS (26/09, trois
  demandes Channing)**. (1) DOUBLONS — cause prouvée : `persistContactSlot`
  recréait une fiche à chaque génération de document quand la sélection du
  contact s'était perdue (brouillon d'une autre machine) et que le
  particulier n'avait pas de SIREN ; 13 groupes, 30 fiches en trop le
  26/09 (Roudier ×6 le 18/09, Laurent-Lemetais ×6, Vernaelde ×5). Filet
  ajouté : même nom (mots triés) + même code postal = même fiche, la plus
  ancienne, mise à jour ; même garde sur « Ajouter un contact ». Bouton
  « Fusionner les doublons » : garde la plus ancienne, rattache les 6
  colonnes contact des dossiers (vendeur, vendeur 2, acheteur, acheteur 2,
  fournisseur, client), supprime les autres, rend le compte ; MC Export
  jamais fusionné. (2) PRO / PARTICULIER — `contacts.category` (migration
  20260926120000), déduite tant qu'elle n'est pas posée (société ou SIREN
  → pro) ; deux onglets avec compteurs, choix explicite dans le formulaire ;
  sans la colonne, on écrit sans elle. (3) DOCUMENTS DES PROS — table
  `contact_documents` + fichiers dans admin-documents/contacts/{id}/ : dépôt
  (PDF, JPG, PNG), ouverture, suppression depuis la fiche ; dans un dossier,
  section « Pièces de {pro} » à côté des documents (certificat de cession,
  DA…) avec chaque pièce ouvrable et « Imprimer toutes les pièces » = un
  seul PDF assemblé (pdf-lib : PDF recopiés page à page, images une page
  chacune), affiché dans l'aperçu. SQL à coller : migration 20260926120000.
  Suite (26/09, après test Channing sur SaleCar Nokia Oy) : « Renommer »
  sur chaque pièce — libellé édité en place (Entrée enregistre, Échap
  annule), seul `contact_documents.label` change, le fichier et son chemin
  restent ; le nouveau nom est repris aussitôt dans « Pièces de {pro} ».
- **STOCK DES CONCESSIONS DE LA CARTE — ÉTAPE 1 : ADAPTATEUR + FENÊTRE (30/09,
  demande Channing : « un bouton quand un site vitrine peut être scrappé, la
  liste de leurs voitures et ce qui manque depuis le dernier relevé —
  vélocité et force de proposition »)**. Trois fournisseurs de sites de
  concession reconnus SUR PREUVE, sans navigateur ni Zyte (`worker/
  dealerStock.ts`) : dvnl (Auto Smeeing : JSON embarqué, 896/896, plaque,
  VIN, km, année, énergie, boîte, date de mise en ligne), datamotive
  (Century, Next.js : JSON-LD ItemList, 1 155/1 161, ni km ni année en
  liste), autodata (Krimpenerwaard : POST + cookie + jeton CSRF, 362/362).
  Tables `network_stock_vehicles` (first_seen / last_seen / gone_at /
  price_prev, unique contact × id) et `network_stock_runs` (bilan) —
  migration 20260930120000. Mode `dealer_stock` de l'edge ingest-url.
  Carte : bouton « Stock relevé » sur un contact avec vitrine → fenêtre
  (en stock / nouveaux / disparus / prix changés, filtre, « Relever
  maintenant », vélocité = médiane des jours en stock des disparus). Suites
  décidées : (2) relevé automatique quotidien des contacts suivis ;
  (3) « tu peux proposer ici » — croiser offres / négociations / MI avec
  les stocks relevés (même modèle + x prix) ; (4) fiche détaillée
  datamotive pour km / année ; (5) outil MCP. Site inconnu → message clair,
  à reconnaître avant d'ajouter.
- **STOCK DES CONCESSIONS — ÉTAPE 5 : OUTIL MCP `dealer_stock` (30/09, demande
  Channing : « ajouter à GPT l'accès au stock des vitrines pour comparer
  avec ce qu'on a dans le MI »)**. Serveur MCP 0.4.0, 13 outils. Sans
  contact : vue d'ensemble des vitrines relevées (dernier relevé, total,
  arrivées, départs) ou, avec marque / modèle, qui a ce modèle en stock et à
  quel prix médian. Avec un contact : ses relevés, sa liste (en stock /
  arrivés depuis N jours / partis / prix changés), la vélocité, et un
  RÉSUMÉ PAR MODÈLE (nombre, prix min / médian / max, km médian, années) que
  GPT compare au MI avec `market_prices(brand, model, country)`. Classe
  corrigée au passage : le fournisseur autodata ne séparait pas le modèle
  du titre (résumé groupé par marque seule) → `splitTitle` dans le worker
  (marques à deux mots, « Model 3 », « G-Klasse », « Range Rover », « 3
  Serie ») ; les lignes déjà en base sont complétées au prochain relevé et,
  d'ici là, l'outil déduit le modèle du titre. Vérifié en local sur le code
  du serveur avec le compte de test : 13 outils, Krimpenerwaard 362 en
  stock, « qui a une Yaris » → 2 à 13 445 € médian, top modèles 3008 ×14,
  Golf ×11. Après déploiement : supprimer puis recréer l'app ADA dans
  ChatGPT / Claude.ai (liste d'outils en cache côté client).
- **TRÉSORERIE : RELEVÉS DE COMPTE, FRAIS MENSUELS, ACHATS RAPPROCHÉS DU
  TABLEAU DE VENTES (02/10, demande Channing : « plus de 300 000 € de marge
  mais je n'en vois pas la couleur… prendre les lignes de chaque relevé, en
  faire un tableau de frais mensuel, les classer, faire le lien avec les
  achats »)**. Onglet « Trésorerie » du Workflow, admin seulement. Dépôt de
  relevés PDF : Revolut Business et Airwallex, formats prouvés sur les 5
  relevés réels (juin → août 2026), lus par pdf.js dans le navigateur
  (lignes regroupées par hauteur, src/lib/pdfText.ts), parseur pur
  src/lib/bankStatements.ts : Revolut « 31 Aug 2026 MOS To X • Achat yaris
  cross HC- €26 300.00 €14 212.33 » + suite sur la ligne d'après, codes
  MOS/CAR/FEE sorties et MOA/MOR entrées ; Airwallex « Card » / « Deposit »
  puis « Jun 01 2026 20.02 EUR 985.35 EUR », sens VÉRIFIÉ par le solde.
  Preuve : les 5 relevés se recoupent au centime (ouverture + entrées −
  sorties = clôture). Classement par motifs (18 catégories : achat / acompte
  véhicule, vente encaissée, transfert interne, impôts, frais bancaires,
  carburant, péages, train, repas, courses, logistique, factures,
  assurance, logiciels, entretien…), corrigeable à la main et conservé si
  le relevé est redéposé. Rapprochement ligne ↔ dossier : plaque = plaque
  du véhicule ; sinon 3 chiffres de la plaque = chiffres de la REF (règle
  prouvée : YC328 ↔ GK-328-EJ, PC440 ↔ ER-440-BB), départagé par le modèle
  cité ; VIN complet ou « VIN (fin) » + montant ; numéro de facture (NENA
  « Saldo fattura FAC00000517 » ↔ « Facture : FAC517 »). Vérifié : 37 / 37
  lignes véhicule des relevés Revolut reliées. Tables bank_statements /
  bank_lines (SQL 20261002160000, admin). Vues : frais mensuels par
  catégorie + marge brute HT des dossiers du mois − frais réels = marge
  nette ; achats payés vs prix d'achat du tableur (écart par véhicule, sans
  dossier en jaune) ; encaissements vs prix de vente ; toutes les lignes
  avec filtre et catégorie modifiable. Constats sur juin → août : REF en
  double dans ADA (PC440, YC328, YC665, K861, Y217, I454) ; YC665 saisie
  GC-665-SJ pour GV-665-SJ ; S872 payé 24 500 pour 25 500 au tableur ;
  les ventes arrivent sur le compte principal (absent) qui alimente Revolut
  par « Transfert interne » — sans lui, la marge nette est surestimée.
- **BOÎTE À APPRENDRE (DEV) PASSÉE EN REVUE + CARZILLA : TRI STABLE (16/10,
  Channing : « enlève ce qui est déjà traité et règle le reste »)**. 28 cas
  dev ouverts : 27 fermés avec résolution (Mixed Brands lu depuis le 13/10 ;
  La Centrale transitoire ; Revolut / Pennylane mai-juin déposés ; Pennylane
  OCR : avertissements attendus et mois justes, noms de fichiers décalés ;
  Finom corrigé par la chaîne des soldes ; Shine 2025 hors période ; BPGO
  appris le 02/10 soir, les mois mai-juillet 2026 restent à redéposer ;
  6 lignes JANVIER « incohérentes » plus signalées depuis 2 099 synchros).
  Le 28e, Bierschneider : la plateforme carzilla était apprise le 11/10 mais
  personne n'avait relancé le relevé → relancé, 5 178 véhicules, cas fermé
  seul. Constat au passage : 5 178 lus pour 6 050 annoncés — l'adresse trie
  par prix, les ex æquo changent d'ordre entre deux pages (mesuré : 33
  doublons sur 10 pages, ~15 % perdus). Classe corrigée : le lecteur
  carzilla pagine avec le tri par date de création (« of=CreatedAt », 0
  doublon mesuré), quel que soit le tri de l'adresse ; repli sur le tri
  d'origine si cette page est illisible.
- **MCP : TRÉSORERIE EN LECTURE COMPLÈTE (16/10, Channing : « donner accès à
  l'onglet trésorerie à GPT MCP, lecture complète »)**. Serveur MCP 0.6.0,
  17 outils. Trois nouveaux, lecture seule : `treasury_statements` (relevés
  déposés avec soldes / lignes / avertissements / PDF conservé, mois
  manquants par compte selon la règle de la grille, déclarations de TVA,
  point de départ 31/12/2025) ; `treasury_lines` (mouvements filtrés par
  mois / dates / compte / catégorie / texte / montant mini / flux véhicule
  sans dossier, catégorie auto vs corrigée, dossiers reliés avec référence
  du tableau de ventes et parts multi-dossiers, totaux par catégorie) ;
  `treasury_monthly` (tableau mensuel regroupé comme ADA : frais véhicules,
  fonctionnement, prestataires, impôts, flux véhicules, transferts).
  Libellés et regroupements copiés de bankStatements.ts (le paquet MCP est
  autonome). Requêtes vérifiées sur la base avec le compte admin de test.
  Après redéploiement Railway : /health doit dire 0.6.0 ; si ChatGPT ne
  voit pas les nouveaux outils, retirer / recréer le connecteur (cache).
- **NÉGOCIATIONS : TOUTES LES PHOTOS DE L'ANNONCE (16/10, signalement
  Antoine /workflow : « sur 28 photos il n'y en a que 20 »)**. Constat : un
  plafond de 20 photos codé à DEUX endroits — chaque extracteur de site
  (detailParsers, 13 `slice(0, 20)`) et la boucle de copie du worker
  (`photos.length < 20`). Classe corrigée : un seul plafond, en paramètre de
  `parseDetailPage` — 20 par défaut pour les études (vignettes), 80 pour la
  fiche négociation (`MAX_LISTING_PHOTOS`), et la boucle de copie suit le
  même nombre. Vérifié sur une annonce LBC simulée de 28 photos : 20 en
  étude, 28 / 28 en négociation. Worker + gate passés.
- **OFFRES : LISTE MG ZS (15/10, Channing : « apprends Ada à lire cette
  liste », Channing_ZS_7u.xlsx — Reg / Reg date / Vin / Make / Model / KM /
  Color, 7 ZS Luxury 45 kWh, sans prix)**. Constat : la colonne « Reg »
  (la plaque suédoise JKJ60H) était prise pour une date (« reg » seul est
  dans la règle des dates), la vraie « Reg date » passait en second et la
  date restait vide ; « 45KWH » collé au chiffre n'était pas vu comme
  électrique. Classe corrigée : un en-tête réduit à « reg » est tranché par
  les VALEURS de la colonne (dates → date, sinon plaque) ; « <chiffre>kWh »
  est un marqueur électrique. Vérifié : 7 / 7 avec plaque, date 06/2021,
  année, ELECTRIQUE ; les dix listes précédentes inchangées (comparaison
  avant / après). Le « sans prix » reste dit : la liste n'en porte pas, le
  prix se saisit dans les réglages de l'offre.
- **TRÉSORERIE : RELEVÉS TÉLÉCHARGEABLES (15/10, Channing : « rend les
  relevés de compte cliquables pour téléchargement si besoin »)**. Constat :
  le PDF déposé était lu puis perdu, seul son nom restait (file_name).
  Désormais le fichier est conservé dans un bucket PRIVÉ `bank-statements`
  (un objet par relevé, <id>.pdf, admin seulement, même règle que la table)
  et `bank_statements.file_path` le désigne. Dans la grille Relevés, un
  relevé qui a son PDF est un bouton (icône téléchargement) : URL signée
  5 minutes, téléchargé sous son nom d'origine ; survol : « cliquer pour
  télécharger ». Un relevé déposé avant le 15/10 n'a pas de fichier : le
  survol le dit et propose de le redéposer (il remplace, catégories
  manuelles gardées). Suppression d'un relevé : son PDF part avec. Fail-open :
  SQL pas collé → le relevé est intégré, avertissement « PDF non conservé ».
  SQL 20261015100000 (colonne, bucket, policy), testé 2× sur cluster jetable.
- **CARTE : VITRINE HEXON / WMP LUE (14/10, boîte à apprendre, Channing :
  « apprends Ada à lire cette vitrine », www.oostendorpautomotive.nl)**.
  Nouveau fournisseur `hexon` dans le worker : cartes
  `card-car-slider[data-voertuignrhexon]`, titre h3 + variante, ligne « km |
  année | énergie | boîte », prix courant (`car-offer__price`, l'ancien prix
  barré jamais pris), statut (op aanvraag / verkocht / gereserveerd), 21
  cartes par page, pagination par décalage `?from=`, total « N auto's
  gevonden ». Prouvé sur les pages 1 et 2 enregistrées (21 cartes chacune,
  1 164 annoncées). Le cas de la boîte se ferme tout seul au prochain relevé
  réussi. Zéro SQL.
- **BONNES AFFAIRES : TROIS PETITS POINTS POUR CORRIGER (14/10, Channing :
  « j'ai fait une erreur, modifier les critères via les trois petits
  points »)**. Chaque ligne de « Ce que l'Accueil montre » porte un menu ⋯ :
  « Modifier les caractéristiques… » (le crayon habituel sur la photographie
  du véhicule : marque, modèle, version, immat, km, énergie…), « Prix, mot,
  réglages », « Retirer ». La correction met à jour la ligne intra_showcase
  (Accueil et site), pas l'offre d'origine. Zéro SQL.
- **BONNES AFFAIRES : AJOUT DIRECT SANS LISTE (14/10, Channing : « ajouter un
  véhicule en bonne affaire sans avoir besoin de passer une liste »)**.
  Onglet Intra, bloc « Ce que l'Accueil montre aujourd'hui » : bouton
  « Ajouter un véhicule sans liste » → le crayon habituel (marque, modèle,
  version, immat ou année, km, énergie, boîte, puissance, couleur, dommages…),
  prix MC Export HT, titre, mot → « Publier en bonne affaire ». Ligne
  intra_showcase sans offre (offer_id null, offer_title « Ajout direct »),
  sans relevé ; photos, titre, mot et prix se règlent ensuite comme les
  autres ; visible sur l'Accueil et sur mc-export.com. Zéro SQL.
- **OFFRES : LISTE « VIN / MODEL / VERSION / KMS » SANS MARQUE (14/10,
  Channing : « apprends Ada à lire ces études », Megane E-Tech EV60)**.
  Constat sur le fichier : « KMS » ignoré (kilométrage vide), marque
  « ICONIC » (premier mot de la version, une finition), énergie vide et
  boîte vide (« E-Tech » lu hybride, « EV60 » inconnu). Désormais : « kms »
  reconnu ; la marque vient, dans l'ordre, d'une marque connue en tête de
  ligne, du modèle connu d'une seule marque, puis du VIN (table des codes
  constructeurs WMI : VF1 Renault, WAU Audi, TMB Skoda…), et le premier mot
  de la ligne n'est plus pris pour une marque quand une colonne modèle
  existe à part ; les marqueurs forts d'électrique (EV60, kWh, e-tron,
  ID.4…) passent avant l'hybride. Vérifié : 8 Megane lues, Renault,
  électrique, automatique, 19 066 km, 900 € de dommages, 21 400 € HT,
  rapport Trustoo ; la liste suédoise se lit comme avant. Zéro SQL.
- **BONNES AFFAIRES : UNE LIGNE SE DÉPLIE POUR RÉGLER (13/10, Channing :
  « cliquer sur une ligne de ce que montre l'Accueil pour modifier les
  réglages et le prix »)**. Dans « Ce que l'Accueil montre aujourd'hui », un
  clic sur la ligne ouvre : prix MC Export HT publié (change tout de suite
  sur l'Accueil et le site ; même offre → le prix du véhicule suit), mot,
  et le chemin vers les réglages de l'étude : « Critères de l'étude » (même
  offre, ouvre le lot dans le tableau) ou « Ouvrir l'offre » (autre offre,
  bascule sur son onglet Intra). Zéro SQL.
- **BONNES AFFAIRES : TITRE LIBRE (13/10, Channing : « modifier les titres des
  annonces en bonnes affaires »)**. Colonne `intra_showcase.title` ; champ
  titre dans « Ce que l'Accueil montre aujourd'hui » (onglet Intra), vide =
  marque + modèle ; repris sur l'Accueil d'ADA, sur mc-export.com (cartes,
  fiche, balises, JSON-LD) ; survit à une republication. Même SQL
  20261013200000 (recoller le bloc).
- **BONNES AFFAIRES SUR MC-EXPORT.COM + PHOTOS (13/10, Channing : « ce qui
  apparaît dans Ada dans les bonnes affaires doit apparaître dans le stock du
  site… les études de marché selon la langue… SEO impeccable, ça va être
  notre publicité… des photos dans l'Intra »)**. Le site lit ADA directement
  (clé anonyme, une seule porte) : fonction `site_good_deals(p_slug)`
  security definer qui ne rend que le public — véhicule, prix MC Export HT,
  mot de l'équipe, photos, et par pays du relevé : prix d'attaque, médiane,
  nombre d'annonces (jamais le prix fournisseur, les recherches, les sites,
  l'offre ni l'auteur) ; anon ne lit toujours aucune table (vérifié dans le
  SQL). Photos : colonne `intra_showcase.photos`, bucket public
  `intra-photos` (écriture MC Export + onglet Offres), envoi depuis l'onglet
  Intra (« Photos (site + Accueil) »), vignettes sur l'Accueil. Côté site
  (dépôt mc-export-auto-intl, branche claude/bonnes-affaires-ada) : page
  `/bonnes-affaires` et fiche `/bonnes-affaires/<slug>` dans les 7 langues
  (`/da/…` natif, `?lang=` ailleurs), relevé de marché du pays de la langue
  quand il est favorable (≥ 5 % sous le prix d'attaque, TVA du pays
  ajoutée à notre HT), couleurs et attributs traduits, JSON-LD Vehicle +
  Offer + ItemList + fil d'Ariane, hreflang, sitemap (fonction
  sitemap-articles étendue, à redéployer), accueil et menu branchés,
  `/vehicles` redirigé. SQL 20261013200000 à coller dans ADA.
- **ACCUEIL : « BONNES AFFAIRES » À LA PLACE DE « VITRINE » (13/10, Channing)**.
  L'en-tête du bloc de l'Accueil dit « Bonnes affaires — véhicules
  disponibles » ; l'onglet Intra des Offres parle des bonnes affaires
  (colonne, boutons, messages). Le nom technique (intra_showcase, Intra)
  ne change pas. Zéro SQL.
- **OFFRES : COULEURS TRADUITES, MODÈLES EN DOUBLE, ANNÉE SANS DATE (13/10,
  Channing : « j'ai deux fois les modèles, les années de mise en circulation
  ne sont pas reconnues », « un outil pour traduire les couleurs, peu importe
  la langue d'origine »)**. (1) Couleurs : nouveau `colorTranslate.ts` —
  couleur extérieure (premier segment avant la virgule), mot de couleur
  reconnu dans 14 langues, tel quel ou en fin de mot composé (« Scubablå »,
  « Glaciärvit », « Perlweiss », « Monosilver »), finition (métallisé, nacré,
  mat), rendu dans la langue de l'offre (« Bleu métallisé » / « Blue
  metallic ») ; « okänd / unknown / n/a » = vide ; rien de reconnu = la
  couleur d'origine telle quelle, et l'original reste au survol dans le
  tableau. Appliqué au tableau, aux exports Excel et PDF, à la vitrine Intra.
  Sur le classeur suédois : 304 couleurs sur 334 traduites, le reste étant
  des noms commerciaux (« Magnetic Tech ») ou des lignes sans extérieur.
  (2) Doublons : « Motorisation » ne recopie plus la ligne version quand le
  fournisseur n'a pas de colonne moteur (elle montre la motorisation lue,
  « 2.0 TDI », sinon rien) ; « Version » est vide quand elle ne dit que le
  modèle (« X3 ») ; « TUCSON TUCSON », « Q3 Audi Q3 » repliés à la lecture ;
  chevaux « 190HK » (suédois) lus. (3) Année : un fichier à colonne « Year »
  sans date donne l'année seule dans « 1re immatriculation » (tableau,
  Excel, PDF) ; champ « Année » dans le crayon. Zéro SQL.
- **OFFRES : LISTES EN COURONNES SUÉDOISES (13/10, Channing : « apprends les
  offres à lire ces listes, les prix sont en SEK », classeur Mixed Brands de
  335 véhicules)**. Constat : le lecteur n'avait aucune notion de devise —
  174 500 kr devenaient 174 500 € — et les « Milage » étaient des MIL
  suédois (1 mil = 10 km : 11 300 → 113 000 km), lus comme des km ; en-têtes
  « Reg.nr » pris pour une date, « Modell » et « Milage » ignorés. Désormais :
  (1) devise du fichier lue (SEK/DKK/NOK/HUF/PLN/CZK/CHF/GBP, code, « kr »,
  « Ft »…) ou déduite (en-têtes suédois/danois/norvégiens + prix médian à
  six chiffres), dite « supposée » dans ce cas ; réglage « Devise du fichier »
  dans Paramètres, taux BCE figé à l'import (« 1 € = 11,24 kr (BCE du …) »,
  bouton « taux du jour ») ; les prix du fichier restent dans leur devise,
  la conversion se fait au calcul du HT fournisseur, des dommages, de l'export
  et de la vitrine ; (2) TVA du pays de la devise (Suède 25 %…) posée comme
  fait, plus « 20 % supposé » ; (3) unité des kilométrages : « mil » lu dans
  l'en-tête, ou supposé sur un fichier scandinave aux kilométrages trop bas
  pour des km (9 sur 10 sous 20 000) — réglage km / mil dans Paramètres, le
  fichier est relu ; (4) en-têtes suédois, danois, norvégiens reconnus
  (Reg.nr = plaque, Modell, Färg, Milage, Pris, Moms, Miltal, Växellåda…),
  « VW Trp » = Volkswagen, prix à 0 = sans prix. Vérifié sur le classeur :
  334 véhicules, A4 174 500 kr TTC → 12 417 € HT, 113 000 km. Zéro SQL (les
  réglages vivent dans supplier_offers.settings).
- **CARTE : UN RELEVÉ EN ÉCHEC SE VOIT SUR LA LIGNE DU CONTACT (13/10,
  Channing : « les erreurs seront affichées sur les vitrines ? »)**. Constat
  : la liste ne lisait que les relevés réussis (status done) ; un échec
  n'apparaissait que dans la fenêtre du contact. Désormais le dernier
  relevé raté, s'il est plus récent que la dernière réussite, s'affiche en
  rouge « échec le jj/mm » sur la ligne et sur la fiche, la raison au
  survol, à côté du dernier chiffre réussi. Boîte à apprendre (déjà en
  place, worker) : vitrine non reconnue, vitrine protégée, relevé vide sur
  site reconnu ; les autres échecs (délai, réseau, worker redémarré) ne
  sont que dans network_stock_runs. Zéro SQL.
- **HISTORIQUE DES VENTES : LE MOIS EST CELUI DE L'ONGLET DU TABLEUR (13/10,
  Channing : « plein de ventes ne sont pas organisées par mois, il faut les
  réorganiser en fonction du sheet »)**. Prouvé en base : 198 ventes
  clôturées sur 250 n'ont pas de closed_at (pas de date de livraison dans
  le tableur) et tombaient dans le mois de leur IMPORT (« Octobre 2026 ·
  146 ventes »), 40 autres portaient un closed_at hors de leur onglet.
  Nouvelle règle (`lib/saleMonth.ts`) : le mois d'une vente est l'onglet du
  tableur écrit dans ses notes par la synchro (« [Tableur JUILLET 2026] »),
  sinon la clôture, sinon la transaction, sinon la création — appliquée à
  l'historique mensuel, au « CA du mois » de Ventes et à la carte « Ventes
  du mois » de l'Accueil. Simulation sur la prod : octobre passe de 184 à
  0 ventes importées, janvier→septembre retrouvent 30/49/31/30/22/23/24/16/25.
  Une seule vente sans onglet dans ses notes. Zéro SQL, rien d'écrit en base.
- **CARTE DU RÉSEAU : RELEVÉ GROUPÉ DES VITRINES (13/10, Channing : « un
  scrape groupé des vitrines qu'on sélectionnerait au sein d'un pays »)**.
  Bouton « Relevé groupé » sous les pays : la liste (filtrée par pays,
  recherche, rôle) passe en mode cases à cocher — seuls les contacts avec un
  site se cochent, « tout cocher (N) » — puis « Relever N vitrines ». Une
  file côté navigateur lance DEUX relevés à la fois (le worker lit chaque
  vitrine page par page), les autres attendent leur tour (« en attente » sur
  la ligne, bandeau avec « annuler l'attente ») ; chaque relevé est celui de
  la fiche (même job, même bilan, suivi survivant à la navigation). Zéro SQL.
- **MARKET INTELLIGENCE : ENVOYER UNE ANNONCE EN NÉGOCIATION (13/10,
  Channing : « sous le bouton Ouvrir, envoyer un véhicule dans les
  négociations, préciser un dossier ou non, une note ou non — gain de
  temps »)**. Sous chaque « Ouvrir » des annonces du MI (colonnes de
  comparaison et tableau), un bouton « ⋯ » à côté d'« Ouvrir » (inchangé)
  ouvre un menu « Envoyer en négociation… » puis une petite fenêtre :
  dossier (existant, aucun, ou nouveau), note facultative, « Envoyer en
  négociation ». La négociation est créée avec le titre et le prix déjà
  connus, rangée, la note datée posée, la lecture des photos lancée en
  arrière-plan ; l'annonce dit si elle est déjà dans tes négociations.
  Composant `SendToNegotiation`, visible avec l'onglet Négociations
  seulement. Zéro SQL.
- **INTRA : LES CRITÈRES DE L'ÉTUDE DE MARCHÉ SE RÈGLENT SUR LA LIGNE DU
  VÉHICULE (13/10, Channing : « modifier les critères des études de marché
  présents avec les véhicules »)**. Le formulaire des critères d'un lot
  (marque, modèle, années, km, énergie, boîte, finition, puissance,
  rétablir) devient une fonction partagée, servie dans l'Analyse comme
  avant et dans l'Intra : bouton « critères » dans la colonne Relevé de
  marché, ligne dépliée avec le libellé du lot, le formulaire et « Relever
  dans les N pays ». Même règle : un critère changé efface le relevé du lot
  ; un véhicule déjà publié garde l'ancien relevé jusqu'à republication
  (« à rafraîchir »). Zéro SQL.
- **INTRA : LA VITRINE DES VÉHICULES DISPONIBLES SUR L'ACCUEIL MC EXPORT
  (12/10 soir, Channing : « à côté d'Export, un onglet Intra qui reprend
  l'aperçu et nous permet, à l'équipe de gestion, de publier certaines
  offres au choix dans l'accueil des utilisateurs MC Export — une petite
  vitrine, avec l'étude de marché correspondante pour vérifier le
  marché »)**. Onglet Intra dans une offre : l'aperçu de l'export (mêmes
  colonnes) avec une case « Vitrine » par véhicule retenu, le verdict de
  marché par pays, un mot libre ; « Publier tous les retenus » / « Tout
  retirer » ; en bas, ce que l'Accueil montre aujourd'hui, toutes offres
  confondues, avec retrait. Chaque publication PHOTOGRAPHIE le véhicule, le
  prix MC Export HT et le relevé du lot (table `intra_showcase`, jamais le
  prix fournisseur) ; un prix ou un relevé changé depuis est signalé « à
  rafraîchir ». Accueil : bloc « Vitrine — véhicules disponibles » pour TOUS
  les utilisateurs d'ADA, toutes organisations (précision Channing : « ce
  n'est pas pour l'équipe MC Export, c'est pour tous les utilisateurs, géré
  par les gars de MC Export » ; nom de l'auteur gardé dans la ligne, le
  filet des verrous laisse cette table ouverte), une carte par véhicule ;
  la vitrine ne montre que le marché FRANÇAIS (verdict FR, recherches FR —
  précision Channing : « à vendre sur le marché jusqu'à contre-ordre, pas
  les liens ni l'écart des Pays-Bas »), les autres pays restent dans
  l'offre (prix HT, verdict par pays,
  mot, offre et auteur) ; un seul pays, la France (précision Channing :
  « à vendre sur le marché jusqu'à contre-ordre, pas les liens ni l'écart
  des Pays-Bas »), les autres relevés restent dans l'offre ; « Étude de
  marché » déplie sur place les recherches françaises du relevé (site,
  annonces lues, prix d'attaque), sans renvoyer vers Offres (la page Offres
  sait quand même s'ouvrir par /offres?offer=…&view=analyse). SQL
  20261012230000 (intra_vitrine) à coller.
- **APERÇU DU LIEN ADA : IMAGE ET TITRE ADA, PLUS CEUX DE BOLT (12/10 soir,
  Channing : « comment changer l'image de la photo principale quand je donne
  le lien d'ADA »)**. index.html pointait encore sur l'image Open Graph de
  Bolt (`bolt.new/static/og_default.png`) et un favicon absent (vite.svg).
  Nouvelle image `public/og.png` (1200×630, logo + ADA · MC Export · Deal
  Intelligence), balises og:title/description/url/image et Twitter, titre
  « ADA · MC Export », favicon = logo, lang fr. WhatsApp garde l'ancien
  aperçu en cache quelques jours sur un lien déjà partagé. Zéro SQL.
- **ÉQUIPE : L'ACCÈS STATISTIQUES VISIBLE PARMI LES ACCÈS (12/10 soir,
  Channing : « je voudrais voir le fait qu'ils aient accès à la page
  Statistiques — ADA doit être transparente entre ce qui est et ce qui
  n'est pas »)**. Dans la grille des accès du compte, une carte
  « Statistiques (rôle manager) », verte quand le compte l'a, barrée sinon,
  cliquable pour nommer ou retirer ; la ligne du compte ajoute « +
  Statistiques ». Zéro SQL.
- **OPEN SPACE : TOUT MEMBRE DE L'ORGANISATION PEUT RETIRER UNE ANNONCE
  (12/10 soir, Channing : « peu importe qui l'y a mise »)**. Règle de
  suppression de open_space_items : même organisation que celui qui a
  poussé, ou admin (avant : lui seul ou admin). Le bouton « Retirer » est
  visible sur chaque carte, avec le nom du propriétaire dans la
  confirmation ; l'annonce revient dans sa liste. SQL 20261012220000
  (open_space_retrait_equipe) à coller.
- **ÉQUIPE : BLOCS REPLIÉS PAR DÉFAUT (12/10 soir, Channing : « ces menus
  fermés par défaut, ils prennent de la place pour rien »)**. Organisations,
  Créer un compte, Leads du Workflow et Adresses autorisées deviennent des
  blocs repliables (en-tête cliquable avec un résumé), fermés tant qu'on ne
  les ouvre pas, choix retenu sur le navigateur. La liste des comptes reste
  ouverte. Zéro SQL.
- **« RENDEZ-VOUS PRIS ! » ET MANAGERS D'ORGANISATION AVEC ONGLET
  STATISTIQUES (12/10 soir, Channing : « dans la flèche d'après appel, la
  possibilité d'enregistrer le véhicule comme validé : Rendez-vous pris !
  afin de noter leurs réussites » ; « un compte manager pour les managers
  des organisations : un compte de prospection normal sur lequel j'ajoute
  la position de manager, qui donne accès à un onglet Statistiques —
  négociations en cours avec notes et URL, nombre d'URL lancées,
  rendez-vous pris, l'Open space, bref tout »)**. Après l'appel : quatrième
  choix vert « Rendez-vous pris ! » = archivage avec outcome 'rdv' (trace
  gardée, badge vert dans Archives, anti-collision « rendez-vous pris »,
  études : jamais re-présentée). Rôle `profiles.is_manager` posé par un
  admin dans Équipe (bouton « Nommer manager de son organisation », badge
  Manager), protégé par le trigger (qui reprend aussi `blocked`, oublié le
  12/10). Page /statistiques (bandeau « Statistiques », managers et admins ;
  admin : choix de l'organisation) : tuiles (en cours, rendez-vous pris,
  analyses lancées total/aujourd'hui/7 j, Open space), tableau par
  commercial (en cours, Open space, analyses, RDV, flux, sans rappel, plus
  dispo, supprimées, dernière activité) dépliable sur ses négociations
  (titre lié, état, numéro, photos, note datée), listes des rendez-vous pris
  et de l'Open space. Trois RPC security definer bornées à l'organisation
  côté base (`manager_scope_org` : manager = la sienne, admin = celle
  demandée, sinon rien) ; testées sur cluster miroir. SQL 20261012210000
  (manager_statistiques) à coller.
- **CHAQUE ORGANISATION NE VOIT QUE SES DONNÉES, SANS BOUTON (12/10 soir,
  Channing : « à quoi sert le bouton données MC Export ? je veux que chaque
  organisation ait ses propres données, non partagées »)**. Le droit par
  organisation (business_access, bascule dans Équipe) est retiré : règle
  unique, les données partagées (ventes, contacts, dossiers, campagnes,
  mémoire, marché, veille, retours, journaux) appartiennent à MC Export et
  ne sont lisibles que par ses comptes, dans leurs onglets ; toute autre
  organisation ne touche que ses négociations, son Open space, ses archives
  et ses rappels. SQL 20261012200000 : `ada_is_mc_export()`, chaque
  `verrou_org` reposé avec elle (même carte), fichiers hors photos réservés
  à MC Export, fonction et colonne précédentes supprimées. Front :
  `isMcExport` dans le store (organisation ou admin, sans RPC), « Ajouter
  aux ventes » masqué pour les autres organisations. Conséquence à trancher
  par Channing : Segre (Mon agence automobile) perd Market Intelligence,
  Veille et le passage en vente — le rattacher à MC Export dans Équipe s'il
  doit les garder. Le « statement timeout » vu dans Équipe est survenu
  pendant le collage du SQL précédent (verrous de table) : lecture à 0,6 s
  après coup.
- **VERROUS STRICTS PAR ORGANISATION (12/10 soir, Channing : « il faut poser
  des verrous stricts, on ne peut pas risquer une fuite de donnée »)**.
  Prouvé sur la prod avant d'écrire : la RPC anti-collision répondait à la
  clé anon SANS compte (noms, titres, numéros, notes des négociations) ; le
  verrou par onglet du 11/10 laissait transactions_admin à tout compte ayant
  Négociations (donc Weecars) ; une trentaine de tables partagées
  (campagnes, mémoire d'ingestion, marché, veille, retours, télémétrie,
  journaux…) n'avaient aucun verrou depuis le 27/09. SQL 20261012190000
  (verrous_organisation) : `organisations.business_access` (MC Export et
  Mon agence automobile oui, Weecars non — bascule dans Équipe, pastille
  « données MC Export / verrouillée ») ; `ada_org_business()` ; une règle
  RESTRICTIVE `verrou_org` par table partagée = accès métier ET onglet qui
  montre la donnée (carte table → onglets tirée des lectures réelles du
  front), lecture seule verrouillée pour retours et télémétrie, filet
  « admins seulement » sur toute table hors carte ; anon privé de toute RPC
  métier, anti-collision avec compte obligatoire, étalon réservé aux
  admins ; vues en security_invoker ; fichiers admin-documents hors photos
  de négociation réservés aux organisations à accès métier. Front :
  `businessAccess` dans le store (RPC, repli oui), « Ajouter aux ventes »
  masqué sans accès métier. Reste accepté et documenté : les photos de
  négociation (chemin daté, pas d'organisation) restent lisibles par tout
  compte connecté qui en connaît le chemin.
- **ARCHIVES DE NÉGOCIATION DANS L'ONGLET ARCHIVES, PAR ORGANISATION (12/10
  soir, Channing : « on a déjà un onglet Archives, pas besoin de l'ajouter
  en bas ; si les comptes prospection n'ont pas l'onglet Archives,
  ajoute-le ; chaque archive appartient à son organisation, aucune donnée
  ne doit se croiser d'une organisation à l'autre »)**. La section
  « Archivées » quitte le bas des Négociations (les archivées n'y servent
  plus qu'aux doublons). L'onglet Archives gagne « Négociations archivées ·
  organisation » : les miennes (réactivables) et celles des collègues de
  MON organisation (RPC anti-collision v3, déjà bornée à l'organisation),
  avec propriétaire, choix d'après appel, numéro, note datée, supprimées
  derrière une case. Les annonces traitées (hits) ne s'affichent que pour
  un compte qui a les Résultats. Prospection seule = Négociations +
  Archives (`PROSPECTING_TABS`) partout : préréglage Équipe, case à la
  création, défaut d'organisation, création admin ; premier onglet du
  Workflow = Négociations quand il n'y a pas d'études. Isolation : la
  politique de lecture de `profiles` (jusqu'ici ouverte à tout compte
  connecté) est bornée à soi, son organisation et les admins
  (`is_admin_user()` security definer). SQL 20261012180000
  (archives_prospection) à coller : Weecars et ses comptes passent à
  Négociations + Archives. Reste ouvert à tout compte connecté, au niveau
  API seulement (l'interface ne les montre pas aux comptes prospection) :
  les tables métier MC Export (ventes, trésorerie, MI, réseau, Truth) —
  verrou base par table possible sur demande.
- **« PLUS DISPONIBLE » DANS LE MENU D'UNE NÉGOCIATION (12/10 soir, Channing :
  « dans les options, ajoute une possibilité de supprimer “plus
  disponible”, comme on avait avant — uniquement pour les comptes hors
  prospection »)**. Même mécanique que l'option des Résultats (b4feb8c) :
  la négociation est archivée avec outcome 'unavailable' (sa trace reste :
  annonce, numéro, note) et l'annonce passe « plus disponible » dans les
  études — le worker la ramène dans la boîte si elle est revue. Entrée du
  menu ⋯ visible seulement pour un compte qui a Études ou Résultats (un
  compte de prospection n'a pas d'études : sans objet). Libellé « plus
  disponible » dans Archivées, l'anti-collision et Équipe. Zéro SQL
  (colonnes outcome/archived_at du 12/10).
- **LOGO SUR BLANC PUR, OPEN SPACE SANS BANDEAU (12/10 soir, Channing : « le
  fond blanc derrière le logo doit être le même blanc que celui du logo » ;
  « enlève ce texte, juste une notif avec le nombre de nouvelles annonces
  sur l'Open space qui disparaît une fois vues, on évite les messages
  superflus »)**. Le fichier logo-mark.png est blanc pur (255,255,255) ; le
  carré derrière était `bg-white/95`, teinté par le bleu du bandeau → blanc
  opaque. Le bandeau violet « N de tes annonces vivent dans l'Open space »
  est retiré ; le badge du bouton Open space (et de l'entrée Workflow) ne
  compte plus que les NOUVELLES ANNONCES poussées par les autres depuis la
  dernière visite (les notes ne comptent plus) et s'efface à l'ouverture.
  Seule trace restante : l'état vide « Aucune négociation ici — tes N
  annonces sont dans l'Open space ». Zéro SQL.
- **ÉQUIPE : ACTIVITÉ DES COMPTES DE PROSPECTION, COMPTES PAR ORGANISATION
  (12/10 soir, Channing : « pour chaque utilisateur d'un compte prospection,
  voir les négociations en cours et le nombre d'analyses lancées depuis
  l'ouverture du compte ; les comptes rangés par organisation, choisie via
  un menu déroulant »)**. Les analyses (lecture IA d'une annonce : à l'ajout
  ou relance des photos) n'étaient tracées nulle part — le worker ne
  journalise pas ces jobs et ne connaît pas l'auteur. Nouvelle table
  `negotiation_analyses` (une ligne par job réellement démarré, écrite par
  le front, fail-open) avec reprise de l'historique : une analyse sûre par
  annonce dont les photos ont été lues. RPC `admin_list_analyses` (total,
  aujourd'hui, 7 jours, dernière — agrégé en base, pas de plafond) ;
  `admin_list_negotiations` v2 (+ numéro du vendeur, suite d'appel, nombre
  de photos, « dans l'Open space »). Page Équipe : menu « Organisation »
  (toutes groupées MC Export en tête, ou une seule ; choix retenu), puce
  « N négos · M analyses » sur chaque ligne, bloc « Analyses lancées : N
  depuis l'ouverture du compte (date) · aujourd'hui · 7 jours · dernière »,
  négociations en cours = ouvertes ou poussées en vente (badge Open space,
  numéro, photos, note datée), archivées après appel comptées à part par
  choix ; Études et Leads masqués pour un compte sans ces onglets. SQL
  20261012170000 (equipe_prospection) à coller.
- **UNE ANNONCE PARTAGÉE NE VIT QUE DANS L'OPEN SPACE (12/10 soir, Channing,
  pour tout le monde : « que les annonces dans l'open space ne soient
  visibles que dans l'open space, et pas dans les listes de prospection des
  gars — juste l'open space »)**. Une négociation poussée dans l'Open space
  sort de la liste personnelle de son propriétaire (liste à plat comme
  dossiers) ; un bandeau violet dit « N de tes annonces vivent dans l'Open
  space — visibles là-bas seulement » et y mène ; liste vide = « ton annonce
  est dans l'Open space ». « Retirer de l'Open space » (sur sa carte, par le
  propriétaire ou un admin, confirmation explicite) la rend à sa liste ; le
  badge « Open space » et le « Retirer » du menu de ligne, devenus sans
  objet, sont retirés ; « Partager » prévient que l'annonce quitte la liste
  et Annuler annule vraiment. Lignes et partages se chargent ensemble (pas
  de clignotement). La carte Négociations de l'accueil compte pareil. Les
  annonces partagées restent lues par les doublons (annonce, numéro) et par
  « vendeur déjà vu ». Zéro SQL.
- **SUPPRIMER GARDE LA TRACE : NOTE, NUMÉRO ET ANNONCE (12/10 soir,
  Channing pour les comptes de prospection : « que “supprimer sans trace”
  enregistre quand même les notes avec l'annonce et avec le numéro, en
  indiquant quel véhicule c'était si l'identifiant ne correspond plus »)**.
  « Supprimer » ne détruit plus la ligne : archivage avec outcome
  'deleted' (status archived) — la négociation quitte la liste, mais
  l'annonce (clé), le numéro, le titre et la note restent lus par
  l'anti-collision et par l'index des numéros. À l'ajout d'une annonce, le
  bandeau cite désormais la NOTE de l'époque (180 caractères) pour la même
  annonce comme pour le même numéro sur un autre véhicule (« ce vendeur a
  déjà eu un autre véhicule : « titre » chez X (supprimée le JJ/MM) —
  dernière note il y a N j. Note : « … » »). Sur la ligne, « Vendeur déjà
  vu » devient une bulle : par véhicule, l'état, la date de la note et son
  texte. Les supprimées sont masquées de la section Archivées, visibles par
  une case « voir aussi les supprimées », réactivables. Zéro SQL
  (colonnes du 12/10 ; RPC v3 déjà sans filtre de choix).
- **« DATABASE ERROR SAVING NEW USER » À L'INSCRIPTION D'UN GARS DE WEECARS
  (12/10 soir)**. Cause : le verrou d'inscription (cinq adresses autorisées,
  aucune Weecars) refusait l'adresse, et Supabase masque l'exception du
  trigger derrière ce message générique que le front ne traduisait pas.
  Corrections de classe : le front dit « Adresse non autorisée à s'inscrire :
  demande à un admin de l'ajouter » ; les adresses autorisées acceptent un
  DOMAINE entier (« @weecars.fr », organisation Weecars) — fonction
  allowlist_match (adresse exacte, sinon domaine) partagée par le verrou et
  par l'organisation du profil à la naissance. Migration 20261012160000.
- **INSCRIPTION AVEC ORGANISATION, ONGLETS PAR DÉFAUT PAR ORGANISATION
  (12/10 soir, Channing : « quand on crée un compte, un menu déroulant pour
  choisir une organisation, 3 organisations dont Weecars, comme ça les gars
  peuvent créer leurs comptes — sachant que Weecars n'auront que des comptes
  prospection »)**. Page d'inscription : menu « Organisation » (RPC
  publique public_organisations, repli sur MC Export / Weecars / Mon agence
  automobile) ; le choix voyage dans les métadonnées du compte et dans le
  profil. Trigger profile_default_organisation v2 : à la naissance du
  profil, l'organisation de l'adresse autorisée prime, sinon le choix
  d'inscription s'il est dans la liste, sinon MC Export ; puis les ONGLETS
  PAR DÉFAUT de l'organisation (organisations.default_tabs : Weecars =
  ['wf:negociations']) si aucun droit n'est posé — vrai quel que soit le
  chemin (inscription, création admin, premier login après confirmation
  d'e-mail). Équipe : pastille « prospection seule / tous onglets » par
  organisation (bascule), et la case « Prospection seule » du formulaire de
  création se pré-coche selon l'organisation. Migration 20261012150000.
  Vérifié en base : tous les SQL précédents sont passés (organisations,
  notified_at, auth_allowlist.organisation, phone/outcome).
- **ORGANISATIONS ENCADRÉES : LISTE DE RÉFÉRENCE, CHOIX À LA CRÉATION DU
  COMPTE ET SUR LES ADRESSES AUTORISÉES, PROTECTION (12/10 soir, Channing :
  « je n'ai pas les organisations d'enregistrées, à la création je ne peux
  pas l'ajouter à une organisation, il faut que tout soit bien encadré »)**.
  Constat : la colonne existait (tous les profils en « MC Export ») mais
  l'organisation n'était qu'un champ libre par compte, posé APRÈS la
  création — et segre@monagenceautomobile.fr est en MC Export. Désormais :
  table organisations (liste de référence, section « Organisations » en
  haut d'Équipe : comptes par organisation, ajout, suppression si vide) ;
  à la CRÉATION d'un compte : sélecteur d'organisation + case « Prospection
  seule », posés par RPC admin (admin_set_organisation crée la ligne de
  profil si elle manque, comme admin_set_allowed_tabs) ; les adresses
  autorisées à s'inscrire portent leur organisation (auth_allowlist.
  organisation, sélecteur dans la liste) et le profil la reçoit à
  l'inscription (trigger profile_default_organisation, sinon MC Export) ;
  personne ne change sa propre organisation (protect_profile_privileges
  étendu) ; open_space_set_photos limité à l'organisation ; sélecteur par
  compte (plus de champ libre). Migration 20261012140000. Réponse à la
  question : oui, jusque-là onglets et préréglage ne se réglaient qu'après
  la création ; maintenant organisation et prospection seule se posent dès
  le formulaire, les onglets fins restent réglables après.
- **ORGANISATIONS, RAPPEL SUR LA LIGNE, NUMÉRO VALIDÉ AU-DESSUS DES NOTES,
  FLÈCHE « SUITE » (12/10 après-midi, Channing)**. (1) profiles.organisation
  (texte libre, admin, page Équipe : champ avec la liste des organisations
  existantes, RPC admin_set_organisation ; comptes existants = « MC
  Export ») ; l'Open space (annonces poussées, notes, lecture des
  négociations partagées) ne circule qu'au sein d'une organisation
  (politiques RLS sur organisation_of(pushed_by) = my_organisation()) ; son
  en-tête nomme l'organisation. Décision prise avec : l'anti-collision
  (« déjà en négo », « vendeur déjà vu ») est limitée à la même organisation
  (negotiation_conflicts v3) — deux sociétés ne voient pas qui négocie quoi
  chez l'autre ; à inverser si Channing veut le contraire. Migration
  20261012130000, collable seule. (2) Rappel posé sur une annonce → icône
  rose avec la date à côté du titre, jusqu'à l'échéance (lecture des
  tâches ouvertes, relue chaque minute et au signal REMINDERS_CHANGED).
  (3) Le numéro du vendeur se saisit AU-DESSUS des notes (et toujours dans
  le formulaire d'ajout) : champ + Valider ; icône verte « première
  apparition de ce numéro » s'il n'est connu nulle part ailleurs (mes
  lignes en cours et archivées, collègues de l'organisation), sinon
  « vendeur déjà vu : « titre » chez X (état) » ; le numéro vert se voit
  aussi sur la ligne. La fenêtre d'après appel ne demande plus le numéro,
  elle le rappelle. (4) Le bouton « Après l'appel » devient une simple
  flèche → (suite).
- **PROSPECTION : NUMÉRO DU VENDEUR COMME SECONDE CLÉ DE DOUBLON, CHOIX
  D'APRÈS APPEL, ARCHIVES DE NÉGOCIATION (12/10, Channing)**. « Si
  quelqu'un remet une annonce au bout d'un certain temps, il faut repérer
  le doublon » : l'identifiant d'annonce change, pas le numéro. Colonne
  negotiations.phone (saisie à l'ajout, sur la ligne, dans la fenêtre
  d'après appel), clé src/lib/phoneKey.ts (06…, +33, 0033, points et
  tirets se reconnaissent). À l'ajout, deux clés : même annonce → « X est
  déjà sur cette annonce (en cours / ne pas rappeler le JJ/MM / remise dans
  le flux…) — dernière note il y a N j » ; même numéro sur un AUTRE
  véhicule → « ce vendeur a déjà eu un autre véhicule : « titre » chez X »
  — on prévient, on n'empêche jamais (« Ajouter quand même »). Sur la
  ligne : badge « Déjà en négo / Déjà prospecté · X » (état et numéro dans
  la bulle), badge « Vendeur déjà vu · N autres véhicules ». Après l'appel
  (bouton sur la ligne, ou menu ⋯) : numéro du vendeur + trois choix —
  Rappel (la négociation reste, rappel dans la cloche), Remettre dans le
  flux (pour les autres), Ne pas rappeler ; les deux derniers ARCHIVENT la
  ligne (status 'archived', outcome, archived_at) au lieu de la supprimer,
  la trace sert aux doublons ; « Supprimer sans trace » reste au bas. Section
  « Archivées » repliée sous les négociations (choix, date, numéro,
  première ligne de note, Réactiver). RPC negotiation_conflicts v2 (drop +
  create : statut, numéro, choix, date d'archivage, titre — jamais les
  prix) sur les lignes en cours ET archivées ; le front lit la v1 sans
  casser (statut « en cours », pas de numéro). Migration 20261012120000.
  Sans le SQL : l'ajout crée sans numéro, « Après l'appel » répond
  « SQL à coller » sans rien supprimer.
- **RAPPELS PAR E-MAIL À L'ÉCHÉANCE (12/10, Channing : « pour le groupe MC
  Export, que les rappels envoient un mail à leur propriétaire à la date,
  avec la note — c'est possible ? »)**. Oui, sans rien de nouveau côté
  Google : worker/reminderMailer.ts relit chaque minute les rappels échus
  non notifiés et envoie, par la délégation Gmail déjà en place pour les
  e-mails de dossier (mailer.ts, `sendPlainMail`), un e-mail DE SOI À SOI :
  sujet « Rappel ADA : <titre> », corps = échéance, titre, note, lien vers
  ADA (ADA_APP_URL, défaut ada-ui-test). Réservation par mise à jour
  conditionnelle (notified_at IS NULL), jamais deux envois ; un compte hors
  domaine (Weecars) reçoit le refus de Google dans notify_error, sans
  relance, la cloche sonne pour lui quand même. Reporter un rappel remet
  notified_at à null : le mail repart à la nouvelle date. Migration
  20261012110000 (notified_at, notify_error, index partiel). Cloche :
  « mail envoyé » / « pas de mail » sur chaque rappel. Preuve de faisabilité :
  cinq e-mails de dossier envoyés le 07/10 depuis channing@ et antoine@.
- **UNE NOTE PAR ANNONCE, DATÉE À LA MODIFICATION ; UN SEUL PANNEAU OUVERT
  (12/10, Channing : « plutôt que d'empiler des notes, on modifie la note
  en cours et ça met à jour la date » ; « qu'on ne puisse en ouvrir qu'une à
  la fois, et quand on clique ailleurs ça enregistre et ferme »)**. Le
  journal empilé du matin est remplacé : la note est un seul texte, sa
  première ligne porte la date de dernière modification (readNote /
  writeNote dans src/lib/noteJournal.ts ; les anciens journaux et textes
  sans date se fondent en une note). La date ne bouge que si le texte
  change. Enregistrement tout seul : 1 s après la frappe, à la sortie du
  champ, quand le panneau se ferme, au démontage, quand l'onglet se cache.
  L'onglet Négociations tient l'identifiant du seul panneau ouvert ; ouvrir
  une autre ligne ou cliquer ailleurs (hors panneau et hors bouton Notes)
  enregistre et ferme. « Contacter le vendeur » ajoute sa ligne à la note et
  la date. Badge « Déjà en négo » et Open space montrent la note et « modifiée
  il y a N j » (relance au-delà de 21 j).
- **DOUBLONS PRÉVENUS, PAS BLOQUÉS ; NOTES DATÉES (12/10, rectification
  Channing : « pour les doublons on peut les laisser, l'idée est de les
  prévenir qu'il y a déjà quelqu'un dessus ; si le dernier contact date de
  3 semaines, ça vaut le coup de relancer — il faut noter les dates d'ajout
  de chaque note »)**. À l'ajout d'une annonce déjà suivie (par moi ou un
  collègue), bandeau jaune : qui, depuis quand, dernière note il y a N j ;
  au-delà de 21 j sans note : « une relance vaut le coup » ; boutons
  « Ajouter quand même » / « Annuler ». Les notes deviennent un JOURNAL
  DATÉ dans la même colonne negotiations.notes (src/lib/noteJournal.ts :
  chaque ajout = une ligne « JJ/MM/AAAA HH:MM — texte », les notes d'avant
  restent en bloc « ancien ») : lue telle quelle par l'anti-collision,
  l'Open space et les ventes, zéro SQL. Panneau Notes : journal + case
  « Nouvelle note » écrite à la sortie du champ, à la fermeture, au
  démontage, quand l'onglet se cache, ou sur Ajouter / Ctrl+Entrée — jamais
  de note à moitié tapée ; « Corriger le texte » rouvre le brut (enregistré
  tout seul). « Contacter le vendeur » écrit sa trace datée dans le journal.
  Le badge « Déjà en négo · X » montre la dernière note (âge, relance) et
  les six dernières entrées datées. La vieille table negotiation_notes de
  janvier (liée à study_source_listings, auteurs figés) reste inutilisée.
- **COMPTES DE PROSPECTION (WEECARS, LES PONTS-DE-CÉ) : NÉGOCIATIONS SEULES,
  LECTURE IA À CHAQUE AJOUT, DOUBLONS REFUSÉS, NOTES AUTO-ENREGISTRÉES,
  RAPPELS DANS UNE CLOCHE (12/10, demande Channing)**. (1) Droits : la page
  Équipe gagne un préréglage « Prospection seule (Négociations) » =
  allowed_tabs ['wf:negociations'] ; l'Accueil suit désormais les droits
  bloc par bloc (ventes → wf:ventes, campagne et digest → atelier, nouvelles
  annonces → études/résultats, veille, cartographie → atelier/historique)
  et ses lectures ne partent plus quand le bloc est caché ; un compte
  Négociations seules voit ses tâches/rappels et une carte « Négociations »
  (compte, lien). (2) Ajout d'une annonce : un seul bouton « Enregistrer »
  crée la négociation et lance la lecture IA en arrière-plan dès qu'il y a
  une URL (plus de bouton « Analyser » à part) ; AVANT de créer, la clé
  d'annonce (src/lib/listingKey.ts : identifiant Leboncoin, UUID AutoScout,
  id mobile.de, chemin+fragment Gaspedaal, hôte+chemin ailleurs — deux URLs
  différentes de la même annonce se reconnaissent) est comparée à mes
  négociations et à celles des collègues (RPC anti-collision) : doublon →
  refus avec qui et depuis quand. Le badge « Déjà en négo · X » rapproche
  aussi par clé. (3) Notes : enregistrées toutes seules (1 s après la frappe,
  à la sortie du champ, à la fermeture, au démontage), témoin « Enregistré ✓ »,
  toujours visibles par l'équipe (anti-collision, Open space). (4) Rappels :
  menu ⋯ d'une annonce → « Ajouter un rappel » (quoi, quand — demain 9 h par
  défaut), ou depuis la cloche ; un rappel = tâche user_tasks créée par
  soi-même avec due_at et negotiation_id (migration 20261012100000 :
  colonnes + politiques insert/delete pour soi). (5) Cloches : « Rappels »
  (icône cloche, tout le monde : échus en rouge, tâches confiées, à venir ;
  fait / reporter d'un jour / supprimer / ouvrir ; relue chaque minute et au
  signal REMINDERS_CHANGED) ; le re-scan mensuel passe en icône radar,
  admin seulement. La carte « Mes tâches et rappels » de l'Accueil montre
  l'échéance. Non fait : rien côté worker (la lecture IA d'une annonce
  Leboncoin passe par Zyte comme avant, un coût par ajout) ; les politiques
  RLS des tables internes (transactions, campagnes) ne changent pas — c'est
  l'Accueil qui ne les montre plus à ces comptes.
- **OFFRES / ANALYSE : UN MARCHÉ VIDE N'EST PLUS « PAS DE RELEVÉ », VERROU
  ANTI-DOUBLE-CLIC, AUDIT DE L'ONGLET (12/10, signalement Antoine : « j'essaie
  de faire un relevé sur le Tonale du haut mais je n'y arrive pas »)**.
  Preuve (worker_logs 08:05-08:07, market de l'offre « NL 07/10 ») : le
  relevé NL du Tonale 2022 hybride auto ≥ 160 ch ≤ 10 000 km a bien tourné
  trois fois (AutoScout NL et Marktplaats « marché vide prouvé par le
  site », Gaspedaal 0 annonce sans preuve), mais la case affichait « pas de
  relevé », identique à une case jamais lancée — Antoine relançait. En plus,
  six jobs à 08:05:26 pour trois URLs : un double clic lançait deux relevés
  identiques. Corrections de classe : verdictOf distingue « pas de relevé »
  (aucun résultat), « marché vide — 0 annonce sur N sites » (avec le nombre
  de sites qui l'ont prouvé, les échecs de site, et les critères qui ont pu
  vider le marché — km maxi, puissance, finition — avec un lien « élargir »
  vers les critères) et « relevé en échec » (tous les sites en erreur) ;
  verrou synchrone sur le lancement d'un relevé ; pastille « critères
  réglés » seulement quand un critère diffère vraiment du fichier (une
  finition vidée la laissait allumée : lot Mokka). Audit du reste de
  l'onglet (refonte 11/10) : URLs France générées pour le lot (Leboncoin,
  AutoScout FR, LaCentrale en page marque), colonnes export_columns et
  settings présentes en base, tests et gate verts. Points laissés à
  Channing : le libellé « +57 % sous le prix d'attaque » est l'écart
  rapporté à NOTRE TTC (attaque 57 % au-dessus de nous ; notre TTC est 36 %
  sous l'attaque) ; « suivi perdu (worker redémarré) » sur Fiat 600
  Leboncoin le 11/10 à 20:01 = un déploiement pendant un relevé (les jobs
  vivent en mémoire du worker) ; Gaspedaal ne sait pas prouver un marché
  vide (pas de detectEmptyState) ; la détection PDF écrit « (Allemagne) »
  dès qu'un taux est lu.
- **TRAJECTOIRE DES PRIX SUPPRIMÉE (11/10 soir, Channing : « on supprime
  cet outil, il est inexploitable, retire-le des lignes de code »)**. Le
  composant (PriceTrajectory), le service (listingFacts) et l'ancien code de
  vélocité (computeVelocity, velocityFromObservations, velocityByCountry,
  velocitySegmentListings, segmentId/segmentLabel, priceHistogram) sont
  retirés. Ce qui RESTE, parce que ce sont des données brutes : la capture
  de l'ancien prix barré déclaré par le site (`previousPrice` dans les
  lecteurs, colonne `previous_price`, migration 20261011110000, insertion
  fail-open) et `vanishedAtIndex` (preuve d'absence, désormais seule base
  de la purge de l'état actuel). Constat qui a tué l'outil : sur une étude
  Yaris Cross GR Sport FR→NL, aucune annonce côté achat et 9 absentes côté
  vente sur 3 relevés du même jour — les critères de l'étude (finition)
  vident la lecture et les relevés d'un même jour ne font pas d'historique.
- **(archivé) TRAJECTOIRE DES PRIX (bêta) DANS L'ACCUEIL, VÉLOCITÉ RETIRÉE DU MI,
  ANCIEN PRIX DÉCLARÉ (11/10, Channing : « en bêta test ok, on remplace
  l'outil de vélocité qui n'est pas encore fiable, et en vélocité ce qu'on
  est sûr uniquement, pas de supposition » puis « pas dans le MI mais dans
  l'accueil de chacun, seulement les véhicules en études quotidiennes, un
  instrument de précision »)**. La carte « Vélocité — âge du stock et
  vitesse de vente » (proxy par disparition, « vendu en N j ») sort du MI,
  qui ne garde que profondeur et prix. L'instrument vit dans l'Accueil
  (src/components/PriceTrajectory.tsx, service src/services/listingFacts.ts,
  `loadStudyTrajectory`) : un sélecteur des études quotidiennes de
  l'utilisateur (actives d'abord, les études en pause restent consultables,
  choix mémorisé), puis pays d'ACHAT et pays de VENTE côte à côte, chacun
  avec ses relevés (nombre, première et dernière date), quatre tuiles (en
  ligne / absentes, baisses observées + médiane, prix barrés + médiane, âge
  médian du stock daté) et quatre listes (prix bougés / prix barrés /
  absentes / toutes). Chaque annonce montre son TRAJET DE PRIX daté relevé
  par relevé (« 46 230 € (15/09) → 39 990 € (04/10) »), l'écart cumulé, le
  prix barré du site, « vue N fois du JJ/MM au JJ/MM », la mise en ligne
  déclarée et son statut. Les observations sont lues par pays via
  mi_obs_for_segment (chaud + archive), filtrées aux critères de l'étude
  (années, carburant, finition / finition cible, boîte, puissance, km,
  carrosserie), les snapshots par id des relevés. Preuve FR→NL Elroq 2025
  11/10 : 5,2 s, FR 304 annonces sur 206 relevés (LaCentrale 46 230 € le
  15/09 → 39 990 € le 04/10, absente depuis le 07/10 ; Leboncoin 36 980 →
  33 980 € en cinq paliers), NL 649 annonces sur 16 relevés (Business
  Edition 46 840 → 42 840 € en trois paliers). N'affiche que des FAITS, par
  annonce : première / dernière vue par ADA, nombre de relevés, prix au
  premier relevé → prix courant, baisses et hausses OBSERVÉES entre deux
  relevés successifs (écart cumulé en %), ancien prix BARRÉ affiché par le
  site, mise en ligne DÉCLARÉE par le site (âge exact au dernier relevé),
  statut « en ligne » ou « absente depuis le JJ/MM » = premier scan
  postérieur qui la couvrait sans la revoir (même preuve que la purge de
  l'état actuel, refactorisée en `vanishedAtIndex`). Jamais « vendue »,
  jamais de durée estimée : sans date du site, une présence est une borne
  basse (« vue pendant ≥ N j »). Résumé par pays (en ligne / absentes,
  suivies à ≥ 2 relevés, baisses observées + médiane, prix barrés +
  médiane, âge médian du stock daté, absentes), trois listes (prix bougés
  ou barrés / absentes / toutes). Une voiture = une annonce (miroirs
  effacés comme pour l'état actuel). Preuve Elroq 11/10 (6 000 obs, 134
  relevés) : 1 171 annonces, FR 24 baisses observées (LaCentrale 46 230 →
  39 990 €, AutoScout FR RS 56 450 → 48 450 €), DK 19 baisses Bilbasen,
  NL 86 annonces datées âge médian 18 j, FR 69 absentes datées âge médian
  14 j à la dernière vue. Capture du prix barré : `ScrapedListing.previousPrice`
  (Leboncoin `old_price`, AutoScout `superDeal.oldSuperDealPrice`
  « € 17 990,- », lecteur nextdata tolérant `previousPriceOf`), colonne
  `previous_price` (migration 20261011110000, chaud + archive + vue
  recréée) ; insertion fail-open tant que la migration n'est pas jouée
  (colonne retirée et ré-insertion). Le proxy par disparition
  (`velocityFromObservations`, `velocityByCountry`…) reste dans
  marketData.ts, sans usage dans l'interface — à supprimer quand la bêta est
  validée. Non couvert : sites sans prix barré ni date (mobile.de, Blocket)
  n'ont que les mouvements observés par ADA ; la fréquence des relevés
  (quotidienne pour les études, ponctuelle pour les mises à jour MI) borne
  la finesse des dates.
- **RADAR ASSAINI, VITRINE BIERSCHNEIDER, RELEVÉS HEBDO, BOÎTE NOIRE PURGÉE
  (11/10, Channing : « on tourne au ralenti, il nous faut trouver des
  opportunités » → analyse complète, cinq points validés)**.
  (1) Radar MI : il affichait « RAV4 PHEV 2022 NL : 14 845 € » (Mégane,
  Captur, Eclipse Cross… écrites sous l'étiquette RAV4 par Marktplaats les
  12-14/09 — le hash d'URL n'atteint pas le serveur, chantier 0bis) et
  « Model Y 2023 IT : 5 000 € » (« subentro leasing » Subito à 790-7 900 €).
  Règles : mots « subentro / cessione leasing / noleggio / reprise de
  contrat / lease overname » dans le vocabulaire mensualité ;
  mi_refresh_dashboards v3 (migration 20261011100000) = une observation par
  annonce, plancher 2 000 €, titre cohérent avec la marque (un titre qui
  commence par une autre marque connue est écarté), « median » = prix
  d'attaque (médiane des 3/5/8 moins chères), cnt = annonces distinctes ;
  nettoyage des lignes Marktplaats polluées par SQL après comptage.
  (3) Relevés de stock hebdomadaires (worker/dealerStockScheduler.ts) :
  chaque nuit 3 h Paris, concessions avec vitrine ET un relevé réussi, non
  relevées depuis 6 jours, lecture directe seulement (un dernier relevé
  passé par Zyte reste manuel : payant) ; bilan dans worker_logs.
  (4) Boîte noire : 12 836 dossiers d'avant le 28/09 marqués revus (incident
  « technical » clos le 27/09 ; taxonomy_gap / insufficient = modèles rares),
  162 restent. Vitrine www.bierschneider.de (plateforme carzilla : cartes
  cc-vehicle, pages « ?cp=N », 20 par page, « von 5973 Treffern », prix
  « 10.140,‑ € » dans cc-vehicle__price--current, MwSt. ausweisbar) :
  lecteur `carzilla`, vérifié sur la page réelle (20/20 avec prix, km, EZ).
  (2) Sept études proposées (SQL donné à Channing, RLS « own » : ses
  lignes) : DE→FR Q6 e-tron 2025, DE→NL Enyaq 2025 / ID.5 2023 / i5 2025,
  IT→NL Sportage hybride 2026, ES→BE Kuga PHEV 2023, ES→FR Ioniq 5 2025.
- **MI : RECHERCHES SAUVEGARDÉES, FAVORIS, SUPPRESSION (08/10, Channing :
  « enregistrer des études pour les retrouver avec les pays et tous les
  filtres, un onglet Recherches sauvegardées, un cœur en favori, pouvoir
  supprimer »)**. Table `mi_saved_searches` (migration 20261008110000) :
  nom + jeu complet d'études (jusqu'à 3 onglets, pays et tous les filtres),
  partagée par l'équipe, auteur, favori. Bouton « Recherches sauvegardées »
  à côté de « Ajouter une étude » : liste (favoris en tête), ouvrir = les
  études remplacent les onglets, cœur, corbeille, « Enregistrer la recherche
  actuelle ». Sous les filtres, un cœur : enregistre la recherche courante en
  favori, ou bascule le favori si elle est déjà enregistrée (reconnue par ses
  filtres, à l'identique). Sans le SQL, la liste dit « SQL du 08/10 à coller ».
- **VITRINE AUTEXX (autrado) + CLÉ « · » DU DIGEST (08/10, boîte à apprendre :
  « Vitrine non reconnue : www.autexx.de » / signalement Achille « Ada ne
  sait pas lire la vitrine de stock » ; « · en échec sur 3 études »)**.
  Autexx = plateforme autrado : cartes `<article class="c-vehicle" data-id>`,
  marque + modèle, version, Getriebe / Kraftstoff / Leistung / Kilometerstand,
  catégorie (Neuwagen, Lagerfahrzeug, Tageszulassung), lien relatif. PRIX
  RÉSERVÉ AUX COMPTES CONNECTÉS (« Nach Login ») : stock relevé sans prix,
  statut « sur demande », jamais 0 — dit dans le bilan. Pagination prouvée :
  `itemsperpage=100` + `npage=N` (« page » seul est ignoré) ; les <style> des
  icônes SVG sont retirés avant lecture (le km était illisible). Vérifié :
  525 / 525 voitures en 6 pages, 12 s. Digest du matin : le séparateur « · »
  de « · ✗ 1 site(s) en échec » était pris pour un site — clé de site =
  identifiant en majuscules, cas fantôme fermé.
- **CARTE : PLUSIEURS INTERLOCUTEURS PAR CONCESSION (08/10, signalement
  Achille du 07/10 : « pour une même concession pouvoir ajouter plusieurs
  contacts, là on est limité à un seul »)**. Le contact principal (nom,
  téléphone, email) reste tel quel ; une liste « Autres interlocuteurs »
  (nom, fonction, téléphone, email, autant de lignes que voulu) s'ajoute
  dans la fiche — colonne `network_contacts.people` (migration
  20261008100000). Tant que le SQL n'est pas collé, la fiche s'enregistre
  sans eux et le dit. Lignes vides retirées à l'enregistrement.
- **VERDICT DES LOTS SUR LE PRIX D'ATTAQUE (07/10, Channing : « on fait pour
  les relevés de lot, go »)**. Le verdict d'un pays compare notre HT moyen du
  lot au prix d'attaque du pays (médiane des prix d'attaque des sites),
  seuils inchangés (bon ≥ 15 %, juste 5-15 %, trop cher en dessous) ; la
  médiane reste affichée ; un relevé antérieur (sans attaque) garde la
  médiane jusqu'à sa relance. Rappel vérifié : les études quotidiennes du
  workflow n'ont jamais utilisé la médiane du marché entier — leur médiane
  cible est celle des 5 annonces les moins chères du segment sur 45 jours
  (mi_segment_cheapest) ; le MI affiche les deux.
- **MÉDIANES « OÙ VENDRE » VÉRIFIÉES, PRIX D'ATTAQUE AJOUTÉ (07/10, Channing :
  « les médianes ne sont pas bonnes du tout… Gaspedaal 24 400 € alors que les
  6 premières sont sous 23 000 € »)**. Relu en base (snapshot Gaspedaal
  Arkana NL hybride 2024, 34 annonces, toutes 2024, 140-163 ch, ≤ 91 563 km,
  34 signatures distinctes) : 9 annonces sous 23 000 €, 17e/18e = 24 400 /
  24 700 — la médiane EST juste, le scraping aussi (AutoScout NL 30 et
  Marktplaats 26 donnent les mêmes prix). Ce que Channing regarde, c'est le
  BAS du marché (la page du site est triée prix croissant). Règle : le relevé
  d'une offre calcule aussi le PRIX D'ATTAQUE (médiane des 3 / 5 / 8 moins
  chères, règle du MI) par site et par pays, affiché à côté de la médiane ;
  le verdict reste sur la médiane. Les moteurs (MI, études) ne sont pas
  touchés : ils avaient déjà les deux.
- **« OÙ VENDRE » SUIT LA SÉLECTION (07/10, Channing : « adapter les voitures
  sélectionnées dans l'onglet Où vendre, que les véhicules qu'on sélectionne
  puissent être relevés facilement »)**. Les lots ne comptaient déjà que les
  véhicules retenus, mais un import PDF retenait TOUT par défaut : 310
  voitures → 97 lots. Règle : un import PDF ne retient rien au départ, les
  pastilles par modèle retiennent d'un clic, l'en-tête dit « N lots · M
  véhicules retenus », et quand un modèle est affiché en haut, « Où vendre »
  ne montre que ses lots (le relevé de tous les lots ne part que sur eux).
- **PDF GARDÉS ET CLIQUABLES, TITRES SUR DEUX LIGNES, CHOIX PAR MODÈLE (07/10,
  Channing, 3 PDF déposés : « prix non lu » sur Electro, « pouvoir afficher
  le PDF », « proposer tel ou tel modèle plutôt qu'une liste interminable »)**.
  (1) Les titres longs du 3e PDF débordent sur deux lignes et le prix restait
  sur la première : les lignes de titre sont celles qui commencent plus à
  gauche que la ligne « Nr. » (x 23 contre 30, prouvé VW/Audi), on les
  remonte et on lit prix / TVA / titre PAR FRAGMENT (le fragment « … € », le
  fragment TVA, le reste) — plus de position fixe ; à vérifier sur Electro
  (PDF non reçu). (2) Chaque PDF déposé est copié dans admin-documents
  (offres/…), listé dans l'offre (`source_files`, migration 20261007100000)
  et rouvert par URL signée en cliquant son nom. (3) Pastilles par marque ×
  modèle avec compte : cocher = retenir tous ses véhicules, décocher =
  aucun, cliquer le nom = n'afficher que lui ; « Tout retenir » / « Aucun ».
- **OFFRES DEPUIS DES PDF, PLUSIEURS À LA FOIS (07/10, Channing : listes
  allemandes reçues par Achille — « créer dans Offres un nouveau moyen de
  créer des listes à partir de PDF, avec la possibilité d'en choisir
  plusieurs ; les prix sont-ils HT ou TTC ? »)**. Gabarit « Auszug aus
  unserem aktuellen Gebrauchtwagenangebot » (VW_Hybrid_1.pdf : 39 voitures
  sur 29 pages ; Audi_MUE_07.10.pdf : 73 sur 42). Lu par pdf.js (lignes
  regroupées par hauteur, comme les relevés) : la ligne de titre porte
  modèle + version, « MwSt.-Ausweis möglich! » et le prix ; la ligne « Nr. »
  l'identifiant filiale/numéro, EZ, km, kW(PS), ccm, couleur, portes, puis
  énergie / boîte / transmission ; « GETRIEBE » en secours ; « ehemaliger
  Neupreis » en extra. Prix TTC, TVA allemande 19 % : `vat_rate` par
  véhicule, `supplierHt` divise par 1,19 (plus 1,20) quand « MwSt.-Ausweis
  möglich » (TVA récupérable) ; « Differenzbesteuert / § 25a » = marge, pas
  de HT. Marque absente du PDF : modèles connus, sinon nom du fichier (VW →
  VOLKSWAGEN). Un prix écrit « null » = sans prix, jamais 0. Dépôt multiple
  (.pdf) : tous les véhicules dans UNE offre, nom des fichiers gardé,
  layout « pdf » (pas de correspondance de colonnes). Vérifié : 39/39 et
  73/73 véhicules, tous avec date, km, puissance, énergie ; 1 sans prix
  (le PDF dit « null »), 12 Audi sans boîte lisible (ni titre ni GETRIEBE).
- **OFFRES : CATALOGUE À UNITÉS PAR MODÈLE (07/10, Channing : « apprends à
  lire cette liste, plusieurs unités par modèle, on ne veut pas 18 pages,
  juste la même liste avec nos prix et notre DA »)**. Catalogue Record Rent a
  Car (24 modèles, 342 voitures) : colonne « UNITS » = exemplaires, en-têtes
  YEAR/MAKE INVERSÉS (la colonne « YEAR » porte la marque), « COMMERCIAL
  NAME » = ligne libre, km et prix = moyennes à décimales, « AUT », « HEV »,
  « 300PHEV » collé, « GLP » / « ECO-G ». Règles : une ligne par modèle avec
  `quantity` (plus de duplication N fois — c'était les 18 pages) ; colonne
  « Unités » dans le PDF et le tableur, comptes et total HT en véhicules
  (« 342 véhicules (24 modèles) ») ; champ `year` (millésime ≠ date) ; marque
  et année remises en place quand la « marque » est un millésime et
  l'« année » du texte ; toNumber rend null sans chiffre (« AUDI » valait 0 —
  tout texte dans une colonne nombre valait 0) ; AUT / E-CVT = automatique,
  HEV = hybride, PHEV collé = rechargeable, GLP / ECO-G = GPL ; km et prix
  arrondis. Vérifié : 24 lignes, 342 unités, toutes avec marque, année, km,
  prix. « PRICE » est lu en TTC faute d'indication : à basculer en HT dans la
  correspondance si le catalogue est hors taxes.
- **RECHERCHE D'UN DOSSIER DANS LES VENTES (07/10, Channing : « ajoute la
  possibilité sous les chiffres de ventes de rechercher un dossier, par
  référence, par nom, etc. »)**. Champ sous les quatre indicateurs : chaque
  mot tapé doit se retrouver dans le dossier (référence, client acheteur ou
  vendeur, véhicule — fiche ou ligne du tableur —, plaque, commercial, notes
  du tableur dont facture et fin de VIN, prix, date), accents et casse
  ignorés. Filtre les ventes en cours ET l'historique, compte les résultats ;
  les indicateurs restent ceux de la vue commerciale choisie.
- **PLAFOND « finitions.observations » RALLUMÉ UNE 3ᵉ FOIS (06/10 22:36,
  Channing : « ce plafond s'allume encore »)**. La fonction mi_segment_trims
  est bien en base, mais TOYOTA RAV4 met 13 à 19 s (mesuré) pour un délai
  de 20 s : au dépassement, le front retombe sur l'ancienne lecture et son
  plafond. Cause : l'archive des observations (265 000 lignes) n'a aucun
  index sur brand_key / model_key — toute lecture de la vue chaud + archive
  la parcourt entière. Règle : même index que le chaud sur l'archive
  (migration 20261006150000, idx_mloa_keys_scraped). Au passage, le bilan
  d'un relevé en devise disait « 1 € = 7 kr » (arrondi) : taux à 4 décimales.
  Index collé : toujours 15 à 21 s alors que les lignes filtrées se comptent
  en 1 s (35 030 chaud + 8 039 archive). Vraie cause : « (p_model_key is
  null or model_key = p_model_key) » — avec un paramètre, le planificateur
  ne s'engage pas sur l'index (brand_key, model_key) et lit toute la marque
  TOYOTA. v2 (migration 20261006160000) : une requête par cas, égalités
  simples, comme mi_obs_for_segment.
- **VITRINE RÆVHEDE AUTO (DK) + TAUX DE CHANGE BCE (06/10, Channing : « adapte
  cette vitrine ainsi que le taux de change »)**. raevhede.dk = WordPress +
  bilinfo, tout le stock sur une page (« Viser 102 biler »), une carte
  `<a class="car-card" data-make data-model data-year data-price data-km …>`
  par voiture, prix en couronnes danoises. Lecteur `carcards` (102/102 en
  local, tous avec prix, km, année, marque). Devise : colonne
  `network_stock_vehicles.currency` (migration 20261006140000) — les prix
  restent DANS LA DEVISE DU SITE (price, price_prev, price_first, history) :
  un taux qui bouge n'est pas un prix qui bouge ; l'écran affiche l'€
  converti et le montant en kr dessous, les mouvements en kr. Taux : une
  seule source (`business-logic` FX_RATES, forme BCE « 1 € = x »), les
  constantes 0,134 / 0,089 / 0,0025 de marketData, scraper et business-logic
  sont remplacées par la BCE du jour — le worker lit eurofxref-daily.xml au
  boot puis toutes les 6 h et le garde dans app_config « fx_rates », le front
  le charge au démarrage ; sans réseau, repli sur la BCE du 06/10 (DKK
  7,4747, SEK 11,2425, HUF 364,95) et le bilan du relevé le dit.
- **STOCK VITRINE « NOUVEAUX · 0 » À TORT (06/10, Channing : « étonnant que
  Louwman n'ait entré aucun nouveau véhicule depuis le premier relevé »)**.
  En base le relevé du 06/10 compte 230 nouveaux (first_seen 06/10 20:00:50),
  l'écran disait 0 : le worker posait first_seen_at = son instant de départ
  et laissait la base poser started_at du relevé 80 ms PLUS TARD ; l'écran
  compare « première vue ≥ début du relevé ». Règle : le relevé est inséré
  avec le même started_at que les véhicules, et l'écran tolère une minute
  pour les relevés déjà enregistrés. Les autres compteurs (3 962 en stock,
  235 disparus, 297 prix bougés) correspondent à la base.
- **PLAFOND « finitions.observations » 2× (06/10, Channing : « nouvelle limite
  atteinte ») : LA BASE COMPTE LES FINITIONS**. TOYOTA RAV4 dépasse 10 000
  observations : lire les lignes pour en extraire les finitions distinctes
  ne tient pas. Règle : fonction SQL `mi_segment_trims` (migration
  20261006130000) — une ligne par graphie de finition avec son nombre
  d'observations, chaud + archive, filtres marque × modèle × pays (clés ADA),
  500 graphies au plus, le front en garde 60 après canonisation. Repli sur
  l'ancienne lecture (et son alerte) tant que la migration n'est pas collée.
- **VITRINE WASSINK AUTOGROEP : LECTEUR « dtcvm » (06/10, Channing : « corrige
  cette vitrine », cas « Relevé vide sur un site reconnu : datamotive »)**.
  Trois constats sur la page : (1) le bloc JSON-LD porte `id="vm-overview-
  itemlist-schema"` et le lecteur générique n'acceptait que la balise nue →
  « JSON-LD absent » sur une page qui en avait un — règle : balise tolérante
  aux attributs ; (2) la pagination est `from=0&size=12`, `page=2` y est
  ignoré → `withPage` pagine par décalage quand `from`/`size` sont là ;
  (3) les prix JSON-LD sont des MENSUALITÉS de private lease (554 € pour une
  308 à 17 740 €) : des données fausses valent moins que zéro donnée, donc
  lecteur dédié sur `window.dtcVm.initialHits` (prix particulier/action, km,
  année, plaque, VIN, carburant, boîte, vendu/attendu, deeplink, photo, date
  d'entrée), détecté AVANT datamotive. Vérifié en local : 1 110 / 1 110
  véhicules, 93 pages, 107 s, aucun sans prix, km ni année.
- **MOBILE.DE SANS VERSION NI PAGE 2, MIROIRS COMPTÉS DEUX FOIS (06/10,
  Channing : « en Allemagne il y en a qu'il ne trouve pas… celui du
  particulier n'apparaît pas », « les calculs des prix médians sont-ils
  bons ? »)**. L'Elroq du particulier (43 200 €, 29 000 km, mobile.de)
  ÉTAIT en base, mais titre « Skoda Elroq » et finition vide : le flight
  mobile.de ne porte que marque/modèle, et l'étude « Finition contient
  Sportline » perdait donc 100 % de mobile.de (DE = 30 annonces, toutes
  AutoScout). Règle : la version (« 85 Sportline Sportline ») est lue sur
  la carte DOM — même clé de jonction que les badges (date|km|kW), le run de
  texte qui SUIT « Marque Modèle » — recollée au titre et posée en
  finition ; sonde `[MOBILEDE_OBS] version carte` au prochain scan pour
  prouver l'ancrage. Deuxième constat : échantillons mobile.de de 35-39
  annonces pour 141, 237 ou 329 annoncées — `?page=N` est ignoré par le
  site, la page 2 resservait la page 1 et arrêtait la lecture ; pagination
  `pageNumber=N` + sonde `[MOBILEDE_OBS] page N`. Troisième constat :
  médianes ARITHMÉTIQUEMENT justes (rejeu : identiques), mais NL Sportline
  comptait 82 annonces pour ~52 voitures — Gaspedaal republie AutoScout NL
  et Marktplaats (45 900 € / 550 km trois fois ; prix d'attaque sur 2
  voitures réelles). Règle `collapseMirroredListings` : même année + km +
  prix + puissance sur des sites DIFFÉRENTS = miroirs, on garde le site
  première source le plus fourni (agrégateur seulement s'il est seul) ;
  sur un même site première source les identiques restent (stock
  concessionnaire). NL : 82 → 52, médiane 48 390 → 48 695.
- **ANNONCES DISPARUES QUI SURVIVAIENT DANS LE MI (06/10, Channing : « quand
  je clique sur le premier lien français il me dit qu'elle n'est plus
  disponible alors que je viens de mettre à jour »)**. Elroq FR : l'annonce
  à 33 490 € (leboncoin 3242674399) vue pour la DERNIÈRE fois le 05/08
  restait affichée après 90 scans postérieurs du même segment — rejeu avec
  les vraies fonctions : 157 annonces → 37 après purge quand tous les scans
  sont chargés, mais la page charge les 26 796 snapshots en 27 pages, et
  une page en échec arrêtait la lecture en silence : le scan d'origine
  (05/08) manquait, et « snapshot inconnu = conservé » gardait tout
  l'ancien (149 annonces affichées, prix d'attaque calculé sur des
  fantômes). Règle : la purge lit site/pays/marque/modèle et date sur
  l'ANNONCE elle-même quand son scan d'origine n'est pas chargé — seuls les
  scans postérieurs (les plus récents, chargés en premier) servent de
  preuve ; vérifié : 37 annonces avec 300 scans chargés comme avec
  26 796. `fetchAllPages` réessaie 2 fois une page en échec et dit combien
  de lignes manquent. Limite connue : ~350 à 850 snapshots par jour,
  plafond de lecture 50 000 atteint vers décembre — à scoper par étude.
- **DROITS FERMÉS TANT QUE LE PROFIL N'EST PAS LU, BLOCAGE D'UN COMPTE
  (06/10, Channing : « ils ont quand même accès en mettant à jour la
  page… Achille a accès à l'onglet ventes », « me donner les droits de
  bloquer les accès à quelqu'un, et que ça le bloque vraiment »)**. En base
  Achille n'a pas `wf:ventes` : la fuite venait du code, qui traitait
  « droits pas encore lus » (null) comme « tout permis » — au rechargement
  de la page l'app s'ouvrait avant la lecture du profil, et toute erreur
  de lecture (réseau, RLS) ouvrait tout. Règle : rien n'est permis tant
  que les droits ne sont pas lus (undefined ≠ null), le profil est lu
  AVANT d'ouvrir l'app, et une lecture en échec ferme tout et réessaie
  5 s plus tard. Blocage : colonne `profiles.blocked` (migration
  20261006120000, protégée par le trigger comme is_admin/allowed_tabs),
  RPC `admin_set_blocked` réservée aux admins (pas d'auto-blocage) ;
  boutons « Bloquer l'accès / Rétablir l'accès » dans Équipe ; un compte
  bloqué est déconnecté à la lecture du profil (y compris pendant une
  session ouverte, relecture toutes les 60 s) et voit l'écran « Accès
  suspendu ».
- **OFFRES SANS PRIX (06/10, Channing : « on me demande d'enlever les prix
  pour avoir une offre »)**. Règle de prix « Sans prix — le client
  propose » : MC Export HT vidé sur toutes les lignes ; PDF et tableur
  sans aucune colonne de prix (le prix fournisseur n'y était déjà
  jamais) ; sous-titre « sans prix, offre à nous proposer » ; le total HT
  laisse place à un rappel ambre. Repasser sur « Prix fournisseur HT +
  marge » et « Appliquer à tous » remet les prix.
- **PLAFOND « etudes.mediane_observations » 8× (06/10, Channing : « nouvelle
  limite ») : LA BASE CALCULE LES MOINS CHÈRES**. Yaris Cross NL = 42 876
  observations sur 45 jours (9 442 sur 14, 5 536 sur 7) : lire 10 000 des
  plus récentes tronquait vraiment la fenêtre, et la pagination profonde
  part en timeout (57014). Règle : fonction SQL `mi_segment_cheapest`
  (migration 20261006100000) — une annonce = sa dernière observation
  (listing_url), filtres marque × modèle × pays × fenêtre × carburant ×
  finition × années en SQL, tri prix croissant, 60 lignes ; le worker la
  prend d'abord (médiane des 5 moins chères), repli sur la lecture par
  segment (plafonnée, dite) tant que le SQL n'est pas collé. SQL donné à
  Channing.
- **SÉRIE 1 : « PLUS RIEN NE FONCTIONNE » — TROIS LECTURES CASSÉES PAR LA
  MÊME CLASSE (05/10, Channing : « j'ai mis à jour plusieurs fois la Série 1
  sur mobile mais ça ne se met pas à jour, la France dit pas de résultat au
  dernier relevé, analyse tous les logs, parseurs et moteurs »)**. Logs
  worker 18:37 → 19:22, mise à jour MI de l'étude BMW 1-SERIES Sport Diesel :
  (a) AUTOSCOUT_DE « 88 annonce(s) écartée(s) — identité structurée
  contraire au segment BMW 1-SERIES », AUTOSCOUT_FR 100/100 : le site
  nomme ses annonces par le modèle (118d, 120i, M135i), l'étude par la
  série ; la garde d'identité comparait des clés de modèle (118 ≠ 1) et
  jetait tout ; (b) LEBONCOIN u_car_model=BMW_1-SERIES → total=0 « marché
  vide prouvé par le site » → « 0 annonce au dernier relevé » : l'enum
  « BMW_Série 1 → Série 1 » ÉTAIT dans le dictionnaire (moisson), mais
  indexé « SERIE1 » et cherché « 1SERIES » ; (c) LACENTRALE
  makesModelsCommercialNames=BMW (sans modèle) : libellé « SERIE 1 »
  appris (lc:model:bmw), même clé manquée. Mobile.de, lui, marchait
  (ms=3500;;20, 25 annonces). Règle de classe : `seriesFamilyKey(marque,
  modèle)` dans business-logic — BMW « 118d », « M135i », « 1er »,
  « Série 1 », « 1-SERIES » → « 1 » (X1, iX3, M3 → null) ; Mercedes
  « A 180 », « CLASSE A », « A-Class » → « A », « GLC 220 d » → « GLC » —
  utilisée par la garde d'identité à l'écriture (une 118d entre dans le
  segment Série 1), par l'index des enums Leboncoin (SK|BMW|1 →
  BMW_Série 1) et par les libellés La Centrale (BMW::SERIE 1). Vérifié
  hors ligne : URL LBC « u_car_model=BMW_Série 1 », URL LC
  « BMW::SERIE 1 », 12 graphies de clé. À relancer : « Mettre à jour
  l'étude » FR et DE après déploiement.
- **MÉMOIRE DE MAPPING : LE MODÈLE SE COMPARE PAR SA CLÉ ; MOBILE.DE APPREND
  LES GROUPES DE MODÈLES (05/10, Channing : « ce qui est appris dans
  l'Atelier reste appris dans le moteur ? », « pour mobile je viens
  d'apprendre Série 1 mais c'est appris en texte, il n'a pas appris le
  critère »)**. Constat : l'Atelier a mémorisé BMW « SÉRIE 1 » tel que tapé
  (validated_url mobile.de ms=3500;;20, human_verified) ; le MI et les
  études demandent « 1-SERIES » ; le générateur cherchait la mémoire par
  graphie exacte du modèle → mémoire ignorée, « indisponible » malgré
  l'URL humaine en base. Règle : les lignes de mémoire d'une marque sont
  lues puis filtrées par refModelKey (« SÉRIE 1 » ≡ « 1-SERIES » ≡
  « 1er » ≡ « 1 »), l'URL validée est réutilisée avec les variables
  réécrites. Mobile.de : l'URL humaine portait ms=marque;;groupe (Série 1
  = groupe 20, pas un modèle) ; le préremplissage, les segments candidats
  et le dictionnaire ne lisaient que ms=marque;modèle → « modèle : texte,
  critère non appris ». Désormais le groupe est appris (id « ;20 »),
  reconstruit tel quel (ms=3500;;20), la finition n'y est pas posée (dit).
  Réponse à la question : oui, tout ce que l'Atelier valide vit en base
  (mémoire de mapping avec l'URL humaine, dictionnaire d'enums) et sert au
  MI comme aux études ; seul le dictionnaire chargé en session se
  rafraîchit toutes les 10 minutes.
- **MOBILE.DE SANS IDENTIFIANT DE MODÈLE : URL DE DÉPART AU LIEU D'« INDISPONIBLE » ;
  LEBONCOIN SÉRIE 1 : LA FORME DU SITE GAGNE SUR LA CLÉ ADA (05/10, Channing :
  « je veux qu'ADA propose quand même une URL en indiquant la nomenclature
  qui manque », « j'ai ajouté Série 1 dans l'Atelier mais leboncoin ne
  sait toujours pas donner Série 1 »)**. (1) mobile.de identifie les
  modèles par des numéros (ms=marque;modèle) appris d'URLs humaines ; BMW
  Série 1 n'en a pas → « indisponible ». Désormais l'adaptateur rend une
  URL de DÉPART (draftUrl : marque seule + tous les critères, jamais
  scrapée, url reste vide pour les études) et le menu URLs du MI affiche
  « Ouvrir · modèle à compléter » en ambre : choisir le modèle sur le site,
  coller l'URL dans Atelier › Ingestion, l'identifiant est appris.
  (2) Leboncoin : l'Atelier avait appris u_car_model = « BMW_1-SERIES,
  BMW_Série 1 » (Channing avait collé l'URL générée par ADA, pas une URL
  humaine) ; la règle « une seule valeur » départageait à égalité et
  prenait la première, la clé ADA, que leboncoin ne connaît pas (0
  annonce). Une clé ADA déguisée (tout en capitales avec tiret, SERIES,
  CLASS) perd 2 points face à la forme du site : « BMW_Série 1 » gagne.
  Rappel pour l'Atelier : coller l'URL du site telle que le site la
  fabrique, pas celle d'ADA.
- **OFFRES : LISTE VW ID.7 TOURER (05/10, Channing : « adapte les offres
  d'ADA à cette liste »)**. Fichier « Inventory » (Make, Model, Variant,
  EQ, Colour, VIN, Mileage, 1ST Reg., Price net, VAT Deductible, Report
  Link, Location, Availability, Damages, Quantity) : déjà lu (3 véhicules,
  prix HT, date 01-09-26, couleur, TVA oui, électrique). Corrigé : la
  marque sortait « VW » (étrangère au référentiel et aux offres
  précédentes) → `canonBrand` (VW → VOLKSWAGEN, Mercedes-Benz → MERCEDES,
  ŠKODA → SKODA, Alfa → ALFA ROMEO, Land Rover…) ; colonne « Quantity » /
  Qty / Anzahl / Units → champ quantité, N exemplaires = N lignes (ids
  suffixés) ; « Variant » / « EQ » / « Trim » complètent la version quand
  elle n'est que le modèle, sans répéter un mot déjà présent (« ID.7
  Tourer » reste « ID.7 Tourer »).
- **PLAFOND « finitions.observations » TRAITÉ (05/10, même classe)**. Les
  suggestions de finitions (saisie d'une étude) lisaient les observations
  de tout le pays (4 000 au plus) puis filtraient marque × modèle en
  mémoire. Règle : la base filtre le segment (RPC mi_obs_for_segment,
  10 000 au plus, alerte seulement si atteint) ; la mémoire de mapping est
  pré-filtrée par la marque (4 000 au plus). Repli sur l'ancienne lecture,
  dit dans l'alerte, si la RPC échoue.
- **PLAFOND « etudes.mediane_observations » TRAITÉ (05/10, Channing : « traite
  cette limite », bandeau rouge 6×, pays NL)**. La médiane cible de repli
  d'une étude lisait TOUTES les observations du pays sur 45 jours (4 000 au
  plus) puis filtrait marque × modèle en mémoire : pour NL le plafond
  mordait et le bas du marché pouvait manquer. Règle : la base filtre le
  segment (RPC mi_obs_for_segment, mêmes clés que le MI — brandKeysForQuery
  + refModelKey, exportées de marketData), 10 000 observations les plus
  récentes du segment, fenêtre de 45 jours, carburant et prix filtrés
  ensuite ; l'alerte ne part que si la plus ancienne des 10 000 est encore
  dans la fenêtre (Yaris Cross NL dépasse 10 000 obs sur l'historique
  complet, archive comprise, sans que 45 jours soient tronqués). RPC en
  échec → ancienne lecture par pays, dite dans les logs. Vérifié : la RPC
  TOYOTA / YARISCROSS / NL répond (10 000 lignes par pages de 1 000).
- **SOLDES DÉDUITS QUAND LE RELEVÉ N'EN A PAS (04/10, Channing : « le solde
  de fin d'août est l'ouverture de septembre, la clôture est à 0 car
  c'est un relevé de clôture »)**. Règle au dépôt : ouverture absente →
  clôture du relevé précédent du même compte ; clôture absente →
  ouverture + entrées − sorties (0 = compte soldé) ; dit dans les
  avertissements. Septembre Revolut corrigé en base directement :
  14 212,33 → 0,00 (vérifié : 14 212,33 + 120 000 − 134 212,33 = 0). Les 26
  lignes de septembre sont toutes en base et comptées partout (frais
  21 698, variation 74 381) ; 7 reliées par la plaque (Issoire ×2, Pilon,
  Vasez, Trigallez, Fintecture, acompte Val de Loire).
- **REVOLUT « RELEVÉ DE TRANSACTIONS » (EXPORT MULTI-MOIS, COMPTE CLÔTURÉ)
  LU ET DÉCOUPÉ PAR MOIS (04/10, Channing : « le dernier relevé Revolut
  n'a pas été ingéré et ça a ajouté un compte Revolut »)**. Le PDF
  REVOLUT_SEPTEMBRE_2026 n'est pas un relevé mensuel mais un export
  « Relevé de transactions » du 5 mai au 21 septembre (16 pages, 320
  transactions) : pas de solde, pas d'IBAN, colonnes Argent sortant /
  entrant, chaque transaction sur deux lignes (« 21 sept. MOS À Mc export
  • Transfert interne Terminé Main · €7 » puis « 2026 EUR 094.26 » : le
  montant coupé au millier), libellés longs qui débordent sur la ligne
  d'année (« 2026 coupe telaio WP0… EUR 500.00 »), ligne de taux de change
  intercalée pour les paiements en devise. L'ancien lecteur n'y voyait
  rien : relevé « Revolut, mai, 0 ligne » sans numéro de compte → deuxième
  compte dans la grille. Règles : lecteur dédié (statut Terminé seulement,
  EUR seulement, sens par le type MOS / CAR / FEE = sortie, MOA = entrée) ;
  export sans numéro de compte → le seul compte connu de cette banque est
  repris (…23411) ; export multi-mois → un dépôt par mois, un mois déjà
  couvert par un relevé mensuel est laissé tel quel et ses dépôts ratés
  (0 ligne) sont nettoyés. Vérifié : mai 25, juin 113, juillet 68, août 88
  transactions = exactement les relevés mensuels ; septembre 26 lignes
  (« 2026-09~01-21 »), sorties 134 212,33 et entrées 120 000 : solde fin
  août 14 212,33 + 120 000 − 134 212,33 = 0,00 — compte soldé, 7 094,26
  rendus à Shine le 21/09 (ligne retrouvée côté Caisse d'Épargne). Les
  117 892 € « partis vers Revolut » du pont sont donc 110 800 € d'achats
  de véhicules de septembre (Issoire 23 600 + 24 700, Pilon 14 700, Vasez
  22 000, Trigallez 17 000, Fintecture 23 168,76) + frais.
- **SORTIR UNE LIGNE DES VÉHICULES DEPUIS LE VÉHICULE, NOTE DE FRAIS ≠
  ACHAT (04/10, Channing : « il me faut une option pour modifier ce genre
  de ligne qui n'a rien à faire là », « Notes de frais channing gasoil
  man TGE Laval » 50 € en achat de véhicule)**. Cause de classe : le mot
  d'un modèle (TGE) dans le libellé suffisait à faire un achat, quel que
  soit le montant. Règles : une note de frais remboursée prend la
  catégorie du frais qu'elle rembourse (gasoil → carburant, péage, train,
  hôtel, repas, sinon autre) ; un achat de véhicule fait au moins 1 000 €,
  en dessous un mot de modèle ou une plaque décrit un frais. Dans le
  détail des lignes d'un véhicule, la liste des catégories propose aussi
  « Ce n'est pas un véhicule » (toutes les catégories de frais) ; choisir
  l'une d'elles retire la ligne des véhicules et son lien au dossier.
- **DU RÉSULTAT À LA TRÉSORERIE (04/10, Channing : « ce chiffre représente
  notre trésorerie actuelle… on devrait avoir plus de trésorerie ou moins
  de résultat, y'a un truc qui cloche »)**. Bloc en tête du Pont de
  trésorerie : trésorerie au bilan 99 540 + résultat avant IS ≈ 205 700 −
  impôts payés 88 479 (IS 2025 31 514, acomptes 24 769, flat tax 30 000,
  SIE 2 196) − dettes et acomptes 2025 réglés 53 496 (fournisseurs 69 754
  + autres 3 052 − clients 15 840 + acomptes reçus 45 940 − acomptes
  versés 49 410) ± TVA (reçue 396 423 − avancée sur les « * » du tableur
  ≈ 407 000) = trésorerie attendue ≈ 153 000, contre 153 495 de soldes
  (Revolut à fin août). Rien ne cloche : 142 000 € du résultat sont
  partis en impôts, dettes 2025 et TVA. Réserve : 117 892 € envoyés vers
  Revolut en septembre (relevé absent, compte clôturé) ont sans doute
  payé des achats de septembre absents des relevés ; les 104 836 € « à
  ce jour » de Channing sont après les achats d'octobre.
- **« RÉSULTAT NET DE 200 000 € ? C'EST FIABLE ? » (04/10)**. Réponse
  donnée : c'est un résultat AVANT IS, en caisse, à ± 10 %. La ligne est
  renommée « Résultat avant IS estimé », une ligne « Résultat après IS
  estimé » (15 % jusqu'à 42 500 €, 25 % au-delà, indicatif) s'ajoute.
  Charges sociales (URSSAF, retraite ALPRO / AGIRC, 1 360 € à ce jour)
  sortent des impôts et entrent dans « Salaires et charges sociales ».
  Réserves listées à Channing : relevé Revolut de septembre absent
  (cartes : 9 238 en juin, 2 816 en juillet, 5 469 en août → ≈ 5 000 de
  frais manquants) ; frais comptés au paiement, marge à la facturation ;
  huit avoirs rendus à des clients depuis janvier (191 250 € : Oostendorp
  17 800 / 16 350 / 20 000 / 18 600, Pedersen 32 400, Abf6 34 000, Louwman
  24 500, Wilar 27 600) dont les ventes gardent leur marge dans le tableur
  tant que la ligne n'est pas corrigée ou re-facturée (TGE428, I550,
  YC270 reliés ; quatre sans dossier) ; 23 000 € d'« autre » non
  qualifiés ; les 3 052 € « remboursement perso » à qualifier.
- **« FRAIS RÉELS DES RELEVÉS » CLIQUABLE (04/10, Channing : « je veux
  cliquer sur ces frais pour voir de quoi il s'agit, janvier dit 9 000 de
  frais véhicules mais 27 000 de frais en tout, ça comprend des paiements
  à l'État ? »)**. Un clic sur un mois de la ligne ouvre : la phrase
  « X de frais = frais véhicules Y + fonctionnement et autres Z ; impôts,
  IS et TVA payés ce mois (T) ne sont PAS dedans », le total par
  catégorie avec le nombre de lignes, puis toutes les lignes (débit et
  crédit) triées par montant.
- **NUMÉRO DE FACTURE ET FIN DE VIN RELUS À CHAQUE PASSAGE, REMBOURSEMENT
  D'UN VENDEUR RATTACHABLE (04/10, Channing : « ces deux remboursements
  ne sont pas des annulations, on a négocié sur place, il faut que je
  puisse l'ajouter à un dossier », « plein de dossiers peuvent être
  joints via les numéros de factures »)**. Constat : Factuur:FAC00000537,
  541, 547, 566, 577 « sans dossier » alors que les dossiers existent — le
  numéro de facture est rempli dans le tableur APRÈS la création de la
  ligne et « Facture : » n'était écrit qu'à la création. Règle : à chaque
  passage, « Véhicule : », « Facture : », « VIN (fin) : » sont ajoutés ou
  remplacés s'ils changent (log worker) ; le rapprochement par facture
  suit au chargement suivant. Catégorie renommée « Remboursement reçu
  d'un vendeur (geste, annulation) » ; une REF tapée dessus vient en
  moins de l'achat du véhicule (Autostart 500 €, Poy's Cars 500 €).
- **LIBELLÉ VÉHICULE RELU À CHAQUE PASSAGE (04/10, Channing : « sur
  septembre, en prenant en compte toutes les TVA, achat import et vente
  export, je vois 63 800 € dus hors TVA collectée ; c'est la différence
  avec les 59 000 d'ADA ? »)**. Constat : les quatre Astra de septembre
  sont « ASTRA** » dans le tableur mais toujours « ASTRA* » dans ADA — le
  sync n'écrivait « Véhicule : … » qu'à la création ; 46 800 € d'achats
  comptés en TVA récupérable (7 800 € de déductible attendue en trop).
  Règle : le libellé est relu à chaque passage et remplacé s'il change
  (log worker). Septembre d'après ADA (tableur) : 15 étoilés → déductible
  61 327 (53 527 sans les Astra), collectée marge 7 665, revente des
  Astra en France 8 400 → net ≈ 37 500 une fois les ** pris. Le 63 800 de
  Channing est la ligne 20 de la CA3 (déductible brute) : il contient
  l'autoliquidation des imports (4 × 9 900 × 20 % = 7 920, présente aussi
  en collectée, neutre) et la TVA sur les frais ; ADA affiche déductible
  − collectée attendues, pas la déductible seule.
- **ONGLET D'UN DOSSIER DÉCIDÉ APRÈS LECTURE DE TOUS LES ONGLETS, UNE REF
  VUE DANS PLUSIEURS ONGLETS RESTE AU PLUS ANCIEN (04/10, Channing :
  « pour janvier il dit 16 968 € de frais, or le tableur affiche
  17 745 »)**. La règle « ligne déplacée » de la veille suivait le DERNIER
  onglet où la REF apparaît : SW350, SW370, SW644, SW868 sont passés en
  février et YC427 (779 € de frais) en mars alors que janvier les porte
  toujours (17 745,51 − 16 968 = 777,51 = YC427 779 − arrondis). Règles :
  les onglets sont tous lus avant de décider ; REF vue dans un seul
  onglet → cet onglet ; vue dans plusieurs → le plus ancien (un véhicule
  est facturé une fois) + cas « sheet_ref_duplicate » dans la boîte
  (renommer si ce sont deux véhicules) ; vue nulle part → « absent ».
  Au prochain passage les cinq REF reviennent en janvier. Mécanique
  confirmée à Channing : la colonne Total de « Frais véhicules : relevés −
  tableur » est le contrôle de fin d'année (frais opérationnels attendus
  par le tableur contre frais réellement payés, les décalages de
  paiement s'annulant sur l'année) — d'où l'importance que le tableur et
  ce qu'ADA en lit soient égaux.
- **FRAIS VÉHICULES ↔ TABLEUR : LE CLIC MONTRE LES TOTAUX PAR CATÉGORIE ET,
  DESSOUS, LE FONCTIONNEMENT (04/10, Channing : « ces catégories sont
  censées être déjà dans le tableur ; en cliquant, il faut afficher le
  chiffre du tableur, le chiffre des relevés dans ces catégories, puis
  les frais hors de ces catégories »)**. Frais véhicules = entretien
  véhicule, logistique / convoyage, transport / train, repas, péage,
  carburant, assurance — rien d'autre (hébergement et courses sortent).
  Un clic sur un mois (ligne « Frais véhicules : relevés − tableur » ou
  ligne « Sorties hors véhicules ») ouvre un seul panneau : tableur,
  relevés, différence, le détail par catégorie des relevés, puis la liste
  des sorties hors véhicules du mois (prestataires, loyer, comptable,
  salaires, abonnements, banque, impôts, autre). Les lignes de frais
  véhicules ne sont plus listées une à une.
- **ACOMPTES DITS CLAIREMENT, CATÉGORIE MODIFIABLE DEPUIS LE VÉHICULE
  (03/10 soir, Channing : « il faut pouvoir préciser les acomptes », E717
  Elroq : 1 000 € d'acompte à Continental, « −36 790 à compléter »)**.
  Quand seules des lignes « acompte » sont versées, l'écart s'écrit
  « acompte 1 000 € · reste 36 790 € » en gris, sans ambre ; dans le
  détail des lignes du véhicule, une liste déroulante change la catégorie
  (acompte, achat, vente, remboursement). Vérifié au passage : I762 Ignis
  (tableur achat 14 500, ADA 15 890 → ↻ suffit, l'étoile est bien vue :
  13 500 reçus = 16 200 / 1,2) ; logistique juin 17 471 € = Axis 8 000 +
  Christian 4 955 + M Cars 3 740 et Autoholly 675 passés en logistique à
  la main (catégorie auto : factures prestataires) + DHL 102 ; le
  recompte de Channing (≈ 12 134) ne prenait que le convoyage.
- **AVOIRS ET REMBOURSEMENTS, SORTIES HORS VÉHICULES CLIQUABLES (03/10
  soir, Channing : « pour cette ligne il s'agit d'un remboursement, je
  rentre la REF et il comprendra ? », « je voulais les coûts non afférents
  aux frais des véhicules, où est parti l'argent qui n'a pas servi à
  l'achat des voitures »)**. (1) « Avoir 00000056 » 27 600 € rendus à
  Wilar le 30/09 étaient comptés en achat de véhicule (et Abf6 34 000 €
  « Avoir 00000048 » relié « montant unique » à un dossier). Deux
  catégories : « Remboursement à un client (avoir) » (sortie) et
  « Remboursement reçu (vente annulée) » (entrée), hors frais ; un avoir
  hérite du dossier de l'encaissement opposé du même tiers, même montant,
  à moins de 120 jours (« avoir ↔ encaissement ») et vient en MOINS des
  encaissements du véhicule (vente annulée = 0) ; un remboursement reçu
  vient en moins des achats. Taper la REF à la main sur un avoir le relie
  aussi en moins. (2) Frais mensuels : ligne « Sorties hors véhicules (ni
  achat, ni frais véhicules) » = prestataires, loyer, comptable, salaires,
  abonnements, banque, impôts et TVA, autre, retraits — un clic sur un
  mois déroule les lignes ; la ligne précédente devient « Frais
  véhicules : relevés − tableur ». (3) Catégorie « Logistique » renommée
  « Transport / convoyage / logistique » (UAB Axis Auto, Christian
  Cloirec, Mol Transporting y sont, confirmé Channing).
- **RAPPROCHEMENT PAR LES 3 CHIFFRES DE LA PLAQUE : FENÊTRE DE DATES ET
  PLAQUE NON CONTRADICTOIRE (03/10 soir, YC427)**. YC427 (onglet janvier,
  vendue le 20/01 à Bloemberg 22 500 €) portait deux achats : GJ427AC le
  04/02 (Leboncoin, 21 320 €) et GQ427QZ le 10/04 (Sas Brun Auto,
  21 800 €) — deux Yaris Cross différentes dont la plaque finit par 427,
  43 120 € « payés » pour 21 010 € au tableur. Règle : un achat relié par
  les chiffres de la plaque (pas la plaque entière) doit être payé entre
  6 mois avant et 45 jours après le mois de facturation du dossier, et la
  plaque du dossier, quand elle est connue, doit être la même. GQ427QZ
  (10/04, +70 jours) sort de YC427 au prochain rapprochement ; une Yaris
  Cross 427 d'avril n'existe pas encore dans ADA → la ligne redevient
  « sans dossier » jusqu'à ce que le tableur la porte.
- **VÉHICULES : CLIC SUR « PAYÉ À » / « DE » = LES LIGNES DE BANQUE DU
  VÉHICULE, LIEN RETIRABLE LIGNE PAR LIGNE (03/10 soir, Channing : « pour
  cette ligne on a payé bien plus, ça me paraît bizarre », YC427 payé
  43 120 € pour 21 010 € au tableur)**. Le nom du tiers déroule les
  lignes (date, compte, tiers, libellé, débit, crédit, comment le lien a
  été posé, parts si virement multiple) avec « × retirer » par ligne ; un
  lien faux (« montant unique », « ref ») se retire là, la bonne REF se
  tape ensuite dans Lignes.
- **« ** » = IMPORT ACHETÉ HORS TAXE (03/10 soir, Channing : « ce sont des
  imports en achats hors taxe, j'ajoute une seconde étoile pour les achats
  HT »)**. Astra A644 / A853 : tableur 11 880 €, payé 9 900 € à Consilcar
  (= 11 880 / 1,2), ADA affichait « −1 980 à compléter ». Convention : une
  étoile = TVA récupérable (acheté TTC, vendu HT) ; deux étoiles = import
  acheté HT : paiement attendu = prix / 1,2, rien à déduire, TVA collectée
  attendue sur tout le prix de revente (régime général, revente en
  France). `isImportDeal` (« ** » ou « import » dans le libellé),
  `expectedCash` achat / 1,2, colonne « Achat tableur » affichée HT avec
  badge, worker : vat_recoverable faux pour « ** ». Les liens par montant
  retrouvent 9 900 tout seuls au prochain rapprochement.
- **LIGNES DU TABLEUR DÉPLACÉES OU DISPARUES : ADA SUIT (03/10 soir,
  Channing : « sur janvier dans le tableur j'ai un peu plus de 17 000 € de
  frais, ADA dit un peu plus de 18 000 € »)**. Tableur janvier : 17 745,51 €
  de frais HT sur 31 lignes dont 9 Swift à 200 € + 1 à 100 € ; ADA
  janvier : 18 547 € sur 34 dossiers dont 13 Swift à 200 € + 1 à 100 € → 4
  Swift de trop (800 €, le reste = arrondis à l'euro du sync). Cause de
  classe : le sync ne supprime ni ne déplace jamais ; une ligne déplacée
  vers un autre onglet ou effacée reste dans son mois d'origine. Règles :
  REF retrouvée dans un autre onglet → le marqueur « [Tableur MOIS] »
  suit ; REF d'un onglet ≥ sinceMonth plus trouvée nulle part → marqueur
  « [Tableur : absent le jj/mm/aaaa] » (jamais de suppression, log
  worker), dossier exclu des totaux du mois (frais, marge, TVA attendue)
  mais toujours rapprochable ; le marqueur tombe si la ligne revient.
  Question à Channing : les 4 Swift (parmi SW092 … SW985) ont-elles été
  déplacées ou effacées ? Le prochain passage du worker le dira.
- **RELIRE UNE LIGNE DU TABLEUR À LA DEMANDE, DIFFÉRENCE DE FRAIS TABLEUR ↔
  RELEVÉS CLIQUABLE (03/10 soir, Channing : « cette ligne est correcte
  dans le tableur mais mauvaise dans la tréso ADA, il faudrait pouvoir
  forcer la mise à jour d'une ligne », « mettre à jour la tréso via le
  Google Sheet uniquement sur les nouvelles lignes », « voir la différence
  de frais entre le tableau et les relevés et où est la différence en
  cliquant »)**. (1) Le worker complète un dossier connu sans jamais
  écraser (TC723 : achat 35 500 dans ADA, corrigé depuis dans le tableur) :
  bouton ↻ à côté de la REF (Véhicules) → app_config 'gsheet_refresh'
  { refs } ; au passage suivant (≤ 10 min) le worker réécrit prix d'achat,
  prix de vente, frais, commission, date d'achat depuis le tableur pour
  ces REF et vide la liste (REF introuvable : dite dans les logs et
  gardée). (2) Les nouvelles lignes du tableur entrent déjà seules toutes
  les 10 minutes, sans toucher aux dossiers existants — rien à ajouter.
  (3) Frais mensuels : « Frais véhicules du tableur (case frais) » (REF
  dédoublonnée, lignes sans prix exclues) contre « Frais véhicules des
  relevés » = péages, carburant, repas, train / transport, logistique,
  entretien véhicule, assurance (+ hébergement, courses) selon la
  définition de Channing ; ligne « Différence relevés − tableur », un clic
  sur un mois déroule les lignes de débit concernées (date, compte,
  catégorie, tiers, libellé, montant). Les factures prestataires
  (Antoine, M Cars, Ardoisières) sont à part dans le pont
  (« Prestataires et factures »).
- **TRANSFERTS INTERNES VUS CÔTÉ RÉCEPTION, TRANSPORT DE VÉHICULES NOMMÉ
  (03/10 soir, Channing : « quels virements en transferts internes sont
  sortis sans arriver ? », « UAB Axis et Christian c'est du transport de
  véhicule »)**. Les 204 360 € « partis sans arriver » étaient surtout des
  arrivées mal classées : Pennylane écrit le virement reçu sans tiers
  (« Transferts interne de fonds » 60 000, « Transfert de fonds » 40 000,
  « Tranferts de fonds interne » 15 000, « VIR DE MC EXPORT » 10 000 ×2,
  « Transfert MC EXPORT » 50 000, « Virement pour MC EXPORT » 25 022) :
  126 000 € comptés en ventes encaissées, 109 000 € en achats de
  véhicules. Règle : libellé « transfert(s) interne / de fonds », « vir
  de / pour MC EXPORT » → transfert interne ; tiers = la société mais
  libellé avec une plaque (« Achat Aygo x HA134RA » depuis Finom, « Achat
  yaris cross gf922wt » depuis Revolut) → achat de véhicule ; un paiement
  à un tiers avec « MC EXPORT » en référence (Toyota Kreditbank 26 184,
  « INTERVENTION … - MC EXPORT ») reste ce qu'il est. Résultat : écart
  sortis − arrivés par mois = 0 de janvier à août (février 5 000), et
  112 906 € en septembre = Shine → Revolut (30 000 le 01/09, 40 000 le
  10/09, 50 000 le 16/09), relevé Revolut de septembre absent (compte
  clôturé, Channing ne l'a pas). UAB Axis Auto, Christian Cloirec, Mol
  Transporting → logistique (transport de véhicules, case frais du
  tableur). Chiffres janvier → septembre après règles : ventes encaissées
  6 170 760, achats payés 5 960 793, marge encaissée 209 967, TVA reçue
  396 423, impôts payés 89 839, frais véhicules ≈ 204 000, fonctionnement
  ≈ 64 000, déplacements 29 394, autre 23 520 ; trésorerie attendue fin
  septembre sur les comptes déposés 181 799 (bilan 99 540 + 200 151 −
  117 892 partis vers Revolut).
- **PONT DE TRÉSORERIE : DU BILAN AU DERNIER RELEVÉ, OÙ VA L'ARGENT (03/10
  soir, Channing : « j'ai 104 836 € + 46 700 € de stock + la TVA pas
  perçue, je ne me paie pas, tout est sur les relevés, j'ai l'impression
  que ça ne colle pas », « on a bossé dans le vent »)**. Nouvel onglet
  « Pont de trésorerie » : par mois, ventes encaissées − achats de
  véhicules = marge encaissée ; TVA remboursée ; impôts payés ; frais
  véhicules (la case frais du tableur : prestataires, transport,
  préparation) ; fonctionnement (loyer GF Holding, comptable Geo
  Conseils, salaires, abonnements, assurance, banque — ce que le tableur
  ne compte pas) ; déplacements ; autre ; transferts internes arrivés −
  partis ; = variation ; trésorerie attendue (bilan + variations) contre
  soldes des relevés (dernier connu par compte, « * » si le mois manque)
  et écart. Catégories « loyer » et « comptable » ajoutées (règles
  indépendantes de la banque, rejouées au chargement). Constat janvier →
  septembre, comptes déposés : ventes encaissées 6 296 760, achats payés
  6 029 525 → marge encaissée 267 235 ; TVA reçue 396 423 ; impôts payés
  89 839 (IS 56 283, flat tax 30 000, URSSAF) ; frais ≈ 300 000 ;
  transferts internes partis 4 088 281 contre arrivés 3 883 921 : 204 360 €
  sortis vers des comptes dont le relevé manque (Revolut septembre,
  Pennylane après le 22 mai) — « tout est sur les relevés » est faux de ce
  montant. Marge brute du tableur 468 493 contre marge encaissée 267 235 :
  l'écart = TVA avancée pas encore remboursée (≈ 67 000), achats payés
  sans vente encore (stock), fournisseurs 2025 payés en janvier (69 754 au
  bilan), acomptes 2025 déjà encaissés (45 940).
- **COMMISSION HT DU TABLEUR : CELLULE DE TOTAL PRISE POUR UNE COMMISSION,
  REF EN DOUBLE COMPTÉES DEUX FOIS (03/10 soir, Channing : « pourquoi cette
  ligne ne correspond pas avec ce que j'ai sur le tableur ? »)**. Janvier
  affichait 84 898 € de commission HT pour 45 828 € de marge brute : la
  ligne YC334 (Yaris Cross Trail, sans prix d'achat ni de vente) portait
  commission 69 139 € et commission HT 57 615,95 € — des cellules de total
  du bloc. Juillet 27 dossiers pour 24 REF, août 16 pour 14 (K861 ×2) :
  commissions comptées deux fois. Règles : (1) sync — une ligne sans prix
  d'achat ni de vente garde le véhicule mais ses commissions / frais sont
  ignorés (avertissement worker), et une commission déjà posée sur un tel
  dossier est retirée ; (2) front — une REF en double dans le même onglet
  ne compte qu'une fois (celle qui porte des prix), une commission sans
  prix ne compte pas. Résultat (commission HT par onglet, REF
  dédoublonnée) : janv. 27 283, févr. 50 041, mars 46 053, avr. 44 382, mai
  28 408, juin 27 716, juil. 28 799, août 19 110, sept. 39 259 — à comparer
  aux totaux du tableur. SQL immédiat pour YC334 donné à Channing (le
  worker le fera aussi à la prochaine synchro).
- **FRAIS : VIREMENTS ENTRE SES PROPRES COMPTES ET PAIE DEEL SORTIS DES
  FRAIS, DES ACHATS ET DES VENTES (03/10 soir, Channing : « quels sont ces
  frais exactement ? », « la marge que je calcule sur le sheet est
  absolument fausse ? »)**. Les 354 318 € de « frais réels » janvier →
  septembre contenaient 72 326 € BPGO → Shine (tiers « SAS MC EXPORT »,
  compté en facture fournisseur, et 72 291 € reçus côté Shine comptés en
  vente encaissée), 10 000 € × 6 CIC → Shine (« MC EXPORT C26W… », comptés
  en achats de véhicules), Finom → Shine « Achat Aygo » 14 990 €, Deel
  (paie) 19 968 € en factures. Règle de classe : tiers = la société
  elle-même → virement interne quel que soit le libellé ; Deel → salaire ;
  règles indépendantes de la banque isolées dans `classifyAny`, rejouées
  au chargement sur les lignes non corrigées à la main (lien au dossier
  refait). Effet attendu : −69 814 € d'achats, −80 943 € de ventes,
  −89 010 € de factures fournisseurs. DS7 × 2 Consilcar 29 800 € (« INVOICE
  PROFORMA … DS7 x2 ») : modèle ajouté à la règle d'achat. Reste en frais
  (à nommer avec Channing) : UAB Axis Auto 42 800 € (26 lignes),
  Antoine Dissais 35 492 €, Christian Cloirec 34 147 € (49 lignes),
  M Cars 12 970 €, Geo Conseils 12 421 €, SNCF 10 397 €, Garage des
  Ardoisières 8 784 €, GF Holding 7 680 €, Achille 5 902 €.
- **TVA « * » : IMPORTS EXCLUS, LE TABLEUR NE VOIT QUE LES VÉHICULES VENDUS
  (03/10 soir, Channing : « la TVA dans le tableur est uniquement sur la
  colonne véhicule ; tout ce qui est en achat sur la ligne d'un véhicule
  avec TVA, on récupère 20 % ; sauf les Astra en décembre et les DS7 en
  février, ce sont des imports (prix TTC) »)**. Un véhicule étoilé dont le
  libellé contient « import » n'est plus compté (DS625, DS776 « DS7
  RIVOLI* » de février : 2 × 17 880 / 6 = 5 960 € à retirer dès que le
  libellé le dit ; Astra A489/A853/A860/A644 de septembre : à confirmer).
  Pourquoi le calcul de Channing (529 491 €) dépasse celui d'ADA
  (414 797 €) chaque mois : ADA ne lit que les onglets de VENTES, par mois
  de facturation ; la TVA se déduit au mois d'ACHAT (CA3 ligne 20) et les
  véhicules achetés mais pas encore vendus (stock) n'apparaissent dans
  aucun onglet. Preuve : janvier, CA3 déductible 29 475 contre 60 233 de
  véhicules étoilés facturés (achetés en décembre 2025, TVA déjà
  remboursée par les 49 000 du 06/02) ; avril à août, CA3 au-dessus du
  tableur (−26 819, −18 965, −22 731, −11 299 : achats du mois pas encore
  facturés). La colonne DATE ACHAT du tableur est vide sur 97 des 109
  lignes étoilées : impossible de recaler par mois d'achat tant qu'elle
  n'est pas remplie. Formules essayées sans retrouver ses chiffres :
  achat / 6, achat × 0,2, + frais HT × 0,2 (étoilés ou tous).
- **TVA LISIBLE, MARGE NETTE SANS LES REMBOURSEMENTS DE TVA, CA3 PLUS
  ANCIENNE N'ÉCRASE PLUS LA CORRECTIVE, CONTRÔLE DES DOUBLONS (03/10 soir,
  Channing : « le tableau de TVA est imbuvable, refais-le propre », « je
  n'ai jamais fait autant de marge cette année », « les relevés se
  cumulent ou quoi ? vérifie les doublons »)**. (1) TVA : quatre chiffres
  en tête (l'État doit fin de mois, demandé pas reçu, déclaré pas demandé,
  à déclarer d'après le tableur), une table à trois blocs (Déclaré sur la
  CA3 · Remboursement · D'après le tableur), colonnes vides cachées (nette
  due, payée), montants arrondis à l'euro, « reçu 01/07 · 93 188 € » ou
  pastille « en attente », première colonne fixe, point de départ et
  mouvements avec l'État repliés. (2) Marge nette : « impôts / TVA » sort
  des frais (les remboursements de TVA entraient en négatif : juillet
  −146 350 € de « frais », marge nette 190 838 € > marge brute 44 488 €) ;
  ligne « Variation de trésorerie du mois (comptes déposés) » = entrées −
  sorties hors transferts internes. (3) CA3 : une déclaration initiale
  redéposée après la corrective (janvier 18/02 puis 23/03, février 17/03
  puis 23/03, PDF reçus de Channing) ne remplace plus la plus récente.
  (4) Vérifié en base, 2 273 lignes : aucun relevé en double (clé banque ×
  compte × mois), 30 paires de lignes identiques dont 27 < 1 000 € (frais,
  péages) et 3 plausibles (CIC 11/02 20 490 € ×2 sans libellé ; transfert
  2 000 € vu des deux côtés Pennylane / Shine) ; encaissements de ventes
  janvier→septembre 6,38 M€ contre 6,06 M€ attendus du tableur (acomptes
  d'octobre, décalages de mois) ; achats payés 6,10 M€ contre 5,95 M€. Les
  CA3 de mai (A1 46 080, A3 86 540, ni F2 ni E1) et de janvier / février
  (initiales + correctives) relus : identiques à la base. TVA « * » du
  tableur (achat / 6) par onglet : 60 233, 65 259, 58 877, 71 426, 47 131,
  29 119, 11 207, 9 998, 61 547 (414 797 €) contre les 529 491 € du calcul
  de Channing : son tableau compte plus de véhicules (tous les libellés
  étoilés finissent par « * » en base, 109 sur 270) — à éclaircir avec lui
  (colonne de l'étoile, formule).
- **TVA : UNE SEULE TABLE, DEMANDÉ ↔ REÇU SUR LA LIGNE DE LA DÉCLARATION,
  TABLEUR − CA3, CRÉANCE PAR LA CHAÎNE CA3 (03/10, Channing : « je veux que
  ces deux tableaux n'en fassent qu'un, le tableau du dessous ne sert à
  rien », « 181 000 € de juin ? je n'ai jamais reçu ça », « je veux voir
  ici ce que je ne vois pas sur les comptes, ce qu'il me manque »)**. La
  colonne « TVA remboursée » additionnait les virements par mois de
  réception (juillet : 93 188 + 46 000 + 42 000 = 181 188 €, trois
  demandes d'avril, mai et juin) : remplacée par « Reçu pour cette
  demande » sur la ligne de la déclaration qui l'a demandé (date, montant,
  compte) ou « en attente ». Ligne « 31/12/2025 bilan » : crédit du bilan,
  demande de décembre 2025 (déduite du virement de 49 000 reçu le 06/02),
  report de janvier (ligne 22). Colonne « Tableur − CA3 » = (déductible −
  collectée attendues du tableur) − (déductible − collectée déclarées) ;
  mois sans CA3 : « à déclarer ». Créance fin de mois = demandes pas encore
  reçues à cette date + crédit reporté de la dernière déclaration (chaîne
  CA3 vérifiée : ligne 22 + déductible − collectée = ligne 25 = 26 + 27 sur
  les 8 mois). Ligne Total (demandé, reçu, en attente, payé, attendu,
  écart) et phrase de synthèse : fin août l'État doit 16 195 € (demande
  d'août), 0 reporté ; septembre à déclarer d'après le tableur. Le bloc
  « demande par demande » est supprimé (tout est dans la table).
- **UN VIREMENT POUR PLUSIEURS VÉHICULES, FACTURE AVANT MONTANT (03/10,
  Channing : « on a des paiements client sur virement unique qui paient
  plusieurs véhicules, il faut lier les dossiers grâce aux numéros de
  factures présents dans le sheet ; et parfois aussi sans que ce soit des
  virements pour plusieurs véhicules »)**. Constat sur Shine septembre
  (après réparation des libellés) : 15 lignes « sans dossier » alors que le
  libellé cite la facture (« FAC00000576 / WF0RXXTA3RRB09531 De : Wilar
  B.V. » ↔ TC817 « Facture : FAC576 »), 9 liens « montant unique » posés
  avant que le libellé soit lisible. Deux causes : (1) la règle facture
  venait APRÈS les règles de montant (deux Transit à 27 500 € : aucune ne
  tranchait) → facture passe avant les montants ; (2) un seul dossier par
  ligne. Nouveau : `matchLineParts` — plusieurs numéros FAC dans le libellé
  (« Factuur:FAC00000560.FAC00000559 », 44 800 €) → chaque dossier trouvé
  reçoit sa part (prorata des encaissements attendus quand tous sont
  trouvés, sinon son attendu et le reste « sans dossier » visible) ;
  stockée dans bank_lines.parts (SQL 20261003150000, repli : premier
  dossier seul, dit dans « comment »). Lien manuel « TC659 + TC817 ».
  Vue Véhicules : chaque dossier reçoit sa part d'une ligne partagée.
  Rejoué sur les 30 encaissements Shine ≥ 3 000 € de septembre : 24 liés
  (14 par facture, 7 montant + client, 2 VIN, 1 montant + modèle, 2
  partiels « factures (1/2) »), 6 sans dossier à raison (FAC586/587/588 pas
  encore dans le tableur, remboursement de vente annulée, Deel, Tesla
  ABF6). Rapprochement rejoué une fois par session au chargement (les
  liens manuels restent) ; la réparation des libellés Shine refait aussi
  le lien. Constat au passage : les acomptes d'IS « manquants » étaient dans
  les lignes Shine réparées (7 879 le 10/07, 8 445 le 28/09, libellés
  « Rejet … IS » du compte secondaire), désormais en impôts / TVA.
- **RELEVÉS SHINE : LE LIBELLÉ PARTAIT DANS LE TYPE, 198 LIGNES SANS TIERS NI
  DESCRIPTION, LES REMBOURSEMENTS DGFiP COMPTÉS COMME DES VENTES (03/10,
  Channing : « je te joins l'ensemble des remboursements perçus, tu devrais
  les voir sur les relevés, sinon notre fonction trésorerie n'est pas
  fiable »)**. Constat en base : les 93 188 + 46 000 (01/07), 42 000
  (27/07) et 26 000 (21/08) de SIE ANGERS étaient bien lus (dates, montants,
  comptes) mais rangés en « vente encaissée » : tiers et description vides,
  tout le libellé (« REMB. DGFiP - 930338116 … Virement De : SIE ANGERS »)
  dans la colonne type. Cause : le lecteur Shine coupait les colonnes à
  l'abscisse fixe 170 ; sur les relevés de juillet à septembre (et avril du
  compte secondaire) le libellé commence avant → 198 lignes touchées
  (Shine principal juillet 50/50, août 37/37, septembre 84/84 ; secondaire
  avril 6, juillet 12, août 6, septembre 2). Correction de la classe : la
  frontière est lue sur l'en-tête (abscisse du mot « Opération ») et un
  fragment n'est un type que s'il appartient au vocabulaire Shine (Virement,
  instantané, Carte, Prélèvement, Retrait, Dépôt, Chèque) ; juin relu : 68
  lignes, 0 vide, soldes au centime. Réparation sans redépôt : au chargement
  de la trésorerie, chaque ligne Shine sans tiers ni description est
  re-séparée (type / tiers / description), plaque, VIN et catégorie auto
  recalculés, catégorie manuelle conservée ; bandeau « N lignes Shine
  relues ». Effet attendu : TVA remboursée juillet 181 188, août 26 000 ;
  demandes de mai (46 000), avril (93 188), juin (42 000), juillet (26 000)
  passent « reçue » ; seule celle d'août (16 195) reste en attente.
- **TVA : VENTES HT = INTRACOM + EXPORT, REMBOURSEMENTS RAPPROCHÉS DEMANDE
  PAR DEMANDE, IMPÔTS MIEUX CLASSÉS (03/10, retour Channing : « le calcul
  des ventes intracom HT n'apparaît pas sur toutes les lignes », « la ligne
  TVA remboursée ne match pas avec ce qu'on a réellement reçu », « il
  manque des paiements DGFiP via Shine, on a payé des avances d'IS tous les
  trois mois »)**. (1) Constat en base : juin et août déclarent leurs
  ventes en ligne E1 (exportations hors UE : 611 465 et 368 750) et non en
  F2 ; mai n'a ni F2 ni E1 (A1 46 080 seulement) → la colonne devient
  « Ventes HT (intracom + export) » = F2 + E1 avec « dont export » ; mai
  reste vide tant que son CA3 n'est pas redéposé. (2) Un même mois déposé
  plusieurs fois dans un PDF : la dernière déclaration déposée gagne
  (ca3.ts). (3) Nouveau bloc « Ce que l'État doit, demande par demande » :
  chaque ligne 26 (remboursement demandé) est rapprochée d'un virement
  DGFiP / SIE entrant du même montant (± 1 €) postérieur au mois déclaré ;
  reçu (date, compte) ou « en attente » ; total en attente ; virements
  reçus sans demande connue listés (49 000 du 06/02 = crédit 2025). Constat :
  27 796, 62 880, 49 559 reçus ; 93 188, 46 000, 42 000, 26 000, 16 195 en
  attente (≈ 223 383 €). (4) Classement « impôts / TVA » élargi : « finances
  publiques », IS1-… / IS2-… (acomptes d'IS), RCM1-…, CFE, CVAE. Constat :
  les relevés déposés ne contiennent que IS1 8 445 (18/03) et le rejet IS
  31 514 ; aucun autre acompte trimestriel → ils sont sur un compte dont
  les relevés manquent (Banque Populaire 2026 : seul JANVIER, clôturé à 0).
- **TRÉSORERIE : CA3 LU SUR PREUVE, BANQUE POPULAIRE LUE, POINT DE DÉPART
  PROUVÉ AU CENTIME (03/10)**. (1) Formulaire 3310-CA3 exporté
  d'impots.gouv (11 pages) : « Période déclarée : 01/01/2026 au
  31/01/2026 », « Date de dépôt », une ligne par case avec son code en tête
  (x < 40) et le montant à droite (x ≥ 440) ; la ligne 27 porte code et
  montant seuls sous son libellé ; ligne 08 base puis taxe. Lecture par
  codes (16 collectée, 23 déductible, 22 report, 25 crédit, 26
  remboursement demandé, 27 crédit reporté, 28 nette due, A1 ventes
  taxées, F2 livraisons intracom B2B = ventes HT, E1 exportations, B2
  acquisitions intracom) dans src/lib/ca3.ts (pur). Janvier vérifié :
  collectée 1 558, déductible 29 354, crédit 27 796 demandé, ventes
  intracom 575 550. L'ancienne lecture par libellés prenait les numéros de
  lignes pour des montants (« nette due 5 », « crédit reporté 26 »). SQL
  20261003120000 : colonnes CA3 (repli sans elles tant qu'il n'est pas
  collé). Colonne « Ventes HT intracom » dans la vue. (2) Banque
  Populaire Grand Ouest (relevé n°9 au 02/01/2026, 11 pages) : année
  déduite de la date du relevé (lignes datées « 01/12 »), solde en tête,
  solde intermédiaire au 31/12, solde final « * », montants « - 20,77 € »
  = débit, détails dessous (ligne de change ignorée), marques de marge
  « 0001 » devant la date ignorées (7 lignes sautaient, 11 507,89 € de
  débits), arrêt à « TOTAL DES MOUVEMENTS » (la section « DETAIL DE VOS
  MOUVEMENTS SEPA » répète les virements) ; contrôle contre les totaux
  débiteurs / créditeurs ; mois = majorité des mouvements (relevé du 2 au
  2). Vérifié : 209 lignes, 42 341,58 → 45 372,10 au centime. (3) Point de
  départ : Shine 25 063,72 + Shine ESSENCE 800 + Banque Populaire
  73 676,60 (solde au 31/12 du relevé n°9) = 99 540,32 € = 99 540 € de
  disponibilités au bilan → SQL 20261003130000 (cash_by_account), affiché
  « prouvé au centime ». Shine janvier → septembre présents sur les deux
  comptes ; Finom n'a existé qu'en mars.
- **TRÉSORERIE : RÈGLE « * » APPLIQUÉE (03/10, réponse Channing : « tout est
  en TTC dans le tableau ; ce qu'on vend hors taxe est en TTC dans le
  tableau, il faut enlever 20 % pour le prix de vente réel »)**. Marge HT
  du tableur inchangée : (vente − achat) / 1,2 vaut pour les deux régimes
  (deux prix TTC). Ce qui change : encaissement attendu d'un véhicule * =
  vente / 1,2 (rapprochement par montant et vue Encaissements, « HT »
  affiché) ; TVA attendue par mois = déductible achat / 6 des *, collectée
  (vente − achat) / 6 des sans-* (marge). Créance de TVA : seules les lignes
  TVA (remboursements DGFiP / SIE, paiements TVA) comptent, IS / RCM /
  URSSAF / retraite à part. Lecture des PDF de TVA fausse (« nette due 5 »,
  « crédit reporté 26 » = numéros de lignes, « 9 101 188 » collé) :
  fichier demandé à Channing pour écrire le lecteur sur preuve.
- **TRÉSORERIE : TVA & POINT DE DÉPART (03/10, « je valide ton plan, go »,
  « j'ai le relevé de demande de TVA depuis janvier 2026, ajoute un
  onglet »)**. Vue « TVA & point de départ » : bilan au 31/12/2025 chargé
  depuis app_config 'treasury_opening' (SQL 20261003100000, avec la table
  vat_returns, admin) ; contrôle = somme des soldes d'ouverture de janvier
  déposés contre 99 540 € de disponibilités ; TVA déclarée mois par mois
  (collectée, déductible, nette, remboursement demandé, crédit reporté)
  saisie à la main ou pré-remplie depuis un PDF (lecture au mieux des
  libellés CA3 / demandes de remboursement, lignes brutes affichées) ;
  reçu / payé à l'État depuis les lignes bancaires impots_tva ; créance de
  TVA cumulée = crédit 31/12 + (déductible − collectée) − reçu + payé ;
  « TVA attendue sur achats * » = achat / 6 des véhicules à TVA récupérable
  du tableur (règle Channing : * = acheté avec TVA récupérable, vendu HT).
  Grille : un compte dont le dernier relevé finit à ~0 est tenu pour
  clôturé (Finom, Pennylane 22/05) → plus de faux « manque » après.
  Pennylane mai en ANGLAIS (dates MM/JJ, « 3,701.01 », « Credit Transfer »)
  lu ; chaîne des soldes : un solde du milieu mal lu entre deux défauts
  consécutifs est corrigé (Finom « 53 237,91 » pour 51 237,91).
- **TRÉSORERIE : MONTANTS OCR CORRIGÉS PAR LA CHAÎNE DES SOLDES (02/10 soir,
  « il semble y avoir des problèmes avec Finom »)**. Le site lisait Finom
  mars à 101 lignes, 3 défauts, écart 62,37 € ; en local 103 lignes, 1
  défaut (TOTAL « 36,02 » pour 48,12), écart 12,10 €. Les relevés qui
  donnent le solde après chaque mouvement (Finom, Revolut) portent une
  information redondante : reconcileChain corrige le montant d'une ligne
  seule en défaut dont les voisines tiennent (même signe, écart dit), et
  nomme les endroits à deux défauts consécutifs (solde mal lu ou ligne
  manquante) sans rien changer. Finom mars en local : 0 → 0 au centime,
  566 035,86 € entrés = sortis, compte clôturé. Bilan 2024-2025 reçu
  (exercice 01/06/2024 → 31/12/2025) : disponibilités 99 540 €, créance de
  TVA 49 954 €, IS dû 31 514 €, stock 46 034 €, acomptes versés 49 410 €,
  clients 15 840 €, fournisseurs 69 754 €, avances reçues 45 940 €, CA
  5 909 867 €, résultat 120 608 € → point de départ proposé à Channing.
- **TRÉSORERIE : REVOLUT EN FRANÇAIS (02/10 soir, « ces deux relevés Revolut
  ne passent pas non plus »)**. Preuve : mai et juin 2026 sont générés en
  français (« 29 mai 2026 MOS À X • Achat … », « Recharge par MC EXPORT »,
  « Solde d'ouverture », « Transactions de 5 mai 2026 à 31 mai 2026 »,
  « Types de transactions »), juillet et août en anglais. Mois français
  acceptés partout (monthNo : « juil » ≠ « juin », accents retirés),
  préfixes de tiers À / Recharge par / De, repères d'arrêt et de bruit
  bilingues, nom du compte sans deux-points. Vérifié : mai 25 lignes 0 →
  34 955,32 ; juin 113 lignes 34 955,32 → 9 972,06 (= ouverture de
  juillet) ; juillet inchangé. Tous au centime.
- **TRÉSORERIE : FINOM LU, PENNYLANE VÉRIFIÉ (02/10 soir, « je ne vois pas
  le compte Finom, vérifie les data des relevés Pennylane »)**. Finom :
  relevé scanné (9 pages, 0 caractère) → OCR puis parseur propre (« Du: /
  Au: », « Solde d'ouverture : », lignes « date tiers montant signé solde »
  du plus récent au plus ancien, motif dessous, IBAN / BIC du tiers
  ignorés) ; détecté AVANT Revolut car les BIC des tiers (REVOFRP2) y
  figurent ; sens vérifié par la chaîne des soldes, lignes fautives
  nommées. Mars 2026 : 103 lignes, écart 12,10 € sur une ligne OCR, compte
  clôturé le 27/03 (149 435,35 € virés vers Shine). Pennylane : le fichier
  « JANVIER » couvre le 13 → 28 février (ouverture du compte), « FEVRIER »
  et « MARS » sont le même relevé de mars (67 lignes OCR identiques) → rien
  ne manque de février à avril ; solde de clôture de mars lu « 4124,57 »
  pour 41 124,57 alors que les 39 lignes recoupent la ligne « Total » au
  centime → clôture recalculée et dit, au lieu d'un faux « ligne mal lue ».
- **TRÉSORERIE : PDF SANS TEXTE LU PAR OCR (02/10 soir, « les relevés
  Pennylane ne passent pas »)**. Preuve : le fichier de janvier a 2 pages,
  0 caractère de texte, 1 737 tracés vectoriels et le seul bitmap est le
  logo — « Imprimer en PDF » depuis la visionneuse Pennylane dans Safari
  convertit le texte en tracés (celui d'avril, imprimé depuis le PDF Swan
  ouvert seul, garde son texte). Repli : pages rendues par pdf.js (échelle
  3) puis tesseract.js (fra + eng, modèles depuis le CDN), mots avec
  abscisse → mêmes TextLine, lignes fusionnées à ±12 px, O/0 corrigés dans
  plaques et montants, « 32.000,00 » accepté (point de milliers). Vérifié
  sur janvier (= février 13 → 28/02) : 28 lignes sur 29, écart 0,11 € = la
  ligne de frais illisible, dit par le contrôle du solde. Le dépôt
  l'indique (« lu par reconnaissance de caractères »). Dépendance ajoutée :
  tesseract.js 6 (chargée à la demande seulement).
- **TRÉSORERIE : IBAN CHERCHÉ SUR TOUT LE RELEVÉ (02/10 soir, « il y a
  deux CIC ? »)**. Preuve sur le CIC de septembre : l'IBAN est en pied de
  page (« IBAN : FR76 3004 7142 9300 0205 3370 287 »), lu seulement sur les
  relevés courts (≤ 120 lignes) → clé « 70287 » pour janvier, février, mai,
  septembre, et « 33702 » (n° de compte) pour les longs. Un seul compte
  (février se clôture à 37 201 €, mars s'ouvre à 37 201 €). L'IBAN est
  désormais cherché sur tout le texte ; vérifié : CIC juin et septembre →
  70287, les cinq autres banques inchangées. SQL donné : clé CIC = 70287.
- **TRÉSORERIE : NUMÉRO DE COMPTE LU LIGNE PAR LIGNE (02/10 soir, « j'en ai
  pas mal en erreur »)**. Constat en base après le redépôt : Revolut
  « CREVO », Pennylane « CSWNB », Caisse d'Épargne « 87BIC », Airwallex
  « 37788 », CIC tantôt « 33702 » tantôt « 70287 » : l'IBAN était lu sur le
  texte joint, la ligne suivante (« BIC REVO… », « 88 B AVENUE ») collée à
  la fin. Désormais ligne par ligne, groupes finaux en lettres retirés,
  IBAN sur la ligne suivante accepté (Swan), CIC par son n° à 11 chiffres.
  Vérifié sur les 6 relevés locaux : 72377 / 82987 / 33702 / 23411 / 69396
  / 54432. SQL de correction des clés déjà en base donné (pas de redépôt).
  Les premières lignes (masquées) sont jointes à TOUTE erreur dans la boîte.
  Reste : 10 relevés Banque Populaire Grand Ouest (format inconnu, fichier
  demandé), Revolut mai / juin « mois introuvable » (fichier demandé),
  Pennylane janvier → mars et Finom scannés (export natif demandé).
- **TRÉSORERIE : RELEVÉS D'AVANT JANVIER 2026 REFUSÉS (02/10 soir, demande
  Channing)**. TREASURY_FROM = 2026-01 : un relevé dont le mois est
  antérieur est refusé au dépôt avec un message clair, rien n'est écrit.
- **TRÉSORERIE : COMPTES PAR IBAN, DOUBLONS, ÉCARTS D'ACOMPTE, LIENS À LA
  MAIN (02/10 soir, six points de Channing)**. (1) Un relevé = (banque,
  numéro de compte, mois) : fin d'IBAN ou n° de compte lu dans le PDF
  (accountIdentity), nom du compte quand il est écrit (Shine « Compte
  principal ») ; le même relevé redéposé sous un autre nom REMPLACE (jamais
  de doublon), deux comptes d'une même banque cohabitent (Shine
  secondaire) ; SQL 20261002200000 (colonnes account_ref / account_name,
  unicité (banque, compte, mois)), repli sur (banque, mois) tant qu'il
  n'est pas collé. Suite immédiate (« ça sent le doublon ») : un relevé
  redéposé doit aussi remplacer ceux déposés AVANT le SQL (numéro de compte
  vide) — fait ; SQL de nettoyage du doublon Shine février donné ; libellé
  « Shine » sans « (compte principal) », le nom du compte vient du relevé.
  (2) Plafond silencieux : c'était le plafond PostgREST,
  levé l'après-midi ; bornes restantes 50 000 lignes de relevés / 100 000
  ailleurs, dites. (3) Écarts négatifs = ambre « à compléter » (acompte sur
  un relevé pas encore déposé), rouge seulement si payé plus ; second
  passage « tiers + complément » : une ligne achat / acompte sans dossier
  dont le tiers a déjà une ligne reliée et dont le montant comble
  exactement l'écart du dossier → même dossier. (4) Fintecture 35 500 € =
  RV667 : règle « montant unique » (montant ≥ 3 000 € porté par un seul
  dossier). (5) Lien à la main : champ REF sur toute ligne véhicule sans
  dossier (vues Véhicules et Lignes), jamais défait par le re-rapprochement,
  retirable. (6) Dates : le tableur est rangé par mois de FACTURATION, un
  véhicule facturé en juillet peut être payé en août — le rapprochement ne
  contraint pas le mois, les totaux « dossiers du mois » suivent l'onglet.
- **PLAFOND POSTGREST 1 000 LIGNES : CLASSE CORRIGÉE PARTOUT OÙ ÇA COMPTE
  (02/10 soir, constat Channing : « deuxième relevé Louwman, aucun véhicule
  disparu »)**. Mesure : le 2e relevé Louwman dit 3 917 véhicules, 2 928
  nouveaux, 50 disparus ; en base 1 039 lignes gardent leur first_seen du
  01/10, 2 928 l'ont au 02/10. Cause : PostgREST ne rend jamais plus de
  1 000 lignes quel que soit `.limit(n)` ; le worker lisait le relevé
  précédent (3 904 lignes) tronqué à 1 000 → 2 904 voitures connues prises
  pour nouvelles, first_seen_at et historique de prix écrasés ; la fenêtre
  affichait « En stock · 1000 » ; l'outil MCP était tronqué pareil. Seul
  Louwman est touché (seule grande vitrine relevée deux fois). Correctif :
  helper `pageAll` (src/lib/pageAll.ts, ordre déterministe obligatoire)
  appliqué au relevé précédent du worker, à la fenêtre de stock, aux deux
  lectures MCP du stock, et aux autres lectures qui dépassent ou dépasseront
  1 000 lignes : dossiers connus du tableur (sinon REF réinsérées en
  double), mémoire des annonces d'une étude (sinon annonces vues revenant
  en nouveautés), observations du repli médiane, mémoire validée des
  lacunes (3 417 lignes, lue tronquée depuis le début → lacunes comblées
  encore affichées), finitions connues, badges de confiance, bilans
  worker_logs et annonces d'étude dans le MCP. Réparation Louwman : SQL
  donné (first_seen_at et historique remis au 01/10 pour les 2 928 lignes ;
  63 vraiment nouvelles seront datées d'un jour trop tôt, dit à Channing).
- **TRÉSORERIE : LECTURE PAR PAGES (02/10 soir)**. Supabase ne rend jamais
  plus de 1 000 lignes par requête : avec 1 300 lignes de relevés, mai
  était tronqué en silence dans les tableaux. Lignes et dossiers lus par
  pages de 1 000 (fetchAll), plafond 50 000.
- **TRÉSORERIE : LE MOIS D'UN RELEVÉ = CELUI DE SON DERNIER MOUVEMENT
  (02/10 soir, « semble y avoir des erreurs pourtant les relevés sont bien
  lisibles »)**. Constat sur les 21 relevés déposés (compte de test passé
  admin) : aucun avertissement, tout se recoupe ; mais CIC et Caisse
  d'Épargne ouvrent sur le solde du dernier jour du mois précédent (« SOLDE
  AU 30/05 » pour juin) et CIC date parfois sa clôture au 1er du mois
  suivant → clés « 2026-05~30-30 », « 2026-04~30-01 », relevés rangés dans
  le mauvais mois de la grille et faux « manque ». Désormais le mois est
  celui du dernier mouvement ; partiel seulement si début et fin sont dans
  le même mois avec une fin avant le 28. SQL de re-clé donné pour les 21
  relevés déjà déposés.
- **TRÉSORERIE : RELEVÉ MAL LU → BOÎTE À APPRENDRE (02/10 soir, « j'ai
  ajouté les relevés, semble y avoir des erreurs pourtant les relevés sont
  bien lisibles »)**. Les tables bank_* sont admin seulement : le compte de
  test ne voit rien, le dev ne peut pas constater. Désormais chaque dépôt en
  erreur ou avec avertissements écrit un cas « bank_statement_issue »
  (fichier, banque, mois, message, avertissements ; pour un format inconnu
  les 25 premières lignes du PDF, montants masqués) — la preuve arrive
  seule, sans redemander le fichier. Le cas se lit dans la boîte.
- **TRÉSORERIE : GRILLE DES RELEVÉS (02/10 soir, demande Channing : « voir
  l'ensemble des relevés ajoutés pour voir ce qu'il manque »)**. Vue
  « Relevés » : banques × mois depuis janvier 2026 (ou le premier relevé
  déposé) jusqu'au mois courant ; case verte = relevé (lignes, soldes,
  avertissements au survol, suppression), « manque » en ambre quand la
  banque a des relevés avant et rien pour ce mois (mois en cours exclu),
  relevé partiel affiché avec ses jours. Compteur des mois manquants en
  tête de l'onglet.
- **TRÉSORERIE : QUATRE BANQUES DE PLUS (02/10 soir, « d'autres relevés
  dont les écritures sont à intégrer »)**. Shine (compte principal : un
  mouvement = un paquet de lignes serrées autour de la date, type et
  libellé débordant au-dessus et en dessous ; Débit / Crédit par
  l'abscisse du montant), Pennylane / Swan (une ligne par mouvement,
  colonnes Crédit puis Débit toutes deux présentes), CIC (ligne date +
  ligne de détail dessous, marques de marge « 0 » / « X » ignorées,
  Débit / Crédit par abscisse), Caisse d'Épargne (signe + / −, VIN coupé
  par le retour à la ligne recollé). Les lignes de pdf.js portent
  désormais page, hauteur et abscisse des fragments (TextLine). Finom :
  PDF scanné sans texte → refus avec consigne (exporter en PDF natif ou
  CSV). Vérifié : les 9 relevés lisibles se recoupent au centime ; 91 / 102
  lignes véhicule reliées (plaque, REF, VIN, facture, et deux repli
  nouveaux : montant exact + modèle cité, montant exact + client cité dans
  les notes du dossier). Catégories ajoutées : hébergement, salaires.
- **TABLEUR : IMPORT DEPUIS JANVIER + LIGNES INCOHÉRENTES (02/10)**.
  sinceMonth 2026-01 collé par Channing : 183 ventes créées en un passage,
  273 dossiers, commission HT cumulée 376 k€ depuis janvier (« plus de
  300 000 € » confirmé sur le papier). Classe trouvée : l'onglet JANVIER
  2026 contient un bloc dont l'en-tête diffère → 6 lignes (I080, S231,
  S423, YC696, Y802, Y158) avec « prix achat » 175 € et « véhicule »
  FILLINGE. Désormais un achat sous 20 % de la vente n'est pas écrit (ni
  achat, ni vente, ni frais ; la commission HT reste) et le cas va dans la
  boîte avec l'en-tête du bloc en preuve (sheet_row_incoherent). Suite
  (02/10 soir, « j'avais des erreurs dans le sheet (brouillon) ») : l'en-tête
  était normal, c'étaient des cellules décalées sur un brouillon laissé À
  CÔTÉ des lignes corrigées → la synchro lisait les deux. Désormais la
  ligne cohérente d'une REF gagne, le brouillon est ignoré et le cas se
  ferme seul. Dégât mesuré sur les 6 dossiers : frais HT remplis avec la
  valeur de la commission (fees = commission_ht) et notes du brouillon ;
  frais réels retrouvés par (vente − achat) / 1,2 − commission HT, égaux
  au centime aux valeurs décalées du brouillon (850,25 ; 1 216,33 ;
  1 466,67 ; 907,78 ; 1 415,63 ; 1 196,36) → SQL de réparation donné.
- **STOCK DES CONCESSIONS : BYMYCAR LU (JSON-LD IMBRIQUÉ) + GARDE-FOU
  RÉPARÉ (02/10, constat Channing : « pour la vitrine bymycar il trouve
  rien »)**. Preuve : bymycar.fr/voiture-occasion porte un JSON-LD
  CollectionPage → mainEntity → ItemList de Car (le lecteur n'acceptait
  qu'un ItemList en tête de bloc → 0 item) ; numberOfItems = 24 = taille
  de page, le vrai total est dans la page (« 6489 véhicules correspondent
  à votre recherche »), 271 pages de 24 (?page=N ; limit / perPage /
  itemsPerPage / nb / size ignorés, sondés). Km, carburant, prix,
  disponibilité dans le JSON-LD ; année dans l'URL (-occasion-2023-),
  modelDate « 1970 » = bouche-trou ignoré ; nom « Q3 Sportback … - 1970 »
  nettoyé et préfixé de la marque. Deuxième classe : le garde-fou « relevé
  vide » ne tirait pas (total inconnu replié sur 0 = « le site annonce 0 »)
  → champ `declared` (total annoncé par le site, null = inconnu) sur tous
  les fournisseurs, seul declared === 0 vaut stock vide. Plafond de pages
  calculé depuis le total (≤ 400) au lieu de 150. Troisième classe : une
  page en échec arrêtait la lecture SANS LE DIRE (Century lu à 986 / 1 189
  en test) → relecture une fois après pause, sinon avertissement « relevé
  partiel » ; un 404 après la dernière page est une fin normale. Vérifié en
  local : BYMYCAR 6 489 / 6 489 en 271 pages (12 min 48, prix 6 489, km
  6 476, année 6 489, carburant 6 482) ; Century 1 176 / 1 189 en 101
  pages (1 143 au relevé du 01/10).
- **CONTACTS EN DOUBLON : CAUSE, MENU DÉDOUBLONNÉ, FUSION SQL (02/10, constat
  Channing : « pourquoi j'ai autant de doublons dans les contacts ? »)**.
  Mesure en base : 65 contacts, 11 groupes au contenu strictement identique
  (type, noms, téléphone, e-mail, SIREN, adresse, CP, ville), 28 lignes de
  trop (LE PAGE / METAIS ×6, ROUDIER ×6, VERNAELDE ×5, PILON ×4, RAMON ×4,
  EHRET ×3, MAINGRET ×3, DANEAU, MILLOT / RATHQUEBER, ESSALHI, GHEZALI ×2),
  chaque groupe créé dans la même minute, toutes avant le 26/09. Classe : la
  sauvegarde du dossier insérait un nouveau contact à chaque passage ;
  corrigée le 26/09 (sameContactIdentity → mise à jour, jamais d'insertion),
  aucun doublon depuis. Livré : (1) les menus déroulants des parties du
  dossier ne montrent qu'UNE entrée par identité (le plus ancien, ou celui
  déjà choisi), triée par nom ; (2) SQL 20261002140000_contacts_dedupe :
  survivant = plus ancien, dossiers (6 colonnes de transactions_admin) et
  pièces (contact_documents) repointés AVANT suppression, groupes au contenu
  différent laissés tels quels, contrôle final en booléen. Simulé sur
  l'export réel : 28 supprimées, 37 restantes. Vérification après collage :
  aucun dossier ne pointe vers une ligne absente.
- **STOCK DES CONCESSIONS : SITE DERRIÈRE CLOUDFLARE → ZYTE (02/10, constat
  Channing sur Vallei Auto Groep : « page du stock : HTTP 403 »)**. Preuve :
  en-tête cf-mitigated: challenge et page « Just a moment… » quels que
  soient les en-têtes envoyés. Repli dans getText : sur 403/503 de défi, la
  page est demandée à Zyte (débloqueur brut, puis navigateur), chaque appel
  compté et dit dans le bilan du relevé (« n page(s) lue(s) via Zyte —
  relevé payant ») ; arrêt immédiat si Zyte répond 401/402/403 (compte).
  Si Zyte ne rend pas la page non plus : cas « dealer_site_blocked » dans la
  boîte (actor dev). Non testable ici (pas de clé Zyte en local) : à
  vérifier par un « Premier relevé » de Vallei après déploiement.
- **BOÎTE À APPRENDRE : PON CENTER ET MENGELERS RECONNUS (02/10, « nouvelles
  vitrines à corriger dans la boîte »)**. Deux familles de plus, sur preuve :
  (7) « dmapi » — Pon Center : data-vehicle-overview porte dmUpdateUrl
  (api.datamotive.nl/…/vehicle-list/3188) et dmFilterSetId ; GET avec
  filterId, page, pageSize=48 (plafond du service, « Page size mag niet
  groter zijn dan 48 »), sort, et vehicleState[used]=1 quand la page
  demande les occasions (format trouvé par sondes : vehicleState[]=used
  rend 0, vehicleState=used ignore le filtre) ; fiche = /p/<slug> (lu dans
  le chunk VehicleOverview) ; prix = prices.purchase.value. Ni km, ni
  année, ni plaque en liste (même limite que Century). Vérifié : 647 / 647
  occasions (614 neuves exclues), 14 pages en 11 s. (8) « cartelcaw » —
  Mengelers (client Cartel CAW de uname-it) : pages rendues, cartes
  productList__item (titre, version, année · km · énergie · boîte, prix
  « € 25.950,- », lien avec _occasion_ / _demo_ / _nieuw_ et plaque),
  max=96 et pagina=N (trouvé par sondes : page / offset ignorés), total
  dans la page. Vérifié : 685 / 685, 9 pages en 11 s, 22 sur demande ;
  126 sans plaque = les neufs que leur page « occasions » affiche aussi.
  Classe au passage : num() lisait « 25.950,- » comme NaN (le « ,- »
  néerlandais) → prix null partout ; corrigé pour tous les fournisseurs.
  Les deux cas se fermeront seuls au prochain relevé réussi.
- **TÂCHES PAR UTILISATEUR (02/10, demande Channing : « une interface dans
  l'accueil pour chaque utilisateur où je pourrai leur donner des tâches via
  la boîte admin »)**. Table `user_tasks` (assignee, créateur, clé stable,
  titre, note, lien, statut, vue le, faite le ; RLS : chacun voit les
  siennes, l'admin tout ; création et suppression admin ; validation par la
  personne ou l'admin) — migration 20261002120000, qui insère aussi les 6
  lacunes réelles de campagne dans la liste de Channing (quoi fournir +
  lien de la page en échec). Boîte à apprendre : panneau « Confier une
  tâche » (compte, tâche, note, lien) + liste de toutes les tâches par
  compte (à faire / faites, « pas encore vue », supprimer) ; bouton
  « Confier à… » sur chaque cas ouvert, prérempli (ex. client du tableur →
  « à créer dans les contacts »). Accueil : carte « Mes tâches » en tête
  (coche = validée, faites visibles 7 jours barrées, lien « Ouvrir »
  interne ou externe) ; pastille ambre sur « Accueil » dans l'en-tête,
  relue toutes les 60 s, à chaque navigation et au retour sur l'onglet.
  Au passage : tableur, un client d'un seul mot (≥ 5 lettres) porté par UN
  SEUL contact est rattaché (ligne RV464 « LOUWMAN » → LOUWMAN OCCASION
  CENTER B.V). Vérifié : colonnes actor / link bien en base (SQL du 02/10
  collé) ; crédits Anthropic laissés tels quels (décision Channing).
- **BOÎTE À APPRENDRE : PREMIÈRE TOURNÉE DE CORRECTIONS (02/10, demande
  Channing : « que peux-tu régler là ? »)**. Contenu lu en base : 1 vitrine
  inconnue (Louwman), 1 service bloqué (crédits Anthropic), 7 lignes du
  tableur non rapprochées, 0 signalement, 241 lacunes de campagne (10
  dernières campagnes). Réglé par CLASSE : (1) 146 lacunes « 0/35 annonces
  = CLASSE CLA » — la confirmation du modèle structuré exigeait l'égalité
  de famille ; les sites structurent la VERSION (« CLA 200 », « E 220 d »,
  « 745 », « NX 300h », « EQV 300 », « 2 Serie Gran Coupé ») →
  modelPrefixMatches (même clé, ou clé d'étude suivie d'un chiffre, ou
  série à un chiffre) + structuredModelMatches des études, passés en juge
  par annonce à confirmStructuredLabel — 16 vecteurs ; (2) 88 lacunes
  Mercedes « X-CLASS » : même classe ; (3) 3 lacunes TESLA « MODEL » :
  modèle générique, masquées (identité v4) ; (4) lacunes déjà comblées en
  mémoire masquées ; (5) bouton « Re-tester les n lacunes en campagne »
  (plan explicite, celles qui se confirment écrivent la mémoire et
  disparaissent) ; (6) tableur : rapprochement TOLÉRANT des clients
  (formes juridiques retirées, jetons du tableur tous présents dans UN
  SEUL contact) — règle VAN EKRIS MIJDRECHT, BELLON MOTORSPORT, LOUWMAN
  OCCASION CENTER (3 des 7), jamais de devinette à deux candidats ;
  (7) Louwman : 6e fournisseur « cmsms » (CMS Made Simple, module
  Occasions : POST ajaxDoAdvancedSearch, 24 cartes par page, data-* du
  favAuto, texte « 2026 · Electra · 852 km », plafond 250 pages) — vérifié
  en direct : 3 904 / 3 908, 164 pages en 95 s, 99 réservées, 68 attendues,
  0 manquant. Reste à Channing : recharger les crédits Anthropic ;
  créer le contact MUSTIÈRE AUTOMOBILES (3 lignes) et « LOUWMAN » seul (1
  jeton, 2 contacts possibles) ; cliquer « Re-tester » ; relever Louwman
  (ferme son cas seul). Restent côté dev : BLOCKET X3 carburant illisible,
  JOFOGAS année non structurée, 3 slugs AutoScout FR, 2 slugs Bilbasen.
- **BOÎTE À APPRENDRE : TOUT CE QUI ATTEND UNE CORRECTION (02/10, décision
  Channing : « tout ce qui peut nécessiter une action de correction va dans
  la boîte, y compris les signalements »)**. Règle : un cas entre quand ADA
  a buté ET sait dire quoi faire ensuite ; un cas par sujet (kind + key),
  compté ; jamais les erreurs passagères ni les journaux. Deux champs :
  `actor` (equipe | dev) et `link` (où aller) — migration 20261002100000,
  avec droit d'écriture pour les comptes connectés. Module worker
  `learningBox.ts` (recordLearningCase + resolveLearningCase : un cas se
  ferme SEUL quand la réalité l'a réglé). Familles branchées :
  dealer_site_unknown (dev, fermé par un relevé réussi) ; dealer_scan_empty
  (dev, idem) ; service_blocked zyte 401/402/403 (equipe) et
  anthropic_credits veille (equipe) ; site_failing = site ✗ sur ≥ 3 études
  le même matin (dev, fermé un matin sans échec) ; sheet_row_unmatched =
  client du tableur introuvable (equipe, fermé quand rattaché) ;
  mail_failed (equipe) ; offer_file_unparsed depuis la page Offres (dev :
  0 véhicule ou ni marque / modèle / VIN, ou fichier illisible). Lus sans
  être copiés : signalements (ada_feedback, capture visible, Fait écrit
  dans leur table) et lacunes de campagne des 10 dernières campagnes
  (Fait = resolved_at de l'item). Boîte : filtres Équipe / Développement,
  bouton « Ouvrir » vers la page, pastille de l'en-tête toutes sources. MCP
  learning_cases rend actor et link. Au passage : la fenêtre Stock garde
  l'échec du dernier relevé affiché jusqu'à sa fermeture (constat Channing
  sur Louwman : le message disparaissait, effacé par le rechargement).
  Louwman (www.louwman.nl) est dans la boîte, vu 2 fois, sans indice
  technique : à sonder.
- **BOÎTE À APPRENDRE : ACCÈS ADMIN DANS L'EN-TÊTE (01/10, demande Channing :
  « un accès spécial admin parmi ces options »)**. Icône « chapeau de
  diplômé » entre le Truth Center et la télémétrie, admin seul, avec la
  pastille du nombre de cas ouverts (relue toutes les 60 s et à chaque
  navigation) ; page `/apprendre` dédiée (même contenu que l'onglet du
  Centre de vérité, réservée à l'admin). Table absente → pas de pastille.
- **BOÎTE À APPRENDRE + 5e FOURNISSEUR « dvapi » (HEDIN) (01/10, demande
  Channing : « ajoute ce type de vitrine ; et pour toute vitrine inconnue,
  un endroit où tu les enregistres pour les traiter ensemble »)**. Hedin
  Automotive : même famille que Auto Smeeing (items dvnl) mais servie par
  une API JSON `data-update-url="/voorraad-api/vehiclelist/76/vehicles.json"`
  (limit=100&page=N, pages.total, count) ; mapping dvnl factorisé
  (dvItemToVehicle) + statuts verkocht / verwacht / gereserveerd en
  attributs. Vérifié en direct : 4 376 / 4 380, 44 pages en 37 s, 20
  réservées, 11 attendues, 1 sur demande, 0 avertissement (4 doublons de
  numéro Hexon, 70 sans plaque). BOÎTE À APPRENDRE : table `learning_cases`
  (kind + key uniques, seen_count, detail, status open / done / ignored,
  resolution) ; le worker y enregistre une vitrine non reconnue avec l'hôte,
  le titre de la page et les indices techniques repérés (wordpress, nextjs,
  nuxt, drupal, typesense, algolia, hexon, dvnl-media, iframe…), et le
  message du relevé le dit (« vitrine enregistrée dans la boîte à
  apprendre ») ; Centre de vérité → onglet « À apprendre » (compte, liste,
  Fait avec résolution / Ignorer / Rouvrir) ; outil MCP `learning_cases`
  (0.5.0, 14 outils) pour qu'une session Claude prépare les adaptateurs.
  Différent de la boîte noire technique (worker_logs). Vérifié :
  vakgarage.nl → « non reconnu — indices : hexon, dvnl-media, iframe ».
  Garde-fou au passage (constat Van Mossel : reconnu datamotive, 0
  véhicule) : un relevé vide sur un site reconnu n'écrit rien et ne marque
  rien disparu — Van Mossel à revoir (cas pour la boîte). SQL à coller :
  migration 20261001170000.
- **STOCK DES CONCESSIONS : SUIVI EN ARRIÈRE-PLAN + INDICATEUR (01/10, demande
  Channing : « si je vais faire autre chose je ne vois plus la recherche se
  faire ; il faut un indicateur et maintenir le relevé même si on ferme la
  page »)**. Le relevé tournait déjà sur le worker, mais son SUIVI vivait
  dans la fenêtre : fermée, plus rien ne l'observait ni n'affichait le
  résultat. Désormais le suivi vit dans le service (startDealerScan /
  subscribeDealerScans / takeDealerScanOutcome, même mécanique que
  l'extraction de photos des négociations) : fermer la fenêtre ou changer
  de page n'arrête rien ; la carte affiche « relevé en cours… » sur la
  ligne et la fiche du contact, plus une ligne d'ensemble au-dessus de la
  liste ; la fenêtre rouverte retrouve l'état, reçoit le bilan et se
  recharge. Page RECHARGÉE pendant le relevé : la table network_stock_runs
  (status running, lancé il y a < 20 min) est relue toutes les 10 s par la
  carte et 5 s par la fenêtre jusqu'à la fin — le relevé lui-même n'a
  jamais dépendu du navigateur. Message dans la fenêtre : « tu peux fermer
  cette fenêtre ou changer de page ».
- **CARTE : « RELEVÉS » ≠ « DÉCLARÉS » (01/10, constat Channing : « les
  stocks affichés ne correspondent pas aux stocks réels »)**. Classe : la
  liste et la fiche affichaient « n en stock » pour deux choses différentes
  — la MESURE du worker (stock_total mis à jour par un relevé) et la
  DÉCLARATION saisie à la main le 07/09 (Broekhuis 114, Century 26, Emil
  Frey 119…), indiscernables. Désormais la carte lit le dernier relevé
  réussi par contact (network_stock_runs) : « 4 698 relevés le 01/10 » en
  vert avec la date et le fournisseur, sinon « 114 déclarés » en gris avec
  l'explication au survol ; rien sans donnée. Fermer la fenêtre « Stock
  relevé » recharge la carte. Les chiffres déclarés restent modifiables sur
  la fiche ; seul un relevé les remplace à l'affichage.
- **STOCK DES CONCESSIONS : MOUVEMENTS DE PRIX PAR VÉHICULE (01/10 soir,
  demande Channing : « enregistrer pour chaque véhicule les baisses, pour
  voir quand ils vendent s'ils ont dû baisser ou non »)**. Colonnes
  `price_first` (premier prix vu) et `price_history` (chaque prix daté, du
  premier au courant) sur network_stock_vehicles ; le worker ajoute une
  entrée à chaque changement, reconstruit l'historique des lignes d'avant
  depuis price_prev / price, et écrit sans les colonnes tant que le SQL
  n'est pas collé (colonne absente lue dans le message PostgREST, retirée,
  réessai ; avertissement dans le bilan). Fenêtre : sous le prix, le chemin
  « 32 900 → 31 500 → 29 900  −3 000 € (−9,1 %, 2 baisses) » ; onglet
  « Prix bougé depuis l'arrivée » (toute la vie de l'annonce, plus
  seulement le dernier relevé) ; en-tête « n/m disparus avaient baissé
  (baisse médiane x %) ». MCP dealer_stock : priceFirst, priceHistory,
  priceDrops, priceRaises, priceDelta(Pct) par véhicule, goneWithPriceDrops
  par concession. Vérifié : 5 vecteurs (historique, repli price_prev, sans
  mouvement, hausse puis baisse, sans prix). SQL à coller : migration
  20261001150000. Décision Channing : Broekhuis reste sur l'occasion (pas
  de tri du neuf pour l'instant).
- **STOCK DES CONCESSIONS : 4e FOURNISSEUR « listerpage » — BROEKHUIS GROEP
  (01/10, constat Channing : « site vitrine non reconnu »)**. Preuve : la
  page HTML ne contient aucune annonce ; le stock vient d'un POST JSON sur
  l'URL `listerpage.ajax_url` des drupalSettings (corps facets / search /
  geo_search / sort / pager lu dans listerpage.min.js), 72 par page, pager
  {total, pages}. Détection : `"listerpage":{…"ajax_url"…}` dans la page.
  Lecture : facettes imposées par la page (status = Gebruikt + Demo via
  l'alias d'URL → champ de facette), tri repris de l'URL, id = ecommerce.
  item_id, marque / modèle = ecommerce.item_brand / item_variant, prix =
  product.price.price, statut = product.status.label (« Op voorraad »,
  « Verwacht » → attendue, « Verkocht » → vendue), specs → km (format
  kilometerstand), année, boîte, énergie ; pas de plaque ni de VIN en
  liste ; les 2 lignes vides par page (bannières) ignorées. Vérifié en
  direct : 4 698 / 4 698 véhicules, 68 pages en 101 s, 0 avertissement,
  144 attendues, 56 vendues, 0 manquant sur prix / km / année / marque /
  modèle. C'est un GROUPE (toutes les concessions Broekhuis) : le diff
  reste utile, la vélocité par site non.
- **STOCK DES CONCESSIONS : PLUS JAMAIS « 0 € » — STATUT D'ANNONCE (01/10,
  constat Channing sur Auto Smeeing : Audi A1 « Op aanvraag » / « Binnenkort
  verwacht » à 0 € dans le relevé)**. Classe : un prix absent était écrit 0
  et affiché 0 €, et il entrait dans les médianes de l'outil MCP. Désormais,
  sur les TROIS fournisseurs : prix ≤ 0 → null, et une colonne `status`
  dit pourquoi — price_on_request (« op aanvraag »), expected (« binnenkort
  verwacht », schema.org PreOrder), reserved (« gereserveerd », attribut ou
  sticker dvnl), sold (« verkocht », SoldOut) ; null = en vente. dvnl :
  attribut gereserveerd / enrichedValues.reserved / sticker ≠ Beschikbaar ;
  datamotive : offers.availability ; autodata : mots de la carte. Fenêtre :
  pastille « sur demande / attendue / réservée / vendue » à la place du
  prix, compteur « n annonces sans prix affiché » en pied, écart de prix
  jamais calculé contre un 0 ; MCP dealer_stock : price null + status,
  médianes sur prix > 0 seulement. Colonne absente (SQL pas collé) → le
  relevé écrit sans statut et le dit dans les avertissements. Vérifié en
  direct sur Auto Smeeing : 907 véhicules, 0 à zéro, les sans-prix sortent
  en price_on_request. SQL à coller : migration 20261001120000 (ajoute la
  colonne, passe les 0 € déjà relevés à null + sur demande).
- **STOCK DES CONCESSIONS : « null value in column first_seen_at » AU RELEVÉ
  (01/10, constat Channing sur Krimpenerwaard)**. Classe : l'upsert groupé
  posait first_seen_at seulement sur les véhicules nouveaux et price_prev
  seulement sur les prix changés ; PostgREST prend l'UNION des clés du lot,
  une clé absente sur une ligne y vaut null. Les deux relevés du 30/09
  passaient parce que leurs lots étaient homogènes (tout nouveau, puis tout
  connu) ; le premier lot MIXTE (arrivages + stock connu) mettait
  first_seen_at à null sur les connus. Désormais chaque ligne porte les
  mêmes clés : first_seen_at gardée (ou posée), price_prev gardée (ou
  remplacée par le prix d'avant quand il change).
- **IDENTITÉ MODÈLE v4 : UNE LETTRE SEULE N'EST PAS UNE GÉNÉRATION (01/10,
  constat Channing : campagne « Model x » sur 17 sites → 4 pages marque TESLA
  2026 ; MI sans Model X au menu)**. Classe : la clé d'identité retirait tout
  numéral romain final (« Golf IV » → « Golf ») ; « X » = 10 donc « Model X »
  → « Model », dans les TROIS copies de la règle (TS, Python des importeurs,
  SQL ada_model_key). Dégâts prouvés : référentiel Tesla importé sous
  « Model » ; mapping Marktplaats TESLA « MODEL » né d'une recherche texte
  libre « tesla model », validé « humain » 2× avec 2 relevés MI qui mélangent
  toutes les Tesla ; planificateur : le filtre « Model x » ne trouvait que ce
  combo, écarté par la preuve de marché → 0 étude précise, 4 pages marque
  (part découverte, dernière année seule) ; « Aygo X » (386 relevés, modèle
  distinct depuis 2022) fondu dans « Aygo ». Correctifs, dans l'ordre du
  plan validé : (1) règle : seuls II à IX sont retirés — ROMAN_GENERATION_RE,
  importeurs Python, ada_model_key v4 ; colonnes brand_key / model_key de
  market_listing_observations : générées → ordinaires + trigger (recalcul
  des seules lignes touchées, pas de réécriture de table) ; (2) données :
  référentiel « Model » → « Model X », « Aygo » 2022→ → « Aygo X »,
  motorisations EEA TESLA MODEL → MODELX, fichiers seed patchés ; mapping
  Marktplaats « MODEL » + 2 relevés + observations supprimés ; (3) planifi-
  cateur : un modèle tapé inconnu de la mémoire et du référentiel devient
  une HYPOTHÈSE OPÉRATEUR planifiée telle quelle (site × année × carburant)
  sur les marques cochées — sans marque cochée : tracé, et « no_plan » dit
  pourquoi ; (4) APERÇU avant lancement : « Préparer » calcule le plan côté
  worker sans rien créer (dryRun), affiche « N études : exploration /
  renforcement / pages marque / hypothèse, ~min, appels Zyte », puis
  « Confirmer » lance ; tout changement de réglage invalide l'aperçu ;
  (5) découverte de gamme sur toute la fenêtre d'années ; (6) garde-fou :
  un modèle générique (MODEL, SERIE, CLASSE… ou égal à la marque) n'entre
  plus en mémoire, ni à l'ingestion ni au centre de résolution. Vérifié :
  12 vecteurs de clé, scénario Channing rejoué → 119 études (17 sites × 2020
  à 2026, électrique), 0 étude + raison sans marque. SQL à coller :
  migration 20261001100000 (tant qu'il n'est pas collé, le MI liste Model X
  au menu mais ses observations Leboncoin restent sous l'ancienne clé).
  Vu au passage : « Clio V » et consorts ne sont plus fondus dans « Clio »
  (aucun relevé concerné aujourd'hui).
- **NÉGOCIATIONS : PHOTOS DEPUIS UN PDF (01/10, demande Channing avec un
  dossier d'exemple : Toyota Yaris Cross Trail, 43 pages, une photo
  1066 × 800 par page)**. « Ajouter des photos » accepte maintenant aussi un
  PDF : chaque page est rendue dans le navigateur (pdf.js, build legacy
  avec polyfills — le build moderne exige Safari 17.4+), exportée en JPEG
  (plus grand côté 1 600 px, jamais sous la taille native, fond blanc) et
  envoyée comme une photo ajoutée à la main, dans l'ordre du PDF, enregistrée
  page après page (une coupure ne perd pas ce qui est fait) ; le bouton
  affiche « page 12/43 » puis « envoi 12/43 ». PDF mixte (texte, scans) :
  chaque page devient une photo, à retirer si inutile ; masquage et rognage
  existants pour le bandeau Leboncoin ou le logo vendeur. pdf.js chargé à
  la demande (module séparé de 514 ko, rien tant qu'on n'ajoute pas de
  PDF). Vérifié sur le PDF fourni dans Chromium : 43 pages en 4,4 s,
  1 600 × 1 201 chacune, 11,5 Mo au total, page 1 = la Yaris Cross.
- **OFFRES : EXCEL MIS EN FORME (30/09, constat Channing sur l'offre Allemagne
  pour un client : « les lignes se chevauchent »)**. L'export SheetJS
  communautaire n'écrit aucun style : textes longs (version, rapport) ni à
  la ligne ni bornés, hauteurs par défaut, rien pour distinguer l'en-tête.
  Passage à xlsx-js-style (même API + styles) : titres fusionnés sur la
  largeur, en-tête gras sur fond sombre, retour à la ligne sur véhicule /
  motorisation / version / couleur / rapport avec hauteur de ligne calculée
  (≤ 6 lignes), lignes alternées, bordures fines, prix « 12 600 € » et km
  formatés, prix de vente en gras, rapport DEKRA en lien cliquable, filtre
  automatique sur l'en-tête ; même traitement sur « Caractéristiques ».
  Vérifié à la relecture du fichier produit (fusions, hauteurs, styles,
  liens). Volets figés non supportés par la bibliothèque.
- **OFFRES : « A6 AVANT » SORTAIT EN UTILITAIRE (30/09, constat Channing sur
  le PDF)**. Classe : la carrosserie était déduite par « contient » — « van »
  se trouvait dans « Avant ». Mots entiers seulement ; breaks reconnus par
  leurs noms de marque (Avant, Variant, Touring, Sports Tourer, SW, ST,
  Sportbrake, Shooting Brake, allroad…) ; utilitaires par mots et modèles
  sans équivoque (fourgon, cargo, L1H1, Transit, Trafic, Sprinter,
  Ducato…). Sportback = voiture. Même règle pour le PDF et l'Excel.
- **OFFRES : FICHIER ITALIEN AUDI A6 / Q6 E-TRON (30/09, demande Channing
  « apprends à ADA à traiter cette liste, toutes les data »)**. Avant : 58
  véhicules lus mais VIN perdu (« N° Telaio » ignoré), énergie vide
  (e-tron), marque « A6 » sans référentiel, lieu et conditions ignorés.
  Corrigé (classe) : synonymes italiens dans les règles d'en-tête (telaio,
  targa, immatricolazione, colore, cambio, danni, prezzo, potenza, sede,
  IVA, marca, modello, versione…) ; titre de bloc « MARQUE modèle (n
  units) » lu : marque, indice de modèle (A6 e-tron plutôt que A6 quand le
  référentiel le connaît) et compte d'unités contrôlé contre les lignes
  lues (avertissement si écart) ; e-tron / ID.x / EQx = électrique, « TFSI
  e » = rechargeable ; électrique sans boîte = automatique ; « Pick-up
  location: … » hors tableau → lieu de chaque véhicule ; lignes « Terms &
  Conditions » et puces → notes de l'offre. Régression : les 4 fichiers
  reçus depuis le 22/09 lisent 100 % VIN, dates et prix.
- **TVA RÉCUPÉRABLE = DONNÉE DU DOSSIER (30/09, constat Channing : « je ne
  vois pas les * à côté de mes ventes »)**. L'astérisque ne vivait que dans
  le libellé véhicule du tableur, affiché seulement pour les dossiers sans
  fiche véhicule ; les dossiers de Channing ont tous une fiche, et sa
  feuille du tableur ne porte pas d'astérisque (vérifié en base : TRANSIT
  CUSTOM, IGNIS… sans « * »). Corrigé : colonne `vat_recoverable`
  (migration 20260930100000, reprise des « Véhicule : …* » déjà en notes),
  posée par la synchro à chaque passage (un « * » ajouté après coup est
  pris), case « TVA récupérable » dans la fiche véhicule du dossier, badge
  « TVA* » dans la liste quelle que soit l'origine du nom. Sans le SQL :
  enregistrement sans la colonne, liste sans le badge.
- **MCP : OFFRES, TABLEAU ÉDITÉ, CARTE DU RÉSEAU (29/09, demande Channing)**.
  Trois outils lecture seule ajoutés au connecteur ChatGPT (`ada-mcp`,
  v0.3.0) : `list_offers` (offres fournisseur, règle de prix, comptes),
  `get_offer` (tableau des véhicules avec prix fournisseur HT / TTC, TVA
  récupérable et notre prix HT, relevé « où vendre » par lot et pays),
  `network_contacts` (carte : coordonnées GPS, téléphone, e-mail, relation,
  volumes, fiabilité, modèles travaillés). Le service lit avec la clé
  service : la fermeture des accès anonymes du 27/09 ne le touche pas.
  Redéploiement Railway du service ada-mcp au push (branche de prod).
- **CHANTIER E-MAILS — ÉTAPE 3 : E-MAIL 1 À L'ACHETEUR VIA GMAIL (29/09)**.
  Table `dossier_emails` (migration 20260929100000) = journal + file : le
  front dépose « queued » (destinataire, objet, texte, pièces = dernier
  certificat de cession généré + pièces du dossier cochées, expéditeur =
  compte connecté), le worker (`mailer.ts`, poll 20 s) envoie par l'API
  Gmail AU NOM de l'expéditeur (JWT du compte de service avec `sub`,
  droit gmail.send) et note « sent » (id + thread Gmail) ou « failed » avec
  la raison Google. Bloc « Envoyer les cessions à l'acheteur » côté vente,
  case « à moi-même pour tester », journal sous le bloc. PRÉREQUIS
  CHANNING : Google Admin → Sécurité → Contrôle des API → Délégation au
  niveau du domaine → ajouter le client_id du compte de service (journalisé
  au boot du worker, ligne `[MAIL]`) avec le droit
  https://www.googleapis.com/auth/gmail.send. Sans ça : « failed —
  délégation domaine non accordée ». Étape 2 (signature + tampon) reste à
  faire ; étape 4 (pack prestataire) réutilise le même bloc ; étape 5
  (retours) lira le thread Gmail (gmail_thread_id conservé).
- **MC EXPORT JAMAIS CONTREPARTIE, CO-TITULAIRE PAR CÔTÉ (29/09, dossier
  I776 : « MC-EXPORT / RAMON YOLA » vendeur et MC Export acheteur de MC
  Export)**. Classe : la synchro du tableur passait un dossier achat en
  vente en ne changeant que le type ; l'acheteur restait MC Export (repli
  « acheteur = client » à l'ouverture) et le co-vendeur du particulier
  restait dans seller_contact_id_2. Corrigé aux quatre étages : synchro
  (bascule avec re-placement des parties : fournisseur ← vendeur, vendeur
  ← MC Export, acheteur ← client du tableur, co-vendeur effacé) ;
  ouverture (une fiche MC Export dans un slot externe vaut vide ; côté MC
  toujours MC ; co-titulaire seulement du côté externe) ; enregistrement
  (contrepartie = MC Export → null ; co-titulaire du côté MC → null) ;
  générateur (MC des deux côtés → refus explicite ; co-titulaire du côté MC
  ignoré).
- **CHANTIER E-MAILS — ÉTAPE 1 : DONNÉES PROTÉGÉES, RIEN N'EST PLUS EFFACÉ,
  PIÈCES DU DOSSIER (27/09, priorité Channing)**. Constats : 114 règles
  d'accès ouvertes au rôle anon (clé du navigateur) ; bucket admin-documents
  PUBLIC — la pièce d'identité du gérant de SaleCar se téléchargeait sans
  clé (HTTP 200, 2,2 Mo) ; purge à 30 jours de l'historique des documents.
  Livré : migration 20260927100000 (anon/public → authenticated à condition
  égale, RLS partout, bucket privé, table dossier_documents) ; URL signées
  1 h partout (`storageAccess.ts` : documents des pros, pièces, photos de
  négociations, vignettes Ventes, PDF photos, éditeurs masque/rognage —
  URL publiques en base = identifiants) ; fonction de purge supprimée ;
  section « Pièces du dossier » (types carte grise / cession achat / DA /
  cession revente / Kbis / récépissé DA / accusé DC, dépôt multiple, packs
  « prestataire » et « retours » avec les manques) ; champ e-mail sur les
  contacts. Flux acté avec les envois réels GF-922-WT : cessions à
  l'acheteur → retour signé → signature + tampon MC Export via ADA →
  pack prestataire (CG, cession achat, DA, cession revente, Kbis) → DA et
  DC renvoyées. Suite : (2) signature + tampon sur PDF ; (3) e-mail 1 via
  Gmail API (Google Workspace, compte de service existant + délégation à
  activer par Channing), journal + état du dossier ; (4) e-mail 2 pack
  prestataire ; (5) rattachement automatique des réponses par threadId.
  Résiduel à vérifier après collage : fonctions security definer
  appelables par anon (admin_*, open_space_set_photos… — toutes contrôlent
  auth.uid()).
- **FICHE OOSTENDORP RÉÉCRITE EN VAN EKRIS (26/09, constat Channing : « plus
  aucun dossier Oostendorp, trop de van Ekris »)**. Preuve : la fiche
  a5711c59, créée le 23/07 à la seconde du dossier YC507 (vente Oostendorp
  d'après le tableur), s'appelle aujourd'hui « Automobielbedrijf van Ekris
  Mijdrecht B.V » ; 41 dossiers pointent sur elle, 30 portent en notes
  « Client : AUTOGROEP OOSTENDORP », un seul (C070, Corolla du 16/09) est
  une vraie vente van Ekris ; la synchro tableur retrouvait encore une fiche
  « AUTOGROEP OOSTENDORP » le 18/09 08:40. Pas une suppression (FK ON DELETE
  SET NULL : les dossiers auraient perdu leur acheteur). CLASSE : le
  brouillon re-sélectionne la fiche du dossier précédent (correctif Louwman
  du 31/08) ; l'opérateur saisit un autre client par-dessus ; le save
  mettait à jour la fiche sélectionnée avec le nouveau nom. Corrigé :
  `sameContactIdentity` — une fiche sélectionnée n'est réécrite que si le
  formulaire porte encore son nom (adresse/SIREN libres) ; nom différent →
  bandeau ambre « elle ne sera pas modifiée », puis filet SIREN / nom + CP
  ou création. Réparation des données : migration 20260926150000 (recrée
  Oostendorp, adresse à ressaisir ; rattache les 40 dossiers, C070 reste
  van Ekris).
- **LIEU DE SIGNATURE DES CESSIONS ≠ LIEU D'ENLÈVEMENT (26/09, demande
  Channing : « le pickup location devient le lieu dans Delivery, ça a faussé
  plusieurs cessions »)**. Preuve en base : `pickup_location` porte côté
  vente « TE RÉCUPÈRE À LA GARE DE VANNES », « GARE DE BIARRITZ », « VD2L »,
  « MEAILLES »… — consignes d'enlèvement saisies côté achat, imprimées comme
  « Fait à » du certificat après bascule achat → vente (un seul champ pour
  les deux usages depuis le 21/07). Corrigé : colonne `signature_location`
  (migration 20260926160000), section unique « Date et lieu de la cession »
  (date, heure, lieu « Fait à », par défaut « Les Ponts-de-Cé ») qui seule
  nourrit certificat de cession et déclaration d'achat ; Pickup ne nourrit
  plus que la fiche d'enlèvement ; « Lieu de la vente » retiré de Delivery.
  Dossiers antérieurs : colonne vide → le siège (le lieu d'enlèvement n'est
  jamais repris). Sans le SQL : enregistrement sans la colonne + avertissement.
- **VENTES PAR COMMERCIAL (26/09, demande Channing)** : au-dessus de la
  liste, pastilles « Tous · n / Antoine · n / Channing · n / Achille · n »
  (« ANTOINE » et « Antoine » = même personne) + tri Date / Commercial /
  Client / Prix ; tableaux, historique mensuel et indicateurs suivent la
  vue ; choix mémorisé sur le navigateur.
  Suite : colonnes « Achat » et « Vente » à la place du prix unique (un
  dossier ancien range son prix unique du côté de son sens) ; véhicule du
  tableur en repli (italique) quand le dossier n'a pas encore de fiche
  véhicule.
- **MARGE HT (26/09, question Channing « les frais ne sont pas pris en
  charge ou marge TTC ? »)**. Vérifié sur 68 dossiers du tableur : la
  « commission HT » vaut (vente − achat) / 1,2 − frais HT, pour les
  véhicules en TVA sur la marge comme pour ceux à TVA récupérable (« * »
  en fin de nom : la fiscalité change, pas l'arithmétique quand les deux
  prix sont TTC à 20 %) — 54 exacts, 13 au centime près (frais arrondis),
  1 écart réel (YC784 : prix d'achat ADA 22 700 ≠ tableur). ADA calculait
  vente − achat − frais (marge TTC, frais HT). Corrigé : tuiles « Marge HT »
  = commission HT du tableur quand elle existe, sinon la même formule ;
  info-bulle « * = TVA récupérable » sur le véhicule.
- **PREMIER ÉTALON HUMAIN (14/09 soir, 23/28 lignes remplies par Channing)
  — 16 lignes exactes, 3 vrais écarts, 1 saisie erronée, 1 faux accord** :
  (1) MARKTPLAATS Ignis ADA 8 910 vs humain 9, RAV4 PHEV 1 352 vs 6 :
  l'API interne LRP ignore `l2CategoryId` (singulier) — marque ET attributs
  non appliqués, toute la catégorie autos (265 318) ; seule la requête
  texte filtrait, donc les études à mot-clé passaient et celles sans
  (Ignis, RAV4) recevaient toutes les voitures NL dans leur médiane cible
  (Ignis : 3 501 €). Prouvé et corrigé : `l2CategoryIds` (pluriel) → Ignis
  9 = 9, RAV4 6 = 6 avec les paramètres exacts d'ADA. (2) Le parseur LRP ne
  lisait ni l'année (clé constructionYear, pas year) ni le modèle : post-
  filtres année et modèle structuré fail-open sur Marktplaats → désormais
  année, km, modèle, carburant, boîte, carrosserie lus dans attributes[].
  (3) LA CENTRALE Elroq 0 = 0 : faux accord, l'humain avait recopié l'URL
  d'ADA, brand « ŠKODA » avec Š inconnu du site → diacritiques retirés.
  (4) YARIS CROSS COLLECTION / AutoScout NL : URL du RAV4 collée par erreur
  avec 0 — à ressaisir. Sportage MP 14 vs 13 : un boost, acceptable.
  Les URLs humaines AutoScout (grammaire chemin /kw_…/re_…/ft_…) donnent
  les mêmes comptes que la grammaire requête d'ADA (6=6, 4=4, 16=16, 1=1).
- **FIABILISER AVANT DE DÉVELOPPER AUTOUR (décision Channing 14/09, en
  réponse à « la fiabilité est-elle vraiment bonne ? » : mécanique fiable,
  vérité des résultats non mesurée — six défauts en sept jours, tous trouvés
  par un humain). Trois briques LIVRÉES le 14/09 :
  (1) QUATRE COMPTEURS À ZÉRO OBLIGATOIRE dans le digest du matin
  (payload.fiabilite + résumé) : sites en ✗, études « médiane inconnue »,
  dossiers url_incomplete vus le jour, URLs Marktplaats en forme morte.
  Tuiles vert/rouge en tête du Truth Center + courbe 14 jours. Le 14/09 ils
  valaient 0 / 4 / 4 / 10 ; attendus 0 / ≤4 / 0 / 0 dès la vague du 15.
  (2) CONTRÔLE DE PARAMÉTRAGE À LA SAISIE (studyChecks.ts, form Workflow) :
  bloque années/écart inversés et puissance ≥ 600 ch ; demande confirmation
  pour puissance ≥ 300 ch, finition de ≥ 3 mots ou avec cylindrée, et
  carburant hybride sur un modèle PROUVÉ classé essence par un site
  (MILD_HYBRID_AS_PETROL : Suzuki Ignis / AutoScout FR). Sans preuve, pas
  de règle. À faire : puissance maxi RÉELLE par modèle depuis les
  observations MI (la requête dépasse le timeout, index à poser).
  (3) ÉTALON HUMAIN HEBDOMADAIRE (onglet Truth Center « Étalon humain »,
  table truth_benchmarks, SQL 20260914200000) : 5 études tirées au sort par
  semaine ISO (tirage déterministe, modèles distincts, mêmes pour toute
  l'équipe), une ligne par site et par côté avec le compte ADA du dernier
  relevé (market_snapshots segment study:<id>) ; l'humain saisit son compte,
  son URL, une remarque. Rappel = min(ADA, humain) / humain ; « ADA >
  humain » compté à part (mapping trop large). Historique par semaine et par
  site. Channing fait les 5 recherches chaque semaine.
  truth_active_studies() rend désormais l'id (dossier ↔ étude exacte).
  Ajouts du soir (retour Channing) : TOUS les critères de chaque étude tirée
  affichés en puces (via truth_active_studies) ; RESCRAPE AUTOMATIQUE des 5
  études au tirage et sur bouton (RPC truth_benchmark_force_run, SQL
  20260914210000 : drapeau « Lancer maintenant » posable par tout compte,
  seulement sur une étude de l'étalon en cours), guet des relevés frais
  toutes les 15 s pendant 8 min, comptes ADA mis à jour au fil de l'eau,
  fraîcheur du relevé affichée sur chaque ligne (« il y a 12 min »).
  BOUCLE DE CORRECTION (question « comment la correction se fait-elle ? »)
  : chaque ligne enregistrée avec un écart (ADA < 90 % de l'humain, ou ADA
  > humain) ouvre d'elle-même un dossier « etalon_ecart » dans Doutes
  remarqués (RPC truth_benchmark_report, SQL 20260914220000) avec les deux
  comptes et les deux URLs ; le moteur (R-ÉTALON, truthDiagnose) compare les
  URLs — paramètre/hash/segment présent chez l'humain et absent chez ADA =
  cause candidate, URLs équivalentes = vendu entre-temps ou pagination,
  sans URL humaine = « preuve incomplète » ; l'écart résorbé referme le
  dossier. L'étalon est lisible en anon (rituel de relecture). Le rescrape
  ne dit une étude « revenue » que quand TOUS ses sites ont un relevé frais.
- **MCP V2 — EN ATTENTE (décision Channing 14/09 : « on se le garde au
  chaud, il nous faut d'abord s'assurer des résultats »)**. Quand le GO
  viendra, dans cet ordre : (1) `run_study` = relance d'une étude EXISTANTE
  par le drapeau force_requested_at (même mécanisme que « Lancer
  maintenant ») avec garde-fous : pas si dernière vague < 3 min, pas pendant
  la vague du matin, N relances/heure max, trace « via connecteur » dans
  worker_logs ; (2) `trace_listing` (URL → études qui l'ont vue / écartée,
  RPC trace_listing_url existante, lecture seule) ; (3) PAS de création
  d'étude à la voix sans confirmation explicite avec relecture des critères
  (Tucson 325 ch, finition cible à trois mots) ; (4) pas de scrape à la
  demande avant un compteur de quota Zyte lisible. Un seul jeton = pas
  d'identité par personne : OAuth avant toute écriture multi-comptes.
- **MARKTPLAATS : DÉGRAISSAGE DES URLS APPRISES (constat Channing 14/09,
  Truth Center)** : (a) le dossier « profondeur » du segment
  study:57301a51 (« YARIS CROSS COLLECTION », finition cible « 1.5 Hybrid
  Executive ») affichait les critères de « Yaris Cross Trail 2022 » —
  studyForDossier choisissait par marque/modèle ; désormais par l'id du
  segment. (b) L'URL apprise portait la facette modèle (13882) mais PAS le
  carburant (13838) que la native sait poser → « carburant non exprimé ».
  CLASSE : sur Marktplaats la native gagne dès qu'elle exprime strictement
  plus de facettes serveur que l'URL apprise (`mpFacetIds`), en plus de la
  forme morte « #q: ». (c) Suzuki Ignis ×4 et Lexus NX ×6 servis en forme
  morte « #q:suzuki+ignis » (page toutes-autos, hash jamais envoyé) faute
  de slug marque : 21 marques ajoutées à BRAND_MAP, chacune PROUVÉE en direct
  le 14/09 (/l/auto-s/<slug>/ = page marque filtrée avec facettes). Native
  Ignis désormais /l/auto-s/suzuki/q/ignis/f/hybride-elektrisch-benzine/
  13838/ (63 résultats en direct). Note : mpNormalize écrit « 1.5 » en
  « 15 » — prouvé équivalent sur le site (83 = 83), laissé tel quel.
- **CONNECTEUR MCP LECTURE SEULE (PR #1 de Channing, réécrite 14/09)** :
  la V1 faite avec ChatGPT lisait studies_v2 / study_runs (dernière ligne
  17/07) → réponses vocales fausses. Recâblée dans `ada-mcp/` sur la
  branche déployée : 9 outils sur daily_searches (+ bilan de vague depuis
  worker_logs), daily_search_hits (à traiter, leads N jours = même compte
  que la carte Équipe), negotiations + dossiers, market_snapshots,
  truth_dossiers, profiles. Transport/auth de la PR gardés (jeton dédié
  fail-closed, hôtes autorisés, service-role serveur). Fail-open sur les
  colonnes dont le SQL n'est pas collé. Testé en local (clé anon : 401 sans
  jeton, initialize, tools/list, market_prices, truth_status, ada_health).
  À FAIRE PAR CHANNING : service Railway root /ada-mcp sur la branche
  déployée ; vérifier que ChatGPT accepte un Bearer statique (sinon OAuth) ;
  fermer/recibler la PR #1 (base main = 452 commits de retard).
- **RELECTURE DES VAGUES 13-14/09 (demande Channing 14/09)** : 69/69 études
  passées les deux matins, aucun site « ✗ », seconde chance jamais
  déclenchée, Zyte 520 = 14 puis 20 (tous absorbés), AbortError 0.
  (1) /rav-4 → /rav4 persistait (2×/vague) malgré la graine du 12/09 : la
  voie MÉMOIRE réutilise l'URL humaine apprise avec son chemin d'avant le
  308. Classe : `canonicalizeAutoscoutModelPath` (graines humaines
  seulement) appliqué aux URLs apprises AS24 dans generator.ts.
  (2) AutoScout FR à 0 sur 22 études : PREUVE curl — AS24 FR classe la
  Suzuki Ignis 1.2 Dualjet Hybrid en « Essence »/« Autres », jamais
  « Hybride » : fuel=2 → 0, sans fuel → 3. Les études Ignis (×6) en
  « hybride » ne verront jamais AS24 FR ; décision Channing (carburant
  « toutes » ou essence pour les micro-hybrides). Même famille probable :
  Tucson / Sportage / RAV4 hybrides simples selon le site.
  (3) Études qui ne montrent RIEN faute de médiane cible : YARIS CROSS
  COLLECTION (trim_target « 1.5 Hybrid Executive » écarte 100 % des NL),
  TOYOTA YARIS CROSS (« PREMIÈRE »), YARIS CROSS TRAIL (« 1.5 Hybrid
  Adventure »), LEXUS NX EXECUTIVE (5 prix cibles < MEDIAN_SAMPLE 6 et
  aucune observation MI) ; HYUNDAI TUCSON ×2 : puissance mini 325 ch (erreur
  de saisie, aucun Tucson). Le bilan disait « fail-open : tout est
  montré » alors que rien ne l'est → texte corrigé.
  (4) Marktplaats « no listings via looksLikeListing » 19×/2 j sans
  incidence sur les comptes (pages sans total déclaré) — bruit à dépiler.
- **LEADS ÉQUIPE : DATE RÉELLE DE LA BAISSE** (constat Channing 12/09 : « je
  n'avais pas 19 leads à traiter ce matin »). Le compteur datait une baisse
  par last_seen_at, que le worker retouche à CHAQUE vague où l'annonce est
  revue : une baisse vieille de huit jours, déjà traitée, ressortait comme
  lead « du jour » tant que l'annonce restait en ligne (16 des 19). CLASSE :
  la date d'un événement ne doit jamais être un champ qui bouge. Colonne
  `dropped_at` posée par le worker quand la baisse fait rentrer l'annonce
  dans la boîte (fail-open sans la colonne), RPC et front datent par
  coalesce(dropped_at, first_seen_at). Un lead compte UNE fois, à la date du
  dernier événement qui l'a mis dans la boîte. Anciennes baisses : datées de
  leur première vue (transitoire). SQL : 20260912100000_leads_date_de_baisse.sql.
- **DOSSIERS DE NÉGOCIATION** (demande Channing 10/09 : « classer mes
  négociations en cours par dossiers que je nommerai selon mes besoins »).
  Table `negotiation_folders` (personnelle, RLS own, nom libre, ordre) +
  colonne `negotiations.folder_id` (on delete set null : supprimer un
  dossier ne supprime jamais une négociation, elle redevient « sans
  dossier »). Onglet Négociations : bouton « Nouveau dossier », sections
  repliables par dossier puis « Sans dossier » (état replié = localStorage),
  menu ⋯ du dossier (renommer / supprimer avec confirmation), menu ⋯ de la
  ligne → « Ranger dans un dossier » (liste, coche, « Nouveau dossier… »
  qui crée ET range). Sans dossier créé, la liste reste telle quelle.
  Fail-open : SQL non collé → pas de dossier, message explicite à la
  première écriture. SQL : 20260910140000_negociations_dossiers.sql.
- **ÉCHEC ≠ VIDE + SECONDE CHANCE** (constat Channing 10/09 : Yaris Cross
  Collection 24 900 € LBC absente de l'étude d'Antoine). Vague de 05 h :
  381 « Zyte 520 », 59 études sur 67 avec au moins un site à zéro (LBC et
  Gaspedaal surtout) — un site en échec était compté « 0 » comme un marché
  vide, sans trace ni relance. Corrigé : (1) attentes longues sur 520/429/503
  (8/20/40/60 s, un essai de plus) ; (2) ZYTE_MAX_PARALLEL 6 → 4 ;
  (3) un site en échec est marqué « ✗ » au bilan, sans snapshot ; (4) les
  études touchées repassent UNE fois en série 3 min après la vague, et le
  bilan de seconde chance est loggé. Rappel du samedi 12/09 : relire les 520
  après ces trois changements avant de toucher DAILY_CONCURRENCY.
  RE-CONTRÔLE 12/09 (rappel tenu) : Zyte 520 par vague 386 (10/09) → 24
  (11/09) → 18 (12/09), TOUS absorbés par les nouvelles attentes (aucun
  « EN ÉCHEC », aucune seconde chance déclenchée, 69/69 études passées les
  deux matins, 171 puis 175 nouvelles annonces contre 80 le 10/09) ;
  AbortError 0 depuis le 08/09. VERDICT : on ne touche ni DAILY_CONCURRENCY
  ni les heures. Trace résiduelle : /rav-4 → /rav4 encore 2×/vague (slug
  APPRIS de la taxonomie « RAV 4 » qui reprenait le dessus faute de graine
  humaine) — graine explicite rav4 → rav4 posée.
- **BADGE « À SURVEILLER » SUR TOUTES LES COROLLA (question Channing 09/09)** :
  5 dossiers « profondeur en variation » (LC, LBC, MP, Gaspedaal, AS24 NL)
  nés de la mise à jour MI du 07/09 (Corolla GR Sport 2024 break : 10-12
  annonces) comparée à l'ingestion nue du modèle (100-329) dans le même
  segment ('' ) ; chaque dossier ouvert = -15 au badge. CLASSE : une mise à
  jour MI à critères porte désormais sa clé de segment `mi:<critères>`
  (writeMarketSnapshot.segmentKey, worker/index criteriaSegmentKey) ; les
  dossiers nés du mélange avant le 09/09 sont refermés par le diagnostic
  (R2bis). Le badge remonte à la vague suivante.
- **CAS DORÉS ET DÉCISIONS DE GRAMMAIRE** (constat Channing 08/09 : six
  « Hybride rechargeable » AutoScout en échec) : un cas « auto » figé un jour
  devient un fossile quand le registre change PAR DÉCISION. Liste
  `RETIRED_GOLDEN` dans worker/truthLoop : site × libellé × raison → le cas
  est retiré à la vague suivante, son dossier golden_fail refermé avec la
  raison, et le premier passage ne le re-fige jamais. Les cas figés par un
  humain (Bibliothèque) ne sont jamais retirés automatiquement. RÈGLE : toute
  décision qui retire une capacité d'URL à un site s'inscrit dans cette liste.
- **DROITS PAR ONGLET DU WORKFLOW** (demande 07/09) : cinq droits
  `wf:etudes/resultats/archives/negociations/ventes` ; les clés historiques
  `workflow`/`ventes` sont comprises (normalizeTabs) et converties au premier
  clic dans Équipe ; le Workflow s'ouvre dès qu'un onglet est permis.
- **FINITION = POST-FILTRE DUR** (constat Channing 07/09, Corolla « GR
  Sport » : Touring Sports Design/Collection servies comme GR Sport). Cause
  de classe : les mots-clés de site (AS24 kwd, Gaspedaal trefw, LBC text)
  cherchent chaque mot séparément, et l'ancien `matchesTrim` testait chaque
  jeton en SOUS-CHAÎNE (« gr » dans « grijs », « sport » dans « Sports »).
  Nouveau `trimMatchesText` (business-logic) : suite contiguë de mots
  entiers, éclatée/tiret/collée, variantes connues (GR ⇒ Gazoo Racing).
  Appliqué aux études quotidiennes (dailySearches, toutes finitions) et au
  MI (filterListingsByStudy). Une annonce qui n'écrit pas la finition dans
  titre/description/version est ÉCARTÉE et comptée dans les logs.
- **GASPEDAAL : fiche unitaire** (constat 07/09, « Ouvrir » renvoyait la page
  de recherche #oc<id>). L'URL, la version (`uitvoering`) et la puissance
  (`vermogenKw`) viennent du flux Next de la page (detailsById) ; le lien
  est le `klikUrl` du portail « dealer » (redirection vers la fiche chez le
  vendeur, preuve tesselaarbv.nl). Effet une fois : les annonces Gaspedaal
  déjà connues changent d'URL → comptées « nouvelles » à la prochaine vague.
  À VÉRIFIER (Channing) : les autres sites dont « Ouvrir » n'ouvrirait pas
  l'annonce à l'unité.
Constaté, laissé tel quel (sain ou à décider) :
- Zyte 520 en rafale à 05 h (81 le 05/09, AS_NL + LBC) : les retries
  absorbent (50/50 études passées) mais ça coûte des requêtes. Si ça
  persiste : DAILY_CONCURRENCY=2 (env Railway), ou étaler les heures.
- LBC « page servie sans annonces » (total > 0) : soft-block, le retry
  récupère (Yaris Cross : 53 annonces au bilan). Rien à faire.
- mobile.de sert des annonces IT/NL/BE/LU/DK écartées (≤ 50/48 h) : voir si
  l'URL accepte un filtre pays (sonde à faire).
- 97 mappings « pending » d'un import CSV de mai (LBC/MP/Bilbasen) : morts,
  à purger ou à valider par les cas dorés (décision Channing).
- La Centrale « versions=gt line » rend 0 là où LBC en voit 6-12 : sonde
  impossible aujourd'hui (Zyte 520 sur lacentrale) — à refaire.

## -1quater-PROPOSÉ (03/09, en attente GO). TRAJECTOIRE DE PRIX × VÉLOCITÉ

Question Channing 03/09 (déclenchée par « 309 baisses » du digest) : « si le
véhicule sort à son premier prix affiché, ce n'est pas la même chose
qu'après neuf baisses » — les sites enregistrent-ils les baisses, et peut-on
en faire un indicateur par modèle ? Sondes vives du jour (16 sites, pages
liste ET détail, annonces dont ADA avait lui-même observé une baisse) :
- **Historique COMPLET natif** : La Centrale (page détail uniquement —
  `priceVariation.prices` : initial, current, percentage, history[],
  isDropping + `displayedAge` en jours). Absent de la liste.
- **Ancien prix dans la LISTE déjà scrapée** (coût zéro) : Leboncoin
  (attribut `old_price` par annonce, 9 sur 45 Yaris Cross ; badge « Baisse de
  prix » sur la carte), AutoScout24 tous pays (`superDeal.isEligible` +
  `oldSuperDealPrice` « € 17 990,- », badge « Prix réduit »).
- **Drapeau sans montant** : mobile.de (filtre `ao=PRICE_REDUCED`
  « Reduzierter Preis » ; la carte n'affiche pas l'ancien prix).
- **Rien d'affiché** (ADA a pourtant vu la baisse) : Bilbasen, Subito,
  Skelbiu (seulement une alerte « suivre la baisse »), Marktplaats, Blocket,
  Gaspedaal, Jófogás.
- **Date de mise en ligne** (déjà captée `published_at` : LBC, La Centrale,
  Subito, Gaspedaal, Marktplaats, Jófogás, Skelbiu) — à AJOUTER : Bilbasen
  (`publicationDate` + `lastUpdateDate`), AutoScout24
  (`createdTimestampWithOffset`, détail), mobile.de (filtre `doc` « online
  seit », pas de date par carte).
- **Ce qu'ADA sait déjà seul** : une observation par annonce et par
  passage → toute baisse vue pendant la fenêtre d'observation est déjà
  calculable (c'est ainsi que les 309 sont comptées), et la disparition
  date la sortie. Ce qui manque : les baisses ANTÉRIEURES à la première vue
  (l'ancien prix des sites comble ce trou sur LBC / AS24 / La Centrale).
Proposition (pas de code avant GO) : (1) capter `previous_price` en liste
sur LBC + AS24 (+ `published_at` Bilbasen/AS24) ; (2) table
`listing_price_paths` (une ligne par annonce : prix initial, prix courant,
nb de baisses, % cumulé, jours en ligne, sortie datée) alimentée par le
worker depuis les observations + l'ancien prix des sites ; (3) indicateur
MI par segment : « % des sorties après ≥1 baisse », « remise médiane avant
sortie », « jours médians avant 1re baisse », en croisant avec la vélocité
existante (velocityFromObservations). Aucun scrape supplémentaire, aucun
LLM. La Centrale (détail) réservée à la fiche négociations, pas au flux.

## -1ter-LIVRÉ (03/09, à éprouver). TRUTH CENTER briques 3b / 4 / 5

GO Channing 03/09 (« game changer, aucune pollution possible ? » — 3b et 5
sont en lecture seule ; 4 écrit mais verrouillé par la preuve). Migration
20260904100000 (truth_confidence, truth_digests, truth_golden). Le worker
enchaîne en fin de vague : badge → cas dorés → digest (worker/truthLoop).
- **5. Badge de confiance** par (site, pays, marque, modèle) : fraîcheur
  du dernier snapshot, profondeur honnête, URL complète (critères de
  l'étude exprimés), dossiers ouverts, cohérence inter-sites des médianes
  → score 0..100, fiable / à surveiller / douteux. Affiché sur les cartes
  d'étude (pire label + détail par site au survol).
- **4. Cas dorés** : premier passage = l'état PROUVÉ du registre figé
  (chaque valeur native, marque seule) ; rejoués à chaque vague ; un échec
  ouvre un dossier signal golden_fail ET bloque les auto-validations de
  mappings du site (validator ↔ goldenGate). Figeables depuis la
  Bibliothèque (★ sur une puce native, admin), listés dans l'onglet
  « Cas dorés ».
- **3b. Routine du matin** : un digest par jour (études passées, annonces
  nouvelles/baisses, dossiers, segments douteux, cas dorés en échec,
  erreurs Zyte/blocages, taxonomie apprise, veille légale) — panneau
  « Ce matin » du Truth Center + carte Accueil.
À ÉPROUVER sur les premières vagues avant d'ouvrir l'étage LLM (décision
Channing 03/09 : LLM après les trois briques).

## -1bis-FAIT (03/09). BIBLIOTHÈQUE par site (Truth Center, ex-« Lacunes »)

GO Channing 03/09. Le savoir d'un site à plat : registre des critères
évalué EN DIRECT **par valeur** (l'URL change quand la valeur est posée,
support = marque seule ; sous-types prouvés contre l'URL de la famille),
marques/modèles vs référentiel constructeur (filtre « Recherche
active »), santé (dictionnaire, mémoire, moisson), geste « Apprendre »
(URL humaine → critères relus par l'adaptateur → ingestion ; grammaire
PROPOSÉE tant qu'un scrape chiffré ne confirme pas).
**Lacunes trouvées par l'outil le 03/09 (à combler par URL humaine ou
grammaire) :** Gaspedaal ESSENCE (aucun segment /benzine posé) ; Leboncoin
GPL (aucun code fuel posé) ; Marktplaats MANUELLE = post-filtre (pas de
facette) ; Marktplaats hybride + MODÈLE : la reconstruction path-based ne
combine pas modèle et carburant famille (marque seule OK) — rejoint §3.
Reste : vélocité native par site (preuve par données), persistance du
statut « proposée » (aujourd'hui message seulement).

## -2. CRITÈRE CARROSSERIE (demandé Channing 27/08 — Corolla GR Sport NL)

Une étude « Corolla GR sport hybride 2022 » rend hatchback ET Touring
Sports — les deux cochent tous les critères actuels.
**LANCÉ le 30/08** : canon ADA acté par Channing = nomenclature LBC 8
types (URLs-preuves du jour : vehicle_type=4x4 + liste complète à
virgules littérales). Livré : bodyTypes.ts (canon + canonicalizeBody
multilingue), grammaire LBC au registre + détecteur + gate, migration
daily_searches.vehicle_type + observations.vehicle_type (+archive+vue),
critère au Workflow (formulaire/carte/signature doublons), post-filtre
dur worker en jeton canonique, capture dans toutes les observations.
**BOUCLÉ À LA SOURCE le 30/08 soir — 11/11 sites** (corpus complet
Channing, 5 formes de grammaire : virgules LBC, underscores La Centrale
[berline=41_42], répétition mobile.de c=/Bilbasen cartype=/Blocket
body_type= [citadine = 2 codes]/Skelbiu body[] [break=3 corrigé par le
dict sk:body], facettes hash Marktplaats f:481-488 [pose intra-liste],
segments de chemin Gaspedaal/Subito/Jófogás [multi + dans un segment]).
ORDRES DE SEGMENTS PROUVÉS PAR SCRAPE : Subito = carrosserie AVANT
carburant (/suv-fuoristrada/ibrida, l'inverse = 0) ; Gaspedaal =
carburant AVANT carrosserie (/hybride/suv, l'inverse = 0) ; Jófogás =
carburant puis carrosserie OK. Constat Jófogás : parc minuscule
(Ferrari) = segment élargi/ignoré par le site, vrai parc = filtre net.
« Société » posable sur LBC (voituresociete), La Centrale (80),
Gaspedaal (bedrijfswagen) seulement — ailleurs post-filtre (l'Utilitaire
AS24/Blocket n'en est PAS un). FILTRE MI en lecture LIVRÉ le 30/08
(Select Carrosserie strict + héritage d'URL : une observation sans type
déclaré hérite du type de la page filtrée dont elle vient — fix du
« 0 annonces NL » ; les liens de vérification du MI portent le critère).

## PRINCIPE DIRECTEUR — travail CHIRURGICAL sur les données de mapping

Acté par Channing (19/07/2026) : la qualité des données qui entrent en
mapping/market data est **notre valeur ajoutée** — chaque correction se fait
au scalpel, jamais à la hache. Concrètement :
- Ne jamais jeter ni écraser une donnée captée : on la stocke fidèlement et
  on corrige la LECTURE (canonicalisation, filtres) plutôt que de filtrer à
  l'écriture.
- Une donnée douteuse est étiquetée douteuse (confirmation champ-par-champ),
  pas supprimée ; une réparation rétroactive est scopée par un motif précis
  et réversible.
- Chaque canonicaliseur (carburant, boîte, couleur…) couvre les langues des
  sites qu'on scrape — un libellé non reconnu doit remonter en lacune,
  jamais retomber silencieusement dans une mauvaise catégorie (cf. bug
  « Electro/Gasolina » → électrique du 19/07).
- Les mappings ne s'écrivent en mémoire que confirmés par échantillon ou par
  un humain ; l'auto-correction propose, la donnée dispose.

## 0-FAIT (confirmé Channing 18/08). REFONTE DE L'INTERFACE ADA

Clos par Channing (18/08/2026) : « la refonte a déjà été faite depuis,
l'interface est bien pour le moment ». Les principes restent (composants
autonomes, signalements `ada_feedback` dépilés à chaque session).

Titre d'origine : REFONTE COMPLÈTE DE L'INTERFACE ADA (acté 19/07/2026)

Demande de Channing : revoir l'interface complète d'ADA — enchaînement propre
des pages, UI à jour et cohérente, navigation fluide entre Studies / Admin /
Link Generator / Ingestion / Historique / Market Intelligence. À traiter comme
un chantier dédié (design system, routing propre au lieu du
`window.location.reload()`, hiérarchie visuelle, densité des panneaux).
**À garder en tête pendant tout développement d'ici là** : chaque nouvel écran
doit rester simple à re-brancher dans la future structure (composants
autonomes, pas de dépendance au layout actuel). Les signalements déposés via
le bouton « Signaler » (table `ada_feedback`) nourrissent ce chantier —
les dépiler en priorité à chaque session de dev.

## 0bis. Marktplaats : le hash (#q:…|constructionYear…) n'atteint JAMAIS le serveur

Découverte majeure (logs campagne 19/07/2026) : une recherche RAV4 2024 a
renvoyé des Aygo 2017 — le fragment `#q:…|constructionYearFrom:…` est
client-side only. Le HTML servi (et son `__NEXT_DATA__`, même en mode browser
Zyte : le script SSR n'est pas réécrit par l'hydratation) contient la page
marque NON filtrée. Toutes les données Marktplaats de campagne étaient donc
non filtrées — heureusement bloquées par la confirmation (`snapshot skipped`).
Plan proposé (à valider) : passer par l'API JSON interne `lrp/api/search`
avec de VRAIS paramètres serveur (query, attributeRanges constructionYear,
l1/l2CategoryId lus du `__NEXT_DATA__` de la page marque), et apprendre les
IDs dans le dictionnaire enum. Voir discussion « plan auto-correction ».

## 0ter-FAIT (01/08). Marktplaats : hybride rechargeable filtré ET confirmable — LIVRÉ

Les trois trous sont bouchés et la RECETTE LIVE est passée : l'URL humaine
Sportage rejouée via le worker rend 7 annonces (= le site), plus 19.
Diagnostic d'origine conservé ci-dessous pour référence.

Suite directe du 0bis. L'API LRP a bien réglé le fond, mais trois trous
subsistent sur le carburant. Diagnostic complet ci-dessous — tout est prouvé,
il n'y a rien à re-chercher.

**Le cas d'essai** (URL humaine de Channing, Kia Sportage GT Line 2023) :
`/l/auto-s/kia/q/gt+line/f/sportage+hybride-elektrisch-benzine/892+13838/#f:13956|constructionYearFrom:2023|constructionYearTo:2023|mileageTo:90001`
Le site affiche **7** annonces (toutes rechargeables) ; ADA en a scrapé **19**
(hybrides complets + rechargeables). L'écart EST le bug.

**Trou 1 — la facette du hash est ignorée.** `marktplaatsFacetIds()`
(worker/scraper.ts) ne lit que le CHEMIN :
`url.match(/\/f\/[^/#?]+\/([0-9+]+)/)`. Or l'interface range le sous-type
hybride dans le HASH (`#f:13956`), pas dans le chemin. La facette est donc
perdue avant l'appel API. À corriger : lire aussi `#f:<id>` (et `|f:<id>`).
`buildLrpUrl` accepte déjà une liste libre (`attributesById[]`) — rien d'autre
à changer côté transport. **C'est le correctif à plus fort rendement : à lui
seul il ramène l'URL ci-dessus de 19 à 7.**

**Trou 2 — le générateur ne connaît pas le rechargeable.** `FUEL_FACET`
(marketplaces/marktplaats.ts) ne contient que `ELECTRIQUE → elektrisch/11756`
et `HYBRIDE → hybride-elektrisch-benzine/13838`. Rien pour `PLUG_IN_HYBRID` →
aucune facette carburant émise (URL générée nue : `f/sportage/892/`).
À faire : `PLUG_IN_HYBRID` = famille `13838` dans le CHEMIN + sous-type
`13956` dans le HASH — c'est exactement la disposition de l'URL humaine, donc
aucune invention. Idem `MILD_HYBRID → 13954`. `HYBRIDE` garde `13838` seul
(chez ADA c'est la famille, c'est déjà juste). Lire les ids depuis le
dictionnaire APPRIS en priorité, graines prouvées en repli.

**Trou 3 — le rechargeable n'est PAS confirmable au niveau annonce.** Le site
étiquette chaque annonce avec la FAMILLE (« Hybride Elektrisch/Benzine »),
jamais « plug-in » — vérifié sur des annonces dont le titre dit pourtant
« Plug-in Hybrid GT-Line ». La confirmation champ-par-champ compare donc
`PLUG_IN_HYBRID` déclaré à « Hybride Elektrisch/Benzine » observé → 0 %,
verdict « jeté », et l'URL n'est jamais mémorisée comme réutilisable. Ce sera
vrai ÉTERNELLEMENT, même une fois les trous 1 et 2 bouchés. À faire : rendre
la comparaison hiérarchique (la famille observée CONFIRME le sous-type
déclaré, elle ne le contredit pas) — le principe existe déjà dans
`fuelFilterMatches` (marketData.ts : HYBRIDE englobe phev et mild), le
réutiliser plutôt que d'en écrire un second. Corroboration possible par le
titre. Verdict cible : « retenu (famille) », pas « jeté ».

**Codes déjà appris** (moisson LRP du 30/07, et confirmés par l'URL humaine) :
```
mp:facet:fuel        Hybride Elektrisch/Benzine → 13838   (chemin)
mp:facet:hybridType  Plug-in hybride            → 13956   (hash)
                     Volledig hybride           → 13955
                     Half hybride               → 13954
```

**Critère de recette** : rejouer l'URL du cas d'essai via le worker doit
renvoyer **7** annonces, pas 19. Tant que ce n'est pas le cas, c'est raté.

**Piste pour généraliser** (pas nécessaire ici) : la sonde `[MP_LRP_TAXO]` a
montré que chaque valeur de facette porte un drapeau `isValuableForSeo` —
c'est lui qui décide chemin vs hash. Le moissonner permettrait de placer
n'importe quelle facette au bon endroit automatiquement, au lieu de le savoir
au cas par cas.

## 1-FAIT (constaté 30/08). Vocabulaire de détection carburant

Relu le 30/08 : tout ce que ce paragraphe demandait existe —
canonicalizeFuel couvre TDI/HDi/BlueHDi/dCi/CDI/CRDi/D-4D → diesel,
TSI/TFSI/VTi/PureTech/TCe/GDI/vvt-i/EcoBoost/MPI → essence,
e-Power/e:HEV/HSD → hybride, multilingue FR/NL/DA/DE/IT/ES/SV/LT/HU ;
la lacune « elektrisch » du inferFuel Marktplaats est corrigée (elektr
couvert, hybride testé avant électrique). Paragraphe d'origine :

## 1-ORIGINE. Vocabulaire de détection carburant (prioritaire dès les premières ingestions)

La confirmation carburant de la page Ingestion échouera souvent au début :
les vendeurs écrivent la motorisation ("2.0 TDI", "1.5 TSI") sans le mot
"diesel"/"essence". Enrichir les détecteurs `inferFuel` par site :

- TDI, HDi, BlueHDi, dCi, CDI, CRDi, d4d/D-4D → diesel
- TSI, TFSI, VTi, PureTech, TCe, GDI, vvt-i → essence
- e-Power, e:HEV, HSD → hybride ; kWh, autonomie/range/rækkevidde → électrique
- Attention aux langues : liste par site (FR Leboncoin, NL Marktplaats, DA Bilbasen).
- Lacune déjà constatée en smoke test : le détecteur Marktplaats cherche
  `electr` et rate le néerlandais `elektrisch` (k) — une annonce électrique
  NL sort en "indétecté".

Fichiers : `src/lib/study-core/marketplaces/{leboncoin,marktplaats,bilbasen}.ts`
(méthode `inferFuel`) + `fallbackInferFuel` dans `src/lib/study-core/ingestion.ts`.
Les événements `linkgen_ingestion_events.discarded` (raison mentionnant le
carburant) diront quels tokens manquent en priorité.

## 2. Extraction structurée des champs secondaires — Marktplaats & Bilbasen

FAIT pour Leboncoin (juillet 2026) : `ScrapedListing` porte désormais
`gearbox`, `powerDin`, `doors`, `seats`, `color`, `vehicleType` (optionnels),
extraits des attributs `__NEXT_DATA__` par le parser Leboncoin (lecteur
robuste tolérant forme tableau `[{key,value,value_label}]` ET forme objet).
La page Ingestion les confirme en méthode "structured".

FAIT AUSSI (juillet 2026) : marque + carburant confirmés en STRUCTURÉ sur
Leboncoin (attributs `brand`/`fuel` de `__NEXT_DATA__`), avec repli texte. Ça
règle les cas fréquents où le titre omet la marque ("Megane E-Tech" sans
"Renault") ou l'énergie. `canonicalizeFuel` gère FR/NL/DA + badges moteur
(TDI/TSI…) et sépare hybride vs hybride rechargeable (PHEV strict).

FAIT AUSSI (constaté 18/08) : **Marktplaats et Bilbasen** parsent désormais le
`__NEXT_DATA__` structuré en stratégie 0 (regex cards en repli). Mesuré sur
les observations du 15-18/08 : Marktplaats 1 000 obs → marque 100 %, carburant
99 %, boîte 99 % (puissance 23 % — souvent absente des annonces NL) ;
Bilbasen 760 obs → 100 % sur les quatre champs. Parité Leboncoin atteinte.

## 2bis-FAIT (par le registre unique, constaté 30/08). Génération d'URL depuis les mappings secondaires

Rendu obsolète par le REGISTRE UNIQUE des grammaires (26-30/08) :
applyVariableCriteria pose-ou-retire année, km, puissance, boîte,
carburant, finition ET carrosserie sur toute URL générée ou apprise,
sur les 11 sites, avec le gate de matrice en garde-fou. Seule la COULEUR
n'est posée nulle part (aucune URL-preuve par site — post-filtre
structuré en lecture, canonicalizeColor multilingue).

## 2ter-bis-FAIT (30/08 soir). Fiche annonce NÉGOCIATIONS : 11 sites lisibles

Constat Channing : ajout mobile.de « ne fonctionne pas du tout » (titre =
« Zugriff verweigert / Access denied »). Trois classes corrigées :
1. **Anti-bot servi en 200 pris pour l'annonce** → `isBlockedDetailPage`
   (motifs multilingues sur title+entame) + poursuite de l'escalade de
   profils au lieu d'un faux succès.
2. **Galeries** : extracteurs dédiés sondés sur pages réelles —
   mobile.de (diapos `data-testid="image-N"` → classistatic mo-1600),
   Bilbasen (`media.images`, l'ancien motif `.jpg` tronquait les
   `.jpeg?class=`), Blocket (`item/{id}/{uuid}` borné par l'id d'URL,
   le JSON-LD n'en liste que 3), Skelbiu (variante ann_3 du zoom, page
   détail SANS similaires serveur), Jófogás (620x620aspect filtré par le
   slug d'URL). La Centrale (pictures src1_5x) et LBC/AS24/Marktplaats
   déjà faits.
3. **Prix multi-devises** : les prix Bilbasen/Blocket/Jófogás étaient lus
   puis rejetés par le plafond « euro » (429 800 DKK…) → bornes de
   vraisemblance PAR DEVISE puis conversion, prix stocké EN EUR (doctrine
   études) ; Skelbiu = bloc `announcement-price` (l'ancien prix barré et
   le HT export écartés) ; mobile.de = € du titre (seul prix serveur).
   Titres : préfixes/queues éditoriaux rabotés (Subito og:title seul,
   alt de galerie mobile.de, queue | A{code} Skelbiu).
`parseListingDetailCard` = fonction PURE (bancs hors-ligne sur HTML
sondés : 6/6 titres nus, prix exacts, photos 18/11/20/20/10/15).

**RESTE À CONFIRMER — mobile.de en VIF (30/08 soir).** L'extracteur est
prouvé hors-ligne sur la vraie page (18 photos, titre complet de l'alt
galerie, 57 900 € du <title>), mais la confirmation en production n'a
pas pu aboutir : incident Zyte (erreurs 520 en rafale dès ~16:50 UTC,
visibles worker_logs) sur le profil de rendu servant mobile.de — les 6
autres sites passaient avec leurs profils. Les échecs rendent l'erreur
PROPRE (« Page d'annonce illisible », garde `isBlockedDetailPage`) au
lieu de l'ancien faux titre « Zugriff verweigert ». Éléments établis :
la garde ne fait AUCUN faux positif sur les 7 vraies pages ; une des
tentatives (17:24) a reçu une vraie page de blocage mobile.de en
tentative 3 — l'URL 460265703 avait été sur-sollicitée (~6 passages du
jour), une URL fraîche (458668438) n'a vu que des 520. À la reprise :
relancer `bench-mobile-fresh.sh` (scratchpad) sur une annonce fraîche ;
si blocage HORS incident Zyte → envisager l'escalade du profil détail
mobile.de (browser + attente, comme La Centrale).

## 2ter. Scraping détail par annonce + amélioration de la lecture (différé, acté)

Décision (juillet 2026) : on NE scrape PAS la page détail de chaque annonce à
l'ingestion (30× appels Zyte, trop coûteux/lent pour 5 contributeurs). La
finition par annonce est extraite du STRUCTURÉ de la page de résultats
(`version`/`finition` dans `__NEXT_DATA__` Leboncoin). À faire plus tard, en
mode "approfondi" EXPLICITE (pas par défaut), et seulement quand une info
manque vraiment du structuré : réutiliser `parseDetailPage`/`scrapeDetailPage`
du worker (déjà fait pour les études).

À AMÉLIORER (demandé) : la lecture/robustesse du scraping. Pistes sans accès
aux logs prod : ajouter dans le parser un log des clés d'attributs
TROUVÉES vs ATTENDUES par annonce (pour repérer un renommage de clé Leboncoin),
exposer un échantillon d'attributs bruts dans la réponse `/ingest-url` en mode
debug, et calibrer les clés (`version`, `vehicle_color`, etc.) sur un vrai
sample. Quand Channing colle un échantillon ou un log worker, on ajuste.

## 2quater. AutoScout24 — calibration parser + trim, puis mobile.de

FAIT (juillet 2026) : adaptateur **AutoScout24** (classe « lisible », patron
Leboncoin) enregistré en **6 instances pays** (FR/DE/NL/IT/ES/BE) via factory,
chacune avec son `countryCode` → alimente la comparaison multi-pays. Taxonomie
publique câblée : path `/lst/{marque}/{modèle}`, `cy`, `fregfrom/to`, `kmto`,
`fuel` (B/D/E/2/3/L/C), `gear` (A/M/S), `powerfrom`. Parser `__NEXT_DATA__`
tolérant + parser routé par hostname `autoscout24.*`. Smoke test 24/24.

RÉSOLU (juillet 2026) : « Error Pages » sur autoscout24.**be** uniquement — pas
un anti-bot (les autres pays passent). Cause : la Belgique est bilingue et exige
un **préfixe de langue** dans le path (`/fr/lst/…` ou `/nl/lst/…`) ; le bare
`/lst/…` renvoie une page d'erreur. Corrigé via `CountryCfg.pathPrefix` (BE →
`/fr`). Les domaines monolingues (.fr/.de/.nl/.it/.es) n'en ont pas besoin.
NB : le diagnostic `[AUTOSCOUT_RUNTIME]` et la détection de blocage scindée
(forts vs faibles <50 KB) restent utiles et sont conservés.

RESTE À FAIRE (quand la récolte passera) :
- **Calibrer le parser sur un vrai échantillon** : les clés `__NEXT_DATA__`
  (`props.pageProps.listings`, `vehicle.modelVersionInput`, `tracking.*`,
  `vehicleDetails[].iconName`) sont des hypothèses — AS24 est derrière
  Cloudflare, non atteignable au design. Le parser logge `first listing keys`
  et `parser_failed_on_html` : au 1er scrape Railway, lire ces logs et ajuster
  les chemins si besoin. Channing colle un lien AS24 filtré → on cale.
- **Trim non injecté dans l'URL** : AS24 n'a pas de filtre texte-libre fiable ;
  la finition est confirmée sur le texte des annonces (warning émis), pas dans
  l'URL générée. Explorer `body`/équipements si besoin plus tard.
- **PHEV vs hybride** : `fuel=2` couvre l'hybride essence ; le plug-in strict
  a un flag séparé chez AS24 (non câblé) — PHEV retombe sur `2` pour l'instant.
- **mobile.de (2.a, à suivre)** : classe ID opaque (`makeId`/`modelId`
  numériques), patron Marktplaats — marque/modèle appris à l'ingestion, pas de
  seed. Carburant (`fuels` PETROL/DIESEL/…), boîte (`transmission`), année
  (`minFirstRegistrationDate` YYYY-MM-DD), km (`maxMileage`) mappables direct.
  Option seed via harvest-worker (Zyte atteint mobile.de) si on veut amorcer.

## 2quinquies. Canonicalisation multilingue des champs enum secondaires

FAIT (juillet 2026) : `canonicalizeGearbox` (automatic/manual/semi) gère
Automatik(DE)/Automatique(FR)/Automaat(NL)/Automatic(EN) + codes (A/M/S) +
boîtes (DSG/CVT/DCT…). La confirmation boîte matche désormais en token canonique
(fini le « 0/58 jeté » sur AutoScout DE).

RESTE : **couleur** et **type de véhicule** subissent le même écart de langue
sur les sites étrangers (Schwarz≠Noir, Limousine≠Berline). Ajouter des
canonicaliseurs équivalents (tables couleur FR/DE/NL/IT/ES, carrosserie) et les
passer à `confirmStructuredLabel` comme pour la boîte. Non bloquant (ces champs
sont optionnels), mais à faire pour la parité multilingue complète.

## 3. Reconstruction d'URL path-based depuis la mémoire (Marktplaats)

L'ingestion mémorise les IDs de taxonomie Marktplaats
(`_path:model_id` → `1232`), mais `generateSearchUrlsWithMemory` ne sait
reconstruire que des URLs à templates query/hash. Écrire le reconstructeur
path-based (`/{brandSlug}/f/{...}/{ids}/`) pour exploiter ces mappings —
c'est le débouché naturel des ingestions Marktplaats.

## 4-ABSORBÉ (03/09). Découpage des clusters de facettes Marktplaats — les facettes sont désormais moissonnées UNE PAR UNE avec leur libellé (mp:facet:fuel, body, transmission… 782 entrées), l'isolement par différence d'ensembles n'a plus d'objet

Un segment d'IDs (`1232+13838`) combine plusieurs facettes. Aujourd'hui, si le
scraping ne confirme pas TOUTES les facettes d'un cluster, on jette les IDs de
facette ambigus (jamais d'attribution partielle non justifiable). Plusieurs
ingestions du même modèle avec des filtres différents permettraient d'isoler
chaque ID par différence d'ensembles — à concevoir quand il y aura du volume.

## RITUEL RÉCURRENT — dépiler les logs techniques (`worker_logs`)

Acté par Channing (21/07/2026) : en plus de la revue quotidienne de la boîte
noire (`linkgen_error_dossiers`), **vérifier de temps en temps les logs
techniques du worker** (`worker_logs` : warn/error console, rétention 14 j).
Réflexe à avoir à chaque session de dev — et systématiquement quand un
comportement étrange est signalé (campagne qui coince, blocages Cloudflare
en série, worker qui redémarre). Accès direct via `ADA_SUPABASE_URL` +
`ADA_SUPABASE_ANON_KEY` (variables de l'environnement Claude Code) ; au
21/07, l'accès réseau de l'environnement restait à ouvrir vers
`*.supabase.co` — à re-vérifier à la prochaine session ("vérifie l'accès
aux logs").

## 4sexies. Accidentées — exclusion À LA SOURCE dans les URLs (différé, acté 01/08 — RECONFIRMÉ 03/09 : « pas d'erreurs avec des accidentées pour le moment », on garde)

Le nettoyage à la LECTURE est livré (01/08) : détecteur négation-d'abord
`isDamagedVehicleText` (business-logic) branché sur le MI, les études
quotidiennes et le radar SQL — mesuré sur 187 k obs : 129 vraies accidentées
en titre, 1 422 « NON accidenté » + 88 « Unfallfrei » = saines à ne jamais
jeter. Décision Channing : « pour le moment les gens trieront d'eux-mêmes,
on améliorera plus tard ».

Reste, quand on s'y remet : exclure côté URL sur les sites qui ont un filtre
natif « sans véhicules endommagés » (AutoScout, Mobile.de au moins). Règle
d'empirisme : AUCUN paramètre écrit sans preuve — demander à Channing une URL
humaine avec le filtre coché par site, ou la valider par scrape comparatif
(même recherche avec/sans le paramètre, compter). Gain : les accidentées ne
consommeront plus de place dans les 3 pages scrapées (elles trustent le bas
du tri prix croissant).

## 4ter-ÉCARTÉ (03/09). MI différés — carte de couverture et sparklines : « j'y vois moins d'intérêt maintenant » (Channing). Conservé pour mémoire.

- **Carte de couverture** : onglet MI, grille modèle × pays colorée par
  fraîcheur du dernier snapshot, bouton « campagne sur les trous » qui
  pré-remplit le formulaire existant. Zéro nouvelle table.
- **Tendances** : sparkline médiane 8 semaines dans les cartes modèle du MI
  (flèche + % variation), courbe complète dans le panneau détail.

## 4quater-FAIT (22/07). Référentiel fenêtres de commercialisation — LIVRÉ

Base Teoalida « Cars sold in Europe » achetée et importée (3 939 générations,
211 marques, + verrous manuels Yaris Cross/Ignis/TGE). **Source of truth
~98 %** (acté Channing) → contrat FAIL-OPEN partout : un modèle absent du
référentiel n'est jamais filtré. Planificateur : années hors fenêtre
écartées + EXPANSION automatique (modèles jamais étudiés, part plafonnée à
30 % de l'exploration — la mémoire reste prioritaire). Marchés vides hors
fenêtre auto-expliqués. MI : fenêtre affichée sous les filtres.
Réimport annuel : scripts/teoalida/import_teoalida.py (mises à jour
gratuites 1 an — signaler à Teoalida les manques observés, journal des
« hors référentiel » à surveiller en revue quotidienne).

Chantier finitions inter-pays : l'ACHAT de la base « European Car
Database » Teoalida est ÉCARTÉ (décision Channing 30/08). Si le besoin de
traduction des finitions revient, la voie sera nos propres observations
par pays (linkgen_enum_mappings, lc:trim…) + clustering LLM (lot 4bis) —
sans base externe.

## 4quater. Référentiel constructeur (intervalles / motorisations / finitions)

Décision Channing (21/07) : s'appuyer sur une BASE EXTERNE FIABLE (pas
d'inférence depuis nos observations — l'indisponibilité pluriannuelle d'un
modèle existant rendrait l'absence d'annonces trompeuse). Usage : le
planificateur saute les années hors commercialisation (ex. VW Tayron avant
2024) ; les motorisations/finitions servent de dictionnaire pivot pour
croiser les noms de finitions entre pays. Candidats identifiés (bases
téléchargeables à importer en tables de référence Supabase, plutôt qu'une
API payée à l'appel) : car2db.com, teoalida.com (base Europe), auto-data.net
(API générations+années), databases.one. AVANT achat : obtenir un
échantillon et le valider sur nos cas réels (Tayron 2024+, Yaris Cross
2021+, ë-C4). Finitions PAR PAYS = niveau JATO/Autovista (enterprise, cher) —
le croisement pays se fera plutôt : référentiel EU générique + nos
observations par pays.

## 4bis. API de correction assistée par LLM (validée sur le principe, 21/07)

Brancher l'API Anthropic dans la boucle d'auto-correction, en respectant le
principe directeur (le LLM PROPOSE, le scrape DÉCIDE — jamais d'écriture
directe de mapping par le modèle) :

- **Étage 1 — hypothèses "H3"** : face à un dossier d'échec en campagne, un
  modèle rapide et peu coûteux (Haiku) propose slug/paramètre/graphie ; la
  proposition entre dans la même file de vérification que H1/H2 (1 scrape max,
  écriture en mémoire uniquement si le scrape confirme).
- **Étage 2 — analyse du digest quotidien** : un modèle plus capable analyse
  la boîte noire et produit une liste d'actions proposées (dont brouillons de
  correctifs de code — revue et déploiement restent humains).
- Prérequis : clé API Anthropic + budget dans les variables Railway ;
  s'appuie sur `worker_logs` + `linkgen_error_dossiers` comme matière.

## 6-FAIT (01/08). Typecheck front assaini — LIVRÉ

Zéro erreur ; `npm run gate` (tsc --noEmit puis vite build) est le gate front
officiel, à lancer avant tout push. Inventaire d'origine ci-dessous.

**Pourquoi c'est au backlog** : `npm run build` (vite/esbuild) ne vérifie PAS
les identifiants — un nom non importé compile sans broncher et explose au
rendu. C'est ce qui a mis la page Résultats du Workflow en écran blanc le
30/07 (`inboxToProcess` appelé sans être importé). `npm run typecheck`
(`tsc --noEmit -p tsconfig.app.json`) le signalait à la ligne exacte, mais il
rend 94 erreurs préexistantes : inexploitable comme gate, donc jamais lancé.
Objectif du chantier : **zéro erreur**, puis typecheck obligatoire avant tout
push touchant le front.

Inventaire au 30/07 (94 erreurs), par ordre de rentabilité :

1. **≈80 erreurs vivent dans du code MORT** — aucun de ces fichiers n'est
   référencé par quoi que ce soit (vérifié) : `pages/StudiesV2Negotiations`,
   `pages/StudiesV2Sales`, `pages/StudiesV2MakesStudies`,
   `pages/ListingsHistory`, `pages/Dashboard`, `services/studyRunLogs`,
   `services/remoteStudyRunner`, `components/StudyRunsPanel`. Vestiges de
   l'ancien moteur d'études, remplacés par le Workflow. Les supprimer vide
   l'essentiel du bruit d'un coup. À vérifier avant : le worker garde un
   endpoint `/execute-studies` qui lit `studies_v2` et que plus rien n'appelle
   côté front — le retirer ou le documenter comme mort.
2. **8 tables réelles absentes de `database.types.ts`** (existence confirmée en
   base, HTTP 200 sur chacune) : `study_source_listings`, `study_run_logs`,
   `sales`, `scheduled_study_runs`, `negotiation_notes`,
   `vehicle_ref_motorisations`, `vehicle_ref_generations`,
   `study_run_results`. Mécanique : `from('x')` inconnue → `SelectQueryError` →
   chaque colonne lue produit sa propre erreur (5-6 par table). Aucun effet à
   l'exécution (le client interroge la vraie base), mais TypeScript ne vérifie
   plus rien dans ces fichiers. Après le point 1, seules
   `vehicle_ref_generations` et `vehicle_ref_motorisations` restent utilisées
   (référentiel + planificateur de campagnes) : ce sont les deux à typer.
3. **43 erreurs de ménage pur** (TS6133/6192/6196 — variables et imports
   jamais lus), dont 18 dans `pages/LinkGenerator.tsx`. Sans effet, mais
   c'est 46 % du bruit.
4. **Une seule erreur dans du code vivant et critique** :
   `lib/linkgen/taxonomy.ts:52` — l'`upsert` de la moisson passe un
   `Record<string, unknown>[]` là où le type attend
   `{site, field, code, label}[]`. Fonctionne, mais la forme de ce qu'on écrit
   au dictionnaire de taxonomie (13 470 entrées) n'est plus garantie. À typer
   proprement, c'est le chemin le plus chaud du système.

En attendant ce chantier, garde-fou minimal avant push front :
`npm run typecheck 2>&1 | grep -E "TS2304|TS2305|TS2552|TS2724"` — les classes
d'erreur qui produisent une page blanche. Doit rester vide.

## 5. Rappels de chantiers déjà actés ailleurs

- `parseDetailPage` à intégrer au contrat SiteAdapter (différé lors du
  refactor registre).
- Étape 2 du plan initial : découplage linkgen/supabase.ts par injection,
  puis branchement de linkgen dans le worker (mémoire d'abord, fallback URL
  figée, logging de la voie empruntée).
- TTL / revalidation automatique des mappings `valid` (rejoint le futur
  `market_scan_runs`).
- Taux DKK→EUR : RÉSOLU (juillet 2026). Le parser actif Bilbasen
  (`parsers/bilbasen.ts` + `shared.ts`) renvoyait un prix DÉJÀ en EUR mais
  étiqueté `currency:'DKK'` → chaque `toEur()` en aval re-convertissait (prix
  danois ÷ ~7,5). Corrigé : le prix est stocké en EUR (`currency:'EUR'`),
  conversion unique à l'extraction, taux unifié à 0.134 (shared.ts,
  business-logic.ts, marketData.ts). Les TROIS copies du parser Bilbasen ont
  été corrigées à l'identique (currency 'EUR' + taux 0.134) : `parsers/bilbasen.ts`
  (active), `scrapingImpl.ts` et `scraperClient.ts` (legacy). Reste la dette des
  copies dupliquées elles-mêmes (à unifier/supprimer lors du nettoyage, hors
  périmètre DKK).
- `generated_urls` (2b) : à spécifier soigneusement avec Channing avant
  implémentation — pièce centrale, ne pas bâcler.
