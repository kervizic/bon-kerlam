"""beta.37.1 - une ligne d'article enregistrée mais vide (ni nature ni quantité)
n'est imprimée ni sur le PDF ni dans le récap de signature (même contexte)."""

from app import pdf


def test_lignes_imprimables_ecarte_les_lignes_vides():
    rows = [
        {"nom": None, "quantite": None, "unite": "t", "article_id": None},  # vide (photo seule)
        {"nom": "Grave", "quantite": 12, "unite": "t", "article_id": 1},
        {"nom": None, "quantite": 3, "unite": "benne", "article_id": None},  # quantité seule
        {"nom": "DIB", "quantite": None, "unite": "t", "article_id": 5},  # nature seule
        {"nom": None, "quantite": "", "unite": "m3", "article_id": None},  # vide
    ]
    out = pdf.lignes_imprimables(rows)
    assert [(r["nom"], r["quantite"]) for r in out] == [("Grave", 12), (None, 3), ("DIB", None)]


def test_lignes_imprimables_ne_change_pas_le_contexte_des_lignes_remplies():
    # article_id retiré : même contexte (donc même empreinte de cache) qu'avant beta.37.1.
    out = pdf.lignes_imprimables([{"nom": "Grave", "quantite": 12, "unite": "t", "article_id": 1}])
    assert out == [{"nom": "Grave", "quantite": 12, "unite": "t"}]
    assert pdf.lignes_imprimables(None) == []


class _FakeDb:
    """Base factice : renvoie une lettre, un tour, et ses lignes (dont une vide)."""

    def __init__(self):
        self.sql_lignes = ""

    def query_one(self, sql, params=None):
        return {"id": 1, "numero": "KER-09999", "date_etablissement": "2026-11-30",
                "date_prise_en_charge": "2026-11-30", "expediteur": "", "destinataire": "",
                "dest_identique": True, "heures": None, "statut": "a_signer",
                "client_nom": "Client test", "client_adresse": "1 rue Test", "projets": []}

    def query(self, sql, params=None):
        if "FROM bon.tours" in sql:
            return [{"id": 10, "ordre": 1, "chargement_site": "Veolia – Noisy", "chargement_societe": "Veolia",
                     "dechargement_site": None, "dechargement_societe": None, "destinataire": None}]
        if "FROM bon.tour_lignes" in sql:
            self.sql_lignes = sql
            return [{"nom": None, "quantite": None, "unite": "t", "article_id": None},
                    {"nom": "DIB", "quantite": 1, "unite": "benne", "article_id": 5}]
        return []


def test_build_context_pdf_et_recap_sans_ligne_vide(monkeypatch):
    fake = _FakeDb()
    monkeypatch.setattr(pdf.db, "query_one", fake.query_one)
    monkeypatch.setattr(pdf.db, "query", fake.query)
    ctx = pdf.build_context(1)  # contexte du PDF ET du récap (/worker/lv/{id}/recap)
    lignes = ctx["tours"][0]["lignes"]
    assert len(lignes) == 1 and lignes[0]["nom"] == "DIB" and lignes[0]["unite_aff"] == "benne"
    assert "article_id" not in lignes[0]
    # Filtre aussi côté SQL (source de vérité).
    assert "tl.article_id IS NOT NULL OR tl.quantite IS NOT NULL" in fake.sql_lignes
    html = pdf.render_html(ctx)
    assert "DIB" in html
