"""Chantier numérotation (décisions Manu 07/12/2026) : 0039 à 0043 + scripts
manuels et scripts inverses.

- 0039 : bon.ouvrir_bon / api.ouvrir_bon (bon en cours, numéro à la création,
  un seul bon vierge, verrou par chauffeur) ;
- 0040 : terminer / rouvrir ;
- 0042 : « pas un doublon » ;
- 0043 : dernière mesure (unité + quantité) ;
- down/0039..0043 et manuel/02_purger_essais_et_compteur.sql.
"""

import os
import threading
import uuid
from pathlib import Path

import psycopg
import pytest
from conftest import as_postgres, as_user

ROOT = Path(__file__).resolve().parents[2]
DOWN = ROOT / "supabase" / "down"
MANUEL = ROOT / "supabase" / "manuel"


def _ouvrir(conn, email, chauffeur_id=None, nouvelle=False):
    as_user(conn, email)
    with conn.cursor() as cur:
        cur.execute("SELECT api.ouvrir_bon(%s, %s)", (chauffeur_id, nouvelle))
        return cur.fetchone()[0]


def _lv(conn, actors, *, date_offset=0, tours=0, statut="en_cours", preparee=False, client=None):
    as_postgres(conn)
    with conn.cursor() as cur:
        cur.execute(
            "INSERT INTO bon.lettres_voiture (chauffeur_id, owner_email, statut, preparee, "
            "client_id, date_etablissement) VALUES (%s,%s,%s,%s,%s, CURRENT_DATE + %s) RETURNING id",
            (actors["chauffeur_id"], actors["chauffeur"], statut, preparee, client, date_offset),
        )
        lv_id = cur.fetchone()[0]
        for _ in range(tours):
            cur.execute("INSERT INTO bon.tours (lv_id) VALUES (%s)", (lv_id,))
    return lv_id


# --- 0039 : ouvrir mon bon -------------------------------------------------------

def test_ouverture_cree_un_bon_numerote_puis_le_rend(conn, actors):
    a = _ouvrir(conn, actors["chauffeur"])
    assert a["source"] == "nouveau"
    assert a["numero"].startswith("KER-")
    assert a["chauffeur_id"] == actors["chauffeur_id"]
    assert a["camion_id"] == actors["camion_id"]  # pré-rempli (camion du chauffeur)
    b = _ouvrir(conn, actors["chauffeur"])
    assert b["id"] == a["id"] and b["numero"] == a["numero"] and b["source"] == "vierge"


def test_bon_vierge_d_un_autre_jour_rendu_tel_quel(conn, actors):
    # Décision Manu 07/12 : « on laisse tel que et on met en évidence la mauvaise date ».
    # 0056 : le bon en cours le plus ancien s'ouvre ; celui de -5 j est donc validé ici.
    _lv(conn, actors, date_offset=-5, tours=1, client=actors["client_id"], statut="a_signer")
    vierge = _lv(conn, actors, date_offset=-3)
    as_postgres(conn)
    with conn.cursor() as cur:
        cur.execute("INSERT INTO bon.clients (raison_sociale) VALUES ('Saisi à la main') RETURNING id")
        client_main = cur.fetchone()[0]
        cur.execute(
            "UPDATE bon.lettres_voiture SET client_id = %s, camion_id = NULL, "
            "heures = '[{\"debut\":\"05:00\",\"fin\":\"11:00\"}]'::jsonb WHERE id = %s RETURNING numero",
            (client_main, vierge),
        )
        numero = cur.fetchone()[0]
    r = _ouvrir(conn, actors["chauffeur"])
    assert r["id"] == vierge and r["numero"] == numero and r["source"] == "vierge"
    assert r["client_id"] == client_main          # client saisi à la main conservé
    assert r["camion_id"] is None                  # rien de « remis à jour »
    assert r["heures"][0]["debut"] == "05:00"
    as_postgres(conn)
    with conn.cursor() as cur:
        cur.execute("SELECT date_etablissement < CURRENT_DATE FROM bon.lettres_voiture WHERE id = %s", (vierge,))
        assert cur.fetchone()[0] is True           # la date ne change pas (signalée à l'écran)


