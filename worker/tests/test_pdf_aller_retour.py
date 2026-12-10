"""beta.38 - Aller / Retour : un tour avec retour s'imprime en deux transports
consécutifs (« Aller » A -> B puis « Retour » B -> A, chacun avec ses lignes) sur
le PDF et dans le récap de signature (même contexte). Sans retour : inchangé."""

from app import pdf


def _tour(avec_retour, lignes):
    return {
        "id": 7, "expediteur": None, "destinataire": None, "_avec_retour": avec_retour,
        "chargement_site": "Chantier Lagny", "chargement_societe": None,
        "chargement_adresse": "18 rue du Chantier, 77400 Lagny", "chargement_nom": "Chantier Lagny",
        "dechargement_site": "Veolia – Noisy", "dechargement_societe": "Veolia",
        "dechargement_adresse": "6 rue de la Plaine, 93160 Noisy", "dechargement_nom": "Veolia · Noisy",
        "destinataire_nom": None, "lignes": lignes,
    }


GRAVATS = {"nom": "Gravats", "quantite": 1, "unite": "benne", "sens": "aller",
           "unite_aff": "benne", "quantite_aff": "1"}
SABLE = {"nom": "Sable", "quantite": 8, "unite": "t", "sens": "retour", "unite_aff": "t", "quantite_aff": "8"}


def test_sans_retour_contexte_inchange():
    out = pdf.transports_du_tour(_tour(False, [dict(GRAVATS)]))
    assert len(out) == 1
    t = out[0]
    assert "sens_aff" not in t and "_avec_retour" not in t
    assert [lg["nom"] for lg in t["lignes"]] == ["Gravats"]
    assert "sens" not in t["lignes"][0]


def test_avec_retour_deux_transports_inverses():
    aller, retour = pdf.transports_du_tour(_tour(True, [dict(GRAVATS), dict(SABLE)]))
    assert aller["sens_aff"] == "Aller" and retour["sens_aff"] == "Retour"
    assert aller["chargement_nom"] == "Chantier Lagny" and aller["dechargement_nom"] == "Veolia · Noisy"
    assert retour["chargement_nom"] == "Veolia · Noisy" and retour["dechargement_nom"] == "Chantier Lagny"
    assert retour["chargement_adresse"].startswith("6 rue de la Plaine")
    assert retour["dechargement_adresse"].startswith("18 rue du Chantier")
    assert [lg["nom"] for lg in aller["lignes"]] == ["Gravats"]
    assert [lg["nom"] for lg in retour["lignes"]] == ["Sable"]


def test_lignes_retour_ignorees_sans_retour():
    (t,) = pdf.transports_du_tour(_tour(False, [dict(GRAVATS), dict(SABLE)]))
    assert [lg["nom"] for lg in t["lignes"]] == ["Gravats"]


def _ctx(tours):
    return {
        "transporteur": pdf.TRANSPORTEUR,
        "lv": {"numero": "KER-03999", "date": "01/12/2026", "expediteur": "Client test",
               "destinataire": "Client test", "projets_aff": "", "heures_aff": "de 7 h 00 à 16 h 00"},
        "prestations": [], "tours": tours, "signee": False, "same_parties": True,
    }


def _numerotes(tours):
    for rang, t in enumerate(tours, 1):
        t["rang"] = rang
    return tours


def test_rendu_html_aller_puis_retour():
    # Maquette v12 : l'aller et le retour sont deux trajets numérotés (1 puis 2), le retour
    # avec les lieux inversés ; plus de libellé « Aller » / « Retour ».
    tours = _numerotes(pdf.transports_du_tour(_tour(True, [dict(GRAVATS), dict(SABLE)])))
    html = pdf.render_html(_ctx(tours))
    assert html.index("Gravats") < html.index("Sable")
    assert '<td class="n" rowspan="1">1</td>' in html and '<td class="n" rowspan="1">2</td>' in html
    assert ">Aller<" not in html and ">Retour<" not in html


def test_rendu_html_sans_retour_sans_libelle():
    html = pdf.render_html(_ctx(_numerotes(pdf.transports_du_tour(_tour(False, [dict(GRAVATS)])))))
    assert ">Aller<" not in html and ">Retour<" not in html
    assert 'class="sens"' not in html


class _FakeDb:
    def query_one(self, sql, params=None):
        return {"id": 1, "numero": "KER-09998", "date_etablissement": "2026-12-01",
                "date_prise_en_charge": "2026-12-01", "expediteur": "", "destinataire": "",
                "dest_identique": True, "heures": None, "statut": "a_signer",
                "client_nom": "Client test", "client_adresse": "1 rue Test", "projets": []}

    def query(self, sql, params=None):
        if "FROM bon.tours" in sql:
            assert "t.avec_retour" in sql
            return [{"id": 10, "avec_retour": True, "chargement_site": "Chantier", "chargement_societe": None,
                     "chargement_adresse": "18 rue du Chantier", "dechargement_site": "Veolia – Noisy",
                     "dechargement_societe": "Veolia", "dechargement_adresse": "6 rue de la Plaine",
                     "destinataire": None}]
        if "FROM bon.tour_lignes" in sql:
            assert "tl.sens" in sql
            return [{"nom": "Gravats", "quantite": 1, "unite": "benne", "article_id": 1, "sens": "aller"},
                    {"nom": None, "quantite": None, "unite": "benne", "article_id": None, "sens": "retour"},
                    {"nom": "Sable", "quantite": 8, "unite": "t", "article_id": 2, "sens": "retour"}]
        return []


def test_build_context_aller_retour(monkeypatch):
    fake = _FakeDb()
    monkeypatch.setattr(pdf.db, "query_one", fake.query_one)
    monkeypatch.setattr(pdf.db, "query", fake.query)
    ctx = pdf.build_context(1)  # PDF + récap /worker/lv/{id}/recap
    assert [t["sens_aff"] for t in ctx["tours"]] == ["Aller", "Retour"]
    assert [t["rang"] for t in ctx["tours"]] == [1, 2]   # v12 : colonne N°
    assert ctx["tours"][1]["chargement_nom"] == "Veolia · Noisy"
    # Ligne vide du retour jamais imprimée (beta.37.1).
    assert [lg["nom"] for lg in ctx["tours"][1]["lignes"]] == ["Sable"]
    assert ctx["tours"][0]["lignes"][0]["unite_aff"] == "benne"
