"""Partage des documents par QR / lien 1 h (0047, Manu 09/12/2026) : jeton, mail fixe,
limites, droits — sans base ni SMTP (accès base et mailer simulés)."""

from datetime import UTC, datetime, timedelta

import pytest
from app import partage
from fastapi import FastAPI
from fastapi.testclient import TestClient

MOI = {"id": 7, "nom": "Marc DUBREUIL", "roles": ["chauffeur"], "actif": True}
ADMIN = {"id": 1, "nom": "Manu", "roles": ["bureau", "admin"], "actif": True}


def test_jeton_256_bits_et_hache():
    j = partage.nouveau_jeton()
    assert len(j) == 43 and partage._JETON.match(j)
    assert partage.hacher(j) != j and len(partage.hacher(j)) == 64
    assert partage.nouveau_jeton() != j


ADRESSES = [
    ("manu@kervizic.fr", True),
    ("a.b+c@sous.domaine.fr", True),
    ("pas une adresse", False),
    ("x@y", False),
    ("a@b.c\nBcc: z@z.fr", False),
    ("", False),
]


@pytest.mark.parametrize("a,ok", ADRESSES)
def test_email_valide(a, ok):
    assert partage.email_valide(a) is ok


NOMS = [
    ("M.", "KERVIZIC Emmanuel", "M. KERVIZIC Emmanuel"),
    ("M.", "Guillaume Lamaury", "M. LAMAURY Guillaume"),
    ("M.", "LARGITTE Swann", "M. LARGITTE Swann"),
    ("Mme", "Marie Claire Dupont", "Mme DUPONT Marie Claire"),
    (None, "Andy Largitte", "LARGITTE Andy"),
    ("M.", "Emmanuel", "M. Emmanuel"),  # un seul mot : rien d'inventé
]


@pytest.mark.parametrize("civ,nom,attendu", NOMS)
def test_nom_officiel(civ, nom, attendu):
    assert partage.nom_officiel(civ, nom) == attendu


def test_mail_texte_fixe_avec_lien_fragment():
    sujet, corps = partage.corps_mail("Marc DUBREUIL", "14:30", "J" * 43)
    assert sujet == "KERLAM - documents de Marc DUBREUIL"
    assert "2 rue des Plantes, 77410 Villevaudé" in corps and "Drouet" not in corps
    assert "https://bon.kerlam.fr/partage.html#" + "J" * 43 in corps and "/react/" not in corps
    assert "jusqu'à 14:30" in corps and "expire au bout d'une heure" in corps


def test_ip_client_derniere_adresse_ajoutee_par_nginx():
    class R:
        headers = {"x-forwarded-for": "6.6.6.6, 203.0.113.9"}
        client = None
    assert partage.ip_client(R()) == "203.0.113.9"


def test_limiteur_fenetre_glissante():
    lim = partage.Limiteur(2, 10)
    assert not lim.depasse("ip", maintenant=0)
    assert not lim.depasse("ip", maintenant=1)
    assert lim.depasse("ip", maintenant=2)
    assert not lim.depasse("ip", maintenant=11.5)


class FakeDb:
    """Base simulée : répond selon le début des requêtes SQL du module."""

    def __init__(self, user, docs, partages=None, docs_partages=None, fiches=None):
        self.user, self.docs, self.partages, self.journal = user, docs, partages or {}, []
        # Documents d'entreprise / clients (0052) : {"id", "chauffeur_id", "type", "libelle", "fichiers"}.
        self.docs_partages = docs_partages or []
        self.fiches = fiches or []  # fiches chauffeur du compte (même e-mail)

    def query_one(self, sql, params=None):
        if "FROM bon.utilisateurs WHERE lower(email)" in sql:
            return self.user
        if "SELECT nom FROM bon.utilisateurs" in sql:
            return {"nom": "Marc DUBREUIL"}
        if "INSERT INTO bon.partages_documents" in sql:
            pid = len(self.partages) + 1
            self.partages[pid] = {
                "id": pid, "jeton_hash": params[0], "cree_par": params[1], "owner_id": params[2],
                "chauffeur_id": params[3], "doc_ids": params[4],
                "expire_le": datetime.now(UTC) + timedelta(hours=1), "arrete_le": None,
            }
            return {"id": pid, "expire_le": self.partages[pid]["expire_le"]}
        if "WHERE jeton_hash" in sql:
            return next((p for p in self.partages.values() if p["jeton_hash"] == params[0]), None)
        if "FROM bon.partages_documents WHERE id" in sql:
            return self.partages.get(params[0])
        if "AS ok" in sql:
            exp, arr = params
            return {"ok": datetime.now(UTC) < exp and arr is None}
        if "JOIN bon.documents_partages_fichiers f" in sql:
            d = next((x for x in self.docs_partages if x["id"] == params[0]), None)
            k = params[1]
            if not d or k >= len(d["fichiers"]):
                return None
            return {"type": d["type"], "libelle": d.get("libelle"), "path": d["fichiers"][k]}
        if "count(*) AS n" in sql:
            return {"n": sum(1 for j in self.journal if j == "mail")}
        return None

    def query(self, sql, params=None):
        if "FROM bon.documents_chauffeur WHERE id::text" in sql:
            return [d for d in self.docs if d["id"] in params[0]]
        if "FROM bon.documents_partages WHERE id::text" in sql:
            return [
                {"id": d["id"], "chauffeur_id": d.get("chauffeur_id")}
                for d in self.docs_partages if d["id"] in params[0]
            ]
        if "FROM bon.chauffeurs WHERE email" in sql:
            return [{"id": i} for i in self.fiches]
        if "FROM bon.documents_partages d LEFT JOIN" in sql:
            return [
                {"id": d["id"], "type": d["type"], "libelle": d.get("libelle"), "expiration": None,
                 "chauffeur": d.get("chauffeur"), "fichiers": d["fichiers"]}
                for d in self.docs_partages if d["id"] in params[0]
            ]
        if "INSERT INTO bon.partages_journal" in sql:
            self.journal.append(params[1])
        if "UPDATE bon.partages_documents SET arrete_le" in sql:
            self.partages[params[0]]["arrete_le"] = datetime.now(UTC)
        if "FROM bon.documents_chauffeur" in sql and "ORDER BY type" in sql:
            return []
        return []


