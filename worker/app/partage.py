"""Partage des documents d'un chauffeur par QR code / lien valable 1 h (Manu 09/12/2026).

- Création, arrêt, envoi par mail, journal : session de l'appli (require_user).
  Créer : propriétaire des documents ou admin (mêmes droits que la lecture des
  documents, 0034/0035 : le bureau sans rôle admin ne lit pas les documents).
- Page publique (partage.html#<jeton>, racine depuis la bascule du 09/12/2026) : le jeton voyage dans le CORPS des
  requêtes POST, jamais dans une URL (ni journal nginx ni historique serveur).
- Jeton : 256 bits aléatoires, stocké HACHÉ (sha256) ; jamais journalisé.
- Expiration et arrêt vérifiés côté serveur à chaque appel ; fichiers lus côté
  serveur par URL signée courte (60 s) du bucket privé, puis renvoyés.
- Anti-balayage : limites par adresse IP (mémoire du worker, un seul processus).
- Manu 10/12/2026 (« Permet de sélectionner tous les docs en partage pas que les
  chauffeurs ») : un partage peut aussi contenir des documents d'entreprise et de clients
  (0052), à condition que l'auteur puisse les lire (règle de 0053 : bureau, ou document
  sans chauffeur, ou attestation de SA fiche). Page publique : nom + fichiers de l'album
  (faces « f1 », « f2 »…, feuilletables), lus dans le bucket documents-entreprise.
"""

from __future__ import annotations

import hashlib
import json
import re
import secrets
import threading
import time
import unicodedata
from collections import defaultdict, deque
from zoneinfo import ZoneInfo

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import Response

from . import db, mailer
from .auth import require_user
from .config import settings

router = APIRouter(prefix="/worker/partage")

BUCKET = "documents-chauffeurs"
BUCKET_PARTAGES = "documents-entreprise"
DUREE_MINUTES = 60  # fixe (Manu) ; plafonnée aussi par la contrainte SQL de 0047
MAILS_MAX = 5  # envois par partage
URL_SIGNEE_SECONDES = 60
TYPES = {
    "permis": "Permis de conduire",
    "carte_conducteur": "Carte conducteur",
    "fco_fimo": "Carte CQC (FCO / FIMO)",
    "caces": "CACES",
    "aipr": "AIPR",
    "autre": "Autre",
}
TYPES_PARTAGES = {
    "licence_transport": "Licences de transport",
    "duer": "Document unique (DUER)",
    "recepisse_dechets": "Récépissé de transport de déchets",
    "charte": "Charte",
    "protocole_securite": "Protocole de sécurité",
    "plan_prevention": "Plan de prévention",
    "acces_site": "Conditions d'accès au site",
    "attestation_louageur": "Attestation de louageur",
    "autre": "Autre document",
}
_FACE_ALBUM = re.compile(r"^f([1-9][0-9]?)$")
_EMAIL = re.compile(r"^[A-Za-z0-9._%+'-]{1,64}@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,24}$")
_JETON = re.compile(r"^[A-Za-z0-9_-]{43}$")


# ------------------------------------------------------------------ outils purs --

def nouveau_jeton() -> str:
    """Jeton URL-sûr de 256 bits (43 caractères)."""
    return secrets.token_urlsafe(32)


def hacher(jeton: str) -> str:
    return hashlib.sha256(jeton.encode("ascii")).hexdigest()


def email_valide(adresse: str) -> bool:
    a = (adresse or "").strip()
    return len(a) <= 254 and bool(_EMAIL.match(a))


def lien_public(jeton: str) -> str:
    return f"{settings.public_base_url.rstrip('/')}/partage.html#{jeton}"


def corps_mail(titulaire: str, expire_hhmm: str, jeton: str) -> tuple[str, str]:
    """Texte FIXE (aucun texte libre de l'utilisateur)."""
    sujet = f"KERLAM - documents de {titulaire}"
    corps = (
        "Bonjour,\n\n"
        f"Voici les documents de {titulaire} (KERLAM), consultables et téléchargeables "
        f"jusqu'à {expire_hhmm} :\n\n{lien_public(jeton)}\n\n"
        "Ce lien est personnel et expire au bout d'une heure.\n\n"
        f"Cordialement,\nKERLAM\n{settings.kerlam_adresse}\nwww.kerlam.fr\n"
    )
    return sujet, corps


