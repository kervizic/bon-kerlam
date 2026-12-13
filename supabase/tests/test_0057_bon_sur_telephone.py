"""0057 (Manu 13/12/2026) : le chauffeur travaille sans réseau, tout remonte sans doublon.

  - api.creer_tour / api.creer_ligne : un même client_uid rejoué rend la même ligne,
    une seule fois en base ; champs absents = valeurs par défaut (déclencheurs inclus) ;
    refus pour un autre chauffeur (insufficient_privilege) ;
  - Valider (lv_terminer) rejoué : succès les deux fois ;
  - le bureau ne peut pas annuler le bon en cours d'un chauffeur (lot compris, refusé en
    entier) ; le chauffeur annule le sien ; un bon « a_signer » reste annulable ;
  - saisies mises de côté : visibles du bureau et du propriétaire seulement, anon refusé,
    taille bornée ;
  - bon.signature_autorisee ;
  - script inverse.
"""

import json
import re
import uuid
from pathlib import Path

import psycopg
import pytest
from conftest import as_postgres, as_user

ROOT = Path(__file__).resolve().parents[2]
DOWN = ROOT / "supabase" / "down" / "0057_down.sql"

MSG_EN_COURS = "Le bon en cours d'un chauffeur ne peut être annulé que par lui."


def _lv(conn, actors, *, statut="en_cours", client=True):
    """Lettre du chauffeur A (propriétaire chauffeur@kerlam.fr)."""
    as_postgres(conn)
    with conn.cursor() as cur:
        cur.execute(
            "INSERT INTO bon.lettres_voiture (chauffeur_id, owner_email, statut, client_id, date_etablissement) "
            "VALUES (%s,%s,%s,%s, CURRENT_DATE) RETURNING id",
            (actors["chauffeur_id"], actors["chauffeur"], statut, actors["client_id"] if client else None),
        )
        return cur.fetchone()[0]


def _creer_tour(conn, email, uid, champs):
    as_user(conn, email)
    with conn.cursor() as cur:
        cur.execute("SELECT api.creer_tour(%s::uuid, %s::jsonb)", (uid, json.dumps(champs)))
        return cur.fetchone()[0]


def _creer_ligne(conn, email, uid, champs):
    as_user(conn, email)
    with conn.cursor() as cur:
        cur.execute("SELECT api.creer_ligne(%s::uuid, %s::jsonb)", (uid, json.dumps(champs)))
        return cur.fetchone()[0]


def _refus(conn, email, sql, params, exc, match=None):
    """Exécute `sql` en tant que `email` et vérifie l'erreur, sans casser la transaction."""
    as_user(conn, email)
    with conn.cursor() as cur:
        cur.execute("SAVEPOINT s")
        with pytest.raises(exc, match=match):
            cur.execute(sql, params)
        cur.execute("ROLLBACK TO SAVEPOINT s")


def _compte(conn, sql, params):
    as_postgres(conn)
    with conn.cursor() as cur:
        cur.execute(sql, params)
        return cur.fetchone()[0]


def _statut(conn, lv_id):
    return _compte(conn, "SELECT statut::text FROM bon.lettres_voiture WHERE id = %s", (lv_id,))


# --- Créations idempotentes ------------------------------------------------------------


def test_creer_tour_idempotent(conn, actors):
    lv = _lv(conn, actors)
    uid = str(uuid.uuid4())
    t1 = _creer_tour(conn, actors["chauffeur"], uid, {"lv_id": lv, "expediteur": "Carrière"})
    t2 = _creer_tour(conn, actors["chauffeur"], uid, {"lv_id": lv, "expediteur": "Autre"})
    assert t1["id"] == t2["id"]
    assert t2["expediteur"] == "Carrière"  # rendu tel quel, rien de réécrit
    assert t1["client_uid"] == uid
    assert _compte(conn, "SELECT count(*) FROM bon.tours WHERE client_uid = %s::uuid", (uid,)) == 1
    assert _compte(conn, "SELECT count(*) FROM bon.tours WHERE lv_id = %s", (lv,)) == 1


