"""0055 - photo d'origine (avant cadrage) gardée en sauvegarde, stockage « documents-originaux ».

  - dépôt (fonction de la policy INSERT) : le chauffeur pour SA face existante, l'admin pour
    tout document chauffeur et de fiche, le bureau pour un fichier d'album existant ;
  - refusé : face d'un autre chauffeur, face remplacée, vignette, PDF, chemin hors format,
    bureau sans admin sur un document chauffeur, chauffeur sur un album, sans session, anon ;
  - aucune lecture : la seule policy du stockage pour ce bucket est INSERT (si storage existe) ;
  - suppression liée : face remplacée, document supprimé, fichier d'album retiré mettent
    l'original en file bon.storage_purge ; le script inverse s'exécute.
"""

import uuid
from pathlib import Path

import psycopg
import pytest
from conftest import as_postgres, as_user

ROOT = Path(__file__).resolve().parents[2]
DOWN = ROOT / "supabase" / "down" / "0055_down.sql"
ADMIN = "manu-admin-0055@kerlam.fr"
BUCKET = "documents-originaux"


def _uid(cur, email):
    cur.execute("SELECT id FROM bon.utilisateurs WHERE lower(email) = lower(%s)", (email,))
    return cur.fetchone()[0]


@pytest.fixture
def ctx(conn, actors):
    as_postgres(conn)
    with conn.cursor() as cur:
        cur.execute(
            "INSERT INTO bon.utilisateurs (email, role, roles, nom, actif) "
            "VALUES (%s, 'bureau', ARRAY['bureau','admin'], 'Manu', true)", (ADMIN,)
        )
        cur.execute("INSERT INTO bon.chauffeurs (nom) VALUES ('Fiche 0055') RETURNING id")
        fiche = cur.fetchone()[0]
        ids = {k: _uid(cur, actors[k]) for k in ("chauffeur", "chauffeur2")}
    out = {"fiche": fiche, **ids}
    for k in ("chauffeur", "chauffeur2"):
        as_user(conn, actors[k])
        with conn.cursor() as cur:
            doc = str(uuid.uuid4())
            recto, verso = (f"u/{ids[k]}/{doc}/{uuid.uuid4()}.jpg" for _ in range(2))
            cur.execute(
                "INSERT INTO api.documents_chauffeur (id, type, recto_path, verso_path) VALUES (%s, 'permis', %s, %s)",
                (doc, recto, verso),
            )
            out[k + "_doc"] = (doc, recto, verso)
    as_user(conn, ADMIN)
    with conn.cursor() as cur:
        doc = str(uuid.uuid4())
        recto = f"c/{fiche}/{doc}/{uuid.uuid4()}.jpg"
        cur.execute(
            "INSERT INTO api.documents_chauffeur (id, chauffeur_id, type, recto_path) VALUES (%s, %s, 'permis', %s)",
            (doc, fiche, recto),
        )
        out["fiche_doc"] = (doc, recto)
    as_user(conn, actors["bureau"])
    with conn.cursor() as cur:
        doc = str(uuid.uuid4())
        cur.execute("INSERT INTO api.documents_partages (id, portee, type) VALUES (%s, 'entreprise', 'duer')", (doc,))
        jpg, pdf = f"d/{doc}/{uuid.uuid4()}.jpg", f"d/{doc}/{uuid.uuid4()}.pdf"
        for i, p in enumerate((jpg, pdf)):
            cur.execute(
                "INSERT INTO api.documents_partages_fichiers (document_id, ordre, path) VALUES (%s, %s, %s)",
                (doc, i, p),
            )
        out["album"] = (doc, jpg, pdf)
    return out


def _ok(conn, email, path):
    as_user(conn, email)
    with conn.cursor() as cur:
        cur.execute("SELECT bon.doc_original_ok(%s)", (path,))
        return cur.fetchone()[0]


def test_chauffeur_depose_pour_sa_face_seulement(conn, actors, ctx):
    _, recto, verso = ctx["chauffeur_doc"]
    _, recto_b, _ = ctx["chauffeur2_doc"]
    assert _ok(conn, actors["chauffeur"], recto) is True
    assert _ok(conn, actors["chauffeur"], verso) is True
    assert _ok(conn, actors["chauffeur"], recto_b) is False  # face d'un autre chauffeur
    assert _ok(conn, actors["chauffeur"], ctx["fiche_doc"][1]) is False
    assert _ok(conn, actors["chauffeur"], ctx["album"][1]) is False  # album : bureau seul


def test_formats_refuses(conn, actors, ctx):
    _, recto, _ = ctx["chauffeur_doc"]
    for p in (recto.replace(".jpg", ".thumb.jpg"), recto.replace(".jpg", ".pdf"), "u/1/x.jpg", "", None,
              f"{recto}/../autre.jpg"):
        assert _ok(conn, actors["chauffeur"], p) is False, p


def test_face_remplacee_refusee(conn, actors, ctx):
    doc, recto, _ = ctx["chauffeur_doc"]
    nouveau = f"u/{ctx['chauffeur']}/{doc}/{uuid.uuid4()}.jpg"
    as_user(conn, actors["chauffeur"])
    with conn.cursor() as cur:
        cur.execute("UPDATE api.documents_chauffeur SET recto_path = %s WHERE id = %s", (nouveau, doc))
        assert cur.rowcount == 1
    assert _ok(conn, actors["chauffeur"], recto) is False
    assert _ok(conn, actors["chauffeur"], nouveau) is True


