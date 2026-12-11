"""0056 (Manu 11/12/2026) : on retombe sur le même bon tant qu'il n'est ni validé ni signé.

  - bon de la veille AVEC tour : repris (plus de bon neuf le lendemain) ;
  - bon vide d'un autre jour : repris, date inchangée ;
  - plusieurs bons en cours : le plus ancien ; validé, le suivant ;
  - aucun bon en cours : création datée du jour à l'heure de Paris (bon.date_paris),
    y compris entre minuit et 2 h (heure universelle encore la veille) ;
  - bon préparé par le bureau : jamais ouvert d'office ;
  - « nouvelle » ne crée plus de bon en plus ;
  - Valider : client et date obligatoires ; sans contact ni tour : accepté ;
  - verrou par chauffeur et script inverse.
"""

import datetime
from pathlib import Path

import psycopg
import pytest
from conftest import as_postgres, as_user

ROOT = Path(__file__).resolve().parents[2]
DOWN = ROOT / "supabase" / "down" / "0056_down.sql"


def _ouvrir(conn, email, chauffeur_id=None, nouvelle=False):
    as_user(conn, email)
    with conn.cursor() as cur:
        cur.execute("SELECT api.ouvrir_bon(%s, %s)", (chauffeur_id, nouvelle))
        return cur.fetchone()[0]


def _valider(conn, email, lv_id):
    as_user(conn, email)
    with conn.cursor() as cur:
        cur.execute("SELECT api.lv_terminer(%s)", (lv_id,))
        return cur.fetchone()[0]


def _lv(conn, actors, *, date_offset=0, tours=0, statut="en_cours", preparee=False, client=None, age_min=0):
    """Lettre du chauffeur A ; `age_min` recule sa création (le plus ancien d'abord)."""
    as_postgres(conn)
    with conn.cursor() as cur:
        cur.execute(
            "INSERT INTO bon.lettres_voiture (chauffeur_id, owner_email, statut, preparee, client_id, "
            "date_etablissement, created_at) "
            "VALUES (%s,%s,%s,%s,%s, CURRENT_DATE + %s, now() - %s * interval '1 minute') RETURNING id",
            (actors["chauffeur_id"], actors["chauffeur"], statut, preparee, client, date_offset, age_min),
        )
        lv_id = cur.fetchone()[0]
        for _ in range(tours):
            cur.execute("INSERT INTO bon.tours (lv_id) VALUES (%s)", (lv_id,))
    return lv_id


def _nb_bons(conn, actors):
    as_postgres(conn)
    with conn.cursor() as cur:
        cur.execute("SELECT count(*) FROM bon.lettres_voiture WHERE chauffeur_id = %s AND deleted_at IS NULL",
                    (actors["chauffeur_id"],))
        return cur.fetchone()[0]


def test_bon_de_la_veille_avec_tour_repris(conn, actors):
    hier = _lv(conn, actors, date_offset=-1, tours=2, client=actors["client_id"])
    n = _nb_bons(conn, actors)
    r = _ouvrir(conn, actors["chauffeur"])
    assert r["id"] == hier and r["source"] == "en_cours"
    assert _nb_bons(conn, actors) == n  # aucun bon en plus
    as_postgres(conn)
    with conn.cursor() as cur:
        cur.execute("SELECT date_etablissement = CURRENT_DATE - 1 FROM bon.lettres_voiture WHERE id = %s", (hier,))
        assert cur.fetchone()[0] is True  # la date ne bouge pas


def test_bon_vide_d_un_autre_jour_repris(conn, actors):
    vide = _lv(conn, actors, date_offset=-4)
    r = _ouvrir(conn, actors["chauffeur"])
    assert r["id"] == vide and r["source"] == "vierge"


def test_plusieurs_bons_en_cours_le_plus_ancien_puis_le_suivant(conn, actors):
    recent = _lv(conn, actors, tours=1, client=actors["client_id"], age_min=5)
    ancien = _lv(conn, actors, date_offset=-2, client=actors["client_id"], age_min=60)
    r = _ouvrir(conn, actors["chauffeur"])
    assert r["id"] == ancien
    assert _valider(conn, actors["chauffeur"], ancien)["statut"] == "a_signer"
    assert _ouvrir(conn, actors["chauffeur"])["id"] == recent
    assert _valider(conn, actors["chauffeur"], recent)["statut"] == "a_signer"
    neuf = _ouvrir(conn, actors["chauffeur"])
    assert neuf["source"] == "nouveau" and neuf["id"] not in (ancien, recent)


def test_aucun_bon_creation_datee_du_jour_a_paris(conn, actors):
    r = _ouvrir(conn, actors["chauffeur"])
    assert r["source"] == "nouveau"
    as_postgres(conn)
    with conn.cursor() as cur:
        cur.execute("SELECT (now() AT TIME ZONE 'Europe/Paris')::date")
        assert r["date_etablissement"] == cur.fetchone()[0].isoformat()


