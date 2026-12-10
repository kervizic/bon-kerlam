"""Rendu de la lettre de voiture : HTML (Jinja) puis PDF (WeasyPrint).

Le commentaire interne des articles n'est JAMAIS passé au gabarit : seul le nom
de l'article est imprimé. WeasyPrint est importé paresseusement pour que le rendu
HTML (et ses tests) ne dépendent pas des bibliothèques système (pango/cairo).
"""

from __future__ import annotations

import base64
import hashlib
import json
import logging
import os
from typing import Any

from jinja2 import Environment, FileSystemLoader, select_autoescape

from . import db, render
from .config import settings

_TPL_DIR = os.path.join(os.path.dirname(__file__), "templates")
_env = Environment(
    loader=FileSystemLoader(_TPL_DIR),
    autoescape=select_autoescape(["html"]),
)
# Maquette v12 (10/12/2026) : logo du site (Sarpanch, SVG vectoriel) résolu par base_url.
_env.globals["logo"] = "kerlam-logo.svg"

log = logging.getLogger("bon.pdf")

# Espace insécable : jamais de coupure entre un nombre et son unité (« 12 t », « 7 h 00 »).
NBSP = "\u00a0"
_MOIS = ("janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août",
         "septembre", "octobre", "novembre", "décembre")


def _template_version() -> str:
    """Empreinte du gabarit lv.html : change dès que la mise en page change. Permet de
    distinguer « contenu modifié » (re-rendu obligatoire) de « seul le gabarit a changé »
    (le PDF existant reste valable, re-rendu en arrière-plan). beta.32."""
    with open(os.path.join(_TPL_DIR, "lv.html"), "rb") as fh:
        return hashlib.sha256(fh.read()).hexdigest()[:16]


TEMPLATE_VERSION = _template_version()


def _content_hash(context: dict[str, Any]) -> str:
    """Empreinte du CONTENU de la lettre (données du contexte), indépendante du gabarit."""
    payload = json.dumps(context, sort_keys=True, ensure_ascii=False, default=str)
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def _format_siren(raw: str) -> str:
    """SIREN groupé « 838 377 331 » (9 chiffres) ; sinon valeur telle quelle."""
    digits = "".join(c for c in str(raw or "") if c.isdigit())
    if len(digits) == 9:
        return f"{digits[0:3]} {digits[3:6]} {digits[6:9]}"
    return raw or ""


def _fmt_qte(value) -> str:
    """Nombre lisible : « 12 », « 12,5 » (sans zéros inutiles, virgule FR)."""
    try:
        f = float(value)
    except (TypeError, ValueError):
        return str(value)
    s = f"{f:.3f}".rstrip("0").rstrip(".")
    return s.replace(".", ",")


def unite_label(code: str, quantite) -> str:
    """Libellé d'unité pour le PDF, avec pluriel (« 3 big bags »)."""
    try:
        q = float(quantite)
    except (TypeError, ValueError):
        q = 1
    plural = q > 1
    mapping = {
        "t": "t",
        "m3": "m³",
        "unite": "unités" if plural else "unité",
        "big_bag": "big bags" if plural else "big bag",
        "benne": "bennes" if plural else "benne",
        "jour": "jours" if plural else "jour",
        "heure": "heures" if plural else "heure",
    }
    return mapping.get(code, code or "")


def _fr_date(value) -> str:
    """Date au format français JJ/MM/AAAA (depuis une date ou une chaîne ISO)."""
    if not value:
        return ""
    s = str(value)[:10]
    parts = s.split("-")
    if len(parts) == 3 and len(parts[0]) == 4:
        y, m, d = parts
        return f"{d}/{m}/{y}"
    return s


def _h_txt(value) -> str:
    """« 07:00 » -> « 7 h 00 » (espaces insécables, maquette v12)."""
    s = str(value or "").strip()
    if ":" not in s:
        return s
    h, _, m = s.partition(":")
    try:
        return f"{int(h)}{NBSP}h{NBSP}{int(m[:2]):02d}"
    except ValueError:
        return s