def titre_partage(type_: str, libelle: str | None, chauffeur: str | None = None) -> str:
    """Titre d'un document d'entreprise / client : libellé, sinon le type ; attestation : « … : <chauffeur> »."""
    base = (libelle or "").strip() or TYPES_PARTAGES.get(type_, "Document")
    return f"{base} : {chauffeur}" if type_ == "attestation_louageur" and chauffeur else base


def nom_fichier(texte: str) -> str:
    """Nom de fichier sûr pour l'en-tête HTTP : ASCII, sans guillemet ni séparateur, tirets."""
    ascii_ = unicodedata.normalize("NFKD", texte).encode("ascii", "ignore").decode()
    return re.sub(r"-{2,}", "-", re.sub(r"[^A-Za-z0-9._-]+", "-", ascii_)).strip("-")[:80] or "document"


def ip_client(request: Request) -> str:
    """Dernière adresse de X-Forwarded-For (celle ajoutée par nginx), sinon le pair."""
    xff = request.headers.get("x-forwarded-for", "")
    if xff.strip():
        return xff.split(",")[-1].strip()
    return request.client.host if request.client else "?"


class Limiteur:
    """Fenêtre glissante par clé : au plus `maxi` événements par `fenetre` secondes."""

    def __init__(self, maxi: int, fenetre: float):
        self.maxi, self.fenetre = maxi, fenetre
        self._evts: dict[str, deque[float]] = defaultdict(deque)
        self._verrou = threading.Lock()

    def depasse(self, cle: str, *, compter: bool = True, maintenant: float | None = None) -> bool:
        t = time.monotonic() if maintenant is None else maintenant
        with self._verrou:
            q = self._evts[cle]
            while q and q[0] <= t - self.fenetre:
                q.popleft()
            if len(q) >= self.maxi:
                return True
            if compter:
                q.append(t)
            return False


# Requêtes publiques : 60 / min / IP ; jetons inconnus : 10 / 15 min / IP.
LIMITE_REQUETES = Limiteur(60, 60)
LIMITE_ECHECS = Limiteur(10, 15 * 60)


_PARIS = ZoneInfo("Europe/Paris")


def _hhmm(ts) -> str:
    return ts.astimezone(_PARIS).strftime("%H:%M") if ts else ""


# ----------------------------------------------------------------- accès base --

def _moi(email: str | None) -> dict:
    if not email:
        raise HTTPException(status_code=401, detail="Session requise.")
    u = db.query_one(
        "SELECT id, nom, roles, actif FROM bon.utilisateurs WHERE lower(email) = lower(%s)", (email,)
    )
    if not u or not u.get("actif", True):
        raise HTTPException(status_code=403, detail="Compte inconnu ou désactivé.")
    return u


def _est_admin(u: dict) -> bool:
    return "admin" in (u.get("roles") or [])


def nom_officiel(civilite: str | None, nom: str | None) -> str:
    """« M. KERVIZIC Emmanuel » (Manu 09/12/2026 : « le policier n'est pas un ami »).

    La fiche n'a qu'un champ « nom » : le nom de famille = les mots déjà en capitales
    s'il y en a (« LARGITTE Swann »), sinon le dernier mot (« Guillaume Lamaury » ->
    « LAMAURY Guillaume ») ; un seul mot est affiché tel quel (rien d'inventé).
    Sans civilité, elle n'est pas affichée."""
    mots = (nom or "").split()
    capitales = [m for m in mots if len(m) > 1 and m.isupper()]
    if capitales:
        famille, prenoms = capitales, [m for m in mots if m not in capitales]
    elif len(mots) >= 2:
        famille, prenoms = [mots[-1].upper()], mots[:-1]
    else:
        famille, prenoms = [], mots
    return " ".join([*(c for c in [civilite] if c), *famille, *prenoms]) or "chauffeur"


