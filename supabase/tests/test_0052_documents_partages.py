"""0052 - documents d'entreprise et de clients (accord de Manu, 10/12/2026).

Vérifie bon.documents_partages / bon.documents_partages_fichiers et leurs vues api :
  - lecture par tout compte actif (chauffeur, bureau) ; rien pour anon, un non listé, un désactivé ;
  - écriture (document et fichiers) par le bureau seul ; un chauffeur ne peut ni créer, ni
    modifier, ni supprimer ;
  - règles : client obligatoire pour un dossier client, types par portée, chauffeur réservé aux
    attestations de louageur, libellé obligatoire pour « autre » ;
  - album : chemins cohérents, 30 fichiers au plus, fichier non déplaçable, ordre modifiable ;
  - fichier retiré (directement ou par cascade) => objets dans bon.storage_purge ;
  - client fusionné : le dossier suit le client conservé (client_effectif_id) ;
  - le script inverse s'exécute.
"""

import uuid
from pathlib import Path

import psycopg
import pytest
from conftest import as_postgres, as_user

ROOT = Path(__file__).resolve().parents[2]
DOWN = ROOT / "supabase" / "down" / "0052_down.sql"


def _doc(cur, portee="entreprise", type_="licence_transport", client_id=None, chauffeur_id=None, libelle=None):
    doc_id = str(uuid.uuid4())
    cur.execute(
        "INSERT INTO api.documents_partages (id, portee, type, client_id, chauffeur_id, libelle) "
        "VALUES (%s, %s, %s, %s, %s, %s)",
        (doc_id, portee, type_, client_id, chauffeur_id, libelle),
    )
    return doc_id


def _fichier(cur, doc_id, ordre=0, ext="jpg"):
    fid = str(uuid.uuid4())
    path = f"d/{doc_id}/{uuid.uuid4()}.{ext}"
    cur.execute(
        "INSERT INTO api.documents_partages_fichiers (id, document_id, ordre, path) VALUES (%s, %s, %s, %s)",
        (fid, doc_id, ordre, path),
    )
    return fid, path


def test_bureau_cree_un_album_et_tout_compte_actif_le_lit(conn, actors):
    as_user(conn, actors["bureau"])
    with conn.cursor() as cur:
        doc = _doc(cur)
        for i in range(3):
            _fichier(cur, doc, i)
    for email in (actors["chauffeur"], actors["chauffeur2"], actors["bureau"]):
        as_user(conn, email)
        with conn.cursor() as cur:
            cur.execute("SELECT count(*) FROM api.documents_partages WHERE id = %s", (doc,))
            assert cur.fetchone()[0] == 1
            cur.execute("SELECT count(*) FROM api.documents_partages_fichiers WHERE document_id = %s", (doc,))
            assert cur.fetchone()[0] == 3


@pytest.mark.parametrize("qui", ["outsider", "desactive"])
def test_non_liste_et_desactive_ne_voient_rien(conn, actors, qui):
    as_user(conn, actors["bureau"])
    with conn.cursor() as cur:
        _doc(cur)
    as_user(conn, actors[qui])
    with conn.cursor() as cur:
        cur.execute("SELECT count(*) FROM api.documents_partages")
        assert cur.fetchone()[0] == 0


def test_anon_rien(conn, actors):
    as_user(conn, None, role="anon")
    with conn.cursor() as cur:
        cur.execute("SET LOCAL ROLE anon")
        with pytest.raises(psycopg.errors.InsufficientPrivilege):
            cur.execute("SELECT count(*) FROM api.documents_partages")


def test_chauffeur_ne_peut_pas_ecrire(conn, actors):
    as_user(conn, actors["bureau"])
    with conn.cursor() as cur:
        doc = _doc(cur)
        _fichier(cur, doc)
    as_user(conn, actors["chauffeur"])
    with conn.cursor() as cur:
        with pytest.raises(psycopg.errors.InsufficientPrivilege):
            with conn.transaction():
                _doc(cur)
        with pytest.raises(psycopg.errors.InsufficientPrivilege):
            with conn.transaction():
                _fichier(cur, doc, 5)
        cur.execute("UPDATE api.documents_partages SET libelle = 'X' WHERE id = %s", (doc,))
        assert cur.rowcount == 0
        cur.execute("DELETE FROM api.documents_partages WHERE id = %s", (doc,))
        assert cur.rowcount == 0
        cur.execute("DELETE FROM api.documents_partages_fichiers WHERE document_id = %s", (doc,))
        assert cur.rowcount == 0


