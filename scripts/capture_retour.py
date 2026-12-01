#!/usr/bin/env python3
"""Captures du tour avec / sans retour, iPhone et bureau (avant / après beta.38.2).

Usage : python scripts/capture_retour.py BASE_URL PREFIXE
"""
from __future__ import annotations

import sys

from e2e_tours import OUT, card, open_new_lettre, pick_site
from playwright.sync_api import sync_playwright

BASE = sys.argv[1]
PREFIX = sys.argv[2] if len(sys.argv) > 2 else "capture"


def run(page, name):
    open_new_lettre(page, "clair")
    t1 = card(page, 1)
    t1.evaluate("el => el.scrollIntoView({block: 'start'})")
    page.wait_for_timeout(300)
    page.screenshot(path=str(OUT / f"{PREFIX}-{name}-tour-vide.png"))
    pick_site(page, t1, "chargement", "nanterre", "Cemex")
    t1 = page.locator("#tours-list .tour-card[data-tour-id]").first
    pick_site(page, t1, "dechargement", "veolia", "Noisy")
    page.wait_for_timeout(600)
    t1.evaluate("el => el.scrollIntoView({block: 'start'})")
    page.screenshot(path=str(OUT / f"{PREFIX}-{name}-sans-retour.png"))
    btn = t1.locator(".btn-add-retour")
    btn.click()
    page.wait_for_timeout(1200)
    t1.evaluate("el => el.scrollIntoView({block: 'start'})")
    page.screenshot(path=str(OUT / f"{PREFIX}-{name}-avec-retour.png"), full_page=False)


with sync_playwright() as p:
    b = p.chromium.launch()
    sizes = (("iphone", {"width": 393, "height": 852}, True), ("bureau", {"width": 1280, "height": 900}, False))
    for name, vp, mobile in sizes:
        ctx = b.new_context(viewport=vp, is_mobile=mobile, has_touch=mobile, device_scale_factor=2,
                            service_workers="block", locale="fr-FR")
        page = ctx.new_page()
        run(page, name)
        ctx.close()
    b.close()
print("captures", PREFIX)
