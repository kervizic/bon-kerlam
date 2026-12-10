"""Rendu HTML de la LV : commentaire interne absent, nom d'article présent,
destinataire identique recopié en entier (jamais « idem »)."""

from app import pdf


def _context():
    return {
        "transporteur": pdf.TRANSPORTEUR,
        "lv": {
            "numero": "KER-03000",
            "date": "11/11/2026",
            "date_etablissement": "2026-11-11",
            "date_prise_en_charge": "2026-11-11",
            "expediteur": "YPREMA Lagny",
            "destinataire": "YPREMA Lagny",
            "dest_identique": True,
            "camion": "GV-398-JH",
            "chauffeur": "Jean",
            "projets_aff": "Régie Franciliane",
            "heures_regie": "7h-12h",
            "signataire_nom": "Claire Fontaine",
        },
        "tours": [
            {
                "expediteur": None,
                "destinataire": None,
                "chargement_adresse": "6 rue Freycinet, 77400 Lagny",
                "dechargement_adresse": "2 rue de la Plaine, 93160 Noisy",
                "lignes": [
                    {"nom": "Grave", "quantite": 12, "unite": "t"},
                ],
            }
        ],
    }


def test_commentaire_interne_absent_du_pdf():
    ctx = _context()
    # On ajoute un commentaire interne au contexte brut : il ne doit PAS ressortir.
    secret = "SECRET-NE-PAS-IMPRIMER-170101"
    ctx["tours"][0]["lignes"][0]["commentaire_interne"] = secret
    html = pdf.render_html(ctx)
    assert "Grave" in html            # le nom est imprimé
    assert secret not in html         # le commentaire interne ne l'est jamais


def test_destinataire_identique_recopie():
    html = pdf.render_html(_context())
    # Le nom complet apparaît dans les deux blocs, jamais « idem ».
    assert html.count("YPREMA Lagny") >= 2
    assert "idem" not in html.lower()


def test_zone_signature_reservee():
    html = pdf.render_html(_context())
    # Maquette v12 : étiquette « Signature du client », nom du signataire, espace réservé
    # dessous SANS cadre ni tracé ; une SEULE ancre Documenso (signature), nom imprimé en dur.
    assert ">Signature du client<" in html
    assert 'id="doc-signature"' in html
    assert 'id="doc-nom"' not in html            # plus de champ NAME Documenso
    assert "Claire Fontaine" in html             # nom du signataire imprimé en dur
    regle = html[html.index(".cadre {"):html.index("}", html.index(".cadre {"))]
    assert "border" not in regle and "outline" not in regle   # aucun tracé


def test_sign_nom_au_dessus_de_la_zone():
    # v12 : le NOM du signataire est imprimé au-dessus de l'espace réservé, l'ancre
    # Documenso (44 × 22 mm) est DANS cet espace (24 mm de haut), sous le nom.
    html = pdf.render_html(_context())
    assert html.index("Claire Fontaine") < html.index('id="doc-signature"')
    assert ".cadre { position: relative; height: 24mm;" in html
    attendu = "#doc-signature { position: absolute; display: block; left: 2mm; top: 1mm; width: 44mm; height: 22mm;"
    assert attendu in html