def _fiche_du_compte(user_id) -> dict | None:
    """Fiche chauffeur rattachée à un compte (même e-mail)."""
    return db.query_one(
        "SELECT ch.nom, ch.civilite FROM bon.chauffeurs ch JOIN bon.utilisateurs u "
        "ON lower(u.email) = lower(ch.email) WHERE u.id = %s ORDER BY ch.id LIMIT 1",
        (user_id,),
    )


def nom_officiel_compte(user_id) -> str | None:
    if user_id is None:
        return None
    f = _fiche_du_compte(user_id)
    if f and f.get("nom"):
        return nom_officiel(f.get("civilite"), f["nom"])
    r = db.query_one("SELECT nom FROM bon.utilisateurs WHERE id = %s", (user_id,))
    return nom_officiel(None, r["nom"]) if r and r.get("nom") else None


def _titulaire(owner_id, chauffeur_id) -> str:
    """Nom officiel du titulaire des documents : fiche chauffeur (du compte, sinon la fiche)."""
    if owner_id is not None:
        n = nom_officiel_compte(owner_id)
        if n:
            return n
    if chauffeur_id is not None:
        r = db.query_one("SELECT nom, civilite FROM bon.chauffeurs WHERE id = %s", (chauffeur_id,))
        if r and r.get("nom"):
            return nom_officiel(r.get("civilite"), r["nom"])
    return "chauffeur"


def _partages_lisibles(u: dict, email: str, docs: list[dict]) -> bool:
    """Même règle que la base (0053) : bureau ; sinon membre, et document sans chauffeur ou de SA fiche."""
    roles = u.get("roles") or []
    if "bureau" in roles:
        return True
    if "chauffeur" not in roles:
        return False
    lies = {d["chauffeur_id"] for d in docs if d.get("chauffeur_id") is not None}
    if not lies:
        return True
    mes_fiches = {
        r["id"] for r in db.query(
            "SELECT id FROM bon.chauffeurs WHERE email IS NOT NULL AND lower(btrim(email)) = lower(btrim(%s))",
            (email,),
        )
    }
    return lies <= mes_fiches


def _partage_autorise(u: dict, p: dict) -> bool:
    return _est_admin(u) or p.get("cree_par") == u["id"] or (p.get("owner_id") is not None and p["owner_id"] == u["id"])


def _partage_par_id(pid: int) -> dict:
    p = db.query_one("SELECT * FROM bon.partages_documents WHERE id = %s", (pid,))
    if not p:
        raise HTTPException(status_code=404, detail="Partage introuvable.")
    return p


def _journal(pid: int, evenement: str, par: int | None = None, destinataire: str | None = None) -> None:
    db.query(
        "INSERT INTO bon.partages_journal (partage_id, evenement, par, destinataire) VALUES (%s, %s, %s, %s)",
        (pid, evenement, par, destinataire),
    )


def _actif(p: dict) -> bool:
    r = db.query_one("SELECT now() < %s AND %s::timestamptz IS NULL AS ok", (p["expire_le"], p["arrete_le"]))
    return bool(r and r["ok"])


# ------------------------------------------------------- appli (avec session) --

