"""0053 - document partagé lié à un chauffeur : lisible par ce chauffeur et le bureau seuls.

  - chauffeur A lit sa propre attestation, pas celle de B (ni ses fichiers, ni ses objets) ;
  - bureau lit tout ; tout membre lit les documents sans chauffeur ;
  - sans session, compte non listé ou désactivé : rien ;
  - fiche rattachée au compte par e-mail, insensible à la casse et aux espaces ;
  - même règle sur les fichiers et sur les objets du stockage (fonction de la policy) ;
  - le script inverse s'exécute et rend la lecture à tout membre.
"""

import uuid
from pathlib import Path

import pytest
from conftest import as_postgres, as_user

ROOT = Path(__file__).resolve().parents[2]
DOWN = ROOT / "supabase" / "down" / "0053_down.sql"


def _doc(cur, chauffeur_id=None, client_id=None):
    doc_id = str(uuid.uuid4())
    if chauffeur_id is None:
        cur.execute(
            "INSERT INTO api.documents_partages (id, portee, type) VALUES (%s, 'entreprise', 'duer')", (doc_id,)
        )
    else:
        cur.execute(
            "INSERT INTO api.documents_partages (id, portee, type, client_id, chauffeur_id) "
            "VALUES (%s, 'client', 'attestation_louageur', %s, %s)",
            (doc_id, client_id, chauffeur_id),
        )
    path = f"d/{doc_id}/{uuid.uuid4()}.pdf"
    cur.execute(
        "INSERT INTO api.documents_partages_fichiers (document_id, ordre, path) VALUES (%s, 0, %s)", (doc_id, path)
    )
    return doc_id, path


@pytest.fixture
def jeu(conn, actors):
    """Fiche du chauffeur B (e-mail en majuscules + espaces), puis 3 documents créés par le bureau."""
    as_postgres(conn)
    with conn.cursor() as cur:
        cur.execute(
            "INSERT INTO bon.chauffeurs (nom, email, camion_id) VALUES ('Chauffeur B', '  Chauffeur2@Kerlam.FR ', %s) "
            "RETURNING id",
            (actors["camion_id"],),
        )
        b = cur.fetchone()[0]
        cur.execute("INSERT INTO bon.chauffeurs (nom, email, camion_id) VALUES ('Sans compte', NULL, %s) RETURNING id",
                    (actors["camion_id"],))
        sans = cur.fetchone()[0]
    as_user(conn, actors["bureau"])
    with conn.cursor() as cur:
        a_doc = _doc(cur, actors["chauffeur_id"], actors["client_id"])
        b_doc = _doc(cur, b, actors["client_id"])
        sans_doc = _doc(cur, sans, actors["client_id"])
        commun = _doc(cur)
    return {"a": a_doc, "b": b_doc, "sans": sans_doc, "commun": commun}


def _visibles(conn, email, jeu):
    """(documents, fichiers, objets) visibles parmi ceux du jeu, par clé."""
    as_user(conn, email)
    ids = {k: v[0] for k, v in jeu.items()}
    out = {}
    with conn.cursor() as cur:
        for k, (doc, path) in jeu.items():
            cur.execute("SELECT count(*) FROM api.documents_partages WHERE id = %s", (doc,))
            d = cur.fetchone()[0]
            cur.execute("SELECT count(*) FROM api.documents_partages_fichiers WHERE document_id = %s", (doc,))
            f = cur.fetchone()[0]
            cur.execute("SELECT bon.doc_partage_objet_lisible(%s), bon.doc_partage_objet_lisible(%s)",
                        (path, path.replace(".pdf", ".thumb.jpg")))
            o = cur.fetchone()
            out[k] = (d, f, o[0] and o[1])
    assert ids
    return out


def test_chauffeur_a_lit_sa_propre_attestation_pas_celle_de_b(conn, actors, jeu):
    v = _visibles(conn, actors["chauffeur"], jeu)
    assert v["a"] == (1, 1, True)
    assert v["b"] == (0, 0, False)
    assert v["sans"] == (0, 0, False)
    assert v["commun"] == (1, 1, True)


def test_chauffeur_b_rattache_par_email_casse_et_espaces(conn, actors, jeu):
    v = _visibles(conn, actors["chauffeur2"], jeu)
    assert v["b"] == (1, 1, True)
    assert v["a"] == (0, 0, False)
    assert v["commun"] == (1, 1, True)


def test_bureau_lit_tout(conn, actors, jeu):
    v = _visibles(conn, actors["bureau"], jeu)
    assert all(x == (1, 1, True) for x in v.values())


@pytest.mark.parametrize("qui", [None, "outsider", "desactive"])
def test_sans_session_non_liste_desactive_rien(conn, actors, jeu, qui):
    v = _visibles(conn, actors[qui] if qui else None, jeu)
    assert all(x == (0, 0, False) for x in v.values())


def test_objet_hors_chemin_refuse_au_chauffeur(conn, actors, jeu):
    as_user(conn, actors["chauffeur"])
    with conn.cursor() as cur:
        for name in ("d/pas-un-uuid/x.pdf", "u/1/x.jpg", "", f"d/{uuid.uuid4()}/x.pdf"):
            cur.execute("SELECT bon.doc_partage_objet_lisible(%s)", (name,))
            assert cur.fetchone()[0] is False


def test_down_rend_la_lecture_a_tout_membre(conn, actors, jeu):
    as_postgres(conn)
    with conn.cursor() as cur:
        cur.execute(DOWN.read_text(encoding="utf-8"))
        cur.execute("SELECT to_regproc('bon.doc_partage_lisible')")
        assert cur.fetchone()[0] is None
    as_user(conn, actors["chauffeur"])
    with conn.cursor() as cur:
        cur.execute("SELECT count(*) FROM api.documents_partages WHERE id = %s", (jeu["b"][0],))
        assert cur.fetchone()[0] == 1