def horaires_txt(heures) -> list[str]:
    """Créneaux [{debut,fin}, …] -> [« de 7 h 00 à 12 h 00 », …], un par ligne (maquette v12).
    Une fin absente : « de 7 h 00 » seul. Liste vide si aucun créneau exploitable."""
    out = []
    for cr in heures or []:
        if not isinstance(cr, dict):
            continue
        debut, fin = _h_txt(cr.get("debut")), _h_txt(cr.get("fin"))
        if debut and fin:
            out.append(f"de {debut} à {fin}")
        elif debut:
            out.append(f"de {debut}")
    return out


def format_creneaux(heures) -> str:
    """Créneaux sur une ligne (récapitulatif avant signature) : « de 8 h 00 à 12 h 00 ·
    de 13 h 00 à 17 h 00 ». Plus de tiret long (10/12/2026). Chaîne vide si rien."""
    return " · ".join(horaires_txt(heures))


def date_txt(value) -> str:
    """Date ISO -> « 9 décembre 2026 » (en toutes lettres, maquette v12). Vide si absente."""
    parts = str(value or "")[:10].split("-")
    if len(parts) != 3 or len(parts[0]) != 4:
        return ""
    try:
        y, m, d = int(parts[0]), int(parts[1]), int(parts[2])
        return f"{d}{NBSP}{_MOIS[m - 1]}{NBSP}{y}"
    except (ValueError, IndexError):
        return ""


def qte_txt(quantite_aff, unite_aff) -> str:
    """« 12 t », « 2 bennes » (espace insécable) ; « non renseigné » si aucune quantité."""
    q = "" if quantite_aff is None else str(quantite_aff).strip()
    if not q or q == "None":
        return "non renseigné"
    return f"{q}{NBSP}{unite_aff}" if unite_aff else q


# Le logo KERLAM figure déjà en tête du PDF : l'adresse ne reprend donc PAS le
# préfixe « KERLAM — » (maquette épurée beta.23). adresse_courte alimente le bloc
# Transporteur des parties.
TRANSPORTEUR = {
    "nom": "KERLAM",
    "adresse": settings.kerlam_adresse,
    "adresse_courte": settings.kerlam_adresse,
    "siren": _format_siren(settings.kerlam_siren),
}

# Séparateurs retirés après le préfixe société dans un nom de site (même logique
# que le front, cf. assets/site-label.js) : tiret demi-cadratin/cadratin, trait
# d'union, point médian, deux-points, virgule, barre oblique, et espaces autour.
_LEADING_SEP = "–—·:,/- \t"


def strip_societe_prefix(nom: str, societe_nom: str) -> str:
    """« Veolia – Noisy » (société « Veolia ») -> « Noisy ». Retire le préfixe
    société PUIS tout séparateur de tête. Rend le nom inchangé si pas de préfixe."""
    s = "" if nom is None else str(nom)
    soc = ("" if societe_nom is None else str(societe_nom)).strip()
    if soc and s.lower().startswith(soc.lower()):
        rest = s[len(soc):]
        if rest == "" or rest[0] in _LEADING_SEP:
            stripped = rest.lstrip(_LEADING_SEP).strip()
            return stripped or s
    return s


def site_label(site_nom: str, societe_nom: str) -> str:
    """Libellé court d'un site : « Société · adresse » (ex. « Cemex · Ivry béton »).
    Sans société : le nom du site tel quel. Chaîne vide si rien."""
    nom = ("" if site_nom is None else str(site_nom)).strip()
    soc = ("" if societe_nom is None else str(societe_nom)).strip()
    if soc:
        short = strip_societe_prefix(nom, soc)
        if short and short.lower() != soc.lower():
            return f"{soc} · {short}"
        return soc
    return nom


def lignes_imprimables(rows) -> list[dict[str, Any]]:
    """beta.37.1 : lignes d'article à imprimer (PDF + récap). Écarte les lignes sans
    nature ni quantité. `article_id` sert au filtre puis est retiré : le contexte
    (donc l'empreinte de contenu du cache PDF) reste identique pour les lettres sans
    ligne vide -> aucun re-rendu inutile."""
    out = []
    for row in rows or []:
        ligne = dict(row)
        article_id = ligne.pop("article_id", None)
        quantite = ligne.get("quantite")
        if article_id is None and (quantite is None or str(quantite).strip() == ""):
            continue
        out.append(ligne)
    return out


_PLACE_KEYS = ("site", "societe", "adresse", "nom")