@router.post("/creer")
def creer(payload: dict, user=Depends(require_user)):
    moi = _moi(user.get("email"))
    ids = [str(x) for x in (payload.get("doc_ids") or [])][:50]
    if not ids:
        raise HTTPException(status_code=400, detail="Cochez au moins un document.")
    docs = db.query(
        "SELECT id::text AS id, owner_id, chauffeur_id FROM bon.documents_chauffeur WHERE id::text = ANY(%s)", (ids,)
    )
    connus = {d["id"] for d in docs}
    autres = [i for i in ids if i not in connus]
    partages = db.query(
        "SELECT id::text AS id, chauffeur_id FROM bon.documents_partages WHERE id::text = ANY(%s)", (autres,)
    ) if autres else []
    if len(docs) + len(partages) != len(set(ids)):
        raise HTTPException(status_code=404, detail="Document introuvable.")
    proprietaires = {(d["owner_id"], d["chauffeur_id"]) for d in docs}
    if len(proprietaires) > 1:
        raise HTTPException(status_code=400, detail="Un partage ne concerne qu'une seule personne.")
    # Sans document personnel : le partage est celui de son auteur (ses partages, son nom).
    owner_id, chauffeur_id = next(iter(proprietaires)) if proprietaires else (moi["id"], None)
    if not (_est_admin(moi) or (owner_id is not None and owner_id == moi["id"])):
        raise HTTPException(status_code=403, detail="Seuls vos propres documents peuvent être partagés.")
    if partages and not _partages_lisibles(moi, user.get("email") or "", partages):
        raise HTTPException(status_code=403, detail="Document non accessible.")
    jeton = nouveau_jeton()
    p = db.query_one(
        "INSERT INTO bon.partages_documents (jeton_hash, cree_par, owner_id, chauffeur_id, doc_ids, expire_le) "
        "VALUES (%s, %s, %s, %s, %s::uuid[], now() + make_interval(mins => %s)) RETURNING id, expire_le",
        (hacher(jeton), moi["id"], owner_id, chauffeur_id, ids, DUREE_MINUTES),
    )
    _journal(p["id"], "creation", moi["id"])
    return {"id": p["id"], "jeton": jeton, "lien": lien_public(jeton), "expire_le": p["expire_le"].isoformat()}


@router.post("/arreter")
def arreter(payload: dict, user=Depends(require_user)):
    moi = _moi(user.get("email"))
    p = _partage_par_id(int(payload.get("id") or 0))
    if not _partage_autorise(moi, p):
        raise HTTPException(status_code=403, detail="Accès refusé.")
    if p["arrete_le"] is None:
        db.query("UPDATE bon.partages_documents SET arrete_le = now() WHERE id = %s AND arrete_le IS NULL", (p["id"],))
        _journal(p["id"], "arret", moi["id"])
    return {"arrete": True}


@router.post("/mail")
def envoyer_mail(payload: dict, user=Depends(require_user)):
    moi = _moi(user.get("email"))
    p = _partage_par_id(int(payload.get("id") or 0))
    if not _partage_autorise(moi, p):
        raise HTTPException(status_code=403, detail="Accès refusé.")
    jeton = str(payload.get("jeton") or "")
    if not _JETON.match(jeton) or not secrets.compare_digest(hacher(jeton), p["jeton_hash"]):
        raise HTTPException(status_code=403, detail="Lien invalide.")
    if not _actif(p):
        raise HTTPException(status_code=410, detail="Ce partage est terminé.")
    dest = str(payload.get("destinataire") or "").strip()
    if not email_valide(dest):
        raise HTTPException(status_code=400, detail="Adresse e-mail invalide.")
    n = db.query_one(
        "SELECT count(*) AS n FROM bon.partages_journal WHERE partage_id = %s AND evenement = 'mail'", (p["id"],)
    )
    if n and n["n"] >= MAILS_MAX:
        raise HTTPException(status_code=429, detail=f"Limite de {MAILS_MAX} envois atteinte pour ce partage.")
    sujet, corps = corps_mail(_titulaire(p["owner_id"], p["chauffeur_id"]), _hhmm(p["expire_le"]), jeton)
    if not mailer.send_mail(dest, sujet, corps):
        raise HTTPException(status_code=502, detail="L'e-mail n'a pas pu être envoyé.")
    _journal(p["id"], "mail", moi["id"], dest)
    return {"envoye": True, "restants": MAILS_MAX - (n["n"] + 1 if n else 1)}