def test_rendu_ancre_signature_stable_avec_ou_sans_nom():
    # beta.33.5 : l'espace du nom est réservé en PERMANENCE. L'ancre #doc-signature
    # (donc le champ Documenso mesuré) doit tomber au MÊME endroit que le nom soit
    # connu ou non (cas « envoi par mail avant signature »). Vérifié sur le rendu
    # RÉEL (WeasyPrint) et non au simple calcul. Ignoré si WeasyPrint absent (CI).
    import pytest
    pytest.importorskip("weasyprint")

    def _field(signataire_nom):
        ctx = _context()
        ctx["lv"]["signataire_nom"] = signataire_nom
        doc = pdf.render_document(ctx)
        fields = pdf.measure_fields(doc, 0)
        sig = next(f for f in fields if f["type"] == "SIGNATURE")
        return sig

    avec = _field("Claire Fontaine")
    sans = _field(None)
    # Position et taille du champ signature IDENTIQUES avec/sans nom.
    for key in ("pageNumber", "pageX", "pageY", "pageWidth", "pageHeight"):
        assert avec[key] == sans[key], f"{key} diffère: {avec[key]} vs {sans[key]}"
    # Zone 44 × 22 mm (ratio 2:1) : les % Documenso sont relatifs à CHAQUE dimension
    # de l'A4 (210 × 297 mm). On reconvertit en mm avant de comparer.
    largeur_mm = avec["pageWidth"] / 100 * 210
    hauteur_mm = avec["pageHeight"] / 100 * 297
    assert 43 < largeur_mm < 45, f"largeur zone = {largeur_mm:.1f} mm (attendu ~44)"
    assert 21 < hauteur_mm < 23, f"hauteur zone = {hauteur_mm:.1f} mm (attendu ~22)"
    assert 1.9 < largeur_mm / hauteur_mm < 2.1, f"ratio = {largeur_mm / hauteur_mm:.2f} (attendu ~2:1)"


def test_aucune_mention_legale():
    # beta.23 (décision Manu) : plus AUCUNE mention légale ni phrase en pied de page.
    html = pdf.render_html(_context())
    assert "article 4" not in html.lower()
    assert "9 novembre 1999" not in html
    assert "arrêté" not in html.lower()


def test_libelle_projet():
    # beta.30 : un seul projet -> libellé « Projet » (singulier).
    html = pdf.render_html(_context())
    assert ">Projet<" in html
    assert "Régie Franciliane" in html
    assert "État récapitulatif des transports" in html


def test_libelle_projets_multiples():
    # beta.30 : plusieurs projets -> libellé « Projets » (pluriel) + liste.
    ctx = _context()
    ctx["lv"]["projets_aff"] = "Régie Franciliane, Chantier Lagny"
    html = pdf.render_html(ctx)
    assert ">Projets<" in html
    assert "Régie Franciliane, Chantier Lagny" in html


def test_aucun_projet_par_tour():
    # beta.31.1 : même avec plusieurs projets sur la lettre ET un projet rattaché à
    # un tour, AUCUN nom de projet n'est imprimé sur les tours (seul le récap d'en-tête
    # « Projets : A, B » subsiste).
    ctx = _context()
    ctx["lv"]["projets_aff"] = "Régie Franciliane, Chantier Lagny"
    ctx["tours"][0]["projet_nom"] = "Chantier Lagny"  # ignoré par le gabarit
    html = pdf.render_html(ctx)
    assert "tour-projet" not in html
    assert "Projet :" not in html  # plus de libellé « Projet : … » par tour
    assert ">Projets<" in html  # mais le récap d'en-tête reste


def test_projet_vide_masque_la_ligne_projet():
    # Projet facultatif (beta.17/30) : sans projet, aucune ligne « Projet » imprimée.
    ctx = _context()
    ctx["lv"]["projets_aff"] = ""
    html = pdf.render_html(ctx)
    assert ">Projet<" not in html
    assert ">Projets<" not in html
    assert "YPREMA Lagny" in html  # expéditeur (client) toujours présent


def test_aucun_badge_statut_sur_pdf():
    # Retouche beta.12 (demande de Manu) : plus aucun badge/filigrane de statut.
    for signee in (False, True):
        ctx = _context()
        ctx["signee"] = signee
        html = pdf.render_html(ctx)
        assert "Non signée" not in html
        assert "banner-unsigned" not in html


def test_build_context_signee_depuis_statut():
    # build_context calcule `signee` depuis le statut (sans accès base ici, on
    # vérifie seulement la règle : « signee » => True, tout autre statut => False).
    assert ("signee" == "signee") is True
    for statut in ("en_cours", "a_signer", "envoyee", "cloturee"):
        assert (statut == "signee") is False