def transports_du_tour(tour: dict[str, Any]) -> list[dict[str, Any]]:
    """beta.38 : transports imprimés pour UN tour (PDF + récap de signature).

    - Sans retour : le tour tel quel (toutes ses lignes), sans libellé de sens ;
      contexte identique à beta.37.1 (aucune clé ajoutée).
    - Avec retour : « Aller » (A -> B, lignes 'aller') puis « Retour » (B -> A,
      lignes 'retour'). Les adresses du retour sont l'inverse de l'aller (jamais
      stockées). Un retour sans ligne imprimable reste affiché (« Aucune ligne. »).
    """
    base = dict(tour)
    avec_retour = bool(base.pop("_avec_retour", False))
    lignes = base.pop("lignes", []) or []
    # Maquette v12 : miniatures (chemins storage) rangées sous LEUR trajet (aller / retour).
    photos = base.pop("_photos", None) or []
    aller_p = [p for sens, p in photos if (sens or "aller") != "retour"]
    aller_l = [_sans_sens(lg) for lg in lignes if (lg.get("sens") or "aller") != "retour"]
    if not avec_retour:
        return [{**base, "lignes": aller_l, **({"photos": aller_p} if aller_p else {})}]
    retour_p = [p for sens, p in photos if sens == "retour"]
    retour_l = [_sans_sens(lg) for lg in lignes if lg.get("sens") == "retour"]
    retour = dict(base)
    for k in _PLACE_KEYS:
        retour[f"chargement_{k}"] = base.get(f"dechargement_{k}")
        retour[f"dechargement_{k}"] = base.get(f"chargement_{k}")
    retour["destinataire_nom"] = None
    return [
        {**base, "lignes": aller_l, "sens_aff": "Aller", **({"photos": aller_p} if aller_p else {})},
        {**retour, "lignes": retour_l, "sens_aff": "Retour", **({"photos": retour_p} if retour_p else {})},
    ]


def _sans_sens(ligne: dict[str, Any]) -> dict[str, Any]:
    out = dict(ligne)
    out.pop("sens", None)
    return out