@pytest.fixture
def client(monkeypatch):
    def make(user, docs, partages=None, docs_partages=None, fiches=None):
        fake = FakeDb(user, docs, partages, docs_partages, fiches)
        monkeypatch.setattr(partage.db, "query", fake.query)
        monkeypatch.setattr(partage.db, "query_one", fake.query_one)
        app = FastAPI()
        app.include_router(partage.router)
        app.dependency_overrides[partage.require_user] = lambda: {"email": "x@kerlam.fr"}
        partage.LIMITE_REQUETES = partage.Limiteur(60, 60)
        partage.LIMITE_ECHECS = partage.Limiteur(10, 900)
        return TestClient(app), fake
    return make


def test_creer_mes_documents_puis_lien_expire_apres_arret(client):
    c, fake = client(MOI, [{"id": "d1", "owner_id": 7, "chauffeur_id": None}])
    r = c.post("/worker/partage/creer", json={"doc_ids": ["d1"]})
    assert r.status_code == 200
    jeton = r.json()["jeton"]
    assert fake.partages[1]["jeton_hash"] == partage.hacher(jeton)  # jamais en clair
    assert c.post("/worker/partage/public/contenu", json={"jeton": jeton}).status_code == 200
    assert c.post("/worker/partage/arreter", json={"id": 1}).status_code == 200
    r = c.post("/worker/partage/public/contenu", json={"jeton": jeton})
    assert r.status_code == 410 and r.headers["x-robots-tag"].startswith("noindex")


def test_un_chauffeur_ne_partage_pas_les_documents_d_un_autre(client):
    c, _ = client(MOI, [{"id": "d2", "owner_id": 99, "chauffeur_id": None}])
    assert c.post("/worker/partage/creer", json={"doc_ids": ["d2"]}).status_code == 403


def test_l_admin_partage_les_documents_d_une_fiche(client):
    c, _ = client(ADMIN, [{"id": "d3", "owner_id": None, "chauffeur_id": 8}])
    assert c.post("/worker/partage/creer", json={"doc_ids": ["d3"]}).status_code == 200


def test_fichier_non_coche_inaccessible(client):
    c, _ = client(MOI, [{"id": "d1", "owner_id": 7, "chauffeur_id": None}])
    jeton = c.post("/worker/partage/creer", json={"doc_ids": ["d1"]}).json()["jeton"]
    corps = {"jeton": jeton, "doc_id": "autre-doc", "face": "recto"}
    r = c.post("/worker/partage/public/fichier", json=corps)
    assert r.status_code == 404


def test_anti_balayage_429_apres_10_jetons_inconnus(client):
    c, _ = client(MOI, [])
    codes = [c.post("/worker/partage/public/contenu", json={"jeton": "A" * 43}).status_code for _ in range(12)]
    assert codes[:10] == [404] * 10 and codes[-1] == 429


def test_mail_limite_et_adresse_validee(client, monkeypatch):
    envoyes = []
    monkeypatch.setattr(partage.mailer, "send_mail", lambda to, s, b: envoyes.append((to, s, b)) or True)
    c, _ = client(MOI, [{"id": "d1", "owner_id": 7, "chauffeur_id": None}])
    jeton = c.post("/worker/partage/creer", json={"doc_ids": ["d1"]}).json()["jeton"]
    def mail(j, dest):
        return c.post("/worker/partage/mail", json={"id": 1, "jeton": j, "destinataire": dest}).status_code

    assert mail(jeton, "pas-une-adresse") == 400
    assert mail("B" * 43, "a@b.fr") == 403
    for _ in range(partage.MAILS_MAX):
        assert mail(jeton, "controle@exemple.fr") == 200
    assert mail(jeton, "controle@exemple.fr") == 429
    assert len(envoyes) == partage.MAILS_MAX and envoyes[0][0] == "controle@exemple.fr"


