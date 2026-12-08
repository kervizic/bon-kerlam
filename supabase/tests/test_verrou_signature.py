"""0045 : un bon parti en signature (ou signé) n'est plus modifiable par l'appli
(incident KER-03016 du 08/12/2026 : retour ajouté après l'envoi au client)."""

from pathlib import Path

import psycopg
import pytest
from conftest import as_postgres, as_user

DOWN = Path(__file__).resolve().parents[1] / "down"
MSG = "Ce bon est parti en signature : annulez la demande pour le modifier."


def _lv(conn, actors, statut="en_cours", **cols):
    as_postgres(conn)
    with conn.cursor() as cur:
        cur.execute(
            "INSERT INTO bon.lettres_voiture (chauffeur_id, owner_email, statut, contact_id) "
            "VALUES (%s,%s,'en_cours',NULL) RETURNING id",
            (actors["chauffeur_id"], actors["chauffeur"]),
        )
        lv = cur.fetchone()[0]
        cur.execute("INSERT INTO bon.tours (lv_id) VALUES (%s) RETURNING id", (lv,))
        tour = cur.fetchone()[0]
        cur.execute("INSERT INTO bon.tour_lignes (tour_id, quantite) VALUES (%s, 12) RETURNING id", (tour,))
        ligne = cur.fetchone()[0]
        cur.execute("INSERT INTO bon.lv_prestations (lv_id, quantite) VALUES (%s, 1) RETURNING id", (lv,))
        presta = cur.fetchone()[0]
        sets = {"statut": statut, **cols}
        cur.execute(
            "UPDATE bon.lettres_voiture SET " + ", ".join(f"{k} = %s" for k in sets) + " WHERE id = %s",
            (*sets.values(), lv),
        )
    return {"lv": lv, "tour": tour, "ligne": ligne, "presta": presta, "projet": actors["projet_id"]}


ECRITURES = [
    ("ajout d'un tour", "INSERT INTO bon.tours (lv_id) VALUES (%(lv)s)"),
    ("modif d'un tour", "UPDATE bon.tours SET avec_retour = true WHERE id = %(tour)s"),
    ("suppression d'un tour", "DELETE FROM bon.tours WHERE id = %(tour)s"),
    ("ajout d'une ligne", "INSERT INTO bon.tour_lignes (tour_id, quantite) VALUES (%(tour)s, 12)"),
    ("modif d'une ligne", "UPDATE bon.tour_lignes SET quantite = 24 WHERE id = %(ligne)s"),
    ("ajout d'une prestation", "INSERT INTO bon.lv_prestations (lv_id, quantite) VALUES (%(lv)s, 2)"),
    ("modif d'une prestation", "UPDATE bon.lv_prestations SET quantite = 3 WHERE id = %(presta)s"),
    ("ajout d'un projet", "INSERT INTO bon.lv_projets (lv_id, projet_id) VALUES (%(lv)s, %(projet)s)"),
    ("champ de la lettre", "UPDATE bon.lettres_voiture SET heures_regie = '9' WHERE id = %(lv)s"),
    ("retour au statut modifiable",
     "UPDATE bon.lettres_voiture "
     "SET statut = (CASE WHEN statut = 'en_cours' THEN 'preparee' ELSE 'en_cours' END)::bon.statut_lv "
     "WHERE id = %(lv)s"),
]

ETATS = [
    {"statut": "envoyee", "documenso_document_id": 42, "signature_mode": "par_mail"},
    {"statut": "a_signer", "signature_job_state": "recording", "signature_mode": "sur_place"},
    {"statut": "en_cours", "signature_job_state": "sending"},
]


@pytest.mark.parametrize("etat", ETATS, ids=["envoyee", "sur_place", "envoi_en_cours"])
@pytest.mark.parametrize("nom,sql", ECRITURES, ids=[e[0] for e in ECRITURES])
def test_bon_en_signature_refuse_toute_ecriture(conn, actors, etat, nom, sql):
    ids = _lv(conn, actors, **etat)
    for email in (actors["chauffeur"], actors["bureau"]):
        as_user(conn, email)
        with conn.cursor() as cur:
            cur.execute("SAVEPOINT s")
            with pytest.raises(psycopg.errors.CheckViolation, match="parti en signature"):
                cur.execute(sql, ids)
            cur.execute("ROLLBACK TO SAVEPOINT s")