def build_context(lv_id: int) -> dict[str, Any]:
    """Construit le contexte du gabarit depuis la base (sans commentaire interne)."""
    lv = db.query_one(
        """
        SELECT lv.id, lv.numero, lv.date_etablissement, lv.date_prise_en_charge,
               lv.expediteur, lv.destinataire, lv.dest_identique,
               lv.destinataire_client_id, lv.heures_regie,
               lv.heures, lv.statut,
               lv.quantite_estimee, lv.quantite_estimee_unite,
               c.immatriculation AS camion, ch.nom AS chauffeur,
               -- beta.30 : projets MULTIPLES par lettre (liaison N-N). Libellé =
               -- nom, ou adresse si le projet n'a pas de nom (« adresse seule »).
               (SELECT array_agg(COALESCE(pr.nom, pr.adresse) ORDER BY lp.created_at, lp.projet_id)
                  FROM bon.lv_projets lp
                  JOIN bon.projets pr ON pr.id = lp.projet_id
                 WHERE lp.lv_id = lv.id) AS projets,
               cl.raison_sociale AS client_nom,
               -- beta.22 : adresse CHOISIE de la société (société -> adresses),
               -- repli sur l'adresse de la fiche client (mono-adresse / ancien modèle).
               COALESCE(ca.adresse, cl.adresse) AS client_adresse,
               dc.raison_sociale AS dest_nom,
               COALESCE(da.adresse, dc.adresse) AS dest_adresse,
               -- beta.29 : nom du contact signataire, imprimé EN DUR sous la
               -- signature (plus de champ NAME côté Documenso).
               ct.nom AS signataire_nom
          FROM bon.lettres_voiture lv
          LEFT JOIN bon.camions c     ON c.id = lv.camion_id
          LEFT JOIN bon.chauffeurs ch ON ch.id = lv.chauffeur_id
          LEFT JOIN bon.projets p     ON p.id = lv.projet_id
          LEFT JOIN bon.contacts ct   ON ct.id = lv.contact_id
          -- Client référencé directement sur la lettre (projet facultatif) ;
          -- repli sur le client du projet pour les lettres non reprises.
          LEFT JOIN bon.clients cl    ON cl.id = COALESCE(lv.client_id, p.client_id)
          -- Destinataire distinct (beta.18) : nom + adresse imprimés sur le PDF.
          LEFT JOIN bon.clients dc    ON dc.id = lv.destinataire_client_id
          -- Adresse choisie (beta.22) : expéditeur et destinataire.
          LEFT JOIN bon.client_adresses ca ON ca.id = lv.client_adresse_id
          LEFT JOIN bon.client_adresses da ON da.id = lv.dest_adresse_id
         WHERE lv.id = %s
        """,
        (lv_id,),
    )
    if lv is None:
        raise ValueError(f"LV introuvable: {lv_id}")

    # beta.30 : récap des projets de la lettre (facultatif). Ligne « Projets : A, B »
    # en en-tête, masquée s'il n'y en a aucun. beta.31.1 : le projet n'est plus affiché
    # par tour, donc plus besoin de compter les projets.
    projets_list = [x for x in (lv.get("projets") or []) if x]
    lv["projets_aff"] = ", ".join(projets_list)

    # Expéditeur (D) : dérivé du CLIENT (raison sociale + adresse), jamais saisi
    # dans l'appli. Repli sur la valeur stockée (lettres anciennes) si pas de client.
    client_parts = [p for p in (lv.get("client_nom"), lv.get("client_adresse")) if p]
    lv["expediteur"] = ", ".join(client_parts) if client_parts else (lv.get("expediteur") or "")

    # Destinataire : identique => reprend l'expéditeur (client). Sinon, destinataire
    # distinct (beta.18) : nom + adresse du client choisi (adresse OBLIGATOIRE —
    # arrêté du 9/11/1999 art. 5). Repli sur la valeur texte stockée pour les
    # lettres anciennes (saisie libre, nom seul).
    if lv["dest_identique"]:
        lv["destinataire"] = lv["expediteur"]
    elif lv.get("dest_nom"):
        dest_parts = [p for p in (lv.get("dest_nom"), lv.get("dest_adresse")) if p]
        lv["destinataire"] = ", ".join(dest_parts)
    else:
        lv["destinataire"] = lv.get("destinataire") or ""

    # beta.23 : si expéditeur et destinataire sont la même société (« Identique
    # au client », ou mêmes nom + adresse), le PDF n'affiche qu'une seule colonne
    # « Expéditeur et destinataire ». Comparaison insensible à la casse/espaces.
    def _norm(s: str) -> str:
        return " ".join(str(s or "").split()).casefold()

    same_parties = bool(lv["expediteur"]) and _norm(lv["expediteur"]) == _norm(lv["destinataire"])

    # Dates au format français JJ/MM/AAAA (le template ne reformate pas). Une
    # seule date « Établie et prise en charge le … » (le jour du transport).
    lv_date_txt = date_txt(lv.get("date_etablissement"))
    lv["date_etablissement"] = _fr_date(lv.get("date_etablissement"))
    lv["date_prise_en_charge"] = _fr_date(lv.get("date_prise_en_charge"))
    # beta.23 (maquette épurée) : ligne de date unique. Pas de cas « rattrapage ».
    lv["date"] = lv["date_etablissement"]

    # Heures en créneaux (0017). Repli sur
    # l'ancien texte libre heures_regie pour les lettres antérieures non migrées.
    # Maquette v12 : un créneau par ligne (« de 7 h 00 à 16 h 00 »).
    horaires = horaires_txt(lv.get("heures"))
    if not horaires and (lv.get("heures_regie") or "").strip():
        horaires = [lv["heures_regie"].strip()]
    lv["heures_aff"] = " · ".join(horaires)

    # beta.22 (E6) : la « Quantité estimée de la journée » n'est plus imprimée sur
    # la lettre de voiture (colonne conservée en base, plus affichée).
    lv["quantite_estimee_aff"] = ""

    # Tours en ordre chronologique (ordre, id). Chaque extrémité porte le NOM du
    # site et sa société (pour le libellé « Société · adresse », beta.23) en plus
    # de l'adresse complète.
    tours = db.query(
        """
        SELECT t.id, t.expediteur, t.destinataire, t.avec_retour,
               sc.nom AS chargement_site, scs.nom AS chargement_societe,
               -- beta.28 : adresse de chantier libre portée par le tour, sinon
               -- adresse du site permanent. Le site label (chargement_nom) reste
               -- vide pour une adresse libre -> le template affiche l'adresse seule.
               COALESCE(t.chargement_adresse, sc.adresse) AS chargement_adresse,
               sd.nom AS dechargement_site, sds.nom AS dechargement_societe,
               COALESCE(t.dechargement_adresse, sd.adresse) AS dechargement_adresse
          -- beta.31.1 : le projet N'est PLUS imprimé par tour (décision Manu). Le
          -- rattachement tour->projet (t.projet_id) reste en base pour le récap
          -- d'en-tête, mais n'est plus lu ni affiché ici.
          FROM bon.tours t
          LEFT JOIN bon.sites sc ON sc.id = t.site_chargement_id
          LEFT JOIN bon.site_societes scs ON scs.id = sc.societe_id
          LEFT JOIN bon.sites sd ON sd.id = t.site_dechargement_id
          LEFT JOIN bon.site_societes sds ON sds.id = sd.societe_id
         WHERE t.lv_id = %s AND t.deleted_at IS NULL
         ORDER BY t.ordre, t.id
        """,
        (lv_id,),
    )
    for tour in tours:
        # beta.38 : drapeau lu puis retiré (contexte inchangé pour un tour sans retour).
        tour["_avec_retour"] = bool(tour.pop("avec_retour", False))
        # Libellé court du site (« Cemex · Ivry béton ») au-dessus de l'adresse.
        tour["chargement_nom"] = site_label(tour.get("chargement_site"), tour.get("chargement_societe"))
        tour["dechargement_nom"] = site_label(tour.get("dechargement_site"), tour.get("dechargement_societe"))
        # Destinataire du tour affiché seulement s'il diffère de l'en-tête (texte libre).
        dest = (tour.get("destinataire") or "").strip()
        tour["destinataire_nom"] = dest or None
        # beta.37.1 : une ligne enregistrée mais VIDE (ni nature ni quantité : photo
        # prise sur la ligne vide d'office, ligne vidée après coup) n'est imprimée ni
        # sur le PDF ni dans le récap de signature (même contexte).
        tour["lignes"] = lignes_imprimables(db.query(
            """
            SELECT a.nom AS nom, tl.quantite, tl.unite, tl.article_id, tl.sens
              FROM bon.tour_lignes tl
              LEFT JOIN bon.articles a ON a.id = tl.article_id
             WHERE tl.tour_id = %s
               AND (tl.article_id IS NOT NULL OR tl.quantite IS NOT NULL)
             ORDER BY tl.id
            """,
            (tour["id"],),
        ))
        for ligne in tour["lignes"]:
            ligne["unite_aff"] = unite_label(ligne.get("unite"), ligne.get("quantite"))
            # Quantité au format FR sans zéros inutiles (« 12 », « 3,5 »). Jamais « 12.000 ».
            ligne["quantite_aff"] = _fmt_qte(ligne.get("quantite"))
            ligne["qte_txt"] = qte_txt(ligne["quantite_aff"] if ligne.get("quantite") is not None else None,
                                       ligne["unite_aff"])
        # Maquette v12 : MINIATURES des photos (jamais les originaux), dans l'ordre des
        # lignes, « avant » puis « après ». Chemins seulement ici (empreinte de contenu) ;
        # les images sont lues au moment du rendu (embed_photos).
        tour["_photos"] = [
            (r["sens"], thumb_path(r["storage_path"]))
            for r in db.query(
                """
                SELECT tl.sens, lp.storage_path
                  FROM bon.ligne_photos lp
                  JOIN bon.tour_lignes tl ON tl.id = lp.ligne_id
                 WHERE lp.tour_id = %s
                 ORDER BY tl.id, (lp.type = 'apres'), lp.taken_at, lp.id
                """,
                (tour["id"],),
            )
        ]

    # beta.38 : un tour avec retour devient deux transports consécutifs (Aller A -> B
    # puis Retour B -> A, chacun avec ses lignes). Sans retour : rendu inchangé.
    tours = [t for tour in tours for t in transports_du_tour(tour)]
    # Maquette v12 : numéro de trajet (colonne N°), aller et retour comptés chacun.
    for rang, t in enumerate(tours, 1):
        t["rang"] = rang

    # Prestations de la lettre (bloc imprimé avant le récapitulatif des tours).
    # Le commentaire interne des prestations n'est JAMAIS chargé ni imprimé.
    prestations = db.query(
        """
        SELECT p.libelle AS libelle, lp.quantite, lp.unite, m.libelle AS materiel
          FROM bon.lv_prestations lp
          LEFT JOIN bon.prestations p ON p.id = lp.prestation_id
          LEFT JOIN bon.materiels m   ON m.id = lp.materiel_id
         WHERE lp.lv_id = %s
         ORDER BY lp.ordre, lp.id
        """,
        (lv_id,),
    )
    for presta in prestations:
        presta["unite_aff"] = unite_label(presta.get("unite"), presta.get("quantite"))
        presta["quantite_aff"] = _fmt_qte(presta.get("quantite"))
        presta["qte_txt"] = qte_txt(presta["quantite_aff"] if presta.get("quantite") is not None else None,
                                    presta["unite_aff"])
        # Pas de matériel : rien après le libellé (jamais de tiret).
        if (presta.get("materiel") or "").strip() in ("", "\u2014", "-"):
            presta["materiel"] = None

    # Bandeau « Non signée » tant que la lettre n'est pas au statut signée.
    signee = lv.get("statut") == "signee"
    return {
        "lv": lv,
        "tours": tours,
        "prestations": prestations,
        "transporteur": TRANSPORTEUR,
        "signee": signee,
        "same_parties": same_parties,
        "date_txt": lv_date_txt,
        "horaires": horaires,
    }


