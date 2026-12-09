"""0047 (Manu 09/12/2026) : partage des documents d'un chauffeur par QR / lien 1 h.

Tables accessibles au SEUL worker (bon_worker) ; aucun accès pour les rôles de
l'appli ; jeton haché ; durée plafonnée à 1 h ; journal.
"""

import hashlib
import uuid

import psycopg
import pytest
from conftest import as_postgres, as_user


def _partage(conn, owner_id, *, heures="1 hour"):
    with conn.cursor() as cur:
        cur.execute(
            "INSERT INTO bon.partages_documents (jeton_hash, owner_id, doc_ids, expire_le) "
            "VALUES (%s, %s, %s, now() + %s::interval) RETURNING id",
            (hashlib.sha256(uuid.uuid4().bytes).hexdigest(), owner_id, [uuid.uuid4()], heures),
        )
        return cur.fetchone()[0]


def _user_id(conn, email):
    with conn.cursor() as cur:
        cur.execute("SELECT id FROM bon.utilisateurs WHERE email = %s", (email,))
        return cur.fetchone()[0]


def test_tables_et_rls(conn, actors):
    as_postgres(conn)
    with conn.cursor() as cur:
        cur.execute(
            "SELECT relname, relrowsecurity FROM pg_class WHERE relname IN "
            "('partages_documents','partages_journal') ORDER BY relname"
        )
        assert cur.fetchall() == [("partages_documents", True), ("partages_journal", True)]


def test_worker_ecrit_et_journalise(conn, actors):
    as_postgres(conn)
    owner = _user_id(conn, actors["chauffeur"])
    with conn.cursor() as cur:
        cur.execute("SET ROLE bon_worker")
    pid = _partage(conn, owner)
    with conn.cursor() as cur:
        cur.execute(
            "INSERT INTO bon.partages_journal (partage_id, evenement, par) VALUES (%s,'creation',%s)", (pid, owner)
        )
        cur.execute(
            "UPDATE bon.partages_documents SET ouvertures = ouvertures + 1, arrete_le = now() WHERE id = %s", (pid,)
        )
        cur.execute("SELECT ouvertures, arrete_le IS NOT NULL FROM bon.partages_documents WHERE id = %s", (pid,))
        assert cur.fetchone() == (1, True)
        cur.execute("RESET ROLE")


def test_duree_plafonnee_a_une_heure(conn, actors):
    as_postgres(conn)
    owner = _user_id(conn, actors["chauffeur"])
    with pytest.raises(psycopg.errors.CheckViolation):
        _partage(conn, owner, heures="2 hours")


def test_jeton_en_clair_refuse(conn, actors):
    as_postgres(conn)
    owner = _user_id(conn, actors["chauffeur"])
    with pytest.raises(psycopg.errors.CheckViolation), conn.cursor() as cur:
        cur.execute(
            "INSERT INTO bon.partages_documents (jeton_hash, owner_id, doc_ids, expire_le) "
            "VALUES ('jeton-en-clair', %s, %s, now() + interval '1 hour')",
            (owner, [uuid.uuid4()]),
        )


@pytest.mark.parametrize("who", ["chauffeur", "bureau"])
def test_aucun_acces_pour_l_appli(conn, actors, who):
    as_user(conn, actors[who])
    with pytest.raises(psycopg.errors.InsufficientPrivilege), conn.cursor() as cur:
        cur.execute("SELECT count(*) FROM bon.partages_documents")
