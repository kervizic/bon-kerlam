"""beta.38 - Aller / Retour dans un tour (migration 0036).

Vérifie : colonnes et défauts (avec_retour=false, sens='aller'), contrôle du sens,
normalisation NULL -> défaut (annulation d'actions antérieures à 0036), RPC
dernier_chargement_lignes (un retour de A -> B charge en B ; aller seul en A),
RLS (isolation entre chauffeurs, lettre signée non modifiable), pré-remplissage
serveur du tour suivant (A après un retour, B sinon), down + garde-fou.
"""

from pathlib import Path

import psycopg
import pytest
from conftest import as_postgres, as_user

ROOT = Path(__file__).resolve().parents[2]
DOWN = ROOT / "supabase" / "down" / "0036_down.sql"


def _lv(cur, projet, owner, date_etab, statut="en_cours"):
    cur.execute(
        "INSERT INTO bon.lettres_voiture (projet_id, owner_email, date_etablissement, statut) "
        "VALUES (%s,%s,%s,%s) RETURNING id",
        (projet, owner, date_etab, statut),
    )
    return cur.fetchone()[0]


def _site(cur, nom, portee="commun"):
    cur.execute("INSERT INTO bon.sites (nom, portee) VALUES (%s,%s) RETURNING id", (nom, portee))
    return cur.fetchone()[0]


def _art(cur, nom):
    cur.execute("INSERT INTO bon.articles (nom, created_by) VALUES (%s,'test') RETURNING id", (nom,))
    return cur.fetchone()[0]


def _ligne(cur, tour, art, qte, unite, sens=None):
    if sens is None:
        cur.execute(
            "INSERT INTO bon.tour_lignes (tour_id, article_id, quantite, unite) VALUES (%s,%s,%s,%s) RETURNING id",
            (tour, art, qte, unite),
        )
    else:
        cur.execute(
            "INSERT INTO bon.tour_lignes (tour_id, article_id, quantite, unite, sens) "
            "VALUES (%s,%s,%s,%s,%s) RETURNING id",
            (tour, art, qte, unite, sens),
        )
    return cur.fetchone()[0]


def test_colonnes_defauts_et_controle(conn, actors):
    as_postgres(conn)
    with conn.cursor() as cur:
        lv = _lv(cur, actors["projet_id"], actors["chauffeur"], "2026-12-01")
        cur.execute("INSERT INTO bon.tours (lv_id) VALUES (%s) RETURNING id, avec_retour", (lv,))
        tour, avec_retour = cur.fetchone()
        assert avec_retour is False
        lid = _ligne(cur, tour, None, 1, "benne")
        cur.execute("SELECT sens FROM bon.tour_lignes WHERE id=%s", (lid,))
        assert cur.fetchone()[0] == "aller"
        # Vues api exposées.
        cur.execute("SELECT avec_retour FROM api.tours WHERE id=%s", (tour,))
        assert cur.fetchone()[0] is False
        cur.execute("SELECT sens FROM api.tour_lignes WHERE id=%s", (lid,))
        assert cur.fetchone()[0] == "aller"
        # NULL -> défaut (instantanés d'audit antérieurs à 0036).
        cur.execute("UPDATE bon.tours SET avec_retour = NULL WHERE id=%s RETURNING avec_retour", (tour,))
        assert cur.fetchone()[0] is False
        cur.execute("UPDATE bon.tour_lignes SET sens = NULL WHERE id=%s RETURNING sens", (lid,))
        assert cur.fetchone()[0] == "aller"
        # _apply_before avec un instantané SANS les nouvelles colonnes : pas d'erreur.
        cur.execute(
            "SELECT bon._apply_before('tour_lignes', l.id, (to_jsonb(l) - 'sens') || '{\"quantite\": 2}'::jsonb) "
            "FROM bon.tour_lignes l WHERE l.id=%s",
            (lid,),
        )
        cur.execute("SELECT sens, quantite FROM bon.tour_lignes WHERE id=%s", (lid,))
        assert cur.fetchone() == ("aller", 2)
        with pytest.raises(psycopg.errors.CheckViolation):
            cur.execute("UPDATE bon.tour_lignes SET sens='ailleurs' WHERE id=%s", (lid,))
    conn.rollback()