def test_message_exact_et_reecriture_identique_acceptee(conn, actors):
    ids = _lv(conn, actors, statut="envoyee", documenso_document_id=42)
    as_user(conn, actors["chauffeur"])
    with conn.cursor() as cur:
        # L'enregistrement automatique qui renvoie les MÊMES valeurs ne casse rien.
        cur.execute("UPDATE bon.lettres_voiture SET statut = statut WHERE id = %s", (ids["lv"],))
        cur.execute("SAVEPOINT s")
        with pytest.raises(psycopg.errors.CheckViolation) as exc:
            cur.execute("UPDATE bon.tours SET avec_retour = true WHERE id = %s", (ids["tour"],))
        assert exc.value.diag.message_primary == MSG
        cur.execute("ROLLBACK TO SAVEPOINT s")


def test_bon_signe_reste_fige_par_la_rls_existante(conn, actors):
    """Lettre signée : comportement de 0004 / 0027 inchangé (écriture sans effet)."""
    ids = _lv(conn, actors, statut="signee", documenso_document_id=43)
    as_user(conn, actors["bureau"])
    with conn.cursor() as cur:
        cur.execute("UPDATE bon.tour_lignes SET quantite = 1 WHERE id = %s", (ids["ligne"],))
        assert cur.rowcount == 0


def test_bon_en_cours_reste_modifiable(conn, actors):
    ids = _lv(conn, actors, statut="en_cours")
    as_user(conn, actors["chauffeur"])
    with conn.cursor() as cur:
        for _, sql in ECRITURES[:-1]:
            if "DELETE" in sql:
                continue
            cur.execute(sql, ids)


def test_worker_et_fonctions_gardent_la_main(conn, actors):
    """Rôle hors appli (worker, superuser, fonctions SECURITY DEFINER) : annulation
    possible (retour « à signer », document détaché), suppression en cascade aussi."""
    ids = _lv(conn, actors, statut="envoyee", documenso_document_id=42)
    as_postgres(conn)
    with conn.cursor() as cur:
        cur.execute("SELECT bon.verrou_signature_applicable()")
        assert cur.fetchone()[0] is False
        cur.execute(
            "UPDATE bon.lettres_voiture SET statut = 'a_signer', documenso_document_id = NULL, "
            "signature_mode = NULL, signature_job_state = NULL WHERE id = %s",
            (ids["lv"],),
        )
    # Annulée : de nouveau modifiable par le chauffeur.
    as_user(conn, actors["chauffeur"])
    with conn.cursor() as cur:
        cur.execute("UPDATE bon.tour_lignes SET quantite = 30 WHERE id = %s", (ids["ligne"],))
    as_postgres(conn)
    with conn.cursor() as cur:
        cur.execute("UPDATE bon.lettres_voiture SET statut = 'envoyee', documenso_document_id = 44 WHERE id = %s",
                    (ids["lv"],))
        cur.execute("DELETE FROM bon.lettres_voiture WHERE id = %s", (ids["lv"],))  # cascade sans refus


def test_script_inverse_0045(conn, actors):
    ids = _lv(conn, actors, statut="envoyee", documenso_document_id=42)
    as_postgres(conn)
    with conn.cursor() as cur:
        cur.execute((DOWN / "0045_down.sql").read_text())
        cur.execute("SELECT to_regprocedure('bon.lv_verrou_message(bigint)') IS NULL")
        assert cur.fetchone()[0] is True
    as_user(conn, actors["chauffeur"])
    with conn.cursor() as cur:
        cur.execute("UPDATE bon.tour_lignes SET quantite = 31 WHERE id = %s", (ids["ligne"],))


def test_photos_ajout_permis_suppression_refusee(conn, actors):
    """Comme sur une lettre signée (beta.35) : une photo s'ajoute (hors document
    signé), mais ne se supprime pas tant que le bon est en signature."""
    import uuid

    ids = _lv(conn, actors, statut="envoyee", documenso_document_id=42)
    as_user(conn, actors["chauffeur"])
    with conn.cursor() as cur:
        path = f"lv/{ids['lv']}/ligne/{ids['ligne']}/{uuid.uuid4()}.jpg"
        cur.execute(
            "INSERT INTO bon.ligne_photos (ligne_id, lv_id, tour_id, type, storage_path) "
            "VALUES (%s,%s,%s,'avant',%s) RETURNING id",
            (ids["ligne"], ids["lv"], ids["tour"], path),
        )
        photo = cur.fetchone()[0]
        cur.execute("SAVEPOINT s")
        with pytest.raises(psycopg.errors.CheckViolation, match="parti en signature"):
            cur.execute("DELETE FROM bon.ligne_photos WHERE id = %s", (photo,))
        cur.execute("ROLLBACK TO SAVEPOINT s")