def test_creer_ligne_idempotente(conn, actors):
    lv = _lv(conn, actors)
    tour = _creer_tour(conn, actors["chauffeur"], str(uuid.uuid4()), {"lv_id": lv})
    uid = str(uuid.uuid4())
    champs = {"tour_id": tour["id"], "quantite": 12.5, "unite": "t"}
    l1 = _creer_ligne(conn, actors["chauffeur"], uid, champs)
    l2 = _creer_ligne(conn, actors["chauffeur"], uid, champs)
    assert l1["id"] == l2["id"]
    assert float(l1["quantite"]) == 12.5 and l1["unite"] == "t"
    assert _compte(conn, "SELECT count(*) FROM bon.tour_lignes WHERE client_uid = %s::uuid", (uid,)) == 1
    assert _compte(conn, "SELECT count(*) FROM bon.tour_lignes WHERE tour_id = %s", (tour["id"],)) == 1


def test_champs_absents_valeurs_par_defaut(conn, actors):
    lv = _lv(conn, actors)
    t1 = _creer_tour(conn, actors["chauffeur"], str(uuid.uuid4()), {"lv_id": lv})
    assert t1["avec_retour"] is False
    assert t1["ordre"] == 1
    assert t1["deleted_at"] is None
    # Colonne hors liste blanche ignorée ; l'ordre reste celui du déclencheur.
    t2 = _creer_tour(conn, actors["chauffeur"], str(uuid.uuid4()), {"lv_id": lv, "ordre": 99, "avec_retour": True})
    assert t2["ordre"] == 2 and t2["avec_retour"] is True
    ligne = _creer_ligne(conn, actors["chauffeur"], str(uuid.uuid4()), {"tour_id": t1["id"]})
    assert ligne["sens"] == "aller" and ligne["quantite"] is None
    # Premier tour : la lettre reçoit son numéro (déclencheur de numérotation).
    assert _compte(conn, "SELECT numero IS NOT NULL FROM bon.lettres_voiture WHERE id = %s", (lv,)) is True


def test_refus_pour_un_autre_chauffeur(conn, actors):
    lv = _lv(conn, actors)
    _refus(conn, actors["chauffeur2"], "SELECT api.creer_tour(%s::uuid, %s::jsonb)",
           (str(uuid.uuid4()), json.dumps({"lv_id": lv})), psycopg.errors.InsufficientPrivilege)
    assert _compte(conn, "SELECT count(*) FROM bon.tours WHERE lv_id = %s", (lv,)) == 0
    tour = _creer_tour(conn, actors["chauffeur"], str(uuid.uuid4()), {"lv_id": lv})
    _refus(conn, actors["chauffeur2"], "SELECT api.creer_ligne(%s::uuid, %s::jsonb)",
           (str(uuid.uuid4()), json.dumps({"tour_id": tour["id"]})), psycopg.errors.InsufficientPrivilege)
    assert _compte(conn, "SELECT count(*) FROM bon.tour_lignes WHERE tour_id = %s", (tour["id"],)) == 0


def test_rejeu_par_un_autre_chauffeur_refuse(conn, actors):
    lv = _lv(conn, actors)
    uid = str(uuid.uuid4())
    _creer_tour(conn, actors["chauffeur"], uid, {"lv_id": lv})
    _refus(conn, actors["chauffeur2"], "SELECT api.creer_tour(%s::uuid, %s::jsonb)",
           (uid, json.dumps({"lv_id": lv})), psycopg.errors.InsufficientPrivilege)


# --- Valider rejoué --------------------------------------------------------------------


def test_lv_terminer_deux_fois(conn, actors):
    lv = _lv(conn, actors)
    as_user(conn, actors["chauffeur"])
    with conn.cursor() as cur:
        cur.execute("SELECT api.lv_terminer(%s)", (lv,))
        r1 = cur.fetchone()[0]
        cur.execute("SELECT api.lv_terminer(%s)", (lv,))
        r2 = cur.fetchone()[0]
    assert r1 == r2
    assert r2["statut"] == "a_signer" and r2["lv_id"] == lv
    assert _statut(conn, lv) == "a_signer"


def test_lv_terminer_annulee_toujours_refusee(conn, actors):
    lv = _lv(conn, actors, statut="annulee")
    _refus(conn, actors["chauffeur"], "SELECT api.lv_terminer(%s)", (lv,),
           psycopg.errors.RaiseException, match="Seule une lettre en cours")


# --- Annulation du bon en cours ----------------------------------------------------------


def test_bureau_n_annule_pas_le_bon_en_cours_d_un_chauffeur(conn, actors):
    lv = _lv(conn, actors)
    _refus(conn, actors["bureau"], "SELECT api.lv_supprimer(%s, NULL, NULL)", (lv,),
           psycopg.errors.InsufficientPrivilege, match=re.escape(MSG_EN_COURS))
    assert _statut(conn, lv) == "en_cours"