def test_rpc_retour_charge_en_b(conn, actors):
    as_postgres(conn)
    with conn.cursor() as cur:
        chantier = _site(cur, "Chantier test 38", "commun")
        veolia = _site(cur, "Veolia test 38")
        gravats, sable = _art(cur, "Gravats 38"), _art(cur, "Sable 38")
        ch = actors["chauffeur"]
        lv = _lv(cur, actors["projet_id"], ch, "2026-11-20")
        cur.execute(
            "INSERT INTO bon.tours (lv_id, site_chargement_id, site_dechargement_id, avec_retour) "
            "VALUES (%s,%s,%s,true) RETURNING id",
            (lv, chantier, veolia),
        )
        tour = cur.fetchone()[0]
        _ligne(cur, tour, gravats, 1, "benne")              # aller : chantier -> Veolia
        _ligne(cur, tour, sable, 8, "t", sens="retour")     # retour : Veolia -> chantier

    as_user(conn, ch)
    with conn.cursor() as cur:
        q = "SELECT article_nom, quantite, unite FROM api.dernier_chargement_lignes(%s, NULL, %s)"
        # Dernier chargement à Veolia = le retour (sable), pas l'aller.
        cur.execute(q, (veolia, None))
        assert cur.fetchall() == [("Sable 38", 8, "t")]
        # Au chantier : l'aller seulement (gravats), jamais les lignes du retour.
        cur.execute(q, (chantier, None))
        assert cur.fetchall() == [("Gravats 38", 1, "benne")]
        # Le tour courant est exclu (aller comme retour).
        cur.execute(q, (veolia, tour))
        assert cur.fetchall() == []

    as_postgres(conn)
    with conn.cursor() as cur:
        # Un aller plus récent partant de Veolia l'emporte sur le retour plus ancien.
        lv2 = _lv(cur, actors["projet_id"], ch, "2026-11-25")
        cur.execute(
            "INSERT INTO bon.tours (lv_id, site_chargement_id) VALUES (%s,%s) RETURNING id", (lv2, veolia)
        )
        _ligne(cur, cur.fetchone()[0], gravats, 3, "benne")
        # Sans retour (avec_retour=false), les lignes « retour » orphelines sont ignorées.
        cur.execute("UPDATE bon.tours SET avec_retour=false WHERE id=%s", (tour,))
    as_user(conn, ch)
    with conn.cursor() as cur:
        cur.execute("SELECT quantite FROM api.dernier_chargement_lignes(%s, NULL, NULL)", (veolia,))
        assert cur.fetchall() == [(3,)]

    # RLS : un autre chauffeur ne voit rien.
    as_user(conn, actors["chauffeur2"])
    with conn.cursor() as cur:
        cur.execute("SELECT count(*) FROM api.dernier_chargement_lignes(%s, NULL, NULL)", (chantier,))
        assert cur.fetchone()[0] == 0
    conn.rollback()


def test_rpc_retour_par_adresse(conn, actors):
    as_postgres(conn)
    with conn.cursor() as cur:
        sable = _art(cur, "Sable adr 38")
        ch = actors["chauffeur"]
        lv = _lv(cur, actors["projet_id"], ch, "2026-11-21")
        cur.execute(
            "INSERT INTO bon.tours (lv_id, chargement_adresse, dechargement_adresse, avec_retour) "
            "VALUES (%s,'1 rue du Chantier','9 Rue de la Carrière',true) RETURNING id",
            (lv,),
        )
        _ligne(cur, cur.fetchone()[0], sable, 5, "t", sens="retour")
    as_user(conn, ch)
    with conn.cursor() as cur:
        cur.execute(
            "SELECT quantite FROM api.dernier_chargement_lignes(NULL, %s, NULL)", ("  9 RUE DE LA CARRIÈRE ",)
        )
        assert cur.fetchall() == [(5,)]
    conn.rollback()