def render_html(context: dict[str, Any]) -> str:
    return _env.get_template("lv.html").render(**context)


# --- Miniatures des photos (maquette v12) -------------------------------------
PHOTOS_BUCKET = "photos-lignes"


def thumb_path(storage_path: str) -> str:
    """Chemin de la MINIATURE (320 px) stockée par l'appli : « ….jpg » -> « ….thumb.jpg »."""
    return str(storage_path or "")[:-4] + ".thumb.jpg" if str(storage_path or "").endswith(".jpg") else str(storage_path or "")


def _is_jpeg(data: bytes | None) -> bool:
    return bool(data) and data[:3] == b"\xff\xd8\xff"


def fetch_thumbs(paths: list[str]) -> dict[str, str]:
    """Lit les miniatures dans le Storage (service_role) -> {chemin: data URI}. Une
    miniature absente, illisible ou trop lourde est IGNORÉE (jamais d'échec du PDF)."""
    out: dict[str, str] = {}
    if not paths or not settings.service_role_key:
        return out
    import httpx

    base = settings.storage_url.rstrip("/")
    try:
        with httpx.Client(headers={"Authorization": f"Bearer {settings.service_role_key}"}, timeout=10) as client:
            for path in dict.fromkeys(paths):
                try:
                    r = client.get(f"{base}/object/{PHOTOS_BUCKET}/{path}")
                except httpx.HTTPError as exc:
                    log.warning("miniature %s : %r", path, exc)
                    continue
                data = r.content if r.status_code == 200 else None
                if _is_jpeg(data) and len(data) <= 1_000_000:
                    out[path] = "data:image/jpeg;base64," + base64.b64encode(data).decode("ascii")
                else:
                    log.warning("miniature %s ignorée (HTTP %s)", path, r.status_code)
    except Exception as exc:  # noqa: BLE001
        log.warning("miniatures indisponibles : %r", exc)
    return out