def test_bon_neuf_reprend_horaires_camion_client_projets(conn, actors):
    # 0056 : un bon en cours serait repris ; le dernier bon est donc validé.
    dernier = _lv(conn, actors, date_offset=-1, tours=1, client=actors["client_id"], statut="a_signer")
    as_postgres(conn)
    with conn.cursor() as cur:
        cur.execute(
            "UPDATE bon.lettres_voiture SET camion_id = %s, contact_id = NULL, "
            "heures = '[{\"debut\":\"06:30\",\"fin\":\"14:30\"}]'::jsonb WHERE id = %s",
            (actors["camion_id"], dernier),
        )
        cur.execute("INSERT INTO bon.clients (raison_sociale) VALUES ('Autre client') RETURNING id")
        autre = cur.fetchone()[0]
        cur.execute("INSERT INTO bon.projets (client_id, nom) "
            "VALUES (%s, 'Projet d''un autre client') RETURNING id", (autre,))
        projet_autre = cur.fetchone()[0]
        cur.execute("INSERT INTO bon.lv_projets (lv_id, projet_id) VALUES (%s,%s),(%s,%s)",
                    (dernier, actors["projet_id"], dernier, projet_autre))
    r = _ouvrir(conn, actors["chauffeur"])
    assert r["source"] == "nouveau" and r["id"] != dernier
    assert r["camion_id"] == actors["camion_id"]
    assert r["client_id"] == actors["client_id"]
    assert r["heures"][0]["debut"] == "06:30"
    as_postgres(conn)
    with conn.cursor() as cur:
        cur.execute("SELECT projet_id FROM bon.lv_projets WHERE lv_id = %s ORDER BY projet_id", (r["id"],))
        # Seuls les projets du client repris (projets attachés au client).
        assert [x[0] for x in cur.fetchall()] == [actors["projet_id"]]


def test_bon_avec_tours_d_hier_est_repris(conn, actors):
    # 0056 (Manu 11/12/2026) : « pas de nouveaux bon meme si on change de jours ».
    hier = _lv(conn, actors, date_offset=-1, tours=2)
    r = _ouvrir(conn, actors["chauffeur"])
    assert r["id"] == hier and r["source"] == "en_cours"


def test_bon_avec_tours_du_jour_est_rouvert(conn, actors):
    jour = _lv(conn, actors, tours=1)
    r = _ouvrir(conn, actors["chauffeur"])
    assert r["id"] == jour and r["source"] == "en_cours"


def test_lettre_preparee_du_jour_pas_ouverte_d_office(conn, actors):
    # 0056 : le bon préparé arrive dans la liste ; le bon ouvert reste le bon ouvert.
    vierge = _lv(conn, actors, date_offset=-2)
    prep = _lv(conn, actors, preparee=True, statut="preparee")
    r = _ouvrir(conn, actors["chauffeur"])
    assert r["id"] == vierge and r["id"] != prep


def test_nouvelle_lettre_rend_le_bon_ouvert(conn, actors):
    # 0056 : tant que le bon n'est ni validé ni signé, pas de bon en plus.
    jour = _lv(conn, actors, tours=1)
    n1 = _ouvrir(conn, actors["chauffeur"], nouvelle=True)
    assert n1["id"] == jour
    n2 = _ouvrir(conn, actors["chauffeur"], nouvelle=True)
    assert n2["id"] == jour   # pas de 2e numéro


def test_lettre_ancienne_sans_numero_numerotee_a_l_ouverture(conn, actors):
    vieux = _lv(conn, actors, date_offset=-1)
    as_postgres(conn)
    with conn.cursor() as cur:
        cur.execute("UPDATE bon.lettres_voiture SET numero = NULL WHERE id = %s", (vieux,))
    r = _ouvrir(conn, actors["chauffeur"])
    assert r["id"] == vieux and r["numero"].startswith("KER-")


def test_ouverture_refusee_pour_un_autre_chauffeur(conn, actors):
    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        _ouvrir(conn, actors["chauffeur2"], chauffeur_id=actors["chauffeur_id"])


def test_bureau_ouvre_pour_un_chauffeur(conn, actors):
    r = _ouvrir(conn, actors["bureau"], chauffeur_id=actors["chauffeur_id"])
    assert r["chauffeur_id"] == actors["chauffeur_id"]
    assert r["owner_email"] == actors["chauffeur"]