@router.get("/liste")
def liste(chauffeur_id: int | None = None, user=Depends(require_user)):
    """Partages des 7 derniers jours : les miens (chauffeur) ou ceux d'un chauffeur (admin)."""
    moi = _moi(user.get("email"))
    if chauffeur_id is not None:
        if not _est_admin(moi):
            raise HTTPException(status_code=403, detail="Accès refusé.")
        cond = (
            "(p.chauffeur_id = %(c)s OR p.owner_id = (SELECT u.id FROM bon.utilisateurs u"
            " JOIN bon.chauffeurs ch ON lower(ch.email) = lower(u.email) WHERE ch.id = %(c)s LIMIT 1))"
        )
        arg = {"c": chauffeur_id}
    else:
        cond, arg = "p.owner_id = %(c)s", {"c": moi["id"]}
    rows = db.query(
        f"""
        SELECT p.id, p.cree_le, p.expire_le, p.arrete_le, p.ouvertures, cardinality(p.doc_ids) AS nb_documents,
               (now() < p.expire_le AND p.arrete_le IS NULL) AS actif,
               coalesce((SELECT json_agg(json_build_object('evenement', j.evenement, 'le', j.le,
                          'destinataire', j.destinataire, 'par_id', j.par) ORDER BY j.le)
                          FROM bon.partages_journal j
                         WHERE j.partage_id = p.id), '[]') AS journal
          FROM bon.partages_documents p
         WHERE {cond} AND p.cree_le > now() - interval '7 days'
         ORDER BY p.cree_le DESC LIMIT 20
        """,
        arg,
    )
    noms: dict = {}
    for r in rows:
        for j in r["journal"]:
            pid = j.pop("par_id", None)
            if pid not in noms:
                noms[pid] = nom_officiel_compte(pid)
            j["par"] = noms[pid]
    return {"partages": rows}


# ------------------------------------------------------ page publique (sans compte) --

_ENTETES_PUBLICS = {"Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow", "Referrer-Policy": "no-referrer"}


def _partage_public(request: Request, jeton: str) -> dict:
    ip = ip_client(request)
    if LIMITE_REQUETES.depasse(ip) or LIMITE_ECHECS.depasse(ip, compter=False):
        raise HTTPException(
            status_code=429, detail="Trop de tentatives, réessayez plus tard.", headers=_ENTETES_PUBLICS
        )
    p = None
    if _JETON.match(jeton or ""):
        p = db.query_one("SELECT * FROM bon.partages_documents WHERE jeton_hash = %s", (hacher(jeton),))
    if not p:
        LIMITE_ECHECS.depasse(ip)
        raise HTTPException(status_code=404, detail="Lien inconnu.", headers=_ENTETES_PUBLICS)
    if not _actif(p):
        raise HTTPException(status_code=410, detail="Lien expiré.", headers=_ENTETES_PUBLICS)
    return p


@router.post("/public/contenu")
def contenu(payload: dict, request: Request):
    p = _partage_public(request, str(payload.get("jeton") or ""))
    db.query("UPDATE bon.partages_documents SET ouvertures = ouvertures + 1 WHERE id = %s", (p["id"],))
    _journal(p["id"], "ouverture")
    docs = db.query(
        "SELECT id::text AS id, type, expiration, recto_path, verso_path FROM bon.documents_chauffeur "
        "WHERE id = ANY(%s::uuid[]) ORDER BY type",
        ([str(x) for x in p["doc_ids"]],),
    )
    out = []
    for d in docs:
        faces = [
            {"face": f, "pdf": str(d[f"{f}_path"]).lower().endswith(".pdf")}
            for f in ("recto", "verso") if d.get(f"{f}_path")
        ]
        out.append({
            "id": d["id"], "type": d["type"], "type_libelle": TYPES.get(d["type"], "Document"),
            "expiration": d["expiration"].isoformat() if d.get("expiration") else None, "faces": faces,
        })
    out.extend(_contenu_partages([str(x) for x in p["doc_ids"]]))
    body = {
        "titulaire": _titulaire(p["owner_id"], p["chauffeur_id"]),
        "expire_le": p["expire_le"].isoformat(), "expire_hhmm": _hhmm(p["expire_le"]), "documents": out,
    }
    return Response(
        content=json.dumps(body, ensure_ascii=False), media_type="application/json", headers=_ENTETES_PUBLICS
    )