def embed_photos(context: dict[str, Any], fetch=fetch_thumbs) -> dict[str, Any]:
    """Copie du contexte où les chemins de miniatures sont remplacés par leurs images
    (data URI). Les miniatures introuvables disparaissent sans erreur."""
    paths = [p for t in context.get("tours") or [] for p in (t.get("photos") or [])]
    if not paths:
        return context
    images = fetch(paths)
    tours = []
    for t in context.get("tours") or []:
        if t.get("photos"):
            t = {**t, "photos": [images[p] for p in t["photos"] if p in images]}
        tours.append(t)
    return {**context, "tours": tours}


def render_document(context: dict[str, Any]):
    """Rend le document WeasyPrint (objet Document). Expose `pages[i].anchors`
    (boîte des ancres #doc-signature / #doc-nom en px, origine haut-gauche) pour
    le placement Documenso mesuré, et `write_pdf()` pour les octets."""
    from weasyprint import HTML  # import paresseux (dépendances système)

    return HTML(string=render_html(embed_photos(context)), base_url=_TPL_DIR + os.sep).render()


def render_pdf(context: dict[str, Any]) -> bytes:
    # base_url = dossier des gabarits : résout les polices Inter et le logo SVG.
    return render_document(context).write_pdf()


# --- Champs Documenso mesurés sur le rendu WeasyPrint (page.anchors) ----------
# beta.29 : un SEUL champ par lettre (SIGNATURE). Le nom du signataire est imprimé
# en dur dans le PDF (plus de champ NAME Documenso) -> moins d'appels API, plus rapide.
_ANCHORS = (("SIGNATURE", "doc-signature"),)


