#!/usr/bin/env python3
"""E2E beta.37 - ajout d'un tour : ligne d'article vide d'office + lieu de chargement
= lieu de déchargement du tour précédent (mode démo).

WebKit (iPhone, UA Safari iOS) ET Chromium (mobile) :
  1. nouvelle lettre -> tour vide n°1 avec une ligne d'article vide visible, non
     enregistrée, sans rouge ;
  2. tour 1 Cemex -> Veolia, « + » -> tour 2 : chargement = Veolia et lignes reprises
     du dernier chargement à Veolia (la ligne vide est remplacée) ; tour 1 garde sa
     ligne vide, absente du récap (données réellement enregistrées) ;
  3. saisie manuelle jamais écrasée (ligne saisie conservée au choix du chargement,
     chargement modifié à la main conservé) ; « + Ligne d'article » cible la ligne
     vide puis ajoute les suivantes ;
  4. photo sur la ligne vide d'un tour vide -> tour + ligne enregistrés, vignette ;
  5. « Inverser » sur le tour 2 pré-rempli : pas de conflit.
Captures clair + sombre dans screenshots/.

Usage : python scripts/e2e_tours.py http://127.0.0.1:8080/index.html [webkit|chromium|all]
"""
from __future__ import annotations

import struct
import sys
import tempfile
import zlib
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8080/index.html"
WHICH = sys.argv[2] if len(sys.argv) > 2 else "all"
OUT = Path("screenshots")
OUT.mkdir(exist_ok=True)
IOS_UA = ("Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 "
          "(KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1")
IPHONE = {"width": 393, "height": 852}
LOCALE = {"locale": "fr-FR", "timezone_id": "Europe/Paris"}
GEO = {"latitude": 48.8566, "longitude": 2.3522, "accuracy": 15}

failures: list[str] = []
# beta.38.2 : même URL de module que l'appli (version de build unique), sinon autre instance.
REV = __import__("json").loads((Path(__file__).resolve().parents[1] / "front" / "version.json").read_text())["rev"]
DATA_JS = f"/assets/data.js?v={REV}"


def check(cond, msg):
    print(("  ok: " if cond else "  FAIL: ") + msg)
    if not cond:
        failures.append(msg)


def _chunk(kind: bytes, data: bytes) -> bytes:
    return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)


def make_png(path: Path, w: int = 1200, h: int = 800) -> None:
    row = b"\x00" + b"\x80\xa0\xc0" * w
    raw = zlib.compress(row * h, 9)
    png = (b"\x89PNG\r\n\x1a\n" + _chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0))
           + _chunk(b"IDAT", raw) + _chunk(b"IEND", b""))
    path.write_bytes(png)


# Données enregistrées de la lettre ouverte (démo) : tours + lignes + récap (le
# récap démo lit les mêmes données que le worker : ce qui est en base).
STORED = """async () => {
  const d = await import('__DATA_JS__');
  const lv = window.bonState.lv;
  if (!lv || lv.id == null) return { lv: null, tours: [], recap: null };
  const tours = await d.getTours(lv.id);
  for (const t of tours) t.lignes = await d.getLignes(t.id);
  const recap = await d.workerLvRecap(lv.id);
  return { lv: lv.id, tours, recap };
}""".replace("__DATA_JS__", DATA_JS)

# Nouvelle lettre vierge : « Nouvelle lettre » rouvre la lettre du jour du
# chauffeur (démo : KER-03041) ; on la date donc d'avant pour partir d'une page blanche.
NEW_LV_PREP = """async () => {
  const d = await import('__DATA_JS__');
  await d.updateLv(1, { date_etablissement: '2000-01-01' });
}""".replace("__DATA_JS__", DATA_JS)


def open_new_lettre(page, theme):
    page.goto(f"{BASE}?demo=1&screen=mes-lv&role=chauffeur&theme={theme}", wait_until="load")
    expect(page.locator("#btn-new-lv-chauffeur")).to_be_visible(timeout=10000)
    page.evaluate(NEW_LV_PREP)
    page.locator("#btn-new-lv-chauffeur").click()
    expect(page.locator('#tours-list .tour-card[data-draft="1"]')).to_have_count(1, timeout=10000)


def card(page, ordre):
    return page.locator("#tours-list .tour-card").filter(
        has=page.locator(".tour-card-title", has_text=f"Tour n°{ordre}"))