# --- 0040 : terminer / rouvrir ---------------------------------------------------

def _appel(conn, email, fn, lv_id):
    as_user(conn, email)
    with conn.cursor() as cur:
        cur.execute(f"SELECT api.{fn}(%s)", (lv_id,))
        return cur.fetchone()[0]


def test_terminer_puis_nouveau_bon_puis_rouvrir(conn, actors):
    jour = _lv(conn, actors, tours=1, client=actors["client_id"])  # 0056 : client obligatoire
    assert _appel(conn, actors["chauffeur"], "lv_terminer", jour)["statut"] == "a_signer"
    r = _ouvrir(conn, actors["chauffeur"])
    assert r["id"] != jour and r["source"] == "nouveau"
    assert _appel(conn, actors["chauffeur"], "lv_rouvrir", jour)["statut"] == "en_cours"


def test_terminer_sans_tour_accepte_puis_bon_neuf(conn, actors):
    """0044 (Manu 08/12/2026) : journée en régie, aucun tour : le bon se termine,
    et n'est plus « le bon vierge à reprendre » : l'ouverture suivante en crée un neuf."""
    vierge = _lv(conn, actors, client=actors["client_id"])  # 0056 : client obligatoire
    assert _appel(conn, actors["chauffeur"], "lv_terminer", vierge)["statut"] == "a_signer"
    r = _ouvrir(conn, actors["chauffeur"])
    assert r["id"] != vierge and r["source"] == "nouveau"


@pytest.mark.parametrize("statut", ["a_signer", "envoyee", "signee"])
def test_bon_sans_tour_envoye_ou_signe_n_est_plus_le_bon_vierge(conn, actors, statut):
    lv = _lv(conn, actors, statut=statut)
    r = _ouvrir(conn, actors["chauffeur"])
    assert r["id"] != lv and r["source"] == "nouveau"


def test_rouvrir_refuse_si_signature_engagee(conn, actors):
    lv = _lv(conn, actors, tours=1, statut="a_signer")
    as_postgres(conn)
    with conn.cursor() as cur:
        cur.execute("UPDATE bon.lettres_voiture SET documenso_document_id = 42 WHERE id = %s", (lv,))
    with pytest.raises(psycopg.errors.RaiseException):
        _appel(conn, actors["chauffeur"], "lv_rouvrir", lv)


def test_terminer_refuse_pour_autrui(conn, actors):
    lv = _lv(conn, actors, tours=1)
    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        _appel(conn, actors["chauffeur2"], "lv_terminer", lv)


# --- 0042 : pas un doublon --------------------------------------------------------

def _paire_clients(conn):
    as_postgres(conn)
    with conn.cursor() as cur:
        cur.execute("INSERT INTO bon.clients (raison_sociale) VALUES ('Transports Martin Nord') RETURNING id")
        a = cur.fetchone()[0]
        cur.execute("INSERT INTO bon.clients (raison_sociale) VALUES ('Transports Martin Nord SARL') RETURNING id")
        b = cur.fetchone()[0]
    return a, b


def _est_doublon(conn, email, vue, a, b):
    as_user(conn, email)
    with conn.cursor() as cur:
        cur.execute(f"SELECT count(*) FROM api.{vue} WHERE id_a = %s AND id_b = %s", (min(a, b), max(a, b)))
        return cur.fetchone()[0] == 1


def test_pas_un_doublon_clients(conn, actors):
    a, b = _paire_clients(conn)
    assert _est_doublon(conn, actors["bureau"], "doublons_clients", a, b)
    as_user(conn, actors["bureau"])
    with conn.cursor() as cur:
        cur.execute("SELECT api.doublon_ecarter('client', %s, %s)", (b, a))  # ordre indifférent
    assert not _est_doublon(conn, actors["bureau"], "doublons_clients", a, b)
    as_user(conn, actors["bureau"])
    with conn.cursor() as cur:
        cur.execute("SELECT count(*) FROM api.doublons_ecartes WHERE type = 'client' AND id_min = %s", (min(a, b),))
        assert cur.fetchone()[0] == 1
        cur.execute("SELECT api.doublon_retablir('client', %s, %s)", (a, b))
    assert _est_doublon(conn, actors["bureau"], "doublons_clients", a, b)


