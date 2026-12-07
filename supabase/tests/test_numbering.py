"""Numérotation KER-##### : continue, sans trou, attribuée à la CRÉATION de la
lettre (0039, décision Manu 07/12/2026 ; avant : au premier tour)."""

from conftest import as_postgres


def _new_lv(cur, projet_id, owner, preparee=False, date="CURRENT_DATE"):
    cur.execute(
        f"INSERT INTO bon.lettres_voiture (projet_id, owner_email, preparee, date_etablissement) "
        f"VALUES (%s,%s,%s,{date}) RETURNING id, numero",
        (projet_id, owner, preparee),
    )
    return cur.fetchone()


def _compteur(cur):
    cur.execute("SELECT next_value FROM bon.lv_counter WHERE id = 1")
    return cur.fetchone()[0]


def _num(v):
    return f"KER-{v:05d}"


def test_numero_attribue_a_la_creation(conn, actors):
    as_postgres(conn)
    with conn.cursor() as cur:
        depart = _compteur(cur)
        lv1, numero1 = _new_lv(cur, actors["projet_id"], actors["chauffeur"])
        # Numéro présent dès l'insertion (RETURNING), sans aucun tour.
        assert numero1 == _num(depart)

        # Les tours ne renumérotent jamais.
        cur.execute("INSERT INTO bon.tours (lv_id) VALUES (%s)", (lv1,))
        cur.execute("INSERT INTO bon.tours (lv_id) VALUES (%s)", (lv1,))
        cur.execute("SELECT numero FROM bon.lettres_voiture WHERE id=%s", (lv1,))
        assert cur.fetchone()[0] == _num(depart)
        assert _compteur(cur) == depart + 1


def test_pas_de_trou_et_lettre_preparee_numerotee(conn, actors):
    as_postgres(conn)
    with conn.cursor() as cur:
        depart = _compteur(cur)
        _, n_prep = _new_lv(cur, actors["projet_id"], actors["chauffeur"], preparee=True)
        _, n1 = _new_lv(cur, actors["projet_id"], actors["chauffeur"])
        _, n2 = _new_lv(cur, actors["projet_id"], actors["chauffeur"])
        # La lettre préparée par le bureau prend aussi son numéro (décision 5).
        assert [n_prep, n1, n2] == [_num(depart), _num(depart + 1), _num(depart + 2)]
        assert _compteur(cur) == depart + 3


def test_insertion_echouee_ne_consomme_pas(conn, actors):
    as_postgres(conn)
    with conn.cursor() as cur:
        depart = _compteur(cur)
        cur.execute("SAVEPOINT s")
        try:
            # Numéro explicite déjà pris : l'insertion échoue (UNIQUE).
            _, n1 = _new_lv(cur, actors["projet_id"], actors["chauffeur"])
            cur.execute(
                "INSERT INTO bon.lettres_voiture (projet_id, owner_email, numero) VALUES (%s,%s,%s)",
                (actors["projet_id"], actors["chauffeur"], n1),
            )
            raise AssertionError("l'insertion aurait dû échouer")
        except Exception:
            cur.execute("ROLLBACK TO SAVEPOINT s")
        assert _compteur(cur) == depart


def test_numero_explicite_conserve(conn, actors):
    as_postgres(conn)
    with conn.cursor() as cur:
        depart = _compteur(cur)
        cur.execute(
            "INSERT INTO bon.lettres_voiture (projet_id, owner_email, numero) "
            "VALUES (%s,%s,'KER-97001') RETURNING numero",
            (actors["projet_id"], actors["chauffeur"]),
        )
        assert cur.fetchone()[0] == "KER-97001"
        assert _compteur(cur) == depart  # rien consommé


def test_lv_annulee_garde_son_numero(conn, actors):
    as_postgres(conn)
    with conn.cursor() as cur:
        lv1, numero1 = _new_lv(cur, actors["projet_id"], actors["chauffeur"])
        cur.execute("UPDATE bon.lettres_voiture SET statut='annulee' WHERE id=%s", (lv1,))
        cur.execute("SELECT numero FROM bon.lettres_voiture WHERE id=%s", (lv1,))
        assert cur.fetchone()[0] == numero1
