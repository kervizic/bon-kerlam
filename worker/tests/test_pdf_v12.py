"""Maquette v12 du PDF (validée par Manu le 10/12/2026 : « ce modèle me va. Met le en place »).

Rendu WeasyPrint RÉEL (ignoré si WeasyPrint absent) : bon sans tour, 8 tours, photos (2 et 8),
5 articles, expéditeur différent du destinataire, valeurs manquantes, aucun tiret long, et
position du champ de signature (Documenso) dans l'espace réservé sous le nom du signataire.
"""

import base64
import io

import pytest
from app import pdf

N = " "
# Plus petite image JPEG valide (1 × 1 px) : sert de miniature.
JPEG = base64.b64decode(
    "/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////"
    "wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA="
)


def _ligne(nom, q, u):
    return {"nom": nom, "quantite": q, "unite": u, "quantite_aff": pdf._fmt_qte(q), "unite_aff": u,
            "qte_txt": pdf.qte_txt(pdf._fmt_qte(q), u)}


def _tour(rang, lignes=None, photos=None):
    t = {"rang": rang, "chargement_nom": f"Veolia · Noisy {rang}",
         "chargement_adresse": "2 rue de la Plaine, 93160 Noisy-le-Grand",
         "dechargement_nom": "RFM · Bondy", "dechargement_adresse": "Chemin de Halage, 93140 Bondy",
         "destinataire_nom": None, "lignes": lignes if lignes is not None else [_ligne("Grave", 12, "t")]}
    if photos:
        t["photos"] = photos
    return t


def _ctx(tours=None, **lv):
    base = {"numero": "KER-09001", "expediteur": "Franciliane, 6 place des Degrés, 92800 Puteaux",
            "destinataire": "Franciliane, 6 place des Degrés, 92800 Puteaux", "camion": "FR-516-ZE",
            "chauffeur": "KERVIZIC Emmanuel", "projets_aff": "", "signataire_nom": "Claire Fontaine"}
    base.update(lv)
    return {"transporteur": pdf.TRANSPORTEUR, "lv": base, "same_parties": base["expediteur"] == base["destinataire"],
            "prestations": [{"libelle": "Jour de régie avec chauffeur", "materiel": "20 t 8×4 ampliroll grue",
                             "qte_txt": pdf.qte_txt("1", "jour")}],
            "tours": tours if tours is not None else [_tour(1)],
            "date_txt": pdf.date_txt("2026-12-09"), "horaires": pdf.horaires_txt([{"debut": "07:00", "fin": "16:00"}])}


def _fetch_ok(paths):
    return {p: "data:image/jpeg;base64," + base64.b64encode(JPEG).decode() for p in paths if "absente" not in p}


# --- HTML (sans WeasyPrint) -----------------------------------------------------------


def test_bon_sans_tour_section_absente():
    html = pdf.render_html(_ctx(tours=[]))
    assert "État récapitulatif des transports" not in html
    assert 'class="trajets"' not in html
    assert 'id="doc-signature"' in html          # la signature reste
    assert "<h2>Prestations</h2>" in html


def test_huit_tours_numerotes():
    html = pdf.render_html(_ctx(tours=[_tour(i) for i in range(1, 9)]))
    for i in range(1, 9):
        assert f'<td class="n" rowspan="1">{i}</td>' in html
    assert html.count("<tbody>") == 8           # un trajet = un groupe insécable
    assert html.count('id="doc-signature"') == 1


def test_cinq_articles_une_ligne_chacun():
    lignes = [_ligne(n, q, u) for n, q, u in
              (("Terres inertes", 6, "t"), ("Gravats", 3.5, "t"), ("Béton", 2, "m³"),
               ("Enrobé", 1.25, "t"), ("URBASOL", 2, "bennes"))]
    html = pdf.render_html(_ctx(tours=[_tour(1, lignes)]))
    assert '<td class="n" rowspan="5">1</td>' in html
    for txt in ("6" + N + "t", "3,5" + N + "t", "2" + N + "m³", "1,25" + N + "t", "2" + N + "bennes"):
        assert f'<td class="q">{txt}</td>' in html
    assert html.count('<tr class="suite">') == 4


def test_photos_deux_et_huit_miniatures_et_photo_absente_ignoree():
    tours = [_tour(1, photos=["lv/1/ligne/1/a.thumb.jpg", "lv/1/ligne/1/b.thumb.jpg"]),
             _tour(2, photos=[f"lv/1/ligne/2/{k}.thumb.jpg" for k in range(8)] + ["lv/1/ligne/2/absente.thumb.jpg"])]
    html = pdf.render_html(pdf.embed_photos(_ctx(tours=tours), fetch=_fetch_ok))
    rangees = html.split('<div class="vignettes">')[1:]
    assert [r.split("</div>")[0].count("<img") for r in rangees] == [2, 8]
    assert "absente" not in html and ".thumb.jpg" not in html   # images embarquées, absente ignorée


def test_thumb_path_et_jpeg():
    assert pdf.thumb_path("lv/1/ligne/2/abc.jpg") == "lv/1/ligne/2/abc.thumb.jpg"
    assert pdf._is_jpeg(JPEG) and not pdf._is_jpeg(b"<html>") and not pdf._is_jpeg(None)