def anchor_field(field_type: str, page_number: int, box, page_w: float, page_h: float) -> dict:
    """Boîte d'ancre WeasyPrint (x0,y0,x1,y1 px, origine haut-gauche) -> champ
    Documenso en % de page. Fonction pure, testée."""
    x0, y0, x1, y1 = box
    return {
        "type": field_type,
        "pageNumber": page_number,
        "pageX": round(x0 / page_w * 100, 4),
        "pageY": round(y0 / page_h * 100, 4),
        "pageWidth": round((x1 - x0) / page_w * 100, 4),
        "pageHeight": round((y1 - y0) / page_h * 100, 4),
    }


def measure_fields(document, page_offset: int = 0) -> list[dict]:
    """Champs SIGNATURE + NAME mesurés sur les pages d'un rendu (numéros de page
    1-based, décalés de page_offset)."""
    fields: list[dict] = []
    for i, page in enumerate(document.pages):
        for ftype, anchor in _ANCHORS:
            box = page.anchors.get(anchor)
            if box:
                fields.append(anchor_field(ftype, page_offset + i + 1, box, page.width, page.height))
    return fields


def _render_and_cache(lv_id: int) -> tuple[bytes, list[dict], int]:
    """Rendu WeasyPrint RÉEL + écriture du cache. Appelé UNIQUEMENT par l'ordonnanceur
    (render.py) : sérialisé (un seul rendu à la fois) et dé-dupliqué par lv_id."""
    from weasyprint import HTML

    context = build_context(lv_id)
    content_hash = _content_hash(context)
    html = render_html(embed_photos(context))
    document = HTML(string=html, base_url=_TPL_DIR + os.sep).render()
    fields_local = measure_fields(document, 0)
    pdf_bytes = document.write_pdf()
    n_pages = len(document.pages)
    db.query(
        "INSERT INTO bon.lv_pdf_cache (lv_id, content_hash, template_version, pdf, anchors, n_pages, updated_at) "
        "VALUES (%s, %s, %s, %s, %s, %s, now()) "
        "ON CONFLICT (lv_id) DO UPDATE SET content_hash = EXCLUDED.content_hash, "
        "template_version = EXCLUDED.template_version, pdf = EXCLUDED.pdf, "
        "anchors = EXCLUDED.anchors, n_pages = EXCLUDED.n_pages, updated_at = now()",
        (lv_id, content_hash, TEMPLATE_VERSION, pdf_bytes, json.dumps(fields_local), n_pages),
    )
    return pdf_bytes, fields_local, n_pages


render.configure(_render_and_cache)


def letter_cached(lv_id: int, priority: int = render.PRIO_SIGN) -> tuple[bytes, list[dict], int]:
    """(pdf, champs page-locaux, nb_pages) d'UNE lettre.

    - Cache exact (même contenu ET même gabarit) -> renvoyé immédiatement.
    - Même CONTENU mais gabarit différent (après un déploiement qui change la mise en
      page) -> on renvoie le PDF existant tout de suite et on planifie un re-rendu en
      ARRIÈRE-PLAN : signer n'attend jamais un rendu seulement dû au gabarit.
    - Contenu modifié (ou pas de cache) -> rendu via l'ordonnanceur (sérialisé +
      dé-dupliqué), à la priorité demandée (signature devant la file de fond).
    """
    context = build_context(lv_id)
    content_hash = _content_hash(context)
    row = db.query_one(
        "SELECT pdf, anchors, n_pages, content_hash, template_version "
        "FROM bon.lv_pdf_cache WHERE lv_id = %s",
        (lv_id,),
    )
    if row and row["content_hash"] == content_hash:
        if row["template_version"] != TEMPLATE_VERSION:
            # Contenu identique, gabarit changé : rafraîchir en fond, servir l'existant.
            render.request_render(lv_id, render.PRIO_BG)
        return bytes(row["pdf"]), row["anchors"], row["n_pages"]
    # Contenu modifié ou cache absent : rendu (prioritaire pour la signature).
    return render.render_now(lv_id, priority)


