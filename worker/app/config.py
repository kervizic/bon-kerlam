"""Configuration du worker, depuis l'environnement (aucun secret en dur)."""

from __future__ import annotations

import os
from pathlib import Path

_ROOT = Path(__file__).resolve().parents[2]


def _version() -> str:
    v = os.environ.get("APP_VERSION")
    if v:
        return v
    f = _ROOT / "VERSION"
    if f.exists():
        return f.read_text(encoding="utf-8").strip()
    return "0.0.0-dev"


class Settings:
    version: str = _version()
    git_sha: str = os.environ.get("GIT_SHA", "unknown")
    # Connexion Postgres (rôle bon_worker en prod ; superuser en CI).
    database_url: str = os.environ.get("WORKER_DATABASE_URL") or os.environ.get(
        "DATABASE_URL", ""
    )
    # Géocodage BAN au démarrage (désactivable en test).
    geocode_on_start: bool = os.environ.get("GEOCODE_ON_START", "false").lower() == "true"
    ban_url: str = os.environ.get("BAN_URL", "https://api-adresse.data.gouv.fr/search/")
    # Storage (scans documents chauffeur) : URL interne + clé service_role.
    storage_url: str = os.environ.get("STORAGE_URL", "http://storage:5000")
    service_role_key: str = os.environ.get("SERVICE_ROLE_KEY", "")
    docs_bucket: str = os.environ.get("DOCS_BUCKET", "chauffeur-docs")
    # Secret HS256 partagé avec GoTrue : valide le jeton de session Supabase du
    # navigateur (génération PDF par l'utilisateur connecté, sans jeton IA).
    jwt_secret: str = os.environ.get("JWT_SECRET", "")
    jwt_aud: str = os.environ.get("JWT_AUD", "authenticated")
    # Identité KERLAM imprimée sur le PDF (SIREN + adresse du siège, cf. Kbis).
    kerlam_siren: str = os.environ.get("KERLAM_SIREN", "")
    kerlam_adresse: str = os.environ.get(
        "KERLAM_ADRESSE", "2 rue des Plantes, 77410 Villevaudé"
    )
    # Signature électronique Documenso (sign.kerlam.fr) : clé API UNIQUEMENT ici
    # (jamais côté front ni en base), lue depuis l'environnement du worker.
    documenso_url: str = os.environ.get("DOCUMENSO_URL", "https://sign.kerlam.fr")
    documenso_api_key: str = os.environ.get("DOCUMENSO_API_KEY", "")
    # Bucket d'archivage des PDF signés (API Storage Supabase, privé).
    signed_bucket: str = os.environ.get("SIGNED_BUCKET", "lettres-signees")
    # SMTP du worker : envoi du PDF signé au contact (beta.25). On réutilise le SMTP
    # de la pile (GOTRUE_SMTP_*) si WORKER_SMTP_* n'est pas défini. Aucun secret en dur.
    smtp_host: str = os.environ.get("WORKER_SMTP_HOST") or os.environ.get("GOTRUE_SMTP_HOST", "")
    smtp_port: int = int(os.environ.get("WORKER_SMTP_PORT") or os.environ.get("GOTRUE_SMTP_PORT") or "587")
    smtp_user: str = os.environ.get("WORKER_SMTP_USER") or os.environ.get("GOTRUE_SMTP_USER", "")
    smtp_password: str = os.environ.get("WORKER_SMTP_PASS") or os.environ.get("GOTRUE_SMTP_PASS", "")
    smtp_from: str = (
        os.environ.get("WORKER_SMTP_FROM")
        or os.environ.get("GOTRUE_SMTP_ADMIN_EMAIL")
        or "bon@kerlam.fr"
    )
    smtp_from_name: str = os.environ.get("WORKER_SMTP_FROM_NAME") or os.environ.get("GOTRUE_SMTP_SENDER_NAME", "KERLAM")
    # Adresse KERLAM mise en copie (Cc) du mail unique de lettres signées (beta.26 :
    # accord de Manu, défaut contact@kerlam.fr, configurable). Mettre une chaîne vide
    # pour désactiver la copie.
    kerlam_contact_email: str = os.environ.get("KERLAM_CONTACT_EMAIL", "contact@kerlam.fr")
    # Adresse publique de l'appli (liens de partage des documents, 0047).
    public_base_url: str = os.environ.get("PUBLIC_BASE_URL", "https://bon.kerlam.fr")


settings = Settings()