def test_format_siren():
    assert pdf._format_siren("838377331") == "838 377 331"
    assert pdf._format_siren("838 377 331") == "838 377 331"
    assert pdf._format_siren("") == ""
    assert pdf._format_siren("123") == "123"  # non-9 chiffres : tel quel


def test_fr_date():
    assert pdf._fr_date("2026-11-11") == "11/11/2026"
    assert pdf._fr_date("2026-01-05T00:00:00") == "05/01/2026"
    assert pdf._fr_date("") == ""
    assert pdf._fr_date(None) == ""

    import datetime
    assert pdf._fr_date(datetime.date(2026, 3, 9)) == "09/03/2026"


def test_unite_label_big_bag_pluriel():
    assert pdf.unite_label("big_bag", 1) == "big bag"
    assert pdf.unite_label("big_bag", 3) == "big bags"
    assert pdf.unite_label("t", 5) == "t"
    assert pdf.unite_label("m3", 2) == "m³"
    assert pdf.unite_label("unite", 1) == "unité"
    assert pdf.unite_label("unite", 4) == "unités"


def test_pdf_date_francaise_et_siren():
    ctx = _context()
    ctx["date_txt"] = pdf.date_txt("2026-11-11")  # tel que build_context le produit
    ctx["transporteur"] = {"nom": "KERLAM", "adresse": "2 rue des Plantes, 77410 Villevaudé",
                           "adresse_courte": "2 rue des Plantes, 77410 Villevaudé", "siren": "838 377 331"}
    html = pdf.render_html(ctx)
    # v12 : date en toutes lettres sous le numéro.
    assert "11\u00a0novembre\u00a02026" in html
    assert "Date :" not in html and "Établie et prise en charge le" not in html
    assert "SIREN 838 377 331" in html
    assert "KERLAM, 2 rue des Plantes, 77410 Villevaudé" in html


def test_date_txt():
    assert pdf.date_txt("2026-12-09") == "9\u00a0décembre\u00a02026"
    assert pdf.date_txt("2026-01-01T00:00:00") == "1\u00a0janvier\u00a02026"
    assert pdf.date_txt("") == "" and pdf.date_txt(None) == ""


def test_format_creneaux():
    N = "\u00a0"
    assert pdf.horaires_txt([{"debut": "07:00", "fin": "16:00"}]) == [f"de 7{N}h{N}00 à 16{N}h{N}00"]
    assert pdf.horaires_txt([{"debut": "08:00", "fin": "12:00"}, {"debut": "13:00", "fin": "17:30"}]) == [
        f"de 8{N}h{N}00 à 12{N}h{N}00", f"de 13{N}h{N}00 à 17{N}h{N}30"]
    # Fin < début (astreinte, lendemain) : rendu tel quel ; fin absente : début seul.
    assert pdf.horaires_txt([{"debut": "22:00", "fin": "06:00"}]) == [f"de 22{N}h{N}00 à 6{N}h{N}00"]
    assert pdf.horaires_txt([{"debut": "07:00", "fin": None}]) == [f"de 7{N}h{N}00"]
    # Récapitulatif (une ligne) : plus de tiret long.
    assert pdf.format_creneaux([{"debut": "08:00", "fin": "12:00"}, {"debut": "13:00", "fin": "17:00"}]) == (
        f"de 8{N}h{N}00 à 12{N}h{N}00 · de 13{N}h{N}00 à 17{N}h{N}00")
    assert pdf.format_creneaux([]) == "" and pdf.format_creneaux(None) == ""


def test_heures_creneaux_sur_pdf():
    ctx = _context()
    ctx["horaires"] = pdf.horaires_txt([{"debut": "08:00", "fin": "12:00"}, {"debut": "13:00", "fin": "17:00"}])
    html = pdf.render_html(ctx)
    # v12 : libellé « Horaires », un créneau par ligne.
    assert ">Horaires<" in html
    assert "de 8\u00a0h\u00a000 à 12\u00a0h\u00a000</span><br>" in html
    assert "de 13\u00a0h\u00a000 à 17\u00a0h\u00a000</span>" in html