def test_pas_un_doublon_sites(conn, actors):
    as_postgres(conn)
    with conn.cursor() as cur:
        sql = "INSERT INTO bon.sites (nom, adresse) VALUES (%s, '1 rue des Lilas, 77410 Claye') RETURNING id"
        cur.execute(sql, ("Dépôt A",))
        a = cur.fetchone()[0]
        cur.execute(sql, ("Plateforme Z",))
        b = cur.fetchone()[0]
    assert _est_doublon(conn, actors["bureau"], "doublons_sites", a, b)
    as_user(conn, actors["bureau"])
    with conn.cursor() as cur:
        cur.execute("SELECT api.doublon_ecarter('site', %s, %s)", (a, b))
    assert not _est_doublon(conn, actors["bureau"], "doublons_sites", a, b)


def test_pas_un_doublon_reserve_au_bureau(conn, actors):
    a, b = _paire_clients(conn)
    as_user(conn, actors["chauffeur"])
    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        with conn.cursor() as cur:
            cur.execute("SELECT api.doublon_ecarter('client', %s, %s)", (a, b))


# --- 0043 : dernière mesure -------------------------------------------------------

def _ligne(conn, actors, unite, quantite):
    as_postgres(conn)
    with conn.cursor() as cur:
        cur.execute("INSERT INTO bon.articles (nom) VALUES ('Grave essai') RETURNING id")
        art = cur.fetchone()[0]
        cur.execute(
            "INSERT INTO bon.lettres_voiture (chauffeur_id, owner_email) VALUES (%s,%s) RETURNING id",
            (actors["chauffeur_id"], actors["chauffeur"]),
        )
        lv = cur.fetchone()[0]
        cur.execute("INSERT INTO bon.tours (lv_id) VALUES (%s) RETURNING id", (lv,))
        tour = cur.fetchone()[0]
        cur.execute(
            "INSERT INTO bon.tour_lignes (tour_id, article_id, unite, quantite) VALUES (%s,%s,%s,%s) RETURNING id",
            (tour, art, unite, quantite),
        )
        return art, cur.fetchone()[0]


def _mesure(conn, email, chauffeur_id, art):
    as_user(conn, email)
    with conn.cursor() as cur:
        cur.execute("SELECT api.derniere_mesure(%s, %s)", (chauffeur_id, art))
        return cur.fetchone()[0]


def test_derniere_mesure_unite_et_quantite(conn, actors):
    art, ligne = _ligne(conn, actors, "t", 12)
    m = _mesure(conn, actors["chauffeur"], actors["chauffeur_id"], art)
    assert m["unite"] == "t" and float(m["quantite"]) == 12.0
    as_postgres(conn)
    with conn.cursor() as cur:
        # Quantité vidée, même unité : la mémoire garde 12.
        cur.execute("UPDATE bon.tour_lignes SET quantite = NULL WHERE id = %s", (ligne,))
    assert float(_mesure(conn, actors["chauffeur"], actors["chauffeur_id"], art)["quantite"]) == 12.0
    as_postgres(conn)
    with conn.cursor() as cur:
        # Autre unité sans quantité : la quantité d'une autre unité est oubliée.
        cur.execute("UPDATE bon.tour_lignes SET unite = 'm3' WHERE id = %s", (ligne,))
    m = _mesure(conn, actors["chauffeur"], actors["chauffeur_id"], art)
    assert m["unite"] == "m3" and m["quantite"] is None
    # Bureau : lecture permise ; autre chauffeur : refusée.
    assert _mesure(conn, actors["bureau"], actors["chauffeur_id"], art)["unite"] == "m3"
    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        _mesure(conn, actors["chauffeur2"], actors["chauffeur_id"], art)


def test_set_derniere_unite_reste_sous_rls(conn, actors):
    art, _ = _ligne(conn, actors, "benne", 1)
    as_user(conn, actors["chauffeur"])
    with conn.cursor() as cur:
        cur.execute("SELECT api.set_derniere_unite(%s, %s, 't')", (actors["chauffeur_id"], art))
        cur.execute("SELECT unite, quantite FROM api.dernieres_mesures(%s) WHERE article_id = %s",
                    (actors["chauffeur_id"], art))
        unite, quantite = cur.fetchone()
    assert unite == "t" and quantite is None