def pick_site(page, card_loc, which, query, pattern):
    idx = 0 if which == "chargement" else 1
    card_loc.locator(".site-display").nth(idx).click()
    expect(page.locator("#site-picker-sheet")).to_be_visible(timeout=4000)
    page.fill("#site-picker-search", query)
    page.wait_for_timeout(350)
    item = page.locator("#site-picker-list .sheet-item:not(.sheet-item-chantier):not(.sheet-back)").filter(
        has_text=pattern).first
    item.click()
    expect(page.locator("#site-picker-sheet")).to_be_hidden(timeout=4000)


def endpoint_text(card_loc, which):
    return card_loc.locator(".site-display").nth(0 if which == "chargement" else 1).inner_text().strip()


def shot(page, loc, path):
    """Capture centrée sur le tour (le formulaire d'en-tête le pousse sous la ligne de flottaison)."""
    loc.evaluate("el => el.scrollIntoView({block: 'start'})")
    page.evaluate("() => window.scrollBy(0, -70)")
    page.wait_for_timeout(250)
    page.screenshot(path=str(path))


def has_red(row):
    return row.evaluate("r => !!r.querySelector('.is-missing, .is-invalid, .field-error, [aria-invalid=\"true\"]')"
                        " || r.classList.contains('is-missing')")


def scenario_main(ctx, name, theme):
    page = ctx.new_page()
    errors: list[str] = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("dialog", lambda d: (errors.append("dialog: " + d.message), d.accept()))
    try:
        open_new_lettre(page, theme)
        t1 = card(page, 1)
        draft_rows = t1.locator('.ligne-row[data-draft-ligne="1"]')
        expect(draft_rows).to_have_count(1, timeout=4000)
        check(draft_rows.first.is_visible(), f"{name}/{theme}: tour 1 vide -> ligne d'article vide visible")
        check(not has_red(draft_rows.first), f"{name}/{theme}: ligne vide sans rouge")
        st = page.evaluate(STORED)
        check(st["lv"] is None, f"{name}/{theme}: rien d'enregistré à l'ouverture (ni lettre, ni tour, ni ligne)")
        shot(page, t1, OUT / f"beta37-{name}-tour1-ligne-vide-{theme}.png")

        # Tour 1 : Cemex Nanterre -> Veolia Noisy.
        pick_site(page, t1, "chargement", "nanterre", "Cemex")
        expect(page.locator("#tours-list .tour-card[data-tour-id]")).to_have_count(1, timeout=6000)
        t1 = page.locator("#tours-list .tour-card[data-tour-id]").first
        pick_site(page, t1, "dechargement", "veolia", "Noisy")
        check("Veolia" in endpoint_text(t1, "dechargement"), f"{name}/{theme}: tour 1 livré à Veolia")
        expect(t1.locator('.ligne-row[data-draft-ligne="1"]')).to_have_count(1)
        check(t1.locator(".ligne-row[data-ligne-id]").count() == 0,
              f"{name}/{theme}: tour 1 matérialisé, ligne vide toujours non enregistrée")

        # « + » : tour 2 -> chargement = Veolia + lignes reprises du dernier chargement Veolia.
        page.locator("#btn-add-tour").click()
        t2 = card(page, 2)
        expect(t2).to_have_count(1, timeout=6000)
        check("Veolia" in endpoint_text(t2, "chargement"),
              f"{name}/{theme}: tour 2 chargement = déchargement du tour 1 ({endpoint_text(t2, 'chargement')})")
        check(endpoint_text(t2, "dechargement") == "Choisir…", f"{name}/{theme}: tour 2 livraison laissée libre")
        expect(t2.locator(".ligne-row[data-ligne-id]")).to_have_count(1, timeout=6000)
        expect(t2.locator('.ligne-row[data-draft-ligne="1"]')).to_have_count(0)
        row = t2.locator(".ligne-row[data-ligne-id]").first
        art = row.locator(".f-ligne-article").evaluate("s => s.options[s.selectedIndex].text")
        unite = row.locator(".f-ligne-unite").input_value()
        qte = row.locator(".f-ligne-quantite").input_value()
        check("DIB" in art and unite == "benne" and qte == "1",
              f"{name}/{theme}: lignes reprises du dernier chargement Veolia ({art}, {qte} {unite})")
        expect(t2.locator(".lignes-reprise-hint")).to_contain_text("Veolia")
        shot(page, t2, OUT / f"beta37-{name}-tour2-charge-veolia-{theme}.png")

        st = page.evaluate(STORED)
        tours = sorted(st["tours"], key=lambda t: t["ordre"])
        check(len(tours) == 2 and tours[1]["site_chargement_id"] == tours[0]["site_dechargement_id"] == 13,
              f"{name}/{theme}: enregistré : tour 2 chargement = site 13 (Veolia)")
        check(len(tours[0]["lignes"]) == 0, f"{name}/{theme}: ligne vide du tour 1 jamais enregistrée")
        rt = st["recap"]["tours"]
        check(len(rt) == 2 and rt[0]["lignes"] == [] and len(rt[1]["lignes"]) == 1,
              f"{name}/{theme}: récap/PDF : aucune ligne vide (tour 1 sans ligne, tour 2 = 1 ligne reprise)")

        # « Inverser » sur le tour 2 pré-rempli : chargement et livraison échangés, rien d'autre.
        t2.locator(".btn-swap-tour").click()
        page.wait_for_timeout(400)
        check("Veolia" in endpoint_text(t2, "dechargement") and endpoint_text(t2, "chargement") == "Choisir…",
              f"{name}/{theme}: Inverser sur le tour pré-rempli")
        check(t2.locator(".ligne-row[data-ligne-id]").count() == 1,
              f"{name}/{theme}: Inverser ne touche pas aux lignes")
        t2.locator(".btn-swap-tour").click()
        page.wait_for_timeout(400)

        # Saisie manuelle jamais écrasée : chargement changé à la main -> conservé.
        pick_site(page, t2, "chargement", "ivry", "Ivry béton")
        page.wait_for_timeout(600)
        check("Ivry" in endpoint_text(t2, "chargement"), f"{name}/{theme}: chargement modifié à la main conservé")
        if errors:
            check(False, f"{name}/{theme}: erreurs JS {errors}")
    except Exception as exc:  # noqa: BLE001
        failures.append(f"{name}/{theme}: exception {exc}")
        print("  !!", exc)
        page.screenshot(path=str(OUT / f"beta37-{name}-{theme}-ECHEC.png"))
    finally:
        page.close()


