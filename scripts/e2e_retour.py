#!/usr/bin/env python3
"""E2E beta.38 - Aller / Retour dans un tour + unité « benne » par défaut (mode démo).

Scénario de Manu, WebKit (iPhone, UA Safari iOS) ET Chromium (mobile), clair + sombre :
  1. nouvelle lettre, tour 1 : chantier (adresse) -> Veolia, ligne aller « Gravats »
     1 benne (unité « benne » par défaut) ;
  2. « + Retour » : section Retour Veolia -> chantier en lecture, lignes reprises du
     dernier chargement à Veolia, modifiées à la main en « Sable » 8 t ;
  3. « Inverser » : la route du retour suit l'aller ; lignes inchangées ;
  4. récap / PDF (données enregistrées) : « Aller » chantier -> Veolia (Gravats) puis
     « Retour » Veolia -> chantier (Sable) ;
  5. « + » : tour 2 chargé au chantier (le camion est revenu) ; ligne vide en benne ;
     tour 2 -> Veolia + Retour : lignes reprises du dernier chargement à Veolia = le
     retour du tour 1 (Sable 8 t) ; suppression du retour (confirmation) ;
  6. photo sur une ligne du retour (ligne vide d'office -> enregistrée).
Captures dans screenshots/ (beta38-*).

Usage : python scripts/e2e_retour.py http://127.0.0.1:8080/index.html [webkit|chromium|all]
"""
from __future__ import annotations

import tempfile
from pathlib import Path

from e2e_tours import (
    GEO,
    IOS_UA,
    IPHONE,
    LOCALE,
    OUT,
    STORED,
    WHICH,
    card,
    check,
    endpoint_text,
    failures,
    make_png,
    open_new_lettre,
    pick_site,
    shot,
)
from playwright.sync_api import expect, sync_playwright

CHANTIER = "18 rue du Chantier, 77400 Lagny-sur-Marne"


def pick_address(page, card_loc, which, text):
    """Adresse de chantier libre (« Utiliser cette adresse »)."""
    card_loc.locator(".site-display").nth(0 if which == "chargement" else 1).click()
    expect(page.locator("#site-picker-sheet")).to_be_visible(timeout=4000)
    page.fill("#site-picker-search", text)
    page.wait_for_timeout(350)
    page.locator("#site-picker-list .sheet-item-chantier").first.click()
    expect(page.locator("#site-picker-sheet")).to_be_hidden(timeout=4000)


def choose_article(row, nom):
    inp = row.locator(".cb-input")
    inp.click()
    inp.fill(nom)
    row.locator(".cb-option").filter(has_text=nom).first.click()


def ligne_vals(row):
    art = row.locator(".f-ligne-article").evaluate("s => s.value ? s.options[s.selectedIndex].text : ''")
    return art, row.locator(".f-ligne-quantite").input_value(), row.locator(".f-ligne-unite").input_value()


