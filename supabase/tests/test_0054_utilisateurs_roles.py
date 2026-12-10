"""0054 - rôles exposés dans api.utilisateurs (colonne « Accès », création d'une personne).

  - le bureau lit les rôles de tous les comptes ;
  - un chauffeur ne lit que sa propre ligne (règle util_select inchangée), donc pas les rôles des autres ;
  - le bureau crée un compte avec ses rôles par la vue ; un chauffeur ne peut ni créer ni modifier ;
  - le script inverse s'exécute (colonne retirée, droits conservés).
"""

from pathlib import Path

import psycopg
import pytest
from conftest import as_postgres, as_user

ROOT = Path(__file__).resolve().parents[2]
DOWN = ROOT / "supabase" / "down" / "0054_down.sql"


def test_bureau_lit_les_roles_de_tous(conn, actors):
    as_user(conn, actors["bureau"])
    with conn.cursor() as cur:
        cur.execute("SELECT email, roles FROM api.utilisateurs ORDER BY email")
        lignes = dict(cur.fetchall())
    assert lignes["bureau@kerlam.fr"] == ["bureau"]
    assert lignes["chauffeur@kerlam.fr"] == ["chauffeur"]
    assert lignes["chauffeur2@kerlam.fr"] == ["chauffeur"]


def test_chauffeur_ne_lit_que_sa_ligne(conn, actors):
    as_user(conn, actors["chauffeur"])
    with conn.cursor() as cur:
        cur.execute("SELECT email, roles FROM api.utilisateurs")
        assert cur.fetchall() == [("chauffeur@kerlam.fr", ["chauffeur"])]


def test_bureau_cree_un_compte_avec_ses_roles(conn, actors):
    as_user(conn, actors["bureau"])
    with conn.cursor() as cur:
        cur.execute(
            "INSERT INTO api.utilisateurs (email, nom, role, roles, actif) VALUES ('neuf@kerlam.fr', 'NEUF Jean', "
            "'bureau', ARRAY['chauffeur','bureau'], true) RETURNING roles"
        )
        assert sorted(cur.fetchone()[0]) == ["bureau", "chauffeur"]


def test_chauffeur_ne_cree_ni_ne_modifie(conn, actors):
    as_user(conn, actors["chauffeur"])
    with conn.cursor() as cur:
        with pytest.raises(psycopg.errors.InsufficientPrivilege):
            with conn.transaction():
                cur.execute(
                    "INSERT INTO api.utilisateurs (email, role, roles, actif) "
                    "VALUES ('x@kerlam.fr', 'bureau', ARRAY['bureau'], true)"
                )
        cur.execute("UPDATE api.utilisateurs SET roles = ARRAY['bureau'] WHERE email = 'chauffeur2@kerlam.fr'")
        assert cur.rowcount == 0


def test_down_executable(conn, actors):
    as_postgres(conn)
    with conn.cursor() as cur:
        cur.execute(DOWN.read_text(encoding="utf-8"))
        cur.execute(
            "SELECT count(*) FROM information_schema.columns WHERE table_schema='api' "
            "AND table_name='utilisateurs' AND column_name='roles'"
        )
        assert cur.fetchone()[0] == 0
    as_user(conn, actors["bureau"])
    with conn.cursor() as cur:
        cur.execute("SELECT count(*) FROM api.utilisateurs")
        assert cur.fetchone()[0] >= 3