def test_admin_bureau_et_sans_session(conn, actors, ctx):
    _, recto, _ = ctx["chauffeur_doc"]
    assert _ok(conn, ADMIN, recto) is True
    assert _ok(conn, ADMIN, ctx["fiche_doc"][1]) is True
    assert _ok(conn, ADMIN, ctx["album"][1]) is True
    assert _ok(conn, actors["bureau"], recto) is False  # bureau sans admin : pas les documents chauffeur
    assert _ok(conn, actors["bureau"], ctx["fiche_doc"][1]) is False
    assert _ok(conn, actors["bureau"], ctx["album"][1]) is True
    assert _ok(conn, actors["bureau"], ctx["album"][2]) is False  # PDF : pas d'original
    assert _ok(conn, None, recto) is False
    assert _ok(conn, "inconnu@exemple.fr", recto) is False


def test_anon_ne_peut_pas_appeler_la_fonction(conn, ctx):
    _, recto, _ = ctx["chauffeur_doc"]
    as_postgres(conn)
    with conn.cursor() as cur:
        cur.execute("SET LOCAL ROLE anon")
        with pytest.raises(psycopg.errors.InsufficientPrivilege):
            cur.execute("SELECT bon.doc_original_ok(%s)", (recto,))


def test_policies_du_stockage_insert_seul(conn):
    as_postgres(conn)
    with conn.cursor() as cur:
        cur.execute("SELECT to_regclass('storage.objects')")
        if cur.fetchone()[0] is None:
            pytest.skip("schéma storage absent (Postgres nu) : vérifié sur la pile complète")
        cur.execute(
            "SELECT policyname, cmd, roles::text FROM pg_policies "
            "WHERE schemaname = 'storage' AND tablename = 'objects' "
            "AND (coalesce(qual, '') || coalesce(with_check, '')) LIKE %s",
            (f"%{BUCKET}%",),
        )
        assert cur.fetchall() == [("documents_originaux_insert", "INSERT", "{authenticated}")]
        cur.execute("SELECT public FROM storage.buckets WHERE id = %s", (BUCKET,))
        assert cur.fetchone() == (False,)


def _purge(cur):
    cur.execute("SELECT path FROM bon.storage_purge WHERE bucket = %s ORDER BY path", (BUCKET,))
    return [r[0] for r in cur.fetchall()]


def test_suppression_liee(conn, actors, ctx):
    as_postgres(conn)
    with conn.cursor() as cur:
        cur.execute("DELETE FROM bon.storage_purge")
    doc, recto, verso = ctx["chauffeur_doc"]
    as_user(conn, actors["chauffeur"])
    with conn.cursor() as cur:
        cur.execute("UPDATE api.documents_chauffeur SET recto_path = %s WHERE id = %s",
                    (f"u/{ctx['chauffeur']}/{doc}/{uuid.uuid4()}.jpg", doc))
    as_postgres(conn)
    with conn.cursor() as cur:
        assert _purge(cur) == [recto]  # face remplacée : l'original (jamais la vignette)
        cur.execute("DELETE FROM bon.storage_purge")
    as_user(conn, actors["chauffeur"])
    with conn.cursor() as cur:
        cur.execute("SELECT recto_path FROM api.documents_chauffeur WHERE id = %s", (doc,))
        nouveau = cur.fetchone()[0]
        cur.execute("DELETE FROM api.documents_chauffeur WHERE id = %s", (doc,))
        assert cur.rowcount == 1
    as_postgres(conn)
    with conn.cursor() as cur:
        assert _purge(cur) == sorted([nouveau, verso])  # document supprimé : les deux faces
        cur.execute("DELETE FROM bon.storage_purge")
    album, jpg, pdf = ctx["album"]
    as_user(conn, actors["bureau"])
    with conn.cursor() as cur:
        cur.execute("DELETE FROM api.documents_partages_fichiers WHERE document_id = %s", (album,))
        assert cur.rowcount == 2
    as_postgres(conn)
    with conn.cursor() as cur:
        assert _purge(cur) == [jpg]  # PDF : pas d'original
        cur.execute("SELECT count(*) FROM bon.storage_purge WHERE bucket = 'documents-entreprise'")
        assert cur.fetchone()[0] >= 2  # purge habituelle inchangée


def test_down(conn, actors, ctx):
    as_postgres(conn)
    with conn.cursor() as cur:
        cur.execute(DOWN.read_text(encoding="utf-8"))
        cur.execute("SELECT to_regproc('bon.doc_original_ok')")
        assert cur.fetchone()[0] is None
        cur.execute("DELETE FROM bon.storage_purge")
    doc, recto, _ = ctx["chauffeur2_doc"]
    as_user(conn, actors["chauffeur2"])
    with conn.cursor() as cur:
        cur.execute("UPDATE api.documents_chauffeur SET recto_path = %s WHERE id = %s",
                    (f"u/{ctx['chauffeur2']}/{doc}/{uuid.uuid4()}.jpg", doc))
    as_postgres(conn)
    with conn.cursor() as cur:
        assert _purge(cur) == []
        cur.execute(
            "SELECT count(*) FROM bon.storage_purge WHERE bucket = 'documents-chauffeurs' AND path = %s", (recto,)
        )
        assert cur.fetchone()[0] == 1