@pytest.mark.parametrize(
    "portee,type_,client,chauffeur,libelle",
    [
        ("client", "charte", False, False, None),                 # dossier client sans client
        ("entreprise", "duer", True, False, None),                # entreprise avec client
        ("entreprise", "charte", False, False, None),             # type de client en entreprise
        ("client", "licence_transport", True, False, None),       # type d'entreprise chez un client
        ("client", "charte", True, True, None),                   # chauffeur hors louageur
        ("entreprise", "autre", False, False, None),              # « autre » sans libellé
    ],
)
def test_regles_de_coherence(conn, actors, portee, type_, client, chauffeur, libelle):
    as_user(conn, actors["bureau"])
    with conn.cursor() as cur:
        with pytest.raises(psycopg.errors.CheckViolation):
            _doc(cur, portee, type_, actors["client_id"] if client else None,
                 actors["chauffeur_id"] if chauffeur else None, libelle)


def test_attestation_louageur_liee_chauffeur_et_client(conn, actors):
    as_user(conn, actors["bureau"])
    with conn.cursor() as cur:
        doc = _doc(cur, "client", "attestation_louageur", actors["client_id"], actors["chauffeur_id"])
        cur.execute("SELECT client_id, chauffeur_id FROM api.documents_partages WHERE id = %s", (doc,))
        assert cur.fetchone() == (actors["client_id"], actors["chauffeur_id"])


def test_album_chemins_plafond_et_ordre(conn, actors):
    as_user(conn, actors["bureau"])
    with conn.cursor() as cur:
        doc = _doc(cur)
        autre = _doc(cur, type_="duer")
        # Chemin d'un autre document : refusé.
        with pytest.raises(psycopg.errors.CheckViolation):
            with conn.transaction():
                cur.execute(
                    "INSERT INTO api.documents_partages_fichiers (document_id, path) VALUES (%s, %s)",
                    (doc, f"d/{autre}/{uuid.uuid4()}.jpg"),
                )
        # 30 fichiers au plus.
        for i in range(30):
            _fichier(cur, autre, i)
        with pytest.raises(psycopg.errors.CheckViolation):
            with conn.transaction():
                _fichier(cur, autre, 30)
        # Ordre modifiable, fichier non déplaçable.
        f1, _ = _fichier(cur, doc, 0)
        f2, _ = _fichier(cur, doc, 1)
        cur.execute("UPDATE api.documents_partages_fichiers SET ordre = 5 WHERE id = %s", (f1,))
        cur.execute("SELECT id FROM api.documents_partages_fichiers WHERE document_id = %s ORDER BY ordre", (doc,))
        assert [r[0] for r in cur.fetchall()] == [uuid.UUID(f2), uuid.UUID(f1)]
        with pytest.raises(psycopg.errors.CheckViolation):
            with conn.transaction():
                cur.execute("UPDATE api.documents_partages_fichiers SET path = %s WHERE id = %s",
                            (f"d/{doc}/{uuid.uuid4()}.jpg", f1))


def test_purge_fichier_et_cascade(conn, actors):
    as_user(conn, actors["bureau"])
    with conn.cursor() as cur:
        doc = _doc(cur)
        f1, p1 = _fichier(cur, doc, 0, "jpg")
        _f2, p2 = _fichier(cur, doc, 1, "pdf")
        cur.execute("DELETE FROM api.documents_partages_fichiers WHERE id = %s", (f1,))
        cur.execute("DELETE FROM api.documents_partages WHERE id = %s", (doc,))
    as_postgres(conn)
    with conn.cursor() as cur:
        cur.execute("SELECT path FROM bon.storage_purge WHERE bucket = 'documents-entreprise' ORDER BY path")
        assert sorted(r[0] for r in cur.fetchall()) == sorted([p1, p1.replace(".jpg", ".thumb.jpg"), p2])


def test_dossier_suit_le_client_conserve_apres_fusion(conn, actors):
    as_postgres(conn)
    with conn.cursor() as cur:
        cur.execute("INSERT INTO bon.clients (raison_sociale) VALUES ('Doublon') RETURNING id")
        doublon = cur.fetchone()[0]
    as_user(conn, actors["bureau"])
    with conn.cursor() as cur:
        doc = _doc(cur, "client", "charte", doublon)
    as_postgres(conn)
    with conn.cursor() as cur:
        cur.execute("UPDATE bon.clients SET merged_into_id = %s, merged_at = now() WHERE id = %s",
                    (actors["client_id"], doublon))
    as_user(conn, actors["chauffeur"])
    with conn.cursor() as cur:
        cur.execute("SELECT client_effectif_id FROM api.documents_partages WHERE id = %s", (doc,))
        assert cur.fetchone()[0] == actors["client_id"]


def test_down_executable(conn, actors):
    as_postgres(conn)
    with conn.cursor() as cur:
        cur.execute(DOWN.read_text(encoding="utf-8"))
        cur.execute("SELECT to_regclass('bon.documents_partages'), to_regclass('api.documents_partages')")
        assert cur.fetchone() == (None, None)
