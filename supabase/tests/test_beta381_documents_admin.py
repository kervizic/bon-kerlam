"""beta.38.1 - « Documents » dans la fiche Chauffeur (migration 0037).

Vérifie : l'admin crée / modifie un document POUR un chauffeur (propriétaire = le
chauffeur, immuable) ; le chauffeur le voit dans « Mes documents » ; le bureau sans
rôle admin ne voit, ne crée ni ne modifie rien ; un chauffeur ne crée pas pour un
autre ; anon refusé ; RPC api.documents_compte_chauffeur (admin seul, e-mail
insensible à la casse, chauffeur sans compte -> vide) ; down exécutable.
"""

import uuid
from pathlib import Path

import psycopg
import pytest
from conftest import as_postgres, as_user

ROOT = Path(__file__).resolve().parents[2]
DOWN = ROOT / "supabase" / "down" / "0037_down.sql"
ADMIN = "manu-admin-381@kerlam.fr"


def _uid(cur, email):
    cur.execute("SELECT id FROM bon.utilisateurs WHERE lower(email) = lower(%s)", (email,))
    return cur.fetchone()[0]


@pytest.fixture
def ids(conn, actors):
    as_postgres(conn)
    with conn.cursor() as cur:
        cur.execute(
            "INSERT INTO bon.utilisateurs (email, role, roles, nom, actif) "
            "VALUES (%s, 'bureau', ARRAY['bureau','admin'], 'Manu', true)", (ADMIN,)
        )
        out = {k: _uid(cur, actors[k]) for k in ("chauffeur", "chauffeur2", "bureau")}
        out["admin"] = _uid(cur, ADMIN)
        # Fiche chauffeur SANS compte (e-mail absent de la liste blanche).
        cur.execute(
            "INSERT INTO bon.chauffeurs (nom, email) VALUES ('Sans compte', 'sans.compte@x.invalid') RETURNING id"
        )
        out["fiche_sans_compte"] = cur.fetchone()[0]
        return out


def _path(owner, doc, ext="jpg"):
    return f"u/{owner}/{doc}/{uuid.uuid4()}.{ext}"


def _insert_for(cur, owner, typ="caces", libelle="R490"):
    doc = str(uuid.uuid4())
    cur.execute(
        "INSERT INTO api.documents_chauffeur (id, owner_id, type, libelle, recto_path) "
        "VALUES (%s, %s, %s, %s, %s) RETURNING id, owner_id",
        (doc, owner, typ, libelle, _path(owner, doc)),
    )
    return cur.fetchone()


def test_admin_cree_et_modifie_pour_un_chauffeur(conn, actors, ids):
    as_user(conn, ADMIN)
    with conn.cursor() as cur:
        doc, owner = _insert_for(cur, ids["chauffeur"])
        assert owner == ids["chauffeur"]
        cur.execute("UPDATE api.documents_chauffeur SET numero = 'N-1', expiration = '2030-01-01' WHERE id = %s",
                    (doc,))
        assert cur.rowcount == 1
        # Propriétaire immuable, même pour l'admin.
        cur.execute("SAVEPOINT s")
        with pytest.raises(psycopg.errors.CheckViolation):
            cur.execute("UPDATE api.documents_chauffeur SET owner_id = %s WHERE id = %s", (ids["admin"], doc))
        cur.execute("ROLLBACK TO s")
        # Chemin incohérent (dossier d'un autre propriétaire) : refusé.
        cur.execute("SAVEPOINT s")
        bad = str(uuid.uuid4())
        with pytest.raises(psycopg.errors.CheckViolation):
            cur.execute(
                "INSERT INTO api.documents_chauffeur (id, owner_id, type, recto_path) VALUES (%s,%s,'permis',%s)",
                (bad, ids["chauffeur"], _path(ids["chauffeur2"], bad)),
            )
        cur.execute("ROLLBACK TO s")
    # Le chauffeur voit le document dans « Mes documents » ; l'autre chauffeur non.
    as_user(conn, actors["chauffeur"])
    with conn.cursor() as cur:
        cur.execute("SELECT numero FROM api.documents_chauffeur WHERE id = %s", (doc,))
        assert cur.fetchone()[0] == "N-1"
    as_user(conn, actors["chauffeur2"])
    with conn.cursor() as cur:
        cur.execute("SELECT count(*) FROM api.documents_chauffeur WHERE id = %s", (doc,))
        assert cur.fetchone()[0] == 0
    conn.rollback()


def test_bureau_et_chauffeur_refuses_pour_autrui(conn, actors, ids):
    as_user(conn, ADMIN)
    with conn.cursor() as cur:
        doc, _ = _insert_for(cur, ids["chauffeur"])
    as_user(conn, actors["bureau"])
    with conn.cursor() as cur:
        cur.execute("SELECT count(*) FROM api.documents_chauffeur")
        assert cur.fetchone()[0] == 0
        cur.execute("UPDATE api.documents_chauffeur SET numero = 'X' WHERE id = %s", (doc,))
        assert cur.rowcount == 0
        cur.execute("SAVEPOINT s")
        with pytest.raises(psycopg.errors.InsufficientPrivilege):
            _insert_for(cur, ids["chauffeur"])
        cur.execute("ROLLBACK TO s")
        cur.execute("SELECT count(*) FROM api.documents_compte_chauffeur(%s)", (actors["chauffeur_id"],))
        assert cur.fetchone()[0] == 0  # RPC : vide hors admin
    as_user(conn, actors["chauffeur2"])
    with conn.cursor() as cur:
        cur.execute("SAVEPOINT s")
        with pytest.raises(psycopg.errors.InsufficientPrivilege):
            _insert_for(cur, ids["chauffeur"])
        cur.execute("ROLLBACK TO s")
    with conn.cursor() as cur:
        cur.execute("RESET ROLE; SET LOCAL ROLE anon;")
        cur.execute("SAVEPOINT s")
        with pytest.raises(psycopg.errors.InsufficientPrivilege):
            cur.execute("SELECT * FROM api.documents_compte_chauffeur(1)")
        cur.execute("ROLLBACK TO s")
    conn.rollback()


def test_rpc_compte_de_la_fiche(conn, actors, ids):
    as_postgres(conn)
    with conn.cursor() as cur:
        # E-mail de la fiche en casse / espaces différents.
        cur.execute(
            "UPDATE bon.chauffeurs SET email = '  CHAUFFEUR@Kerlam.fr ' WHERE id = %s", (actors["chauffeur_id"],)
        )
    as_user(conn, ADMIN)
    with conn.cursor() as cur:
        cur.execute("SELECT owner_id FROM api.documents_compte_chauffeur(%s)", (actors["chauffeur_id"],))
        assert cur.fetchall() == [(ids["chauffeur"],)]
        cur.execute("SELECT count(*) FROM api.documents_compte_chauffeur(%s)", (ids["fiche_sans_compte"],))
        assert cur.fetchone()[0] == 0
    conn.rollback()


def test_down_executable(conn, actors, ids):
    as_postgres(conn)
    with conn.cursor() as cur:
        cur.execute(DOWN.read_text(encoding="utf-8"))
        cur.execute("SELECT to_regprocedure('api.documents_compte_chauffeur(bigint)')")
        assert cur.fetchone()[0] is None
    as_user(conn, ADMIN)
    with conn.cursor() as cur:
        cur.execute("SAVEPOINT s")
        with pytest.raises(psycopg.errors.InsufficientPrivilege):
            _insert_for(cur, ids["chauffeur"])
        cur.execute("ROLLBACK TO s")
    conn.rollback()