def scenario_manual(ctx, name):
    page = ctx.new_page()
    errors: list[str] = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("dialog", lambda d: (errors.append("dialog: " + d.message), d.accept()))
    try:
        open_new_lettre(page, "clair")
        t1 = card(page, 1)
        draft = t1.locator('.ligne-row[data-draft-ligne="1"]')
        # « + Ligne d'article » avec une ligne vide déjà là : pas de 2e ligne vide.
        t1.locator(".btn-add-ligne").click()
        page.wait_for_timeout(300)
        check(t1.locator(".ligne-row").count() == 1, f"{name}: « + Ligne » cible la ligne vide (pas de doublon)")
        check(page.evaluate(STORED)["lv"] is None, f"{name}: « + Ligne » sur la ligne vide n'enregistre rien")
        # Saisie d'une quantité -> la ligne (et le tour) s'enregistrent.
        # « + Ligne » ouvre la liste d'articles (focus) : on la ferme (Échap), comme le
        # tap du doigt hors de la liste, avant de saisir la quantité.
        page.keyboard.press("Escape")
        page.wait_for_timeout(150)
        draft.locator(".f-ligne-quantite").fill("5")
        expect(page.locator("#tours-list .tour-card[data-tour-id]")).to_have_count(1, timeout=6000)
        t1 = page.locator("#tours-list .tour-card[data-tour-id]").first
        expect(t1.locator(".ligne-row[data-ligne-id]")).to_have_count(1, timeout=6000)
        page.wait_for_timeout(900)
        # Choix du chargement Veolia : la ligne saisie n'est PAS remplacée.
        pick_site(page, t1, "chargement", "veolia", "Noisy")
        page.wait_for_timeout(900)
        rows = t1.locator(".ligne-row")
        check(rows.count() == 1 and rows.first.locator(".f-ligne-quantite").input_value() == "5",
              f"{name}: ligne saisie à la main jamais écrasée par la reprise")
        st = page.evaluate(STORED)
        ls = st["tours"][0]["lignes"] if st["tours"] else []
        check(len(ls) == 1 and float(ls[0]["quantite"]) == 5.0, f"{name}: ligne saisie enregistrée (5)")
        # « + Ligne » après une ligne remplie -> ligne suivante créée.
        t1.locator(".btn-add-ligne").click()
        expect(t1.locator(".ligne-row[data-ligne-id]")).to_have_count(2, timeout=6000)
        check(True, f"{name}: « + Ligne d'article » ajoute les lignes suivantes")
        # Tour 2 sans déchargement au tour 1 : chargement laissé vide (rien à reprendre).
        page.locator("#btn-add-tour").click()
        t2 = card(page, 2)
        expect(t2).to_have_count(1, timeout=6000)
        check(endpoint_text(t2, "chargement") == "Choisir…",
              f"{name}: tour 1 sans livraison -> chargement tour 2 vide")
        expect(t2.locator('.ligne-row[data-draft-ligne="1"]')).to_have_count(1)
        check(True, f"{name}: tour ajouté -> ligne d'article vide visible")
        if errors:
            check(False, f"{name}: erreurs JS {errors}")
    except Exception as exc:  # noqa: BLE001
        failures.append(f"{name}/manuel: exception {exc}")
        print("  !!", exc)
        page.screenshot(path=str(OUT / f"beta37-{name}-manuel-ECHEC.png"))
    finally:
        page.close()