def test_prefill_tour_suivant(conn, actors):
    as_postgres(conn)
    with conn.cursor() as cur:
        chantier, veolia = _site(cur, "Chantier pf 38"), _site(cur, "Veolia pf 38")
        lv = _lv(cur, actors["projet_id"], actors["chauffeur"], "2026-12-01")
        cur.execute(
            "INSERT INTO bon.tours (lv_id, site_chargement_id, site_dechargement_id, avec_retour) "
            "VALUES (%s,%s,%s,true)",
            (lv, chantier, veolia),
        )
        # Tour précédent avec retour -> le camion est revenu au chantier (A).
        cur.execute(
            "INSERT INTO bon.tours (lv_id) VALUES (%s) "
            "RETURNING ordre, site_chargement_id, site_dechargement_id, dechargement_adresse",
            (lv,),
        )
        assert cur.fetchone() == (2, chantier, None, None)
        # Tour 2 sans retour (chantier -> Veolia) -> tour 3 chargé à Veolia (B).
        cur.execute("UPDATE bon.tours SET site_dechargement_id=%s WHERE lv_id=%s AND ordre=2", (veolia, lv))
        cur.execute("INSERT INTO bon.tours (lv_id) VALUES (%s) RETURNING site_chargement_id", (lv,))
        assert cur.fetchone()[0] == veolia
    conn.rollback()


def test_lettre_signee_immuable(conn, actors):
    as_postgres(conn)
    with conn.cursor() as cur:
        ch = actors["chauffeur"]
        lv = _lv(cur, actors["projet_id"], ch, "2026-11-10", statut="signee")
        cur.execute("INSERT INTO bon.tours (lv_id) VALUES (%s) RETURNING id", (lv,))
        tour = cur.fetchone()[0]
    as_user(conn, ch)
    with conn.cursor() as cur:
        cur.execute("UPDATE api.tours SET avec_retour=true WHERE id=%s", (tour,))
        assert cur.rowcount == 0
        with pytest.raises(psycopg.errors.InsufficientPrivilege):
            cur.execute(
                "INSERT INTO api.tour_lignes (tour_id, unite, sens) VALUES (%s,'benne','retour')", (tour,)
            )
    conn.rollback()


def test_down_executable_et_garde_fou(conn, actors):
    as_postgres(conn)
    sql = DOWN.read_text(encoding="utf-8")
    with conn.cursor() as cur:
        lv = _lv(cur, actors["projet_id"], actors["chauffeur"], "2026-12-01")
        cur.execute("INSERT INTO bon.tours (lv_id, avec_retour) VALUES (%s,true)", (lv,))
        cur.execute("SAVEPOINT avant_down")
        with pytest.raises(psycopg.errors.RaiseException):
            cur.execute(sql)
        cur.execute("ROLLBACK TO SAVEPOINT avant_down")
        cur.execute("DELETE FROM bon.tours WHERE lv_id=%s", (lv,))
        cur.execute(sql)
        cur.execute(
            "SELECT count(*) FROM information_schema.columns WHERE table_schema='bon' "
            "AND ((table_name='tours' AND column_name='avec_retour') "
            "OR (table_name='tour_lignes' AND column_name='sens'))"
        )
        assert cur.fetchone()[0] == 0
        cur.execute("SELECT to_regclass('api.tours'), to_regclass('api.tour_lignes')")
        assert all(cur.fetchone())
        cur.execute("SELECT count(*) FROM api.dernier_chargement_lignes(NULL, NULL, NULL)")
        assert cur.fetchone()[0] == 0
    conn.rollback()  # ne pas laisser le schéma dégradé pour les autres tests