# --- File de rafraîchissement du cache (beta.31) ------------------------------
# Les triggers (migration 0029) marquent une lettre non signée « à re-rendre » dans
# bon.lv_pdf_dirty au moindre changement. Le worker dé-bounce puis rend en fond.


def next_dirty_lv(min_age_seconds: int = 20) -> int | None:
    """lv_id de la plus ancienne lettre en file dont le dernier changement date d'au
    moins `min_age_seconds` (dé-bounce), encore signable (non signée, non supprimée).
    Les lettres en file devenues signées/supprimées sont purgées de la file au passage
    (par process_dirty_once). None si rien n'est prêt."""
    row = db.query_one(
        """
        SELECT d.lv_id
          FROM bon.lv_pdf_dirty d
          JOIN bon.lettres_voiture lv ON lv.id = d.lv_id
         WHERE d.dirty_at <= now() - make_interval(secs => %s)
           AND lv.deleted_at IS NULL AND lv.statut <> 'signee'
         ORDER BY d.dirty_at
         LIMIT 1
        """,
        (min_age_seconds,),
    )
    return row["lv_id"] if row else None


def process_dirty_once(min_age_seconds: int = 20) -> int | None:
    """Traite UNE lettre de la file : re-rend son PDF de cache (si son contenu a
    changé) puis la retire de la file. Purge aussi de la file les lettres devenues
    signées/supprimées (sans les rendre). Renvoie le lv_id traité, ou None si rien."""
    # D'abord, purger les entrées obsolètes (signées/supprimées) pour ne pas tourner
    # en boucle dessus.
    db.query(
        "DELETE FROM bon.lv_pdf_dirty d USING bon.lettres_voiture lv "
        "WHERE lv.id = d.lv_id AND (lv.deleted_at IS NOT NULL OR lv.statut = 'signee')"
    )
    lv_id = next_dirty_lv(min_age_seconds)
    if lv_id is None:
        return None
    # Mémorise l'horodatage courant : on ne retire de la file que si la lettre n'a pas
    # été re-modifiée pendant le rendu.
    stamp = db.query_one("SELECT dirty_at FROM bon.lv_pdf_dirty WHERE lv_id = %s", (lv_id,))
    letter_cached(lv_id, render.PRIO_BG)  # re-rendu de fond (basse priorité, dé-dupliqué)
    if stamp:
        db.query(
            "DELETE FROM bon.lv_pdf_dirty WHERE lv_id = %s AND dirty_at <= %s",
            (lv_id, stamp["dirty_at"]),
        )
    return lv_id


def drop_cache_for_document(document_id: int) -> int:
    """Supprime l'entrée de cache des lettres d'un document signé (le PDF signé est
    archivé à part). Renvoie le nombre d'entrées retirées."""
    rows = db.query(
        "DELETE FROM bon.lv_pdf_cache c USING bon.lettres_voiture lv "
        "WHERE lv.id = c.lv_id AND lv.documenso_document_id = %s RETURNING c.lv_id",
        (document_id,),
    )
    return len(rows)


def cleanup_cache(days: int = 30) -> dict:
    """Ménage périodique : retire du cache les lettres signées (PDF archivé ailleurs)
    et celles non re-rendues depuis `days` jours. Renvoie le nombre d'entrées et les
    octets libérés."""
    row = db.query_one(
        """
        WITH gone AS (
          DELETE FROM bon.lv_pdf_cache c
           USING bon.lettres_voiture lv
           WHERE lv.id = c.lv_id
             AND (lv.statut = 'signee'
                  OR lv.deleted_at IS NOT NULL
                  OR c.updated_at < now() - make_interval(days => %s))
          RETURNING length(c.pdf) AS n
        )
        SELECT count(*) AS entries, COALESCE(sum(n), 0) AS bytes FROM gone
        """,
        (days,),
    )
    return {"entries": row["entries"] if row else 0, "bytes": int(row["bytes"]) if row else 0}