def scenario_photo(ctx, name, img):
    page = ctx.new_page()
    errors: list[str] = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("dialog", lambda d: (errors.append("dialog: " + d.message), d.accept()))
    try:
        open_new_lettre(page, "clair")
        row = card(page, 1).locator('.ligne-row[data-draft-ligne="1"]')
        expect(row.locator(".btn-photo-ligne")).to_be_visible(timeout=4000)
        row.locator(".btn-photo-ligne").click()
        sheet = page.locator("#photo-type-sheet")
        expect(sheet).to_be_visible(timeout=6000)
        with page.expect_file_chooser() as fc:
            sheet.locator('[data-photo-type="avant"]:not([data-gallery])').click()
        fc.value.set_files(str(img))
        t1 = page.locator("#tours-list .tour-card[data-tour-id]").first
        line = t1.locator(".ligne-row[data-ligne-id]").first
        expect(line.locator(".lp-thumb")).to_have_count(1, timeout=10000)
        st = page.evaluate(STORED)
        check(st["lv"] is not None and len(st["tours"]) == 1 and len(st["tours"][0]["lignes"]) == 1,
              f"{name}: photo sur la ligne vide -> lettre, tour et ligne enregistrés")
        check(line.locator(".lp-count").inner_text() == "1", f"{name}: photo rattachée à la ligne")
        shot(page, t1, OUT / f"beta37-{name}-photo-ligne-vide-clair.png")
        # La ligne porteuse de la photo n'est pas remplacée par une reprise.
        pick_site(page, t1, "chargement", "veolia", "Noisy")
        page.wait_for_timeout(900)
        check(t1.locator(".ligne-row").count() == 1 and t1.locator(".lp-thumb").count() == 1,
              f"{name}: ligne avec photo jamais remplacée par la reprise")
        if errors:
            check(False, f"{name}: erreurs JS {errors}")
    except Exception as exc:  # noqa: BLE001
        failures.append(f"{name}/photo: exception {exc}")
        print("  !!", exc)
        page.screenshot(path=str(OUT / f"beta37-{name}-photo-ECHEC.png"))
    finally:
        page.close()


def run(ctx, name, img):
    print(f"[{name}]")
    for theme in ("clair", "sombre"):
        scenario_main(ctx, name, theme)
    scenario_manual(ctx, name)
    scenario_photo(ctx, name, img)


def main() -> int:
    tmp = Path(tempfile.mkdtemp())
    img = tmp / "test-1200x800.png"
    make_png(img)
    with sync_playwright() as p:
        common = {"viewport": IPHONE, "is_mobile": True, "has_touch": True, "geolocation": GEO,
                  "permissions": ["geolocation"], "service_workers": "block", **LOCALE}
        if WHICH in ("all", "webkit"):
            b = p.webkit.launch()
            ctx = b.new_context(user_agent=IOS_UA, device_scale_factor=3, **common)
            ctx.set_default_timeout(8000)
            run(ctx, "webkit-iphone", img)
            b.close()
        if WHICH in ("all", "chromium"):
            b = p.chromium.launch(args=["--lang=fr-FR"])
            ctx = b.new_context(device_scale_factor=2, **common)
            ctx.set_default_timeout(8000)
            run(ctx, "chromium", img)
            b.close()
    if failures:
        print("beta.37 tours KO :")
        for f in failures:
            print("  -", f)
        return 1
    print("OK : beta.37 ligne vide d'office + chargement = livraison précédente (WebKit + Chromium).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
