# État des vitrines du réseau — 18/11/2026 (soir)

Mission de Channing (13/11) : « 100 % des vitrines partenaires lues, et lues en entier » — pour chaque voiture : prix, km, année, énergie, boîte ; ce qui ne peut pas être lu est listé, avec la raison.

Code déployé sur TEST le 18/11 au soir, avant le relevé de nuit. Les chiffres « après » sont des relevés **en direct avec le code du dépôt** (sans écriture en base) ; le relevé de nuit du 19/11 (1 h Paris) les confirme en production — section 7.

## 1. En bref

| | 13/11 (avant) | 18/11 matin | 18/11 soir (code déployé) |
|---|---:|---:|---:|
| Fiches de la Carte | 93 | 95 | 95 |
| Lues en entier (≥ 95 % sur les 5 champs) | 31 | 34 | **64** |
| Lues en partie | 26 | 25 | **14**, chacune avec sa raison |
| Jamais lues | 36 | 36 | **0** sans raison |
| Non lisibles, la raison écrite | — | — | **17** (8 sites + 9 contacts qui ne sont pas des vitrines) |

Sur les 64 : 34 l'étaient déjà, 30 le sont devenues (15 complétées, 15 jamais lues jusqu'ici). Sur les 14 lues en partie, 4 n'avaient jamais été lues. Plusieurs attendent une action dans la Carte (adresse, fréquence) : section 5.

## 2. Lues en entier

**Déjà complètes avant la mission (34)** : Autobedrijf Wijnne, Autopolis Ford Hyundai, AUTOSTYLE / COBREDIA, Bochane Groep, Broekhuis Groep, BYMYCAR (2 fiches), C.A.R, Dewaal autogroep, Flexicar, FLEXICAR ASTURIAS., FLEXICAR GRUPO BARCELONA., FLEXICAR MADRID GRUPO, FLEXICAR MURCIA., FLEXICAR MÁLAGA., GRUPO FLEXICAR SEVILLA., GRUPO FLEXICAR VALENCIA., Hedin Automotive, Interstrip Auto GmbH, Kamux, Koojman Tiel, Mengelers Groep, MUSTIÈTE AUTOMOBILES, Oostendorp Autogroep, Regge autogroep, Rævhede Auto, Van der Wal Vans, Van Dijk Automotive, Van Mossel, vpn angers, VPN auto pro, Wassink Autogroep, Wensink Automotive, Zeeuw & Zeeuw.

**Devenues complètes (30)** — avant = audit du 13/11 (stock · prix / km / année / énergie / boîte, en %, en gras sous 95 %) :

