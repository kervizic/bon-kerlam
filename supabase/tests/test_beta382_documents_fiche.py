"""beta.38.2 - documents rattachés à une FICHE chauffeur sans compte (migration 0038).

Vérifie : l'admin crée / modifie / supprime un document de fiche (owner_id forcé à NULL,
chemin c/<fiche>/…) ; propriétaire unique et immuable ; chemins incohérents refusés ;
bureau sans admin, chauffeur et anon : rien (ni lecture ni écriture) ; documents de
compte inchangés ; plafond par fiche ; suppression de la fiche -> documents supprimés et
fichiers mis en file de purge ; down + garde-fou.
"""

import uuid
from pathlib import Path

import psycopg
import pytest
from conftest import as_postgres, as_user

ROOT = Path(__file__).resolve().parents[2]
DOWN = ROOT / "supabase" / "down" / "0038_down.sql"
ADMIN = "manu-admin-382@kerlam.fr"


@pytest.fixture
def ctx(conn, actors):
    as_postgres(conn)
    with conn.cursor() as cur:
        cur.execute(
            "INSERT INTO bon.utilisateurs (email, role, roles, nom, actif) "
            "VALUES (%s, 'bureau', ARRAY['bureau','admin'], 'Manu', true)", (ADMIN,)
        )
        cur.execute("INSERT INTO bon.chauffeurs (nom) VALUES ('LARGITTE Swann test') RETURNING id")
        fiche = cur.fetchone()[0]
        cur.execute("SELECT id FROM bon.utilisateurs WHERE email = %s", (actors["chauffeur"],))
        return {"fiche": fiche, "chauffeur_uid": cur.fetchone()[0]}


def _path(prefix, doc, ext="jpg"):
    return f"{prefix}/{doc}/{uuid.uuid4()}.{ext}"


def _insert_fiche(cur, fiche, verso=True):
    doc = str(uuid.uuid4())
    cur.execute(
        "INSERT INTO api.documents_chauffeur (id, chauffeur_id, type, recto_path, verso_path) "
        "VALUES (%s, %s, 'permis', %s, %s) RETURNING id, owner_id, chauffeur_id",
        (doc, fiche, _path(f"c/{fiche}", doc), _path(f"c/{fiche}", doc) if verso else None),
    )
    return cur.fetchone()


def test_admin_documents_de_fiche(conn, actors, ctx):
    as_user(conn, ADMIN)
    with conn.cursor() as cur:
        doc, owner, fiche = _insert_fiche(cur, ctx["fiche"])
        assert owner is None and fiche == ctx["fiche"]  # jamais rattaché au compte de l'admin
        cur.execute("UPDATE api.documents_chauffeur SET expiration = '2031-01-01' WHERE id = %s", (doc,))
        assert cur.rowcount == 1
        for sql, args in (
            ("UPDATE api.documents_chauffeur SET chauffeur_id = NULL WHERE id = %s", (doc,)),
            ("UPDATE api.documents_chauffeur SET recto_path = %s WHERE id = %s",
             (_path(f"u/{ctx['chauffeur_uid']}", doc), doc)),
        ):
            cur.execute("SAVEPOINT s")
            with pytest.raises(psycopg.errors.CheckViolation):
                cur.execute(sql, args)
            cur.execute("ROLLBACK TO s")
        cur.execute("DELETE FROM api.documents_chauffeur WHERE id = %s", (doc,))
        assert cur.rowcount == 1
    conn.rollback()