def scenario(ctx, name, theme, img):
    page = ctx.new_page()
    errors: list[str] = []
    dialogs: list[str] = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("dialog", lambda d: (dialogs.append(d.message), d.accept()))
    try:
        open_new_lettre(page, theme)
        t1 = card(page, 1)
        add_r = t1.locator(".btn-add-retour")
        check(add_r.is_visible() and add_r.is_disabled() and "vers le lieu de départ" in add_r.inner_text(),
              f"{name}/{theme}: « + Retour chargé » proposé, grisé tant que les lieux sont vides")
        check(t1.locator(".tour-retour").is_hidden(), f"{name}/{theme}: pas de retour par défaut")
        aller_row = t1.locator('.lignes-list:not(.lignes-list-retour) .ligne-row').first
        check(aller_row.locator(".f-ligne-unite").input_value() == "benne",
              f"{name}/{theme}: unité « benne » par défaut sur la ligne vide")

        # 1. Tour 1 : chantier -> Veolia, Gravats 1 benne.
        pick_address(page, t1, "chargement", CHANTIER)
        t1 = page.locator("#tours-list .tour-card[data-tour-id]").first
        pick_site(page, t1, "dechargement", "veolia", "Noisy")
        aller_row = t1.locator('.lignes-list:not(.lignes-list-retour) .ligne-row').first
        choose_article(aller_row, "Gravats")
        aller_row.locator(".f-ligne-quantite").fill("1")
        expect(t1.locator('.lignes-list:not(.lignes-list-retour) .ligne-row[data-ligne-id]')).to_have_count(
            1, timeout=6000)
        page.wait_for_timeout(900)
        check(ligne_vals(aller_row) == ("Gravats", "1", "benne"), f"{name}/{theme}: aller Gravats 1 benne")

        # 2. + Retour : Veolia -> chantier en lecture, lignes reprises (dernier chargement à Veolia).
        lbl = t1.locator(".btn-add-retour").inner_text().replace("\n", " ")
        check(t1.locator(".btn-add-retour").is_enabled() and lbl.startswith("+ Retour chargé : Veolia")
              and "18 rue du Chantier" in lbl, f"{name}/{theme}: bouton « {lbl} »")
        t1.locator(".btn-add-retour").click()
        retour = t1.locator(".tour-retour")
        expect(retour).to_be_visible(timeout=4000)
        check(t1.locator(".btn-add-retour").is_hidden(), f"{name}/{theme}: « + Retour » masqué une fois ajouté")
        route = retour.locator(".tour-retour-title").inner_text()
        aller = t1.locator(".tour-aller-title").inner_text()
        check(route.startswith("Retour : Veolia") and "Chantier" in route,
              f"{name}/{theme}: bloc « {route} » (B -> A, en lecture)")
        check(aller.startswith("Aller : 18 rue du Chantier") and "Veolia" in aller,
              f"{name}/{theme}: bloc « {aller} »")
        check(retour.locator("input.site-display, .site-display").count() == 0,
              f"{name}/{theme}: adresses du retour non ressaisies")
        rows_r = retour.locator(".lignes-list-retour .ligne-row[data-ligne-id]")
        expect(rows_r).to_have_count(1, timeout=6000)
        art, qte, unite = ligne_vals(rows_r.first)
        check("DIB" in art and unite == "benne", f"{name}/{theme}: retour repris du dernier chargement Veolia ({art})")
        expect(retour.locator(".lignes-reprise-hint")).to_contain_text("Veolia")
        # Saisie manuelle : Sable 8 t.
        r1 = rows_r.first
        choose_article(r1, "Sable")
        r1.locator(".f-ligne-quantite").fill("8")
        r1.locator(".f-ligne-unite").select_option("t")
        page.wait_for_timeout(1000)
        check(ligne_vals(r1) == ("Sable", "8", "t"), f"{name}/{theme}: retour Sable 8 t")
        check(ligne_vals(aller_row) == ("Gravats", "1", "benne"), f"{name}/{theme}: l'aller n'est pas touché")
        shot(page, t1, OUT / f"beta38-{name}-tour-aller-retour-{theme}.png")

        # 3. Inverser : le retour suit l'aller.
        t1.locator(".btn-swap-tour").click()
        page.wait_for_timeout(500)
        route2 = retour.locator(".tour-retour-title").inner_text()
        check("Chantier" in route2.split("→")[0] and "Veolia" in route2.split("→")[1],
              f"{name}/{theme}: Inverser -> le retour suit ({route2!r})")
        check(ligne_vals(r1) == ("Sable", "8", "t") and ligne_vals(aller_row) == ("Gravats", "1", "benne"),
              f"{name}/{theme}: Inverser ne touche pas aux lignes")
        t1.locator(".btn-swap-tour").click()
        page.wait_for_timeout(500)

        # 4. Données enregistrées + récap (même contexte que le PDF).
        st = page.evaluate(STORED)
        (tour1,) = st["tours"]
        check(tour1.get("avec_retour") is True, f"{name}/{theme}: avec_retour enregistré")
        sens = sorted((ln.get("sens") or "aller", ln["quantite"], ln["unite"]) for ln in tour1["lignes"])
        check(sens == [("aller", 1, "benne"), ("retour", 8, "t")], f"{name}/{theme}: lignes par sens {sens}")
        rt = st["recap"]["tours"]
        check([t.get("sens_aff") for t in rt] == ["Aller", "Retour"], f"{name}/{theme}: récap Aller puis Retour")
        check(rt[0]["lignes"][0]["nom"] == "Gravats" and rt[1]["lignes"][0]["nom"] == "Sable"
              and rt[1]["chargement_nom"].startswith("Veolia"), f"{name}/{theme}: récap Retour Veolia -> chantier")

        # 5. Tour suivant : chargé au chantier ; puis Veolia + Retour -> reprise = retour du tour 1.
        page.locator("#btn-add-tour").click()
        t2 = card(page, 2)
        expect(t2).to_have_count(1, timeout=6000)
        check("Chantier" in endpoint_text(t2, "chargement"),
              f"{name}/{theme}: tour 2 chargé au chantier ({endpoint_text(t2, 'chargement')})")
        d2 = t2.locator('.lignes-list:not(.lignes-list-retour) .ligne-row[data-ligne-id]')
        expect(d2).to_have_count(1, timeout=6000)
        check(ligne_vals(d2.first) == ("Gravats", "1", "benne"),
              f"{name}/{theme}: tour 2 : aller repris du dernier chargement au chantier (Gravats 1 benne)")
        shot(page, t2, OUT / f"beta38-{name}-tour2-charge-chantier-{theme}.png")
        pick_site(page, t2, "dechargement", "veolia", "Noisy")
        t2.locator(".btn-add-retour").click()
        rows_r2 = t2.locator(".lignes-list-retour .ligne-row[data-ligne-id]")
        expect(rows_r2).to_have_count(1, timeout=6000)
        check(ligne_vals(rows_r2.first) == ("Sable", "8", "t"),
              f"{name}/{theme}: retour tour 2 repris du retour du tour 1 (unité d'origine gardée)")
        # Suppression du retour : lignes remplies -> confirmation simple.
        n_dialogs = len(dialogs)
        t2.locator(".btn-delete-retour").click()
        expect(t2.locator(".tour-retour")).to_be_hidden(timeout=4000)
        check(len(dialogs) == n_dialogs + 1, f"{name}/{theme}: confirmation à la suppression d'un retour rempli")
        check(t2.locator(".btn-add-retour").is_visible(), f"{name}/{theme}: « + Retour » de nouveau proposé")
        st = page.evaluate(STORED)
        t2s = [t for t in st["tours"] if t["ordre"] == 2][0]
        check(t2s.get("avec_retour") is False and all((ln.get("sens") or "aller") == "aller" for ln in t2s["lignes"]),
              f"{name}/{theme}: retour supprimé en base (lignes retour supprimées)")

        # 6. Photo sur une ligne vide du retour : on rajoute un retour, on supprime la ligne
        #    reprise, « + Ligne d'article » du retour, puis photo -> ligne enregistrée au retour.
        t2.locator(".btn-add-retour").click()
        expect(t2.locator(".lignes-list-retour .ligne-row[data-ligne-id]")).to_have_count(1, timeout=6000)
        t2.locator(".lignes-list-retour .ligne-row .btn-delete-ligne").first.click()
        expect(t2.locator(".lignes-list-retour .ligne-row")).to_have_count(0, timeout=4000)
        t2.locator(".btn-add-ligne-retour").click()
        rr = t2.locator(".lignes-list-retour .ligne-row").first
        expect(rr).to_have_count(1, timeout=6000)
        rr.locator(".btn-photo-ligne").click()
        sheet = page.locator("#photo-type-sheet")
        expect(sheet).to_be_visible(timeout=6000)
        with page.expect_file_chooser() as fc:
            sheet.locator('[data-photo-type="apres"]:not([data-gallery])').click()
        fc.value.set_files(str(img))
        expect(rr.locator(".lp-thumb")).to_have_count(1, timeout=10000)
        st = page.evaluate(STORED)
        t2s = [t for t in st["tours"] if t["ordre"] == 2][0]
        check(any(ln.get("sens") == "retour" for ln in t2s["lignes"]), f"{name}/{theme}: photo sur une ligne du retour")
        shot(page, t2, OUT / f"beta38-{name}-photo-retour-{theme}.png")
        if errors:
            check(False, f"{name}/{theme}: erreurs JS {errors}")
    except Exception as exc:  # noqa: BLE001
        failures.append(f"{name}/{theme}: exception {exc}")
        print("  !!", exc)
        page.screenshot(path=str(OUT / f"beta38-{name}-{theme}-ECHEC.png"))
    finally:
        page.close()


def main() -> int:
    tmp = Path(tempfile.mkdtemp())
    img = tmp / "test-1200x800.png"
    make_png(img)
    with sync_playwright() as p:
        common = {"viewport": IPHONE, "is_mobile": True, "has_touch": True, "geolocation": GEO,
                  "permissions": ["geolocation"], "service_workers": "block", **LOCALE}
        runs = []
        if WHICH in ("all", "webkit"):
            runs.append(("webkit-iphone", p.webkit, {"user_agent": IOS_UA, "device_scale_factor": 3}))
        if WHICH in ("all", "chromium"):
            runs.append(("chromium", p.chromium, {"device_scale_factor": 2}))
        for name, bt, extra in runs:
            print(f"[{name}]")
            b = bt.launch()
            ctx = b.new_context(**extra, **common)
            ctx.set_default_timeout(8000)
            for theme in ("clair", "sombre"):
                scenario(ctx, name, theme, img)
            b.close()
    if failures:
        print("beta.38 aller / retour KO :")
        for f in failures:
            print("  -", f)
        return 1
    print("OK : beta.38 aller / retour + benne par défaut (WebKit + Chromium).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
