"""Annulation des lettres NON signées + mémoire des créneaux.

Règles depuis 0041 (décision Manu 07/12/2026) : plus de brouillon ni de
corbeille ; « supprimer » une lettre non signée = l'ANNULER avec motif (numéro
conservé) ; lettre signée -> jamais ; chauffeur limité à SES lettres ; la
restauration depuis la corbeille est refusée.
"""

import psycopg
import pytest
from conftest import as_postgres, as_user


def _insert_lv(conn, actors, *, numero=None, statut="en_cours", owner=None):
    as_postgres(conn)
    with conn.cursor() as cur:
        cur.execute(
            "INSERT INTO bon.lettres_voiture (projet_id, owner_email, numero, statut, chauffeur_id) "
            "VALUES (%s,%s,%s,%s,%s) RETURNING id",
            (actors["projet_id"], owner or actors["chauffeur"], numero, statut, actors["chauffeur_id"]),
        )
        return cur.fetchone()[0]


def test_lettre_sans_numero_ancienne_est_annulee(conn, actors):
    # Lettre d'avant 0039 (sans numéro) : annulée elle aussi, jamais en corbeille.
    lv_id = _insert_lv(conn, actors)
    as_postgres(conn)
    with conn.cursor() as cur:
        cur.execute("UPDATE bon.lettres_voiture SET numero = NULL WHERE id = %s", (lv_id,))
    as_user(conn, actors["chauffeur"])
    with conn.cursor() as cur:
        cur.execute("SELECT api.lv_supprimer(%s, 'erreur', 'essai')", (lv_id,))
        assert cur.fetchone()[0]["mode"] == "annulee"
        cur.execute("SELECT statut, deleted_at FROM bon.lettres_voiture WHERE id = %s", (lv_id,))
        statut, deleted_at = cur.fetchone()
        assert statut == "annulee" and deleted_at is None


def test_lettre_numerotee_est_annulee(conn, actors):
    lv_id = _insert_lv(conn, actors, numero="KER-90001")
    as_user(conn, actors["chauffeur"])
    with conn.cursor() as cur:
        cur.execute("SELECT api.lv_supprimer(%s, 'doublon', 'saisie en double')", (lv_id,))
        res = cur.fetchone()[0]
        assert res["mode"] == "annulee"
        cur.execute(
            "SELECT statut, numero, annulation_motif, annulee_par, deleted_at "
            "FROM bon.lettres_voiture WHERE id = %s",
            (lv_id,),
        )
        statut, numero, motif, par, deleted_at = cur.fetchone()  # catégorie retirée en 0049
        assert statut == "annulee"
        assert numero == "KER-90001"        # numéro conservé
        assert motif == "saisie en double"
        assert par == actors["chauffeur"]
        assert deleted_at is None           # annulée != corbeille


def test_lettre_signee_jamais_supprimable(conn, actors):
    lv_id = _insert_lv(conn, actors, numero="KER-90002", statut="signee")
    as_user(conn, actors["chauffeur"])
    with pytest.raises(psycopg.errors.RaiseException):
        with conn.cursor() as cur:
            cur.execute("SELECT api.lv_supprimer(%s, NULL, NULL)", (lv_id,))


def test_chauffeur_ne_supprime_pas_lettre_autrui(conn, actors):
    lv_id = _insert_lv(conn, actors, owner=actors["chauffeur2"])
    as_user(conn, actors["chauffeur"])
    with pytest.raises(psycopg.errors.RaiseException):
        with conn.cursor() as cur:
            cur.execute("SELECT api.lv_supprimer(%s, NULL, NULL)", (lv_id,))


def test_bureau_supprime_toute_lettre(conn, actors):
    # 0057 (Manu 13/12/2026) : le bureau annule toute lettre SAUF le bon en cours d'un chauffeur
    # (ce cas est couvert par test_0057_bon_sur_telephone) ; ici, une lettre validée.
    lv_id = _insert_lv(conn, actors, owner=actors["chauffeur2"], statut="a_signer")
    as_user(conn, actors["bureau"])
    with conn.cursor() as cur:
        cur.execute("SELECT api.lv_supprimer(%s, NULL, NULL)", (lv_id,))
        assert cur.fetchone()[0]["mode"] == "annulee"


def test_restauration_refusee_plus_de_corbeille(conn, actors):
    lv_id = _insert_lv(conn, actors)
    as_user(conn, actors["chauffeur"])
    with pytest.raises(psycopg.errors.RaiseException):
        with conn.cursor() as cur:
            cur.execute("SELECT api.lv_restaurer(%s)", (lv_id,))


def test_annuler_deux_fois_est_sans_effet(conn, actors):
    lv_id = _insert_lv(conn, actors)
    as_user(conn, actors["chauffeur"])
    with conn.cursor() as cur:
        cur.execute("SELECT api.lv_supprimer(%s, 'doublon', 'premier motif')", (lv_id,))
        cur.execute("SELECT api.lv_supprimer(%s, 'autre', 'second motif')", (lv_id,))
        assert cur.fetchone()[0]["deja"] is True
        cur.execute("SELECT annulation_motif FROM bon.lettres_voiture WHERE id = %s", (lv_id,))
        assert cur.fetchone()[0] == "premier motif"


def test_dernieres_heures_reprend_les_creneaux(conn, actors):
    as_postgres(conn)
    with conn.cursor() as cur:
        cur.execute(
            "INSERT INTO bon.lettres_voiture (projet_id, owner_email, chauffeur_id, heures) "
            "VALUES (%s,%s,%s, %s::jsonb)",
            (
                actors["projet_id"], actors["chauffeur"], actors["chauffeur_id"],
                '[{"debut":"08:00","fin":"12:00"},{"debut":"13:00","fin":"17:00"}]',
            ),
        )
    as_user(conn, actors["chauffeur"])
    with conn.cursor() as cur:
        cur.execute("SELECT api.dernieres_heures(%s)", (actors["chauffeur_id"],))
        heures = cur.fetchone()[0]
        assert isinstance(heures, list)
        assert heures[0]["debut"] == "08:00"
        assert heures[1]["fin"] == "17:00"
