"""0048 (Manu 09/12/2026) : civilité de la fiche chauffeur ('M.', 'Mme' ou vide), visible
et modifiable par l'API (vue api.chauffeurs), « M. » par défaut sur l'existant."""

import psycopg
import pytest
from conftest import as_postgres, as_user


def test_colonne_et_contrainte(conn, actors):
    as_postgres(conn)
    with conn.cursor() as cur:
        cur.execute("UPDATE bon.chauffeurs SET civilite = 'Mme' WHERE id = %s", (actors["chauffeur_id"],))
        cur.execute("UPDATE bon.chauffeurs SET civilite = NULL WHERE id = %s", (actors["chauffeur_id"],))
    with pytest.raises(psycopg.errors.CheckViolation), conn.cursor() as cur:
        cur.execute("UPDATE bon.chauffeurs SET civilite = 'Monsieur' WHERE id = %s", (actors["chauffeur_id"],))


def test_vue_api_expose_la_civilite_en_fin(conn, actors):
    as_postgres(conn)
    with conn.cursor() as cur:
        cur.execute(
            "SELECT column_name FROM information_schema.columns WHERE table_schema = 'api' "
            "AND table_name = 'chauffeurs' ORDER BY ordinal_position"
        )
        cols = [r[0] for r in cur.fetchall()]
    assert cols[0] == "id" and cols[-1] == "civilite"


def test_le_bureau_modifie_la_civilite(conn, actors):
    as_user(conn, actors["bureau"])
    with conn.cursor() as cur:
        cur.execute(
            "UPDATE api.chauffeurs SET civilite = 'Mme' WHERE id = %s RETURNING civilite", (actors["chauffeur_id"],)
        )
        assert cur.fetchone() == ("Mme",)