@pytest.mark.parametrize(
    "instant, attendu",
    [
        ("2026-12-11 23:30:00+00", datetime.date(2026, 12, 12)),  # 0 h 30 à Paris (hiver)
        ("2026-12-11 22:59:00+00", datetime.date(2026, 12, 11)),  # 23 h 59 à Paris
        ("2026-07-10 22:30:00+00", datetime.date(2026, 7, 11)),   # 0 h 30 à Paris (été)
        ("2026-07-10 23:59:00+00", datetime.date(2026, 7, 11)),   # 1 h 59 à Paris (été)
    ],
)
def test_date_paris_entre_minuit_et_2h(conn, instant, attendu):
    as_postgres(conn)
    with conn.cursor() as cur:
        cur.execute("SELECT bon.date_paris(%s::timestamptz)", (instant,))
        assert cur.fetchone()[0] == attendu


def test_bon_prepare_par_le_bureau_pas_ouvert_d_office(conn, actors):
    prep = _lv(conn, actors, preparee=True, statut="preparee", client=actors["client_id"], age_min=120)
    prep_en_cours = _lv(conn, actors, preparee=True, statut="en_cours", client=actors["client_id"], age_min=90)
    a_moi = _lv(conn, actors, date_offset=-1, age_min=10)
    r = _ouvrir(conn, actors["chauffeur"])
    assert r["id"] == a_moi
    # Sans bon à lui : un bon neuf, le bon préparé reste dans la liste.
    as_postgres(conn)
    with conn.cursor() as cur:
        cur.execute("UPDATE bon.lettres_voiture SET client_id = %s WHERE id = %s", (actors["client_id"], a_moi))
    _valider(conn, actors["chauffeur"], a_moi)
    r2 = _ouvrir(conn, actors["chauffeur"])
    assert r2["source"] == "nouveau" and r2["id"] not in (prep, prep_en_cours)
    as_user(conn, actors["chauffeur"])
    with conn.cursor() as cur:
        cur.execute("SELECT count(*) FROM api.lettres_voiture WHERE id IN (%s, %s)", (prep, prep_en_cours))
        assert cur.fetchone()[0] == 2  # toujours dans la liste du chauffeur


def test_nouvelle_ne_cree_pas_de_bon_en_plus(conn, actors):
    jour = _lv(conn, actors, tours=1)
    n = _nb_bons(conn, actors)
    r = _ouvrir(conn, actors["chauffeur"], nouvelle=True)
    assert r["id"] == jour and _nb_bons(conn, actors) == n


def test_valider_exige_client_et_date_pas_contact_ni_tour(conn, actors):
    sans_client = _lv(conn, actors)
    as_user(conn, actors["chauffeur"])
    with conn.cursor() as cur:
        cur.execute("SAVEPOINT s")
        with pytest.raises(psycopg.errors.CheckViolation, match="Client obligatoire"):
            cur.execute("SELECT api.lv_terminer(%s)", (sans_client,))
        cur.execute("ROLLBACK TO SAVEPOINT s")
    as_postgres(conn)
    with conn.cursor() as cur:
        cur.execute("SELECT statut FROM bon.lettres_voiture WHERE id = %s", (sans_client,))
        assert cur.fetchone()[0] == "en_cours"
    sans_tour_ni_contact = _lv(conn, actors, client=actors["client_id"])
    assert _valider(conn, actors["chauffeur"], sans_tour_ni_contact)["statut"] == "a_signer"


def test_valide_reste_modifiable_par_rouvrir(conn, actors):
    lv = _lv(conn, actors, client=actors["client_id"])
    _valider(conn, actors["chauffeur"], lv)
    as_user(conn, actors["chauffeur"])
    with conn.cursor() as cur:
        cur.execute("SELECT api.lv_rouvrir(%s)", (lv,))
        assert cur.fetchone()[0]["statut"] == "en_cours"
    assert _ouvrir(conn, actors["chauffeur"])["id"] == lv  # rouvert : de nouveau le bon ouvert


def test_verrou_par_chauffeur_conserve(conn):
    as_postgres(conn)
    with conn.cursor() as cur:
        cur.execute("SELECT pg_get_functiondef('bon.ouvrir_bon(bigint,boolean)'::regprocedure)")
        assert "pg_advisory_xact_lock(hashtext('bon.ouvrir_bon'), v_ch::integer)" in cur.fetchone()[0]


def test_down(conn, actors):
    hier = _lv(conn, actors, date_offset=-1, tours=1)
    as_postgres(conn)
    with conn.cursor() as cur:
        cur.execute(DOWN.read_text(encoding="utf-8"))
        cur.execute("SELECT to_regprocedure('bon.date_paris(timestamptz)') IS NULL")
        assert cur.fetchone()[0] is True
    r = _ouvrir(conn, actors["chauffeur"])
    assert r["id"] != hier and r["source"] == "nouveau"  # règle de 0039 rendue
