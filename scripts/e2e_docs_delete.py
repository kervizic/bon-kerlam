#!/usr/bin/env python3
"""E2E beta.38.2 - suppression d'un document depuis la liste (mode démo).

  - WebKit iPhone (tactile) : glisser la carte vers la GAUCHE -> Corbeille rouge (même
    geste que les lettres) ; aucune action automatique ; toucher la Corbeille -> « Supprimer
    ce document ? » -> supprimé. Annuler la confirmation -> rien.
  - Chromium ordinateur (souris) : survol de la carte -> petite corbeille ; clic ->
    confirmation -> supprimé.
  Dans « Mes documents » ET dans la section Documents de la fiche Chauffeur (admin).
  Fenêtre d'édition : plus de gros bouton rouge (petite corbeille dans l'en-tête).
Captures dans screenshots/ (beta382-*).

Usage : python scripts/e2e_docs_delete.py BASE_URL [webkit|chromium|all]
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8080/index.html"
WHICH = sys.argv[2] if len(sys.argv) > 2 else "all"
ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "screenshots"
OUT.mkdir(exist_ok=True)
REV = json.loads((ROOT / "front" / "version.json").read_text())["rev"]
DATA_JS = f"/assets/data.js?v={REV}"
IOS_UA = ("Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 "
          "(KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1")
failures: list[str] = []


def check(cond, msg):
    print(("  ok: " if cond else "  FAIL: ") + msg)
    if not cond:
        failures.append(msg)


# Glissement tactile vers la gauche sur une carte (événements pointeur « touch »).
SWIPE = """(el) => {
  const r = el.getBoundingClientRect(); const y = r.top + r.height / 2; const x0 = r.right - 30;
  const ev = (type, x) => el.dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: 'touch',
    isPrimary: true, clientX: x, clientY: y, bubbles: true, cancelable: true, button: 0 }));
  ev('pointerdown', x0);
  for (let k = 1; k <= 8; k++) ev('pointermove', x0 - k * 20);
  ev('pointerup', x0 - 160);
}"""

# Un document à soi (démo) pour « Mes documents ».
SEED_OWN = """async () => {
  const d = await import('__DATA_JS__');
  const id = '0f0f0f0f-0000-4000-8000-000000000382';
  const p = `u/3/${id}/0f0f0f0f-1111-4000-8000-000000000382.jpg`;
  const c = document.createElement('canvas'); c.width = 400; c.height = 250;
  const g = c.getContext('2d'); g.fillStyle = '#cde'; g.fillRect(0, 0, 400, 250);
  const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.8));
  await d.sendDocumentOp({ kind: 'upsert', docId: id, files: { [p]: blob, [p.replace('.jpg', '.thumb.jpg')]: blob },
    row: { id, type: 'permis', libelle: null, numero: 'DEL-382', expiration: null, recto_path: p, verso_path: null } });
}""".replace("__DATA_JS__", DATA_JS)


def touch_flow(page, name, cards, where, shot):
    n = cards.count()
    target = cards.first
    clip = target.locator("xpath=ancestor::div[contains(@class,'lv-swipe')][1]")
    trash = clip.locator(".doc-delete-action")
    check(not trash.is_visible(), f"{name}/{where}: corbeille cachée avant le geste")
    target.evaluate(SWIPE)
    page.wait_for_timeout(400)
    check("is-swiped" in (clip.get_attribute("class") or "") and trash.is_visible(),
          f"{name}/{where}: glissement à gauche -> Corbeille rouge visible")
    check(cards.count() == n, f"{name}/{where}: aucune suppression automatique au glissement")
    page.screenshot(path=str(OUT / f"beta382-{name}-{where}-glissement.png"))
    # Annuler la confirmation -> rien.
    page.once("dialog", lambda d: d.dismiss())
    trash.click()
    page.wait_for_timeout(500)
    check(cards.count() == n, f"{name}/{where}: confirmation annulée -> document conservé")
    # Confirmer -> supprimé.
    target.evaluate(SWIPE)
    page.wait_for_timeout(400)
    msgs: list[str] = []
    page.once("dialog", lambda d: (msgs.append(d.message), d.accept()))
    trash.click()
    expect(cards).to_have_count(n - 1, timeout=8000)
    got = msgs[0] if msgs else ""
    check(msgs == ["Supprimer ce document ?"], f"{name}/{where}: confirmation « {got} » puis suppression")


def hover_flow(page, name, cards, where):
    n = cards.count()
    target = cards.first
    trash = target.locator(".doc-card-del")
    page.mouse.move(2, 2)
    page.wait_for_timeout(200)
    check(not trash.is_visible(), f"{name}/{where}: corbeille cachée hors survol")
    target.hover()
    page.wait_for_timeout(300)
    check(trash.is_visible(), f"{name}/{where}: corbeille au survol")
    check(not target.locator("xpath=ancestor::div[contains(@class,'lv-swipe')][1]").locator(
        ".doc-delete-action").is_visible(), f"{name}/{where}: pas de panneau de glissement sur ordinateur")
    page.screenshot(path=str(OUT / f"beta382-{name}-{where}-survol.png"))
    msgs: list[str] = []
    page.once("dialog", lambda d: (msgs.append(d.message), d.accept()))
    trash.click()
    expect(cards).to_have_count(n - 1, timeout=8000)
    check(msgs == ["Supprimer ce document ?"], f"{name}/{where}: clic -> confirmation -> suppression")


def run(ctx, name, touch):
    print(f"[{name}]")
    page = ctx.new_page()
    errors: list[str] = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    try:
        # « Mes documents ».
        page.goto(f"{BASE}?demo=1&screen=mes-documents&role=chauffeur&theme=clair", wait_until="load")
        page.wait_for_function("() => window.__bonBooted === true", timeout=15000)
        page.evaluate(SEED_OWN)
        page.goto(f"{BASE}?demo=1&screen=mes-documents&role=chauffeur&theme=clair", wait_until="load")
        page.evaluate(SEED_OWN)  # (base démo en mémoire : rechargée)
        page.evaluate("() => window.bonDocs.load()")
        cards = page.locator("#docs-list .doc-card")
        expect(cards).to_have_count(1, timeout=8000)
        # Fenêtre d'édition : pas de gros bouton rouge, petite corbeille dans l'en-tête.
        cards.first.locator(".doc-card-main").click()
        sheet = page.locator("#doc-sheet")
        expect(sheet).to_be_visible(timeout=5000)
        big = page.evaluate("() => { const b = document.getElementById('btn-doc-delete');"
                            " return b ? [b.closest('.sheet-header') !== null, b.offsetWidth] : null; }")
        check(big is not None and big[0] and big[1] <= 48, f"{name}: corbeille discrète dans l'en-tête ({big})")
        sheet.locator(".doc-sheet-close").click()
        expect(sheet).to_be_hidden(timeout=5000)
        if touch:
            touch_flow(page, name, cards, "mes-documents", True)
        else:
            hover_flow(page, name, cards, "mes-documents")

        # Fiche Chauffeur (admin) : documents de Marc.
        page.goto(f"{BASE}?demo=1&screen=chauffeurs&role=admin&theme=clair", wait_until="load")
        marc = page.locator("#list-chauffeurs .entity-card").filter(has_text="Marc Dubreuil")
        expect(marc).to_have_count(1, timeout=10000)
        marc.locator(".entity-card-head").click()
        fcards = marc.locator(".chauffeur-docs .doc-card")
        expect(fcards).to_have_count(2, timeout=8000)
        marc.locator(".chauffeur-docs").evaluate("el => el.scrollIntoView({block: 'start'})")
        if touch:
            touch_flow(page, name, fcards, "fiche-chauffeur", True)
        else:
            hover_flow(page, name, fcards, "fiche-chauffeur")
        check(not errors, f"{name}: aucune erreur JS {errors}")
    except Exception as exc:  # noqa: BLE001
        failures.append(f"{name}: exception {exc}")
        print("  !!", exc)
        page.screenshot(path=str(OUT / f"beta382-{name}-suppression-ECHEC.png"))
    finally:
        page.close()


def main() -> int:
    with sync_playwright() as p:
        if WHICH in ("all", "webkit"):
            b = p.webkit.launch()
            ctx = b.new_context(viewport={"width": 393, "height": 852}, is_mobile=True, has_touch=True,
                                user_agent=IOS_UA, device_scale_factor=3, service_workers="block", locale="fr-FR")
            run(ctx, "webkit-iphone", True)
            b.close()
        if WHICH in ("all", "chromium"):
            b = p.chromium.launch()
            ctx = b.new_context(viewport={"width": 1280, "height": 900}, service_workers="block", locale="fr-FR")
            run(ctx, "chromium-bureau", False)
            b.close()
    if failures:
        print("beta.38.2 suppression KO :")
        for f in failures:
            print("  -", f)
        return 1
    print("OK : beta.38.2 suppression d'un document (glissement iPhone + survol ordinateur).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