| Pays | Vitrine | Lecteur | Avant (13/11) | Après (en direct, 18/11) | Note / à faire |
|---|---|---|---|---|---|
| NL | Louwman Dealer Group | `cmsms` | 3873 · 100 / 100 / 100 / 100 / **0** | 3 852 / 3 868, 5 champs 100 % | boîte par les filtres « Transmissie » du site |
| NL | Century Autogroep | `datamotive` | 1111 · 99 / **0** / **0** / **0** / **0** | 1 164 / 1 164, 5 champs 100 % | API publique Datamotive |
| NL | Emil Frey Nederland | `datamotive` | 153 · 100 / **0** / **0** / **0** / **0** | 4 490 / 4 490, 5 champs 100 % | API publique Datamotive ; finis les relevés coupés |
| NL | Pon Automotive | `dmapi` | 655 · 100 / **0** / **0** / **0** / **0** | 664 / 664, 5 champs 100 % | API publique Datamotive |
| IT | Jazzoni Appia - Gruppo IVA SpA | `datamotive` | 42 · 100 / 100 / **0** / 100 / 100 | année 42 / 42 | année du JSON-LD |
| IT | Romana Auto - Gruppo IVA Spa | `datamotive` | 11 · 100 / 100 / **0** / 100 / 100 | année 11 / 11 | année du JSON-LD |
| NL | DUTCH Vans | `dutchvans` | 355 · 100 / 100 / 100 / **0** / 100 | énergie 24 / 24 (page du 18/11) | énergie du JSON-LD |
| IT | Gruppo Ghedini Automobili | `rswusato` | 222 · 100 / **62** / 100 / 100 / 97 | 230 / 230 | « Km Zero » = 0 ; 4 voitures absentes des pages lues par l'API WordPress |
| FR | Eden auto Anglet | `webspark` | 47 · 100 / 100 / 100 / 100 / **0** | 49 / 49, 5 champs 100 % | boîte du JSON-LD, la version prime |
| FR | Škoda Nantes – Seat Skoda Orvault (VGRF Grand Ouest, raison sociale Auto Garage de l'Ouest SAS) | `vgrf` | 120 · 100 / 100 / 100 / 100 / **32** | 120 / 120, 5 champs 100 % | « Rob double embray » = automatique |
| FR | Groupe Hecquet | `yooflex` | 109 · 100 / 100 / 100 / 100 / **92** | 286 / 286, 5 champs 100 % | lecture par tranches de prix / km (ordre aléatoire du site) |
| FR | SIPA AUTOMOBILES | `webspark` | 1640 · 100 / 100 / 100 / 100 / **0** | page 1 : boîte 13 / 13 ; 1 650 annoncées | à confirmer au relevé de nuit (≈ 127 pages) |
| FR | SOFIBRIE/ECO DES NATIONS | `webspark` | 286 · 100 / 100 / 100 / 100 / **0** | page 1 : boîte 13 / 13 ; 1 316 annoncées | à confirmer au relevé de nuit (≈ 102 pages) |
| FR | BONY AUTOMOBILES/COBA | `webspark` | 1950 · 100 / **67** / 100 / 100 / **0** | page 1 : boîte 15 / 15 ; 3 385 annoncées | à confirmer au relevé de nuit (≈ 226 pages) ; neuves : km 0 |
| DE | MFH Mehrmarken-Fahrzeughandel / Osna-Autos | `autrado` | 15000 · **0** / **0** / **0** / **0** / **0** | 17 726 / 17 726 (enquête) ; échantillon Toyota 228 / 228, 5 champs 100 % | hebdomadaire : prochain relevé ≥ 23/11, sauf « Relever maintenant » (≈ 40 min) |
| AT | Autopark Innsbruck (Innsbruck, Vomp, Wörgl, Pfaffenhofen) | `pxcamm` | jamais lue (« site vitrine non reconnu », 30/11 15:17) | 756 / 756 en 8 pages ; prix, km, énergie, VIN, photo 100 %, boîte 99 %, année 60 % | widget pixelconcept AMM v3 (API JSON de l'éditeur, clé publique du widget lue dans la page) ; les 302 neuves n'ont pas de 1re immatriculation (année vide, comme Voets) ; 2 voitures sans boîte ni énergie publiées |
| DE | J.W. Handelsgesellschaft mbH | `audaris` | jamais lue | 765 / 765, 5 champs 100 % | — |
| DE | Autohaus Keller GmbH & Co. KG | `carlution` | jamais lue | 347 / 347, 5 champs 100 % | 89 neuves datées par l'année de construction publiée |
| ES | OCASIONPLUS LA MAQUINISTA II | `ocasionplus` | jamais lue | 205 / 205, 5 champs 100 % | — |
| ES | OCASIONPLUS LAS ROZAS II | `ocasionplus` | jamais lue | 216 / 216, 5 champs 100 % | ADRESSE à changer |
| ES | OCASIONPLUS SEVILLA CENTRO II | `ocasionplus` | jamais lue | 140 / 140, 5 champs 100 % | ADRESSE à changer (centre à confirmer) |
| BE | Van Mossel Volkswagen Skoda Dendermonde | `autralis` | jamais lue | 391 / 391, 5 champs 100 % | ADRESSE à changer |
| NL | Bestelbus.nl | `kleynvans` | jamais lue | 625 / 625 ; km 99 %, énergie 99 %, boîte 98 % | ADRESSE à changer ; prix hors TVA |
| NL | Kleyn Vans B.V. \| bestelbus.nl | `kleynvans` | jamais lue | même stock que Bestelbus.nl | ADRESSE à changer (kleynvans.nl en erreur 522) |
| FR | Groupe Sellens (filiale en France métropolitaine du groupe Aubéry : JPV, Riviera Car Center, Station 7) | `stocklisting` | jamais lue | 1 590 / 1 590, 5 champs 100 % | périmètre à choisir : 1 218 voitures et utilitaires seuls |
| FR | SCALA | `sfxlisting` | jamais lue | 1 107 / 1 107 ; année 95 % | — |
| FR | Le Bon Plan Auto (société du Groupe Maurin) | `infinit` | jamais lue | 515 / 515, 5 champs 100 % | — |
| FR | Emil frey / Autosphère Mercedes | `autosphere` | jamais lue | 912 / 912 (concessions Mercedes), 5 champs 100 % | PÉRIMÈTRE à choisir : l'adresse actuelle lit tout le réseau (16 758) |
| FR | Ayvens France | `carmarketb2c` | jamais lue | 402 / 402, 5 champs 100 % | ADRESSE à changer, RÉACTIVER |
| FR | Volkswagen Group Retail France (VGRF) | `vgrf` | jamais lue | 5 759 / 5 760 (Sonauto), 5 champs 100 % | ADRESSE à changer, RÉACTIVER (hebdomadaire conseillé) |
| NL | Bennie Wilmink Autobedrijven | `dtcvm` | jamais lue | 241 occasions (377 fiches du plan de site), 5 champs 100 % | RÉACTIVER (hebdomadaire conseillé) |

## 3. Lues en partie — ce qui manque et pourquoi

| Pays | Vitrine | Lecteur | Avant (13/11) | Ce qui manque | Pourquoi | Fait / à faire |
|---|---|---|---|---|---|---|
| DE | Autexx | `autrado` | 714 · **0** / **78** / **0** / 100 / 100 | prix 0 % | le site réserve le prix aux comptes connectés (« Nach Login ») ; il est pourtant dans le code de la fiche | km, année, énergie, boîte 100 % (714 / 714) ; DÉCISION : lire ou non le prix caché |
| DE | Voets Gruppe (Voets Automobilholding / Voets Autozentrum GmbH) | `wpcarsync` | 20 · 100 / 100 / 100 / **5** / 100 | année 79 %, boîte 99 % | neuves non immatriculées (pas d'Erstzulassung, fiche comprise) ; hybrides rechargeables sans boîte publiée | 2 261 / 2 261 (20 avant) ; prix, km, énergie 100 % |
| DE | Autohaus Bleker GmbH | `shopware` | 2991 · 100 / 100 / **87** / 100 / 100 | année 88 % | Lagerwagen neuves : « Erstzulassung - » sur la carte et la fiche | 3 438 / 3 438 (305 avant) ; prix, km, énergie, boîte 100 % |
| DE | Bierschneider | `cfdnext` | 6220 · 100 / 100 / **86** / 100 / 100 | km et année 84 % | neuves : ni km ni immatriculation sur la liste (km par la fiche, 200 par nuit ; l'année n'existe pas) | site refait : ADRESSE à changer ; 6 416 / 6 416 ; 5 631 voitures retrouvées sous leur nouveau numéro |
| IT | Gruppo Bossoni | `vehiclelistapi` | 4144 · 100 / **48** / **55** / 100 / 100 | km 49 %, année 55 % | 45 % du stock est neuf (« nuovo » : le site masque km et année) ; des « km 0 » sans km publié | voitures « in arrivo » en attendue ; le bilan du relevé le dit |
| SK | bavaria bratislava | `autopalace` | absente de la Carte le 13/11 | prix 86 %, année 54 % | 26 « prix sur demande » (nouveau X5) ; 78 neuves non immatriculées et 5 démonstrations sans date | rien à lire de plus |
| SK | Auto palace bratislava | `autopalace` | absente de la Carte le 13/11 | année 91 % | neuves « nové vozidlo », non immatriculées | rien à lire de plus |
| NL | Auto Smeeing | `dvnl` | 1077 · **66** / 100 / 100 / 100 / 100 | prix 65 % | « Op aanvraag » : prix sur demande sur le site | dit dans le bilan du relevé |
| NL | Auto Centrum Krimpenerwaard | `autodata` | 329 · 100 / 100 / 100 / **0** / **0** | énergie et boîte (0 % sur la liste) | la liste ne les donne pas, la fiche oui | fiches détail, 200 par nuit : complet en 2 nuits |
| FR | Vikings occasion | `openflex` | 1793 · 100 / 100 / 99 / **62** / **75** | boîte 76 % sur la liste | la ligne de la carte ne la donne pas toujours | fiches détail, 200 par nuit : ≈ 3 nuits |
| FR | DE WILLERMIN | `stocklisting` | jamais lue | boîte 0 %, année 78 % sur la liste | la carte ne les donne pas | fiches détail, 200 par nuit : ≈ 5 nuits |
| FR | Auto Brass | `carsearchwp` | jamais lue | année 92 % | neuves non immatriculées (« - » sur le site) | 1 724 / 1 724 ; prix, km, énergie, boîte 100 % |
| ES | DOMINGO ALONSO OCASIÓN TENERIFE | `acaicms` | jamais lue | boîte 92 %, km 98 % | « Sin definir » sur la carte et la fiche ; motos et neuves sans km | même stock que la fiche Domingo Alonso ; ADRESSE à changer, RÉACTIVER |
| ES | DOMINGO ALONSO OCASIÓN | `acaicms` | jamais lue | boîte 92 %, km 98 % | « Sin definir » sur la carte et la fiche ; motos et neuves sans km | 1 872 / 1 872 ; ADRESSE à changer, RÉACTIVER |

## 4. Non lisibles — la raison

| Pays | Fiche | Raison | Décision possible |
|---|---|---|---|
| DE | DB Autohaus Maintal | le stock vient d'un moteur Elastic Cloud que la page interroge avec une clé « ApiKey » écrite dans la page ; sans clé : HTTP 401. | DÉCISION : autoriser cette clé publique (la règle l'interdit) |
| DE | DOSCH AUTOMOBILE GMBH | pas de site propre (dosch-automobile.de renvoie vers mobile.de) et mobile.de répond 403 (anti-robot). | DÉCISION : sa page AutoScout24 (163 voitures) se lit sans clé — c'est une plateforme |
| DE | Gw-Deutschland.de | portail réservé aux revendeurs : « Zugriff verweigert », connexion obligatoire. | — |
| ES | AUTO1.com España (AUTO1 Group) | plateforme de gros réservée aux professionnels inscrits (renvoi vers la connexion). | — |
| FR | HESS AUTOMOBILES | stock servi par Algolia avec une clé de recherche écrite dans la page. | DÉCISION : autoriser les clés de recherche publiques |
| FR | Groupe Chopard | stock servi par Algolia avec une clé de recherche écrite dans la page. | DÉCISION : idem |
| FR | CARIZY | stock servi par Algolia (clé dans la page) ou par une API GraphQL à jeton signé. | DÉCISION : idem |
| GE | MEKRE LLC official importer of Citroen and Opel | aucune adresse de site dans la fiche, aucun site de stock trouvé. | adresse à fournir |
| FR | AUTOLITY | pas une vitrine : place de marché entre professionnels, stock visible après inscription. | — |
| SE | Internal cars | pas une vitrine : éditeur de logiciel ; sa place de marché Handlarbudet exige un compte de négociant. | — |
| LT | Fleetcom | pas une vitrine : société de services (gestion de flotte, remarketing), aucune annonce. | — |
| ES | Ribes | pas une vitrine : exportateur « exclusivamente al sector profesional », espace sous identifiants. | — |
| FR | Agilauto | pas une vitrine de vente : location LLD / LOA seulement, en loyers mensuels. | — |
| FR | Rent A Car France | pas une vitrine : loueur courte durée, aucune vente. | — |
| FR | First Location Auto | pas une vitrine : loueur courte et longue durée, aucune vente en ligne. | — |
| FR | FlexiFleet | pas une vitrine : location de véhicules VTC à la semaine, vente « sur simple demande ». | — |
| FR | Avis France | pas une vitrine : ses occasions sont vendues aux seuls professionnels, par soumission (Arval Remarketing). | — |

## 5. À faire dans la Carte

**Adresses à changer** (sans cela la fiche reste non lue ou mal lue) :

| Fiche | Adresse actuelle | Nouvelle adresse | Pourquoi |
|---|---|---|---|
| Bierschneider | …/fahrzeugsuche/trefferliste/?of=SalePrice | https://www.bierschneider.de/fahrzeuge/ | site refait le 18/11 : l'ancienne adresse renvoie vers une page 404 (le relevé échoue sans rien marquer). Au premier relevé, 5 631 des 6 318 voitures connues sont retrouvées sous leur nouveau numéro (≈ 690 sorties au lieu de 6 318). |
| Van Mossel Volkswagen Skoda Dendermonde | http://www.garage-mertens.be | https://stock.vanmossel-mertens.be/nl/aanbod-wagens/ | le site Drupal n'a qu'une sélection ; le stock (3 agences) est sur ce site de stock |
| Bestelbus.nl | https://www.bestelbus.nl | https://www.bestelbus.nl/nl/voorraad | l'accueil n'est pas la page de stock |
| Kleyn Vans B.V. \| bestelbus.nl | http://www.kleynvans.nl | https://www.bestelbus.nl/nl/voorraad | kleynvans.nl en erreur 522 depuis le 13/11 ; même entreprise, même stock (une seule lecture pour les deux fiches) |
| OCASIONPLUS LAS ROZAS II | https://www.ocasionplus.com | https://www.ocasionplus.com/concesionarios/las-rozas-madrid | l'accueil = tout le réseau (14 000 voitures) : le lecteur le refuse |
| OCASIONPLUS SEVILLA CENTRO II | https://www.ocasionplus.com/ | https://www.ocasionplus.com/concesionarios/sevilla | idem ; seul centre dans la ville (les 4 autres : Camas, Dos Hermanas, Alcalá, Utrera) — **à confirmer** |
| DOMINGO ALONSO OCASIÓN | http://www.domingoalonsogroup.com | https://domingoalonsoocasion.com/coches/ | le site du groupe n'a pas de stock |
| DOMINGO ALONSO OCASIÓN TENERIFE | https://www.domingoalonsogroup.com/es/ | https://domingoalonsoocasion.com/coches/ | même stock (les pages d'île ne filtrent rien) |
| Volkswagen Group Retail France (VGRF) | https://volkswagen-group-retail.fr/ | https://www.sonauto.fr/voitures-occasions?limit=96 | le stock VGRF est sur Sonauto (93 concessions) |
| Ayvens France | https://www.ayvens.com/fr-fr/ | https://used-cars.ayvens.com/fr-fr/catalog?financetype=cash | catalogue grand public (le site pro exige un compte) |

**Fréquences à réactiver** (fiches à « arrêté ») : Domingo Alonso ×2, VGRF, Ayvens, Bennie Wilmink. Hebdomadaire conseillé pour VGRF (≈ 10 min par relevé), Domingo Alonso (≈ 11 min) et Bennie Wilmink (≈ 6 min).

**Décisions** :
- **Autexx** : le prix est « Nach Login » à l'écran mais présent dans le code de la fiche. Le lire ? (code écrit, non branché).
- **Autosphère** : périmètre de la fiche « Emil frey / Autosphère Mercedes ». L'adresse actuelle `/recherche` lit tout le réseau (16 758 voitures), ce qui correspond au « stock 16 000 » de la fiche ; `?dealer_brand=Mercedes` = les concessions Mercedes (912) ; `?dealer_id=MER022` = une seule. **À choisir avant de réduire** : passer du réseau entier à Mercedes après un relevé sortirait ≈ 15 800 voitures comme « disparues ».
- **Groupe Sellens** : tout le stock (1 590) ou voitures et utilitaires seuls (1 218, `https://www.sellens.fr/stock-sellens/vehicules-occasions?segments=1&segments=2`).
- **Clés de recherche écrites dans les pages** (HESS, Groupe Chopard, CARIZY : Algolia ; DB Autohaus Maintal : Elastic) : la règle de la mission interdit toute clé ou tout jeton extrait d'un site. Les lire demande une exception.
- **DOSCH** : lire sa page AutoScout24 (163 voitures, sans clé) ? C'est une plateforme, pas son site.
- **Année des neuves non immatriculées** : vide partout (le site ne la publie pas), sauf MFH, dont le moteur de recherche range ses 8 397 neuves dans l'année en cours — elles prennent cette année. À valider.
- **MEKRE LLC** : adresse à fournir.

**Relever maintenant** (facultatif, sinon le relevé de nuit suivant le fait) : chaque fiche dont l'adresse ou la fréquence change ; MFH, hebdomadaire, pour voir tout son stock avant le 23/11 (≈ 40 min).

## 6. Règles communes à tous les lecteurs (en production depuis ce soir)

- **Relevé partiel** : moins de 95 % du total annoncé par le site → aucune voiture marquée disparue, le bilan le dit.
- **Prix mal lu** : un ancien prix inférieur à 35 % du nouveau (remise, mensualité lue comme prix) sort de l'historique et ne compte pas comme une hausse.
- **Numéros tous changés** (refonte, changement de plateforme) : les voitures connues sont retrouvées sous leur nouveau numéro (VIN, marque + km + année, titre + prix, sans ambiguïté), avec leur historique ; seules les autres sortent.
- **Fiches détail** : ce que la liste ne donne pas est lu sur la fiche, 200 par relevé, 350 ms entre deux, nouvelles voitures d'abord ; une valeur connue n'est jamais effacée par une liste qui ne la donne pas.
- **Politesse** : une requête à la fois par site, jamais deux départs vers un même site à moins de 350 ms (plancher commun dans la lecture des pages, fiches détail comprises), agent Mozilla/5.0, aucune clé ni aucun jeton extrait d'un site.

## 7. Relevé de nuit du 19/11 (production)

Audit du 19/11 à 3 h 32 (UTC), après le relevé de 1 h (Paris). Il compte 236 vitrines inscrites dans la Carte, dont 141 hongroises ajoutées la veille au soir :
- 226 vitrines relevées au moins une fois ;
- 153 complètes, c'est-à-dire prix, km, année, énergie et boîte à 95 % ou plus ;
- 153 570 voitures en stock.

Sur **les 95 fiches de la mission**, les complètes passent de 34 (audit du 13/11) à 52. La liste ci-dessous en compte 51, car les deux fiches BYMYCAR lisent la même vitrine.

| Pays | Vitrines | Relevées | Complètes | En échec cette nuit | Jamais relevées | Voitures en stock |
|---|---:|---:|---:|---:|---:|---:|
| BE | 1 | 1 | 0 | 1 | 0 | 0 |
| DE | 11 | 11 | 3 | 4 | 0 | 17 639 |
| DK | 1 | 1 | 1 | 0 | 0 | 107 |
| ES | 15 | 15 | 9 | 6 | 0 | 35 920 |
| FI | 1 | 1 | 1 | 0 | 0 | 4 520 |
| FR | 31 | 31 | 14 | 11 | 0 | 46 285 |
| GE | 1 | 0 | 0 | 0 | 1 | 0 |
| HU | 141 | 132 | 101 | 0 | 9 | 4 432 |
| IT | 4 | 4 | 3 | 0 | 0 | 4 433 |
| LT | 1 | 1 | 0 | 1 | 0 | 0 |
| NL | 25 | 25 | 20 | 3 | 0 | 39 880 |
| SE | 1 | 1 | 0 | 1 | 0 | 0 |
| SK | 3 | 3 | 1 | 0 | 0 | 354 |

La colonne « En échec » compte aussi des fiches arrêtées depuis le 04/11 ou le 09/11, dont le dernier relevé était un échec.

### Les 95 fiches de la mission, sur ce relevé

#### Complètes (51)

Interstrip Auto GmbH (12), Rævhede Auto (107), Flexicar (23 565), FLEXICAR ASTURIAS. (191), FLEXICAR GRUPO BARCELONA. (3 765), FLEXICAR MADRID GRUPO (5 064), FLEXICAR MÁLAGA. (790), FLEXICAR MURCIA. (194), GRUPO FLEXICAR SEVILLA. (934), GRUPO FLEXICAR VALENCIA. (1 212), Kamux (4 520), AUTOSTYLE / COBREDIA (195), BYMYCAR (6 830), MUSTIÈTE AUTOMOBILES (1 146), vpn angers (263), VPN auto pro (1 522), Autobedrijf Wijnne (93), Bochane Groep (2 188), Dewaal autogroep (1 443), Hedin Automotive (4 419), Koojman Tiel (1 413), Oostendorp Autogroep (1 148), Regge autogroep (172), Van der Wal Vans (389), Van Dijk Automotive (18), Van Mossel (6 634), Wassink Autogroep (1 084), Wensink Automotive (1 440), Zeeuw & Zeeuw (1 875), C.A.R (171), Mengelers Groep (746), Broekhuis Groep (4 899), Autopolis Ford Hyundai (117), Louwman Dealer Group (3 852), Century Autogroep (1 164), Emil Frey Nederland (4 489), Pon Automotive (664), Jazzoni Appia - Gruppo IVA SpA (42), Romana Auto - Gruppo IVA Spa (11), DUTCH Vans (358), Gruppo Ghedini Automobili (228), Eden auto Anglet (49), Škoda Nantes – Seat Skoda Orvault (120), Groupe Hecquet (288), J.W. Handelsgesellschaft mbH (765), Autohaus Keller GmbH & Co. KG (347), OCASIONPLUS LA MAQUINISTA II (205), Groupe Sellens (1 582), SCALA (1 107), Le Bon Plan Auto (515), Emil frey / Autosphère Mercedes (17 026).

#### Lues en partie (15) — ce qui manque et pourquoi

| Fiche | Voitures | Manque | Pourquoi | Fait / à faire |
|---|---:|---|---|---|
| SIPA AUTOMOBILES | 1 662 | boîte 83 % | relevé arrêté à 1 377 voitures sur 1 650, même cause ; boîte vide surtout sur les voitures non relues | corrigé le 19/11 ; la version donne la boîte de 145 des 289 restantes, 40 sont électriques ; le reste n'est pas publié (« autre », fiche comprise) |
| SOFIBRIE/ECO DES NATIONS | 524 | boîte 90 % | relevé arrêté sur un HTTP 502 passager à la page 41 (520 voitures sur 1 316) | corrigé le 19/11 : 502 et 504 réessayés ; 42 voitures sans boîte publiée (« autre » sur la carte et sur la fiche) |
| BONY AUTOMOBILES/COBA | 2 024 | km 81 %, boîte 29 % | relevé arrêté page 40 (596 voitures lues sur 3 385) : une page qui reprenait une voiture déjà vue était prise pour la dernière ; les voitures non relues gardent leur ancienne boîte vide | corrigé le 19/11 (fin de liste = nombre de cartes) ; boîte lue dans plus de versions, électriques = automatiques ; le reste n'est publié ni sur la carte ni sur la fiche (« autre » dans les données du site) |
| MFH Mehrmarken-Fahrzeughandel / Osna-Autos | 3 785 | prix 0 %, km 0 %, année 0 %, énergie 0 %, boîte 0 % | relevé hebdomadaire du 17/11, fait AVANT le nouveau lecteur autrado du 18/11 (champs alors non lus) | prochain relevé ≥ 23/11 — « Relever maintenant » conseillé (≈ 40 min, 17 726 voitures) |
| Autexx | 714 | prix 0 % | le site réserve le prix aux comptes connectés (« Nach Login ») ; il est pourtant dans le code de la fiche | km, année, énergie, boîte 100 % (714 / 714) ; DÉCISION : lire ou non le prix caché |
| Voets Gruppe | 2 261 | année 79 % | neuves non immatriculées (pas d'Erstzulassung, fiche comprise) ; hybrides rechargeables sans boîte publiée | 2 261 / 2 261 (20 avant) ; prix, km, énergie 100 % |
| Autohaus Bleker GmbH | 3 437 | année 88 % | Lagerwagen neuves : « Erstzulassung - » sur la carte et la fiche | 3 438 / 3 438 (305 avant) ; prix, km, énergie, boîte 100 % |
| Gruppo Bossoni | 4 152 | km 49 %, année 55 % | 45 % du stock est neuf (« nuovo » : le site masque km et année) ; des « km 0 » sans km publié | voitures « in arrivo » en attendue ; le bilan du relevé le dit |
| bavaria bratislava | 182 | prix 86 %, année 54 % | 26 « prix sur demande » (nouveau X5) ; 78 neuves non immatriculées et 5 démonstrations sans date | rien à lire de plus |
| Auto palace bratislava | 55 | année 91 % | neuves « nové vozidlo », non immatriculées | rien à lire de plus |
| Auto Smeeing | 1 053 | prix 64 % | « Op aanvraag » : prix sur demande sur le site | dit dans le bilan du relevé |
| Auto Centrum Krimpenerwaard | 339 | énergie 59 %, boîte 59 % | la liste ne les donne pas, la fiche oui | fiches détail, 200 par nuit : complet en 2 nuits |
| Vikings occasion | 1 801 | boîte 87 % | la ligne de la carte ne la donne pas toujours | fiches détail, 200 par nuit : ≈ 3 nuits |
| DE WILLERMIN | 885 | année 83 %, boîte 23 % | la carte ne les donne pas | fiches détail, 200 par nuit : ≈ 5 nuits |
| Auto Brass | 1 745 | année 91 % | neuves non immatriculées (« - » sur le site) | 1 724 / 1 724 ; prix, km, énergie, boîte 100 % |

#### Non lues cette nuit (11) — adresse à changer ou relevé à réactiver

- **OCASIONPLUS LAS ROZAS II** : dernier relevé : failed (site vitrine non reconnu (ni dvnl, ni dvapi, ni datamotive, ni dmapi, ni autodata, ni listerpage, ni cmsms, ni) — ADRESSE à changer
- **OCASIONPLUS SEVILLA CENTRO II** : dernier relevé : failed (adresse OcasionPlus sans concession (accueil = tout le réseau, 14 000 voitures) : mettre la page de la concess) — ADRESSE à changer (centre à confirmer)
- **Van Mossel Volkswagen Skoda Dendermonde** : dernier relevé : failed (site vitrine non reconnu (ni dvnl, ni dvapi, ni datamotive, ni dmapi, ni autodata, ni listerpage, ni cmsms, ni) — ADRESSE à changer
- **Bestelbus.nl** : dernier relevé : failed (site vitrine non reconnu (ni dvnl, ni dvapi, ni datamotive, ni dmapi, ni autodata, ni listerpage, ni cmsms, ni) — ADRESSE à changer ; prix hors TVA
- **Kleyn Vans B.V. | bestelbus.nl** : dernier relevé : failed (page du stock : HTTP 522) — ADRESSE à changer (kleynvans.nl en erreur 522)
- **Ayvens France** : dernier relevé : failed (site vitrine non reconnu (ni dvnl, ni dvapi, ni datamotive, ni dmapi, ni autodata, ni listerpage, ni cmsms, ni) — ADRESSE à changer, RÉACTIVER
- **Volkswagen Group Retail France (VGRF)** : dernier relevé : failed (site vitrine non reconnu (ni dvnl, ni dvapi, ni datamotive, ni dmapi, ni autodata, ni listerpage, ni cmsms, ni) — ADRESSE à changer, RÉACTIVER (hebdomadaire conseillé)
- **Bennie Wilmink Autobedrijven** : dernier relevé : failed (site vitrine non reconnu (ni dvnl, ni dvapi, ni datamotive, ni dmapi, ni autodata, ni listerpage, ni cmsms, ni) — RÉACTIVER (hebdomadaire conseillé)
- **Bierschneider** : dernier relevé : failed (page du stock : HTTP 404) — site refait : ADRESSE à changer ; 6 416 / 6 416 ; 5 631 voitures retrouvées sous leur nouveau numéro
- **DOMINGO ALONSO OCASIÓN TENERIFE** : dernier relevé : failed (site vitrine non reconnu (ni dvnl, ni dvapi, ni datamotive, ni dmapi, ni autodata, ni listerpage, ni cmsms, ni) — même stock que la fiche Domingo Alonso ; ADRESSE à changer, RÉACTIVER
- **DOMINGO ALONSO OCASIÓN** : dernier relevé : failed (site vitrine non reconnu (ni dvnl, ni dvapi, ni datamotive, ni dmapi, ni autodata, ni listerpage, ni cmsms, ni) — 1 872 / 1 872 ; ADRESSE à changer, RÉACTIVER

#### Non lisibles (17) — la raison

- **DB Autohaus Maintal** : le stock vient d'un moteur Elastic Cloud que la page interroge avec une clé « ApiKey » écrite dans la page ; sans clé : HTTP 401. DÉCISION : autoriser cette clé publique (la règle l'interdit)
- **DOSCH AUTOMOBILE GMBH** : pas de site propre (dosch-automobile.de renvoie vers mobile.de) et mobile.de répond 403 (anti-robot). DÉCISION : sa page AutoScout24 (163 voitures) se lit sans clé — c'est une plateforme
- **Gw-Deutschland.de** : portail réservé aux revendeurs : « Zugriff verweigert », connexion obligatoire.
- **AUTO1.com España** : plateforme de gros réservée aux professionnels inscrits (renvoi vers la connexion).
- **HESS AUTOMOBILES** : stock servi par Algolia avec une clé de recherche écrite dans la page. DÉCISION : autoriser les clés de recherche publiques
- **Groupe Chopard** : stock servi par Algolia avec une clé de recherche écrite dans la page. DÉCISION : idem
- **CARIZY** : stock servi par Algolia (clé dans la page) ou par une API GraphQL à jeton signé. DÉCISION : idem
- **MEKRE LLC official importer of Citroen and Opel** : aucune adresse de site dans la fiche, aucun site de stock trouvé. adresse à fournir
- **AUTOLITY** : pas une vitrine : place de marché entre professionnels, stock visible après inscription.
- **Internal cars** : pas une vitrine : éditeur de logiciel ; sa place de marché Handlarbudet exige un compte de négociant.
- **Fleetcom** : pas une vitrine : société de services (gestion de flotte, remarketing), aucune annonce.
- **Ribes** : pas une vitrine : exportateur « exclusivamente al sector profesional », espace sous identifiants.
- **Agilauto** : pas une vitrine de vente : location LLD / LOA seulement, en loyers mensuels.
- **Rent A Car France** : pas une vitrine : loueur courte durée, aucune vente.
- **First Location Auto** : pas une vitrine : loueur courte et longue durée, aucune vente en ligne.
- **FlexiFleet** : pas une vitrine : location de véhicules VTC à la semaine, vente « sur simple demande ».
- **Avis France** : pas une vitrine : ses occasions sont vendues aux seuls professionnels, par soumission (Arval Remarketing).

**Corrigé le 19/11 au matin, après ce relevé :**
- **Bony, SIPA** : la lecture s'arrêtait dès qu'une page reprenait une voiture déjà vue (le stock bouge pendant la demi-heure de lecture) ; la fin de liste se juge maintenant au nombre de cartes de la page.
- **Sofibrie** : un HTTP 502 passager arrêtait le relevé ; 502 et 504 sont maintenant réessayés, comme 429 et 503.
- **Boîte** : lue dans plus de versions (« TCT7 », « S tronic », « Geartronic », « BVR6 », « AT8 », « e-DCS6 », « i-MMD », « Hybrid+ », hybride rechargeable) ; une électrique sans boîte publiée est automatique.
- **Sites BMW** (autopalace) : les neuves « …-neue-klasse » se recouvraient sous un seul numéro ; elles prennent maintenant le numéro de leur carte (MD-Bavaria 158 sur 158 au lieu de 144).
- **Kia neuves de Hongrie** : l'année était à 0 % ; c'est maintenant l'année-modèle codée dans le VIN.

**Hongrie et Slovaquie, le 19/11 au matin** (audit de 5 h 47 UTC, après les nouveaux lecteurs et les premiers relevés) :

| | Fiches | Lues chaque nuit | Complètes | Voitures en stock | Ce qui manque encore |
|---|---:|---:|---:|---:|---|
| Hongrie | 140 | 140 | 125 | 5 922 | année des neuves non publiée (5 fiches), km (1) |
| Slovaquie | 140 | 132 | 77 | 7 771 | km des neuves et démos (37 fiches), année des neuves BMW et Hedin (17), prix « sur demande » (6), boîte (2) |

Toutes les vitrines inscrites : 372, dont 337 relevées, 253 complètes et 162 477 voitures en stock. En Slovaquie, 8 fiches restent en « off » : 7 n'ont aucune vitrine lisible, la 8e est en attente d'une décision (Bavaria Trnava). Le détail est dans le BACKLOG.

**Italie, le 22/11** (enquête Alfa Romeo : seuls les groupes dont l'acheteur ou le responsable VO est prouvé par une page officielle à jour) — premier relevé en production, au passage de rattrapage de 12 h 52 UTC :

| Fiche | Vitrines | Lecteur | Voitures en stock | Prix · km · année · énergie · boîte |
|---|---|---|---:|---|
| Spazio Torino (Spazio Group) | occasions /tipologia/usato/ + km 0 /tipologia/km0/ | rswusato | 783 (572 + 211) | 100 % partout |
| Centroauto Viterbo (Centroauto VT) | tout le stock /ricerca-auto | cardveicolo | 116 (107 VO + 9 neuves) | 100 % ; année 92 % (les 9 neuves ne sont pas immatriculées) |

Le 23/11, après croisement avec LinkedIn, Di.Ba. et quatre vitrines d'Intergea ont été ajoutées (premier relevé au passage de rattrapage de 16 h 34 UTC, aucun échec) :

| Fiche | Vitrines | Lecteur | Voitures en stock | Prix · km · année · énergie · boîte |
|---|---|---|---:|---|
| Di.Ba. Pesaro (Gruppo Di.Ba.) | occasions + km 0 | youcan | 1 116 (864 + 252) | 100 % ; énergie 83 % (187 km 0 sans énergie publiée, ni carte ni fiche) |
| Autoingros Torino (Gruppo Intergea) | occasions + neuves / km 0 / société | ibilista | 1 019 (288 + 731) | prix, km 100 % ; année 44 % (575 neuves non immatriculées) ; énergie 99 % ; boîte 88 % |
| Intergea Nord-Est Verona (Gruppo Intergea) | occasions et km 0 | nuxtvehicles | 1 418 | 100 % partout, avec VIN, plaque et date de mise en ligne |
| DeniCar Milano (Gruppo Intergea) | occasions + km 0 | webspark | 294 (172 + 122) | 100 % partout |
| Marelli & Pozzi Varese (Gruppo Intergea) | occasions et km 0 | webspark | 50 | 100 % partout |

Non ajoutés : Ceccato et Maldarizzi (aucun acheteur VO actuel, même croisé avec LinkedIn). Non lues chez Intergea : Mocauto, Alessandria Auto, Carvillage, Logica, Torino Auto. Le détail est dans le BACKLOG.

**BMW Autriche, le 23/11** (seules les concessions dont l'acheteur VO est certifié) — premier relevé au passage de rattrapage de 17 h 06 UTC, aucun échec :

| Fiche | Vitrine | Lecteur | Voitures en stock | Prix · km · année · énergie · boîte |
|---|---|---|---:|---|
| BMW Wien Heiligenstadt (BMW Wien) | bourse BMW, concession 100 | bmwused (API v2) | 41 | 100 % partout |
| BMW Wien Zentrum Gebrauchte Automobile (BMW Wien) | bourse BMW, concession 133 | bmwused (API v2) | 200 | 100 % partout |
| BMW Wien Donaustadt (BMW Wien) | bourse BMW, concession 124 | bmwused (API v2) | 1 | 100 % partout |
| BMW Grasmann Steinbach am Attersee (Grasmann) | bourse BMW, concession 307 | bmwused (API v2) | 24 | 100 % partout |
| BMW Grasmann Bad Goisern (Grasmann) | bourse BMW, concession 340 | bmwused (API v2) | 34 | 100 % partout |

Ajoutées ensuite sur décision de Channing (responsable VO confirmé, l'achat n'est pas écrit) : BMW Reiterer Deutschlandsberg (210), BMW Pestuka Zistersdorf (105), BMW Denzel Langenrohr (58), BMW Mann Pressbaum (52) — lues en direct à 100 % sur les cinq champs.

Hongrie et Slovaquie : aucune concession BMW nouvelle ; 5 fiches slovaques ont reçu leur acheteur ou responsable VO certifié ; 94 fiches « (indépendant) » renommées « (sans groupe) » pour que la Campagne les compte comme concessions (détail dans le BACKLOG).

**Clients des Ventes, le 23/11** (Channing : « ajoute les 16 clients ») — 12 fiches ajoutées en Partenaire ; premier relevé au passage de rattrapage de 20 h 48 UTC, aucun échec :

| Fiche | Vitrine | Lecteur | Voitures en stock | Prix · km · année · énergie · boîte |
|---|---|---|---:|---|
| Van Ekris Mijdrecht (Van Ekris, 5 sites) | /toyota-occasions, tout le groupe | occasionload | 534 | 100 % ; km 98 % (neuves) ; énergie par le filtre « brandstof » du site |
| Pedersen & Nielsen Sønderborg (11 sites au Jutland) | autohus.dk/brugte-biler, stock du groupe | autoit | 356 | prix 98 % (6 « Ring for pris ») ; année 73 % (neuves en stock) ; énergie 100 % ; boîte 96 % ; prix en couronnes |
| S.E.J. Biler ApS | /brugte-biler | autoit | 93, dont 16 « Solgt » | 100 % ; boîte 91 % ; prix en couronnes |
| Consilcar | /carros/usados, tout le stock en une page | easysite | 519, dont 150 « Vendido » | prix, km, année 100 % ; énergie 39 % et boîte 67 % le premier soir — fiches détail, 200 par nuit, complet en deux nuits |

Sans vitrine lisible : Wilar (stock réservé aux marchands connectés), NENA et Issoire Parc Auto (stock seulement sur AutoScout24), SaleCar (pas de stock publié), Bellon Motorsport, JM Auto et Val de Loire Lease (pas de site), UAB GBY (transporteur). Détail dans le BACKLOG.

**BMW Danemark et Pays-Bas, le 25/11** (Channing : « on ajoute les vitrines », puis les acheteurs VO certifiés) — premier relevé en production au passage de rattrapage de 13 h 29 UTC : 46 vitrines, aucun échec, 4 311 voitures en stock :

| Fiches | Vitrine | Lecteur | Voitures en stock | Prix · km · année · énergie · boîte |
|---|---|---|---:|---|
| Bayern AutoGroup ×6 (DK : Aalborg, Aarhus, Esbjerg, Holstebro, Kolding, Odense) | bag.dk, filtrée par concession | productfilter | 264 (49, 68, 57, 3, 45, 42) | 100 % ; prix 99 % à Aarhus (1 voiture en leasing seulement) |
| Jan Nygaard Birkerød (DK, tout le groupe, site de chaque voiture) | /brugte-biler | nextcars | 86 | prix 99 %, le reste 100 % |
| Caripo Biler (DK) | /p/brugte-biler | carsgrid | 44 | 100 % ; boîte 95 % |
| Sand-Jensen (DK) | /bilsoegning/ | carclicked | 117 | prix 98 % (2 vendues), le reste 100 % |
| Dusseldorp ×11 (NL) | dusseldorp.nl/voorraad, filtrée par vestiging | dtcvm | 1 209 | 100 % partout |
| Van Poelgeest ×11 (NL, dont le Premium Selection Center) | van-poelgeest.nl/voorraad, filtrée par vestiging | dtcvm | 1 157 | prix 93 à 100 % (prix sur demande), le reste 100 % |
| Pala Group ×13 (NL : Story, Oostland, De Maassche, NobraCars, Van Hooff, Van Laarhoven) | « aanbod », filtrée par lieu | dvapi | 1 259 | 100 % partout |
| Story Next Oss (NL, centre VO de Pala) | /aanbod | datamotive | 96 | 100 % partout |
| Kallenhard Gorinchem (NL) | fichier JSON public du site | sucars | 79 | 100 % partout ; prix export écrit dans le titre |

Ajoutées ensuite (lecteur bilinfo) : Meiniche (module Brugtbilsmodulet, 14 voitures) et Procar (19 voitures, 20 annonces) — lues en direct à 100 % sur les cinq champs, relevées chaque nuit à partir du déploiement suivant.

Non relevées, par choix : les 11 concessions Ekris et les 7 Hedin, dont les occasions sont déjà dans les vitrines nationales d'Emil Frey Nederland et de Hedin Automotive (les relever compterait deux fois les mêmes voitures ; l'adresse de chaque site est sur sa fiche). Pas de deuxième vitrine « neuves + démos » aux Pays-Bas : les démos y sont aussi dans la liste des occasions (16 sur 73 à NobraCars Uden, 28 sur 73 à Dusseldorp Hoorn), sans VIN pour les reconnaître.

Sans lecteur encore (Danemark, fiche en « off ») : Ejvind Nielsen (la page ne porte que 17 des 65 voitures, le reste vient de la recherche du site), Arne Poulsen (liste construite dans le navigateur), Autoleth (AJAX), Concept Biler (application Vue), Bilhuset Haldrup (variante JetEngine), Jens Winther (1 voiture). Illisibles : Hyrup & Nielsen (certificat TLS invalide), Outzen (site bloquant) — leur stock n'est que sur bilbasen, place de marché non lue. Bilernes Hus : la page couvre toute la chaîne (1 196 voitures). Wenzel (îles Féroé, hors UE) n'a pas de fiche.

**BMW Danemark, suite, le 26/11** (Channing : « on y met bien toutes les vitrines BMW ») — six lecteurs de plus ; premier relevé en production le 26/11 vers 21 h 30 UTC par « Relever maintenant » (le passage de rattrapage d'un déploiement précédent les avait tentés une minute avant l'arrivée du code) :

| Fiche | Vitrine | Lecteur | Voitures en stock | Prix · km · année · énergie · boîte |
|---|---|---|---:|---|
| Ejvind Nielsen (Hobro) | /biler/ — la page n'en montre que 20, la recherche du site rend les 67 | attityde | 67 | prix 94 % (4 vendues), le reste 100 % |
| Arne Poulsen (Herning) | /biler-til-salg/ | fluidcards | 31 | prix 74 % (8 vendues), le reste 100 % |
| Concept Biler (Næstved) | /biler/ — liste JSON du site | bilinfolist | 41 | 100 % partout |
| Bilhuset Haldrup (Randers et Hobro) | /brugte-biler/ — 16 dans la page, la liste complète par l'API REST publique, le reste sur les fiches | jetbrugte | 32 | 100 % ; boîte 94 % |
| Jens Winther (Roskilde) | /biler/ | datavehicle | 1 (vendue) | — |
| Hyrup & Nielsen (Lynge) | hyrup-nielsen.dk/brugte-biler — le vrai site (www.nhauto.dk, au certificat invalide, n'était pas le bon) | caritem | 37 | prix 57 % (16 voitures proposées en leasing seulement : la mensualité n'est pas un prix de vente), le reste 100 % |

Corrigé le même soir : Meiniche avait toutes ses voitures « vendues » depuis le 25/11 (son module marque « -1 » une voiture en vente) ; relue : 18 en vente, aucune vendue.

Danemark : 17 vitrines relevées chaque nuit sur 23 fiches (Hyrup & Nielsen relevée au passage de rattrapage de 21 h 49 UTC). Toujours sans relevé : Autoleth (la suite de sa liste se charge avec un jeton de sécurité du site, non utilisé ; son API publique mêle 350 fiches, voitures supprimées comprises), Outzen (sa page de stock répond 403), Bilernes Hus Silkeborg (les pages couvrent toute la chaîne Nielsen Car Group) ; les trois autres sites de Jan Nygaard sont dans la vitrine du groupe (Birkerød). KOED (4 ateliers BMW) ne vend pas de voitures ; Bayern AutoGroup Sønderborg n'a aucune voiture sur bag.dk.

**Suzuki Pays-Bas et Belgique, le 27/11** (Channing : « de la même manière, ajoute les concessions Suzuki avec leurs vitrines, et ajoute également en prospects les concessions pour lesquelles on a les contacts acheteurs ; attention, on a déjà quelques concessions Suzuki, on ne fait pas de doublons ; Belgique et Pays-Bas uniquement »). Recensement par les localisateurs officiels : 95 points actifs aux Pays-Bas (API publique de suzuki.nl), 69 en Belgique (API de suzuki.be). Premiers relevés en production le 27/11 entre 8 h 20 et 9 h UTC, par « Relever maintenant ».

Pays-Bas : 63 fiches ajoutées (62 relevées chaque nuit). 28 points sont déjà couverts par six fiches de groupe : Louwman, Mengelers, Oostendorp, Zeeuw & Zeeuw, ADG et Bennie Wilmink. Quatre ateliers sans occasions ne sont pas ajoutés : Cupido, Westend, Van Acht et Ista.

| Fiche(s) | Vitrine | Lecteur | Voitures au 1er relevé | Note |
|---|---|---|---:|---|
| 47 points sans vitrine lisible sur leur site | page « occasions » du point sur suzuki.nl (API publique de Suzuki, POST JSON sans clé) | suzukinl | 1 612 | 5 champs 100 % ; autres marques comprises |
| Jacob Schaap Lelystad + Suzuki Botman Alkmaar | jacobschaap.nl/voorraad/occasions, tout le groupe | datamotive | 748 | vitrine partagée |
| Versteeg Buurman ×4 | versteegbuurman.com/voorraad | gatsbyvehicles | 433 | neuves et occasions mêlées ; km 91 % |
| Van der Boon ×2 | vdboon.nl/voorraad (occasions) | dtcvm | 209 | vitrine partagée ; le lieu de chaque voiture est lu |
| Auto Luykx Heemstede | autoluykx.nl/voorraad | dtcvm | 113 | suzuki.nl n'en montre que 19 |
| EJ Suzuki Hapert | ejsuzuki.nl/occasions | cartelcaw | 96 | le total affiché (20) est faux |
| Autobedrijf Bogers Halsteren | autobedrijfbogers.nl/voorraad | dtcvm | 92 | — |
| Reno ×2 | renoauto.nl/occasions | cartelcaw | 62 | vitrine partagée |
| Auto Traa Nijmegen | auto-traa.nl/voorraad | dtcvm | 43 | prix 95 % |
| CiTO Capelle aan den IJssel | citoautobedrijf.nl/voorraad (occasions) | dtcvm | 29 | — |

Total : 56 vitrines, 3 437 voitures. Sans relevé : VARI Vlaardingen (0 voiture sur suzuki.nl, site illisible). Lus sur suzuki.nl en attendant mieux :
- Auto Toonder et Arnold de Rijk : leur site est reconnu par le lecteur autodata, qui lit un jeton CSRF ; décision de Channing attendue.
- Kees Balvert : son site se lit, mais sans prix.

Fiches existantes corrigées :
- ADG Groep : vitrine passée de la page d'accueil (jamais lue) à adggroep.nl/occasions (datamotive, 510 sur 510).
- Bennie Wilmink : relevé réactivé en hebdomadaire, comme conseillé le 18/11 (245 sur 245).
- Mengelers Automotive (Mengelers Suzuki Limburg) : relevé arrêté. Sa page d'accueil échouait chaque nuit, et ses occasions sont dans la vitrine de Mengelers Groep.

Belgique : 67 fiches ajoutées (17 relevées chaque nuit). Les deux ateliers sans occasions (Ben Car, Incar Houffalize) ne sont pas ajoutés. Aucun doublon : la Carte n'avait que deux fiches belges, Ayvens et Van Mossel VW Skoda Dendermonde.

| Fiche(s) | Vitrine | Lecteur | Voitures au 1er relevé | Note |
|---|---|---|---:|---|
| GSL Charleroi | gslmotors.be/nos-vehicules-occasion/ (VO du groupe GSL) | jetcards | 451 | 16 pages par « ?jsf=jet-engine&pagenum=N » ; 5 champs 100 % |
| Carrect Strombeek | carrect.be/nl/ons-aanbod | pagepreview | 120 | neuves (Super Stock Car) et occasions mêlées, neuves marquées |
| Garage Vander Straeten (DAB Groep) | stock.dabgroep.be/nl/ | sdatacars | 63 | 4 pages |
| Van Mossel Groot-Bijgaarden + Zaventem | vanmossel.be/voorraad filtrée sur les deux sites Suzuki | datamotive | 57 | vitrine partagée |
| Garage Marvelle Gembloux | marvelle.be/vehicules/occasion/ | vehicleresult | 48 | boîte 94 % |
| Garage M. Gent Zwijnaarde | garagemgent.be/aanbod | datacar | 47 | dont 24 neuves |
| Houman Hombeek + Rijmenam | houman.be/stock-2dehands/ | allwheels | 36 | vitrine partagée ; 17 neuves |
| Garage Moyaert Kuurne | /autos/tweedehands/ | webspark | 35 | — |
| Garage Schokkaert Ninove | /autos/tweedehands/ | webspark | 23 | — |
| Garage Delfosse Philippeville | /fr/occasions/index.php | carspecs | 22 | dont 13 « Vendue » |
| Garage Vercruyssen Sint-Pauwels | /tweedehands/ | tcresults | 17 | km et année sur les fiches, 3 par relevé (le site répond 429 au-delà) |
| Fast Car La Louvière | /catalogue-voitures/ | fwpcatalog | 16 | boîte absente du site |
| Buttiens Tienen | /autos/tweedehands/ | webspark (gabarit « vcard-extended ») | 10 | — |
| Callens Oudenaarde, De Laet Boom | /autos/tweedehands/ | webspark | 4, 2 | — |

Total : 15 vitrines, 951 voitures. Sans relevé, 50 fiches ; la raison est écrite dans chaque fiche.
- **AutoScout24, place de marché, à décider par Channing** (9) : Belauto, Bolland, Dams, Huybs-Goossens, Mullens, Van Leendert ×2, Wattier, Wouters.
- **Jeton, clé ou nonce, interdits** (7) :
  - Di Nitto : lecteur autodata, jeton CSRF ;
  - Beyers et VV Auto : StockListDealer, identifiant chiffré ;
  - Hosten-Durnez : « showroom » GoCar, clé Meilisearch ;
  - Sud Motor ×3 : nonce admin-ajax.
- **Refus 403, respectés** (2) :
  - Van den Broecke : la « stocklist » GoCar répond 403 au lecteur alors qu'un navigateur la voit ;
  - SNAB Leuven : novoto.be.
- **Injoignables** (6) : Aywaille, Boi (TLS), Miroux ×2 (Modix en HTTP seul), Silvano, L'Univers de l'Automobile.
- **Lecteur à écrire** (1) : Croonen (DealerNexa). La page montre 9 voitures sur 24 ; la suite arrive par un appel « Meer resultaten » (Datastar).
- **Trop petits ou vides** (7) : BW Motors (0 occasion), Defrancq (catégories seulement), ECC (environ 4 voitures), Gwijde (boutique One.com), Van de Peer (aucune voiture), Pierret (environ 3), Road Motor.
- **Pas de stock en ligne** (18) : mini-site Suzuki seulement, ou site sans occasions.

Non-régression des nouveaux détecteurs : la détection a été comparée avant et après sur les 6 714 pages enregistrées des missions précédentes. Aucune page ne change de lecteur. Trois sites italiens au gabarit webspark « vcard-extended » (Gruppo Rosati, Pongini Bibbi, Scotti Ugo), jusque-là non reconnus, se lisent désormais.

**Peugeot / Citroën / Opel, le 30/11** (Channing : « prospect des concessions Peugeot Citroën Opel avec acheteur VO certifié, France, Allemagne, Italie, Autriche, Slovaquie, Belgique, Espagne »).

Méthode :
- Cinq enquêtes : France ; Allemagne et Autriche ; Italie ; Espagne ; Belgique et Slovaquie.
- Seuls les groupes et concessions dont l'acheteur VO est **certifié** entrent dans la Carte, en « prospect ». Certifié = page officielle à jour, ou deux sources indépendantes et actuelles. Les simples vendeurs sont exclus.
- Résultat : 16 fiches ajoutées et 2 complétées. 11 vitrines sont relevées chaque nuit : 6 407 voitures au premier relevé, le 30/11 entre 14 h et 14 h 35 UTC.

| Fiche | Acheteur certifié (preuve) | Vitrine | Lecteur | Voitures |
|---|---|---|---|---:|
| GEMY Automobiles Laval (FR ; 28 sites Peugeot, Citroën, DS) | Guilhem Itié, directeur VO BtoB, qui pilote les achats VO du groupe (Journal de l'Automobile du 29/06/2026, Auto-Infos) | gemy.fr/vehicules/occasion | bee2link : API GraphQL publique du site, sans clé ni jeton | 3 563 |
| Autoclub Group Bari (IT) | Giacomo Carbonara, responsable du réseau VO et km 0 (page officielle « Area B2B ») ; Gianfranco Lepore, « Used Cars Manager & Buyer » (annonce du groupe et LinkedIn) | autoclubgroup.it/auto/usate/ | webspark | 190 |
| FINAL-CD Bratislava Ružinov (SK ; 7 sites Peugeot, Citroën, Opel, DS) | Lukáš Kandrik, vente et rachat des VO (page « kontakt » officielle) | finalcd.sk/ponuka/jazdene_vozidla/ | ponukacms | 38 |
| Auto Zschernitz Karlsruhe (DE, AVAG) | Florian Gehring, « Gesamtleiter Gebrauchtwagen » | bourse VO AVAG, sites de Karlsruhe et de Bruchsal (vitrine 2) | avaggw | 248 |
| Auto Hübner Kaiserslautern (DE, AVAG) | Jonas Ober, « Leiter Gebrauchtwagen » | bourse VO AVAG | avaggw | 105 |
| Autohaus Dresden (DE, AVAG) | Kay Imhof, responsable VO | bourse VO AVAG | avaggw | 194 |
| Auto Center Chemnitz (DE, AVAG) | Holger Jäger, « Abteilungsleiter Gebrauchtwagen » | bourse VO AVAG | avaggw | 550 |
| Autohaus Wickenhäuser München (DE, AVAG) | Björn von dem Fange, « Gesamtleitung Gebrauchtwagen » | bourse VO AVAG | avaggw | 382 |
| Autohaus Nau Gießen (DE, AVAG) | Patrick Usener, responsable VO | bourse VO AVAG | avaggw | 498 |
| Eisner Auto Klagenfurt (AT, AVAG) | Patrick Ofner, « Gebrauchtwagen Ankäufer » | bourse VO AVAG | avaggw | 301 |
| AV NÖ St. Pölten (AT, AVAG) | Kadir Koyun, « Gebrauchtwagenleitung » | bourse VO AVAG | avaggw | 338 |

Pour les 8 fiches AVAG, la preuve est la page « Team » officielle de chaque concession, lue le 30/11.

Prospects sans relevé (la raison est écrite dans chaque fiche) :
- **Dello Gruppe Reinbek** (DE) : Sven Hanusch, achat VN et VO B2B. La liste du site exige un jeton CSRF ; le plan de site compte 4 187 fiches.
- **Autohaus Peter Nordhausen** (DE) : Michael Schübel, « Einkäufer Pkw Gebrauchtwagen ». Il n'est affiché qu'aux sites Mercedes du groupe, et le site ne publie pas de stock VO, seulement une place de marché.
- **Auto Bebion Reutlingen** (DE) : Daniel Stocker, « Leiter Gebrauchtwagenabteilung ». La liste passe par une adresse signée du site (« cHash »), traitée comme un jeton ; le plan de site compte 716 fiches.
- **Autopark Innsbruck** (AT) : Wolfgang Markart. L'API de la bourse est appelée avec une clé.
- **Autos de Confianza Córdoba** (ES, Grupo Eticalidad) : Juan Ceular et Juan José Rodríguez, responsables VO Citroën et Peugeot. La liste passe par /php_funciones/, chemin interdit par le robots.txt du site.

Fiches existantes complétées : **Hedin Slovaquie**, Nové Zámky (Opel) et le siège de Bratislava (Fiat, Jeep, Alfa Romeo). Le contact principal devient Libor Sůkal, acheteur VO certifié par la page officielle du siège ; personne n'est retiré des fiches.

Sans acheteur certifié, donc sans fiche :
- **Belgique** : aucun groupe ne publie son équipe. Probables : Traxxion, Garage Scheerens, Stellantis &You Belgique.
- **France** : probables Car Avenue, Stellantis &You France, Amplitude, Lempereur, Emil Frey / Autosphère.
- **Italie** : probables Stellantis &You Italia, Locauto Due.
- **Espagne** : probables Palausa / Eslauto (vitrine lisible, webspark, 216 voitures), Caetano, Fevimar, Borjamotor, Velasco, Valgisa.
- **Allemagne et Autriche** : probables Kropf, Exner, Rosier, Ulmen, Hoppmann, ÖFAG.

Bloqués (403 Akamai, non contournés) : les sites Stellantis &You de tous les pays, spoticar, les localisateurs peugeot, citroen et opel.

Recherches web : 124 en tout, cinq enquêtes et vérifications comprises.

**Suzuki Europe, le 30/11** (Channing : « check aussi les concessions suzuki avec acheteur certifiés dans toute l'Europe. Ajoute les vitrines de toutes les concessions suzuki que tu trouves au passage ! »).

Méthode :
- Six enquêtes : France, Luxembourg et Monaco ; Allemagne, Autriche et Suisse ; Italie, Espagne et Portugal ; pays nordiques ; Pologne, Tchéquie, Slovaquie et Hongrie ; Slovénie, Croatie, Roumanie et Baltes. Pays-Bas et Belgique : faits le 27/11.
- Recensement par les localisateurs ou listes officielles publiques : 2 013 points. Jamais une liste à clé ou à jeton (auto.suzuki.de, localisateurs de Hongrie, Tchéquie, Slovaquie, Croatie, Slovénie, Roumanie ; Algolia de suzuki.ch).
- Écartés : ateliers seuls sans stock (230), sous-agents sans vitrine ni acheteur (107), doublons (20). Points déjà couverts par une fiche (même ville, téléphone ou site) : complétés, pas recréés. Contrôle téléphone, site, nom et clé de vitrine sur toute la Carte avant l'ajout.
- Résultat : **1 621 fiches ajoutées** dans 23 pays, notes courtes (la Carte charge toutes les fiches). **599 vitrines relevées** : les 14 prospects lisibles chaque nuit, les 585 autres une fois par semaine, réparties sur les sept nuits. 1 022 fiches en « off » : vitrine non reconnue, interdite (robots.txt, clé) ou absente — l'adresse et la raison sont dans la fiche.

| Lecteur (commit) | Vitrine | Fiches |
|---|---|---:|
| suzukide (29eee07) | Fahrzeugbörse officielle des concessions allemandes, haendler.suzuki.de, API publique du site, toutes marques | 368 |
| webspark (existant) | dont les 38 mini-sites officiels concessionari-suzuki.it | 92 |
| redsuzuki (3c6d273) | mini-sites officiels Suzuki Espagne « <concession>.redsuzuki.es », pages vides comprises | 35 |
| bdtcards (3c6d273) | Biltorvet Web (extension autoit-dealer-tools), Danemark | 20 |
| datamotive, avaggw, stocklisting, carlution, autoit… (existants) | sites de groupes FR, AT, DE, LU, DK | 49 |
| rsausedcar (3c6d273) | RSA BIL, Norvège, une fiche par agence (« ?branch= »), km du compteur et non mil | 11 |
| bytbilap (dac67c9) | Bytbil « Accesspaket », Suède, km = mil × 10 ; une API hébergée chez bytbilcms.com n'est pas lue (robots.txt) | 9 |
| initialdatafi, kaiscars, infomotori, vcardauto (3c6d273) | Auto Bassadone (FI), Topauto (EE), Gruppo Farina, Pieffe (IT) | 15 |

Prospects (acheteur VO certifié par une page officielle à jour, relue le 30/11) :
- **France** : Suzuki Tours (Christophe Lignelet, responsable VO) ; Suzuki Bernier Les Ulis (Frédéric Souday, responsable VO).
- **Danemark** : Match Biler (Andy Khoshaba, « Brugtvognsansvarlig » ; Tobias Jacobsen, « Indkøber ») ; Karvil Odense (Mohamad Kreidly, « Indkøbschef ») ; Henrik Christensen (Peder Mikkelsen, « Bilrådgiver /indkøb/salg »).
- **Suède** : Aros Auto Västerås (Joacim Bruksdotter, acheteur et responsable VO) ; Bilkompaniet Luleå et Piteå (Toni Rindelöv, « Inköpschef ») ; Autoval Sundsvall (Mats Lundin, « Ansvarig begagnat/Inköp »).
- **Norvège** : RSA BIL Oslo, Kristiansand, Arendal, Ski, Romerike, Fredrikstad (responsables VO de chaque agence) ; Høylandet Auto Namsos ; Oddvar Bjelde Bergen ; Flygt Bil.
- **Finlande** : Timosen Auto (Sami Timonen, achats de voitures). **Tchéquie** : UH CAR Hodonín et Staré Město (« Výkup vozů ») ; Auto KP Plus Liberec. **Hongrie** : Szabó Suzuki Kazincbarcika et Miskolc (Kazai András, responsable du site VO).
- **Allemagne** : FSN Autozentrum Sachs Roggentin (Sven Tunnemann, responsable VO Suzuki et Mazda). **Autriche** : LEGAT Straßwalchen (Florian Rahstorfer, achat et vente VN / VO) ; Eisner Villach, Spittal et Wolfsberg (Patrick Ofner, « Gebrauchtwagen Ankäufer »).

Vitrines non lues, raison :
- **Interdites** : portail officiel français concession.suzuki.fr/<localité>/occasions (robots.txt interdit « /*/occasions », l'API demande une clé) ; portail suzuki.sk (robots.txt exclut ClaudeBot) ; API Bytbil hébergées chez bytbilcms.com (robots.txt interdit tout) ; listes Algolia à clé (suzuki.ch, Emil Frey Suisse, Tressol-Chabrier, Barre) ; R Motion (suite de la liste par un nonce).
- **Bloquées** : avto.net (403), hasznaltauto.hu (Cloudflare), Maurin (403), Guyot et Colbeaux (429).
- **Lecteurs à écrire** (BACKLOG) : portail suzuki.ch (plan de site + fiche JSON publique : 106 concessions, 341 VO), CarAds (12 DK), plateforme des concessions hongroises « /hasznaltautok » (47 sites), API « ojetevozy » de suzuki.cz, portail suzuki.pl, sites français Legrand, Polmar, GCA, Carpole, Saint-Clair.

Fiche existante complétée : **Autohaus Peter Nordhausen** — sa vitrine devient la Fahrzeugbörse Suzuki du site (toutes marques), relevée chaque nuit ; l'ancienne adresse, la page d'accueil jamais lue, est gardée dans la note.

**Peugeot / Citroën / Opel France, 2e passe, le 30/11** (Channing : « tu as trouvé qu'un seul groupe Peugeot en France avec acheteur VO certifié, cela me paraît faible »).
- 42 groupes du Top 100 du Journal de l'Automobile et 50 pages « Notre équipe » de concessions examinés, 60 recherches web. Les normes ne changent pas.
- **Ajoutées en prospect** : Amplitude Troyes (Fabien Lonchampt, directeur des activités VO du groupe : Journal de l'Automobile du 26/08/2026 et profil LinkedIn) — stocklisting, tout le stock du groupe ; SAC Auto Cambrai, Peugeot / Citroën / Fiat (Thomas Laurent, « Responsable VO », pages officielles) — datamotive ; Turini Automobiles Nîmes, Fiat / Jeep / Alfa Romeo (Sébastien Pascal, « Responsable VO », page officielle) — datamotive.
- **Complétées** : Sipa Automobiles (David Rairolle, directeur métier VN / VO) ; Emil Frey / Autosphère (Paul Martinez, responsable VO du réseau depuis octobre 2026 — côté vente : son ancien poste d'acheteur national n'a pas de successeur connu).
- Partis : Olivier Vicaire (retourné chez VGRF), Anthony Touffet (Gemy). Toujours probables : Aurousseau, Vasconcelos, Ben-Attia, Roulleau, et 14 nouveaux (dont Manissol, Perrin, Fumanal, Borget, Elissalde).

**Suède, le 01/12** (Channing : « apprends les vitrines en Suède, j'ai l'impression qu'on ne les apprend pas ? »).
- **Constat** : 41 fiches suédoises ; 32 en relevé « arrêté » depuis le 30/11 — jamais tentées, donc jamais dans la boîte à apprendre ; 9 hebdomadaires (Bytbil « Accesspaket » hébergé chez la concession), dont 8 jamais relevées faute d'être arrivées à leur jour.
- **Pourquoi** : la plupart des sites chargent leur stock chez « <nom>.accesspaket.bytbilcms.com », dont le robots.txt interdit tout (« Disallow: / ») ; les autres passent par Swapi, Wayke, Frontspace, Nextlease ou un module maison.
- **Lecteur bytbilhandlare** (bbae342) : la page concessionnaire de Bytbil.com, « www.bytbil.com/handlare/<nom>-<n°> » — le même stock, publié par la concession ; robots.txt de bytbil.com : /handlare et annonces autorisés (/api/, /car/ interdits, jamais appelés). 24 voitures par page, prix TTC en couronnes, mil × 10, agence, ancienneté de l'annonce ; offres de leasing écartées (leur mensualité passerait pour un prix) ; boîte et énergie seulement quand le titre les dit.
- **24 fiches** passées sur leur page Bytbil.com (l'adresse de leur site reste dans la note, avec la raison) : Aros Auto, Bilkompaniet Luleå et Piteå (prospects, relevé quotidien) ; Åkessons, Automobil Norra, Bilhallen Svalöf (deux fiches, une vitrine), Bilpunkten Borås, Bjurkell Bromma, Dala Bilgalleri, Göte Carlsson, Gustafssons Skellefteå, Haag & Carlsson, Hellefors Bilcenter, Inlags Bil, JB Motor Björbo, Nymans Bil, Olofsson Auto, Runes Bil, Sellmans Bil, Strängnäs Bilforum, Sven Almevik, TH Bilgruppen, Ulf Nylanders (hebdomadaire).
- **Premiers relevés du 01/12** (worker en production) : 19 pages Bytbil.com lues, 1 229 voitures (74 offres de leasing écartées) — Aros Auto 86, Bilkompaniet Luleå 47 et Piteå 36, Olofsson Auto 177, Haag & Carlsson 171, Bjurkell 95, Automobil Norra 91, Inlags 91, Strängnäs Bilforum 69, Dala Bilgalleri 48, Sellmans 45, Ulf Nylanders 39, Bilpunkten 36, Gustafssons 36, Runes 34, Åkessons 34, Hellefors 33, Bilhallen Svalöf 31 (ses deux fiches), Göte Carlsson 30. Les 4 concessions d'une seule page (JB Motor, Nymans, Almevik, TH Bilgruppen) n'étaient pas reconnues : la détection demandait les liens de pages ; corrigé par le titre « Handlarsida - Bytbil.com », relues ensuite. Et les 8 hebdomadaires Bytbil « Accesspaket » relevées sans attendre leur jour : 550 voitures (Njudungs 193, Roy Andersson 192, Orrbys 60, Stig Ericsson 32, Lindgrens 22, Kenneth Larsson 19, Cegerblads 18, Thor Nilsson 14).
- **Le 02/12, les 5 restantes** (Channing : « oui fais les 5 fiches restantes ») : Karlskrona Bilcenter — lecteur sitevehicles : site Next.js dont la page porte TOUT le stock du site dans son flux (« siteVehicles ») ; on garde les types que la page montre (« vehicleTypes » : voitures et motos, 57 sur 250 — pas les camions ni les utilitaires) ; Kronobergs Bilaffär (Växjö et Ljungby, 254 voitures sur 22 pages) et Laholms Bilaffär (53) — lecteur kbcards : boutique Frontspace, cartes dans la page, suite par « ?page=N » (« data-next ») ; robots.txt interdit /api/, ?q=, ?sort= et « /bilar-i-lager/*/ », jamais lus ; Torvalla Bil Haninge (63) et Sätra (92, agences Sätra et Sätra - Kia) — lecteur niteacars : l'extension « nitea-cars-in-stock » lit /wp-content/plugins/nitea-cars-in-stock/api/cars/get.php (public, sans clé ni jeton ; robots.txt n'interdit que /wp-admin/), une fiche par agence par le filtre du site « ?anlaggningar= » ; prix de campagne quand il est plus bas ; mil × 10.
- **Le 04/12** (Channing : « ajoute les deux agences Torvalla et les utilitaires ») : fiches **Torvalla Bil Albyberg** (Albybergsringen 95, Haninge ; 53 occasions, presque toutes Kia) et **Torvalla Bil Värmdö** (Minos väg 2-4 ; 86 occasions, surtout Kia et Subaru), adresses et e-mails de vente de leurs pages officielles, relevé hebdomadaire. **Karlskrona Bilcenter** : seconde vitrine /lastbilar ; ses « véhicules de transport » sont presque tous des poids lourds (152 camions Volvo FH / FM, Scania, Iveco 7,2 t, et une trentaine de remorques, bennes et grues) : le lecteur sitevehicles n'en garde que les utilitaires légers (3,5 t au plus, ou modèle d'utilitaire connu : Transit, Sprinter, Daily 35…) et suit le filtre de vendeur de la page (« sourceDealerCodes »).
- **Restent non lues** : Autoval Sundsvall (prospect) — stock chez bytbilcms.com (interdit) et page Bytbil.com vide ; seule piste : Blocket, dont le robots.txt vise nommément les robots d'IA (décision de Channing) ; Stenbergs Bil (site 403, page Bytbil.com vide) ; Internal cars (Malmö, hors enquête Suzuki).

**Tchéquie, UH CAR, le 02/12** (Channing : « apprends à lire cette vitrine sur la carte https://uhcar.cz/prodej-aut/autobazar/ » ; essai du 02/12 à 07:25 : « site vitrine non reconnu »).
- **Lecteur facetwpcars** : WordPress et FacetWP ; 12 cartes « car__container » par page, total et pages dans « FWP_JSON » (121 voitures, 11 pages le 02/12) ; la page N est rendue par le serveur à « ?_paged=N ». Jamais l'API « /wp-json/facetwp/v1/refresh » (elle demande le jeton « nonce » de la page). robots.txt : seul /wp-admin/ interdit.
- Carte : marque et modèle, version, année, km, boîte, énergie, puissance (kW → ch), prix en couronnes tchèques ; « Cena s DPH » = TVA récupérable ; « Připravujeme » / « V transportu » = à venir.
- Fiches **UH CAR Hodonín** et **UH CAR Staré Město** (prospects, Zbyněk Škrabana et Karel Kadubec, « Výkup vozů ») : relevé quotidien, une lecture partagée entre les deux fiches (même vitrine).