def _contenu_partages(ids: list[str]) -> list[dict]:
    """Documents d'entreprise / clients du partage : titre + une face par fichier de l'album."""
    docs = db.query(
        "SELECT d.id::text AS id, d.type, d.libelle, d.expiration, ch.nom AS chauffeur, "
        "coalesce((SELECT json_agg(f.path ORDER BY f.ordre, f.created_at) FROM bon.documents_partages_fichiers f "
        "WHERE f.document_id = d.id), '[]') AS fichiers "
        "FROM bon.documents_partages d LEFT JOIN bon.chauffeurs ch ON ch.id = d.chauffeur_id "
        "WHERE d.id = ANY(%s::uuid[]) ORDER BY d.portee DESC, d.type",
        (ids,),
    )
    out = []
    for d in docs:
        titre = titre_partage(d["type"], d.get("libelle"), d.get("chauffeur"))
        faces = [
            {"face": f"f{i + 1}", "pdf": str(path).lower().endswith(".pdf")}
            for i, path in enumerate((d.get("fichiers") or [])[:30])
        ]
        out.append({
            "id": d["id"], "type": d["type"], "type_libelle": titre, "titre": titre, "libelle": d.get("libelle"),
            "expiration": d["expiration"].isoformat() if d.get("expiration") else None, "faces": faces,
        })
    return out


def _lire_fichier(path: str, bucket: str = BUCKET) -> tuple[bytes, str]:
    """URL signée courte (60 s) générée côté serveur, lue aussitôt par le worker."""
    if not settings.service_role_key:
        raise HTTPException(status_code=501, detail="Stockage non configuré.")
    base = settings.storage_url.rstrip("/")
    r = httpx.post(
        f"{base}/object/sign/{bucket}/{path}",
        headers={"Authorization": f"Bearer {settings.service_role_key}"},
        json={"expiresIn": URL_SIGNEE_SECONDES}, timeout=10,
    )
    r.raise_for_status()
    signee = (r.json().get("signedURL") or r.json().get("signedUrl") or "").removeprefix("/storage/v1")
    f = httpx.get(f"{base}{signee}", timeout=30)
    f.raise_for_status()
    return f.content, f.headers.get("content-type", "application/octet-stream")


@router.post("/public/fichier")
def fichier(payload: dict, request: Request):
    p = _partage_public(request, str(payload.get("jeton") or ""))
    doc_id, face = str(payload.get("doc_id") or ""), str(payload.get("face") or "")
    album = _FACE_ALBUM.match(face)
    if (face not in ("recto", "verso") and not album) or doc_id not in {str(x) for x in p["doc_ids"]}:
        raise HTTPException(status_code=404, detail="Document non partagé.", headers=_ENTETES_PUBLICS)
    if album:
        # Fichier n° k de l'album d'un document d'entreprise / client.
        d = db.query_one(
            "SELECT d.type, d.libelle, f.path FROM bon.documents_partages d "
            "JOIN bon.documents_partages_fichiers f ON f.document_id = d.id "
            "WHERE d.id = %s::uuid ORDER BY f.ordre, f.created_at OFFSET %s LIMIT 1",
            (doc_id, int(album.group(1)) - 1),
        )
        bucket, nom_base = BUCKET_PARTAGES, titre_partage(d["type"], d.get("libelle")) if d else ""
    else:
        d = db.query_one(
            f"SELECT type, {face}_path AS path FROM bon.documents_chauffeur WHERE id = %s::uuid", (doc_id,)
        )
        bucket, nom_base = BUCKET, f"{TYPES.get(d['type'], 'Document')} - {face}" if d else ""
    if not d or not d["path"]:
        raise HTTPException(status_code=404, detail="Document introuvable.", headers=_ENTETES_PUBLICS)
    try:
        data, mime = _lire_fichier(d["path"], bucket)
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail="Fichier indisponible.", headers=_ENTETES_PUBLICS) from exc
    ext = "pdf" if d["path"].lower().endswith(".pdf") else "jpg"
    nom = nom_fichier(f"{nom_base}{' - ' + face if album else ''}") + f".{ext}"
    entetes = {**_ENTETES_PUBLICS, "Content-Disposition": f'inline; filename="{nom}"'}
    return Response(content=data, media_type=mime, headers=entetes)