def test_chauffeur_annule_son_bon_en_cours(conn, actors):
    lv = _lv(conn, actors)
    as_user(conn, actors["chauffeur"])
    with conn.cursor() as cur:
        cur.execute("SELECT api.lv_supprimer(%s, NULL, 'erreur')", (lv,))
        assert cur.fetchone()[0]["mode"] == "annulee"
    assert _statut(conn, lv) == "annulee"


def test_bureau_annule_un_bon_a_signer(conn, actors):
    lv = _lv(conn, actors, statut="a_signer")
    as_user(conn, actors["bureau"])
    with conn.cursor() as cur:
        cur.execute("SELECT api.lv_supprimer(%s, NULL, 'doublon')", (lv,))
        assert cur.fetchone()[0]["mode"] == "annulee"
    assert _statut(conn, lv) == "annulee"


def test_lot_avec_un_bon_en_cours_refuse_en_entier(conn, actors):
    a_signer = _lv(conn, actors, statut="a_signer")
    en_cours = _lv(conn, actors)
    _refus(conn, actors["bureau"], "SELECT api.lv_supprimer_lot(%s, NULL, NULL)", ([a_signer, en_cours],),
           psycopg.errors.InsufficientPrivilege, match=re.escape(MSG_EN_COURS))
    assert _statut(conn, a_signer) == "a_signer"
    assert _statut(conn, en_cours) == "en_cours"


def test_lot_du_chauffeur_sur_ses_bons_en_cours_accepte(conn, actors):
    a = _lv(conn, actors)
    b = _lv(conn, actors)
    as_user(conn, actors["chauffeur"])
    with conn.cursor() as cur:
        cur.execute("SELECT api.lv_supprimer_lot(%s, NULL, NULL)", ([a, b],))
        assert cur.fetchone()[0]["annulee"] == 2


# --- Saisies mises de côté ---------------------------------------------------------------


def _signaler(conn, email, lv_id, op, erreur):
    as_user(conn, email)
    with conn.cursor() as cur:
        cur.execute("SELECT api.signaler_saisie_refusee(%s, %s::jsonb, %s)", (lv_id, json.dumps(op), erreur))
        return cur.fetchone()[0]


def _vues(conn, email, sid):
    as_user(conn, email)
    with conn.cursor() as cur:
        cur.execute("SELECT count(*) FROM api.saisies_refusees WHERE id = %s", (sid,))
        return cur.fetchone()[0]


def test_saisie_refusee_visibilite(conn, actors):
    lv = _lv(conn, actors)
    sid = _signaler(conn, actors["chauffeur"], lv, {"type": "tour", "champs": {"lv_id": lv}}, "Bon signé")
    assert isinstance(sid, int)
    assert _vues(conn, actors["chauffeur"], sid) == 1
    assert _vues(conn, actors["bureau"], sid) == 1
    assert _vues(conn, actors["chauffeur2"], sid) == 0
    as_postgres(conn)
    with conn.cursor() as cur:
        cur.execute("SELECT owner_email, lv_id, erreur FROM bon.saisies_refusees WHERE id = %s", (sid,))
        assert cur.fetchone() == (actors["chauffeur"], lv, "Bon signé")


def test_saisie_refusee_aucune_ecriture_directe(conn, actors):
    _refus(conn, actors["chauffeur"], "INSERT INTO bon.saisies_refusees (op) VALUES ('{}'::jsonb)", (),
           psycopg.errors.InsufficientPrivilege)


def test_saisie_refusee_anon_refuse(conn):
    as_postgres(conn)
    with conn.cursor() as cur:
        cur.execute("SAVEPOINT s")
        cur.execute("SET LOCAL ROLE anon")
        with pytest.raises(psycopg.errors.InsufficientPrivilege):
            cur.execute("SELECT api.signaler_saisie_refusee(NULL, '{}'::jsonb, 'x')")
        cur.execute("ROLLBACK TO SAVEPOINT s")
        cur.execute("SET LOCAL ROLE anon")
        with pytest.raises(psycopg.errors.InsufficientPrivilege):
            cur.execute("SELECT count(*) FROM api.saisies_refusees")
        cur.execute("ROLLBACK TO SAVEPOINT s")


