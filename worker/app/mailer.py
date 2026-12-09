"""Envoi d'e-mail du worker (SMTP) — beta.25.

Unique usage : après signature complète, envoyer AU NOM DE KERLAM un seul mail au
contact signataire (KERLAM en copie si configurée) avec le PDF signé en pièce
jointe. Les identifiants SMTP sont lus dans l'environnement (cf. config.Settings),
jamais journalisés. Best-effort : renvoie True/False sans lever.

Décembre 2026 (indésirables Hotmail/Outlook) : chaque mail porte un Message-ID
sur le domaine de l'expéditeur (kerlam.fr) et un en-tête Date, et part en
multipart/alternative (texte + HTML sobre généré depuis le texte).
"""

from __future__ import annotations

import html
import smtplib
from email.message import EmailMessage
from email.utils import formataddr, formatdate, make_msgid

from .config import settings


def is_configured() -> bool:
    """Vrai si un serveur SMTP exploitable est configuré."""
    return bool(settings.smtp_host)


def _msgid_domain(sender: str) -> str:
    """Domaine du Message-ID : celui de l'expéditeur (bon@kerlam.fr -> kerlam.fr)."""
    _, _, domain = (sender or "").rpartition("@")
    return domain.strip().lower() or "kerlam.fr"


def signature_kerlam() -> str:
    """Pied de mail KERLAM (texte) : adresse du siège et contact."""
    contact = (settings.kerlam_contact_email or "contact@kerlam.fr").strip()
    return f"KERLAM - {settings.kerlam_adresse}\n{contact} - +33 7 64 16 22 22"


def text_to_html(body: str) -> str:
    """Version HTML sobre d'un corps texte : paragraphes séparés par une ligne vide,
    retours à la ligne conservés, contenu échappé. Ni lien, ni bouton, ni image."""
    paragraphs = [p for p in (body or "").replace("\r\n", "\n").split("\n\n") if p.strip()]
    inner = "\n".join(
        '<p style="margin:0 0 12px 0">' + html.escape(p.strip("\n")).replace("\n", "<br>") + "</p>"
        for p in paragraphs
    )
    return (
        '<!DOCTYPE html>\n<html lang="fr">\n<head>\n<meta charset="utf-8">\n'
        "<title>KERLAM</title>\n</head>\n"
        '<body style="margin:0;padding:16px;font-family:Helvetica,Arial,sans-serif;'
        'font-size:15px;line-height:1.5;color:#2b2b2b">\n'
        f"{inner}\n</body>\n</html>\n"
    )


def send_mail(
    to: str,
    subject: str,
    body: str,
    *,
    attachment: tuple[str, bytes, str] | None = None,
) -> bool:
    """Envoie un mail texte + HTML (généré depuis le texte) avec pièce jointe optionnelle (nom, données, mime).
    KERLAM (settings.kerlam_contact_email) est mis en copie s'il est défini et
    différent du destinataire. Renvoie True si l'envoi a abouti, False sinon."""
    if not is_configured() or not to:
        return False

    msg = EmailMessage()
    msg["From"] = formataddr((settings.smtp_from_name or "KERLAM", settings.smtp_from))
    msg["To"] = to
    cc = (settings.kerlam_contact_email or "").strip()
    if cc and cc.lower() != to.strip().lower():
        msg["Cc"] = cc
    msg["Subject"] = subject
    msg["Date"] = formatdate(localtime=True)
    msg["Message-ID"] = make_msgid(domain=_msgid_domain(settings.smtp_from))
    msg.set_content(body)
    msg.add_alternative(text_to_html(body), subtype="html")

    if attachment:
        name, data, mime = attachment
        maintype, _, subtype = (mime or "application/octet-stream").partition("/")
        msg.add_attachment(data, maintype=maintype, subtype=subtype or "octet-stream", filename=name)

    recipients = [to] + ([cc] if "Cc" in msg else [])
    try:
        if int(settings.smtp_port) == 465:
            with smtplib.SMTP_SSL(settings.smtp_host, settings.smtp_port, timeout=30) as s:
                _auth_and_send(s, msg, recipients)
        else:
            with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=30) as s:
                s.ehlo()
                try:
                    s.starttls()
                    s.ehlo()
                except smtplib.SMTPException:
                    pass  # serveur sans STARTTLS (relais interne de la pile)
                _auth_and_send(s, msg, recipients)
        return True
    except Exception:  # noqa: BLE001
        return False


def _auth_and_send(s: smtplib.SMTP, msg: EmailMessage, recipients: list[str]) -> None:
    if settings.smtp_user and settings.smtp_password:
        s.login(settings.smtp_user, settings.smtp_password)
    s.send_message(msg, from_addr=settings.smtp_from, to_addrs=recipients)