# --- Scripts inverses (dans la transaction du test, annulée à la fin) ------------

def test_scripts_inverses_0044_a_0039(conn, actors):
    vierge = _lv(conn, actors)
    as_postgres(conn)
    with conn.cursor() as cur:
        cur.execute((DOWN / "0044_down.sql").read_text())
        cur.execute("SAVEPOINT avant_terminer")
    # 0044 retiré : de nouveau « au moins un tour » pour terminer.
    with pytest.raises(psycopg.errors.RaiseException):
        _appel(conn, actors["chauffeur"], "lv_terminer", vierge)
    with conn.cursor() as cur:
        cur.execute("ROLLBACK TO SAVEPOINT avant_terminer")
    as_postgres(conn)
    with conn.cursor() as cur:
        for n in ("0043", "0042", "0041", "0040", "0039"):
            cur.execute((DOWN / f"{n}_down.sql").read_text())
        # 0039 retiré : de nouveau sans numéro avant le premier tour.
        cur.execute(
            "INSERT INTO bon.lettres_voiture (chauffeur_id, owner_email) VALUES (%s,%s) RETURNING numero",
            (actors["chauffeur_id"], actors["chauffeur"]),
        )
        assert cur.fetchone()[0] is None
        cur.execute("SELECT to_regprocedure('api.ouvrir_bon(bigint, boolean)') IS NULL")
        assert cur.fetchone()[0] is True
        # 0041 retiré : la corbeille revient.
        cur.execute("SELECT pg_get_functiondef('bon.lv_supprimer(bigint,text,text)'::regprocedure) LIKE '%corbeille%'")
        assert cur.fetchone()[0] is True
        cur.execute("SELECT to_regclass('bon.doublons_ecartes') IS NULL")
        assert cur.fetchone()[0] is True
        cur.execute("SELECT count(*) FROM information_schema.columns "
                    "WHERE table_schema = 'bon' AND table_name = 'derniere_unite' AND column_name = 'quantite'")
        assert cur.fetchone()[0] == 0


# --- Purge manuelle des essais ---------------------------------------------------

def _purge_sql():
    sql = (MANUEL / "02_purger_essais_et_compteur.sql").read_text()
    # Le script gère sa transaction ; ici on reste dans celle du test (annulée).
    return "\n".join(ligne for ligne in sql.splitlines() if ligne.strip() not in ("BEGIN;", "COMMIT;"))


def test_purge_refusee_sans_confirmation(conn, actors):
    _lv(conn, actors, tours=1)
    as_postgres(conn)
    with pytest.raises(psycopg.errors.RaiseException):
        with conn.cursor() as cur:
            cur.execute(_purge_sql())


def test_purge_des_essais_et_compteur(conn, actors):
    _lv(conn, actors, tours=2)
    signee = _lv(conn, actors, tours=1)
    as_postgres(conn)
    with conn.cursor() as cur:
        cur.execute(
            "UPDATE bon.lettres_voiture SET statut = 'signee', signed_pdf_path = 'lv/essai.pdf' WHERE id = %s",
            (signee,),
        )
        cur.execute("SELECT set_config('bon.purge_essais', 'CONFIRME', true)")
        cur.execute(_purge_sql())
        cur.execute("SELECT count(*) FROM bon.lettres_voiture")
        assert cur.fetchone()[0] == 0
        cur.execute("SELECT count(*) FROM bon.tours")
        assert cur.fetchone()[0] == 0
        cur.execute("SELECT next_value FROM bon.lv_counter WHERE id = 1")
        assert cur.fetchone()[0] == 3000
        cur.execute("SELECT count(*) FROM bon.storage_purge WHERE bucket = 'lettres-signees' AND path = 'lv/essai.pdf'")
        assert cur.fetchone()[0] == 1
        # Référentiels conservés.
        cur.execute("SELECT count(*) FROM bon.clients WHERE id = %s", (actors["client_id"],))
        assert cur.fetchone()[0] == 1