def test_saisie_refusee_sans_session_refusee(conn):
    as_user(conn, None)
    with conn.cursor() as cur:
        cur.execute("SAVEPOINT s")
        with pytest.raises(psycopg.errors.InsufficientPrivilege):
            cur.execute("SELECT api.signaler_saisie_refusee(NULL, '{}'::jsonb, 'x')")
        cur.execute("ROLLBACK TO SAVEPOINT s")


def test_saisie_refusee_taille_bornee(conn, actors):
    gros = {"texte": "x" * 30000}
    sid = _signaler(conn, actors["chauffeur"], None, gros, "e" * 800)
    as_postgres(conn)
    with conn.cursor() as cur:
        cur.execute("SELECT op, length(op::text), length(erreur) FROM bon.saisies_refusees WHERE id = %s", (sid,))
        op, taille_op, taille_erreur = cur.fetchone()
    assert op["tronque"] is True
    assert taille_op <= 20000
    assert taille_erreur == 500


# --- Envoi en signature ------------------------------------------------------------------


def _signature_autorisee(conn, lv_id, email):
    return _compte(conn, "SELECT bon.signature_autorisee(%s, %s)", (lv_id, email))


def test_signature_autorisee(conn, actors):
    lv = _lv(conn, actors)
    assert _signature_autorisee(conn, lv, actors["bureau"]) is False
    assert _signature_autorisee(conn, lv, actors["chauffeur"]) is True
    assert _signature_autorisee(conn, lv, actors["chauffeur"].upper()) is True
    as_user(conn, actors["chauffeur"])
    with conn.cursor() as cur:
        cur.execute("SELECT api.lv_terminer(%s)", (lv,))
    assert _signature_autorisee(conn, lv, actors["bureau"]) is True
    assert _signature_autorisee(conn, -1, actors["bureau"]) is False


def test_signature_autorisee_par_la_fiche_chauffeur(conn, actors):
    # Lettre dont le propriétaire n'est pas le chauffeur : l'e-mail de la fiche suffit.
    as_postgres(conn)
    with conn.cursor() as cur:
        cur.execute(
            "INSERT INTO bon.lettres_voiture (chauffeur_id, owner_email, statut) "
            "VALUES (%s, %s, 'en_cours') RETURNING id",
            (actors["chauffeur_id"], actors["bureau"]),
        )
        lv = cur.fetchone()[0]
    assert _signature_autorisee(conn, lv, actors["chauffeur"]) is True
    assert _signature_autorisee(conn, lv, actors["chauffeur2"]) is False


def test_signature_autorisee_reservee_au_service(conn, actors):
    lv = _lv(conn, actors)
    _refus(conn, actors["bureau"], "SELECT bon.signature_autorisee(%s, %s)", (lv, actors["bureau"]),
           psycopg.errors.InsufficientPrivilege)


# --- Script inverse ----------------------------------------------------------------------


def test_down(conn, actors):
    lv = _lv(conn, actors)
    _creer_tour(conn, actors["chauffeur"], str(uuid.uuid4()), {"lv_id": lv})
    as_postgres(conn)
    with conn.cursor() as cur:
        cur.execute(DOWN.read_text(encoding="utf-8"))
        for proc in ("api.creer_tour(uuid,jsonb)", "bon.creer_ligne(uuid,jsonb)",
                     "api.signaler_saisie_refusee(bigint,jsonb,text)", "bon.signature_autorisee(bigint,text)"):
            cur.execute("SELECT to_regprocedure(%s) IS NULL", (proc,))
            assert cur.fetchone()[0] is True, proc
        cur.execute(
            "SELECT to_regclass('bon.saisies_refusees') IS NULL AND to_regclass('api.saisies_refusees') IS NULL"
        )
        assert cur.fetchone()[0] is True
        cur.execute(
            "SELECT count(*) FROM information_schema.columns "
            "WHERE table_schema = 'bon' AND table_name IN ('tours', 'tour_lignes') AND column_name = 'client_uid'"
        )
        assert cur.fetchone()[0] == 0
    # Règle d'avant 0057 rendue : le bureau annule de nouveau un bon en cours.
    as_user(conn, actors["bureau"])
    with conn.cursor() as cur:
        cur.execute("SELECT api.lv_supprimer(%s, NULL, NULL)", (lv,))
        assert cur.fetchone()[0]["mode"] == "annulee"