def test_fetch_thumbs_sans_cle_ne_fait_rien(monkeypatch):
    monkeypatch.setattr(pdf.settings, "service_role_key", "", raising=False)
    assert pdf.fetch_thumbs(["lv/1/ligne/1/a.thumb.jpg"]) == {}


def test_expediteur_different_du_destinataire():
    html = pdf.render_html(_ctx(destinataire="Veolia, 2 rue de la Plaine, 93160 Noisy-le-Grand"))
    assert ">Expéditeur<" in html and ">Destinataire<" in html
    assert "Expéditeur et destinataire" not in html
    assert '<span class="partie">Veolia</span>' in html


def test_valeurs_manquantes_non_renseigne():
    ctx = _ctx(camion=None, chauffeur=None, signataire_nom=None, expediteur="", destinataire="")
    ctx["horaires"] = []
    ctx["tours"] = [_tour(1, [{"nom": "Grave", "qte_txt": pdf.qte_txt(None, "t")}])]
    ctx["tours"][0]["chargement_nom"] = ctx["tours"][0]["chargement_adresse"] = None
    html = pdf.render_html(ctx)
    assert html.count("non renseigné") >= 4      # camion, chauffeur, expéditeur, quantité, chargement
    assert "non renseignés" in html              # horaires
    assert "nom non renseigné" in html           # signataire
    assert "None" not in html


def test_aucun_tiret_long_dans_le_gabarit():
    with open(pdf._TPL_DIR + "/lv.html", encoding="utf-8") as fh:
        src = fh.read()
    assert "—" not in src and "–" not in src


# --- PDF réel (WeasyPrint) -------------------------------------------------------------


def _texte_pdf(data: bytes) -> str:
    from pypdf import PdfReader

    return "\n".join(p.extract_text() or "" for p in PdfReader(io.BytesIO(data)).pages)


def test_pdf_sans_tiret_long_et_textes():
    pytest.importorskip("weasyprint")
    ctx = _ctx(tours=[_tour(i) for i in range(1, 4)])
    data = pdf.render_pdf(ctx)
    txt = _texte_pdf(data)
    assert "—" not in txt and "–" not in txt
    assert "Lettre de voiture" in txt and "KER-09001" in txt
    assert "9 décembre 2026" in txt.replace(N, " ")
    assert "Signature du client" in txt.replace("SIGNATURE DU CLIENT", "Signature du client")
    assert "Page 1 sur 1" in txt


def _signature_et_nom(doc):
    """(champ SIGNATURE mesuré, page du nom, y bas du nom en % de page) sur le rendu."""
    fields = pdf.measure_fields(doc, 0)
    assert len(fields) == 1
    return fields[0]


@pytest.mark.parametrize("n_tours", [0, 1, 8, 14, 30])
def test_signature_dans_l_espace_reserve_sous_le_nom(n_tours):
    """Le champ Documenso tombe SOUS le nom du signataire, dans l'espace réservé, sur la
    même page que le nom et que le dernier trajet, quel que soit le nombre de pages."""
    pytest.importorskip("weasyprint")
    from pypdf import PdfReader

    ctx = _ctx(tours=[_tour(i) for i in range(1, n_tours + 1)])
    doc = pdf.render_document(ctx)
    f = _signature_et_nom(doc)
    n_pages = len(doc.pages)
    assert f["pageNumber"] == n_pages                     # dernière page
    reader = PdfReader(io.BytesIO(doc.write_pdf()))
    page = reader.pages[n_pages - 1]
    h = float(page.mediabox.height)
    w = float(page.mediabox.width)
    pos = {}

    def visit(text, cm, tm, *_):
        t = text.strip()
        if t:
            pos.setdefault(t, (tm[4] * cm[0] + cm[4], tm[5] * cm[3] + cm[5]))

    page.extract_text(visitor_text=visit)
    nom = next((v for k, v in pos.items() if "Claire Fontaine" in k), None)
    assert nom is not None, "nom du signataire absent de la dernière page"
    nom_y_pct = (1 - nom[1] / h) * 100                    # ligne de base du nom, depuis le haut
    # Champ : sous le nom (moins de 8 mm plus bas), aligné à gauche sur le nom (moins de 3 mm),
    # 44 × 22 mm, et entièrement dans la page (au-dessus du pied de page, marge basse 17 mm).
    assert 0 < f["pageY"] - nom_y_pct < 8 / 297 * 100
    assert abs(f["pageX"] / 100 * w - nom[0]) < 3 / 25.4 * 72
    assert 43 < f["pageWidth"] / 100 * 210 < 45 and 21 < f["pageHeight"] / 100 * 297 < 23
    assert f["pageY"] + f["pageHeight"] < (297 - 17) / 297 * 100
    if n_tours:
        dernier = next((v for k, v in pos.items() if k.startswith(f"Veolia · Noisy {n_tours}")), None)
        assert dernier is not None, "le dernier trajet n'est pas sur la page de la signature"
        assert (1 - dernier[1] / h) * 100 < nom_y_pct


def test_temps_de_rendu_huit_photos():
    pytest.importorskip("weasyprint")
    import time

    tours = [_tour(1, photos=[f"lv/1/ligne/1/{k}.thumb.jpg" for k in range(8)])]
    t0 = time.perf_counter()
    data = pdf.render_document(pdf.embed_photos(_ctx(tours=tours), fetch=_fetch_ok)).write_pdf()
    assert data[:4] == b"%PDF"
    assert time.perf_counter() - t0 < 10