def test_fiche_refusee_hors_admin(conn, actors, ctx):
    as_user(conn, ADMIN)
    with conn.cursor() as cur:
        doc, _, _ = _insert_fiche(cur, ctx["fiche"])
    for who in ("bureau", "chauffeur", "chauffeur2"):
        as_user(conn, actors[who])
        with conn.cursor() as cur:
            cur.execute("SELECT count(*) FROM api.documents_chauffeur WHERE id = %s", (doc,))
            assert cur.fetchone()[0] == 0, who
            cur.execute("UPDATE api.documents_chauffeur SET expiration = '2031-01-01' WHERE id = %s", (doc,))
            assert cur.rowcount == 0, who
            cur.execute("SAVEPOINT s")
            with pytest.raises(psycopg.errors.InsufficientPrivilege):
                _insert_fiche(cur, ctx["fiche"])
            cur.execute("ROLLBACK TO s")
    with conn.cursor() as cur:
        cur.execute("RESET ROLE; SET LOCAL ROLE anon;")
        cur.execute("SAVEPOINT s")
        with pytest.raises(psycopg.errors.InsufficientPrivilege):
            cur.execute("SELECT 1 FROM api.documents_chauffeur")
        cur.execute("ROLLBACK TO s")
    conn.rollback()


def test_documents_de_compte_inchanges(conn, actors, ctx):
    as_user(conn, actors["chauffeur"])
    with conn.cursor() as cur:
        doc = str(uuid.uuid4())
        cur.execute(
            "INSERT INTO api.documents_chauffeur (id, type, recto_path) VALUES (%s, 'caces', %s) "
            "RETURNING owner_id, chauffeur_id",
            (doc, _path(f"u/{ctx['chauffeur_uid']}", doc)),
        )
        assert cur.fetchone() == (ctx["chauffeur_uid"], None)
        # Un chauffeur ne rattache pas un document à une fiche.
        cur.execute("SAVEPOINT s")
        with pytest.raises(psycopg.errors.InsufficientPrivilege):
            _insert_fiche(cur, ctx["fiche"])
        cur.execute("ROLLBACK TO s")
    conn.rollback()


def test_suppression_fiche_purge_et_plafond(conn, actors, ctx):
    as_postgres(conn)
    with conn.cursor() as cur:
        for _ in range(40):
            _insert_fiche(cur, ctx["fiche"], verso=False)
        cur.execute("SAVEPOINT s")
        with pytest.raises(psycopg.errors.CheckViolation):
            _insert_fiche(cur, ctx["fiche"], verso=False)
        cur.execute("ROLLBACK TO s")
        cur.execute("SELECT count(*) FROM bon.storage_purge")
        before = cur.fetchone()[0]
        cur.execute("DELETE FROM bon.chauffeurs WHERE id = %s", (ctx["fiche"],))
        cur.execute("SELECT count(*) FROM bon.documents_chauffeur WHERE chauffeur_id = %s", (ctx["fiche"],))
        assert cur.fetchone()[0] == 0
        cur.execute("SELECT count(*) FROM bon.storage_purge WHERE bucket = 'documents-chauffeurs' AND path LIKE %s",
                    (f"c/{ctx['fiche']}/%",))
        assert cur.fetchone()[0] == 80 and before >= 0  # image + miniature par document
        # 0055 : et la photo d'origine de chaque document (stockage séparé).
        cur.execute("SELECT count(*) FROM bon.storage_purge WHERE bucket = 'documents-originaux' AND path LIKE %s",
                    (f"c/{ctx['fiche']}/%",))
        assert cur.fetchone()[0] == 40
    conn.rollback()


def test_down_executable_et_garde_fou(conn, actors, ctx):
    as_postgres(conn)
    sql = DOWN.read_text(encoding="utf-8")
    with conn.cursor() as cur:
        _insert_fiche(cur, ctx["fiche"])
        cur.execute("SAVEPOINT s")
        with pytest.raises(psycopg.errors.RaiseException):
            cur.execute(sql)
        cur.execute("ROLLBACK TO s")
        cur.execute("DELETE FROM bon.documents_chauffeur WHERE chauffeur_id IS NOT NULL")
        cur.execute(sql)
        cur.execute(
            "SELECT count(*) FROM information_schema.columns WHERE table_schema = 'bon' "
            "AND table_name = 'documents_chauffeur' AND column_name = 'chauffeur_id'"
        )
        assert cur.fetchone()[0] == 0
        cur.execute("SELECT to_regclass('api.documents_chauffeur')")
        assert cur.fetchone()[0] is not None
    conn.rollback()