# ------------------------------------------- documents d'entreprise et de clients (Manu 10/12/2026) --

LICENCES = {"id": "e1", "chauffeur_id": None, "type": "licence_transport", "libelle": None,
            "fichiers": ["d/e1/a.pdf", "d/e1/b.jpg"]}
ATTEST_MOI = {"id": "c1", "chauffeur_id": 8, "type": "attestation_louageur", "libelle": None,
              "chauffeur": "Marc Dubreuil", "fichiers": ["d/c1/a.pdf"]}
ATTEST_AUTRE = {"id": "c2", "chauffeur_id": 9, "type": "attestation_louageur", "libelle": None,
                "chauffeur": "Paul Autre", "fichiers": ["d/c2/a.pdf"]}


def test_partager_documents_entreprise_avec_les_siens(client):
    c, fake = client(MOI, [{"id": "d1", "owner_id": 7, "chauffeur_id": None}], docs_partages=[LICENCES])
    r = c.post("/worker/partage/creer", json={"doc_ids": ["d1", "e1"]})
    assert r.status_code == 200
    assert fake.partages[1]["owner_id"] == 7 and set(fake.partages[1]["doc_ids"]) == {"d1", "e1"}


def test_partager_seulement_des_documents_entreprise_partage_de_l_auteur(client):
    c, fake = client(MOI, [], docs_partages=[LICENCES])
    assert c.post("/worker/partage/creer", json={"doc_ids": ["e1"]}).status_code == 200
    assert fake.partages[1]["owner_id"] == 7


def test_sa_propre_attestation_oui_celle_d_un_autre_non(client):
    c, _ = client(MOI, [], docs_partages=[ATTEST_MOI, ATTEST_AUTRE], fiches=[8])
    assert c.post("/worker/partage/creer", json={"doc_ids": ["c1"]}).status_code == 200
    assert c.post("/worker/partage/creer", json={"doc_ids": ["c2"]}).status_code == 403
    assert c.post("/worker/partage/creer", json={"doc_ids": ["c1", "c2"]}).status_code == 403


def test_chauffeur_sans_fiche_ne_partage_pas_une_attestation(client):
    c, _ = client(MOI, [], docs_partages=[ATTEST_MOI], fiches=[])
    assert c.post("/worker/partage/creer", json={"doc_ids": ["c1"]}).status_code == 403


def test_bureau_partage_tout_document(client):
    c, _ = client(ADMIN, [], docs_partages=[ATTEST_AUTRE])
    assert c.post("/worker/partage/creer", json={"doc_ids": ["c2"]}).status_code == 200


def test_document_inconnu_404(client):
    c, _ = client(MOI, [], docs_partages=[LICENCES])
    assert c.post("/worker/partage/creer", json={"doc_ids": ["e1", "zz"]}).status_code == 404


def test_page_publique_album_feuilletable_et_fichiers_du_bon_bucket(client, monkeypatch):
    lus = []
    def lire(path, bucket=partage.BUCKET):
        lus.append((bucket, path))
        return b"x", "application/pdf"

    monkeypatch.setattr(partage, "_lire_fichier", lire)
    c, _ = client(MOI, [], docs_partages=[LICENCES])
    jeton = c.post("/worker/partage/creer", json={"doc_ids": ["e1"]}).json()["jeton"]
    corps = c.post("/worker/partage/public/contenu", json={"jeton": jeton}).json()
    (doc,) = corps["documents"]
    assert doc["titre"] == "Licences de transport"
    assert doc["faces"] == [{"face": "f1", "pdf": True}, {"face": "f2", "pdf": False}]
    r = c.post("/worker/partage/public/fichier", json={"jeton": jeton, "doc_id": "e1", "face": "f2"})
    assert r.status_code == 200 and lus == [("documents-entreprise", "d/e1/b.jpg")]
    assert 'filename="Licences-de-transport-f2.jpg"' in r.headers["content-disposition"]
    for face in ("f3", "f0", "f01", "recto/../x", "f100"):
        r = c.post("/worker/partage/public/fichier", json={"jeton": jeton, "doc_id": "e1", "face": face})
        assert r.status_code == 404, face


def test_nom_fichier_ascii_sans_separateur():
    assert partage.nom_fichier('Charte « sécurité » : "v2"') == "Charte-securite-v2"
    assert partage.nom_fichier("") == "document"


def test_titre_attestation_avec_le_chauffeur():
    assert partage.titre_partage("attestation_louageur", None, "Marc") == "Attestation de louageur : Marc"
    assert partage.titre_partage("autre", " Badge ", None) == "Badge"
