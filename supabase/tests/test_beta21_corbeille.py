"""Suppression GROUPÉE (lv_supprimer_lot) et purge de la corbeille, règles
depuis 0041 (décision Manu 07/12/2026) :
- lv_supprimer_lot ANNULE chaque lettre non signée (plus de corbeille), ignore
  les signées et celles d'autrui, sans jamais lever d'erreur ;
- bon.purge_corbeille est SANS EFFET : aucune suppression physique automatique
  (les lettres déjà en corbeille attendent la purge manuelle validée).
"""

from conftest import as_postgres, as_user

_JOUR = [0]


def _insert_lv(conn, actors, *, numero=None, statut="en_cours", owner=None, deleted_days=None):
    as_postgres(conn)
    _JOUR[0] += 1
    with conn.cursor() as cur:
        cur.execute(
            "INSERT INTO bon.lettres_voiture "
            "(projet_id, owner_email, numero, statut, chauffeur_id, date_etablissement) "
            "VALUES (%s,%s,%s,%s,%s, CURRENT_DATE - %s) RETURNING id",
            (actors["projet_id"], owner or actors["chauffeur"], numero, statut,
             actors["chauffeur_id"], _JOUR[0]),
        )
        lv_id = cur.fetchone()[0]
        if deleted_days is not None:
            # Lettre ancienne sans numéro, en corbeille (état d'avant 0041).
            cur.execute(
                "UPDATE bon.lettres_voiture SET numero = NULL, "
                "deleted_at = now() - make_interval(days => %s), deleted_par = %s WHERE id = %s",
                (deleted_days, actors["chauffeur"], lv_id),
            )
    return lv_id


def _exists(conn, lv_id):
    as_postgres(conn)
    with conn.cursor() as cur:
        cur.execute("SELECT count(*) FROM bon.lettres_voiture WHERE id = %s", (lv_id,))
        return cur.fetchone()[0] == 1


# --- Suppression groupée -------------------------------------------------------

def test_lot_annule_et_ignore_signee(conn, actors):
    a = _insert_lv(conn, actors)
    b = _insert_lv(conn, actors, numero="KER-95001")
    signee = _insert_lv(conn, actors, numero="KER-95002", statut="signee")
    as_user(conn, actors["chauffeur"])
    with conn.cursor() as cur:
        cur.execute("SELECT api.lv_supprimer_lot(%s, 'doublon', NULL)", ([a, b, signee],))
        res = cur.fetchone()[0]
    assert res == {"corbeille": 0, "annulee": 2, "ignore_signee": 1, "ignore_autre": 0}
    as_postgres(conn)
    with conn.cursor() as cur:
        cur.execute("SELECT statut, deleted_at FROM bon.lettres_voiture WHERE id IN (%s,%s)", (a, b))
        assert all(r == ("annulee", None) for r in cur.fetchall())
        cur.execute("SELECT statut FROM bon.lettres_voiture WHERE id = %s", (signee,))
        assert cur.fetchone()[0] == "signee"


def test_lot_ignore_lettre_autrui(conn, actors):
    mienne = _insert_lv(conn, actors)
    autrui = _insert_lv(conn, actors, owner=actors["chauffeur2"])
    as_user(conn, actors["chauffeur"])
    with conn.cursor() as cur:
        cur.execute("SELECT api.lv_supprimer_lot(%s, NULL, NULL)", ([mienne, autrui],))
        res = cur.fetchone()[0]
    assert res["annulee"] == 1
    assert res["ignore_autre"] == 1
    as_postgres(conn)
    with conn.cursor() as cur:
        cur.execute("SELECT statut FROM bon.lettres_voiture WHERE id = %s", (autrui,))
        assert cur.fetchone()[0] == "en_cours"


def test_lot_idempotent(conn, actors):
    lv = _insert_lv(conn, actors)
    as_user(conn, actors["chauffeur"])
    with conn.cursor() as cur:
        cur.execute("SELECT api.lv_supprimer_lot(%s, NULL, NULL)", ([lv],))
        assert cur.fetchone()[0]["annulee"] == 1
        cur.execute("SELECT api.lv_supprimer_lot(%s, NULL, NULL)", ([lv],))
        res = cur.fetchone()[0]
        assert res["annulee"] == 0 and res["ignore_autre"] == 1


# --- Purge : désactivée ---------------------------------------------------------

def test_purge_ne_supprime_plus_rien(conn, actors):
    vieux = _insert_lv(conn, actors, deleted_days=31)
    numerotee = _insert_lv(conn, actors, numero="KER-96001")
    as_postgres(conn)
    with conn.cursor() as cur:
        cur.execute("SELECT bon.purge_corbeille()")
        res = cur.fetchone()[0]
    assert res["purged"] == 0 and res["ids"] == [] and res["desactivee"] is True
    assert _exists(conn, vieux)       # attend la purge manuelle validée
    assert _exists(conn, numerotee)