def test_purge_referentiels_par_createur_et_garde_fou(conn, actors):
    as_postgres(conn)
    with conn.cursor() as cur:
        cur.execute("INSERT INTO bon.clients (raison_sociale, created_by) "
            "VALUES ('Client essai', 'essai@kerlam.fr') RETURNING id")
        essai = cur.fetchone()[0]
        cur.execute("INSERT INTO bon.projets (client_id, nom, created_by) "
            "VALUES (%s, 'Projet essai', 'essai@kerlam.fr')", (essai,))
        cur.execute("INSERT INTO bon.clients (raison_sociale, created_by) "
            "VALUES ('Client de Manu', 'manu@kervizic.fr') RETURNING id")
        manu = cur.fetchone()[0]
        cur.execute("SELECT set_config('bon.purge_essais', 'CONFIRME', true)")
        cur.execute("SELECT set_config('bon.purge_createurs', 'Essai@kerlam.fr', true)")
        cur.execute(_purge_sql())
        cur.execute("SELECT count(*) FROM bon.clients WHERE id = %s", (essai,))
        assert cur.fetchone()[0] == 0
        cur.execute("SELECT count(*) FROM bon.clients WHERE id IN (%s, %s)", (manu, actors["client_id"]))
        assert cur.fetchone()[0] == 2          # rien par défaut : le reste est gardé


def test_purge_refuse_un_client_qui_emporterait_une_fiche_gardee(conn, actors):
    as_postgres(conn)
    with conn.cursor() as cur:
        cur.execute("INSERT INTO bon.clients (raison_sociale, created_by) "
            "VALUES ('Client essai', 'essai@kerlam.fr') RETURNING id")
        essai = cur.fetchone()[0]
        cur.execute("INSERT INTO bon.projets (client_id, nom, created_by) "
            "VALUES (%s, 'Projet de Manu', 'manu@kervizic.fr')", (essai,))
        cur.execute("SELECT set_config('bon.purge_essais', 'CONFIRME', true)")
        cur.execute("SELECT set_config('bon.purge_clients', %s, true)", (str(essai),))
    with pytest.raises(psycopg.errors.RaiseException):
        with conn.cursor() as cur:
            cur.execute(_purge_sql())


# --- Concurrence : deux ouvertures simultanées = un seul bon -------------------

def test_deux_ouvertures_simultanees_un_seul_bon():
    dsn = os.environ.get("DATABASE_URL")
    if not dsn:
        pytest.skip("DATABASE_URL non défini")
    tag = uuid.uuid4().hex[:8]
    email = f"concurrence-{tag}@kerlam.fr"
    setup = psycopg.connect(dsn, autocommit=True)
    try:
        with setup.cursor() as cur:
            cur.execute(
                "INSERT INTO bon.utilisateurs (email, role, nom, actif) VALUES (%s,'chauffeur','Concurrence',true)",
                (email,),
            )
            cur.execute("INSERT INTO bon.chauffeurs (nom, email) VALUES ('Concurrence', %s) RETURNING id", (email,))
            ch = cur.fetchone()[0]

        resultats, erreurs = [], []
        depart = threading.Barrier(2)

        def ouvrir():
            try:
                with psycopg.connect(dsn) as c:
                    as_user(c, email)
                    depart.wait()
                    with c.cursor() as cur:
                        cur.execute("SELECT api.ouvrir_bon(NULL, false)")
                        resultats.append(cur.fetchone()[0]["id"])
                    c.commit()
            except Exception as e:  # noqa: BLE001
                erreurs.append(e)

        fils = [threading.Thread(target=ouvrir) for _ in range(2)]
        for f in fils:
            f.start()
        for f in fils:
            f.join(timeout=30)
        assert not erreurs, erreurs
        assert len(resultats) == 2 and resultats[0] == resultats[1]
        with setup.cursor() as cur:
            cur.execute("SELECT count(*) FROM bon.lettres_voiture WHERE chauffeur_id = %s", (ch,))
            assert cur.fetchone()[0] == 1
    finally:
        with setup.cursor() as cur:
            cur.execute("DELETE FROM bon.lettres_voiture WHERE owner_email = %s", (email,))
            cur.execute("DELETE FROM bon.chauffeurs WHERE email = %s", (email,))
            cur.execute("DELETE FROM bon.utilisateurs WHERE email = %s", (email,))
        setup.close()
