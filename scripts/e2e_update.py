#!/usr/bin/env python3
"""E2E beta.38.2 - mise à jour N -> N+1 SANS page blanche, sans perte de saisie.

Serveur local qui reproduit les en-têtes de prod (nginx) : /assets/*.js|css « immutable
1 an », index.html / sw.js / app-version.js / config.js « no-cache », version.json
« no-store ». Deux builds tirés du dépôt : N et N+1 (version, rev ?v= et sw.js différents ;
data.js exporte un marqueur de build importé par app.js : un mélange N / N+1 casserait le
démarrage). Chromium ET WebKit (iPhone), service worker actif, PWA standalone simulée :
  1. app ouverte en N (SW installé), saisie en cours dans une quantité (champ actif) ;
  2. « déploiement » de N+1 : la page NE recharge PAS tant que le champ est actif ;
  3. sortie du champ -> enregistrement terminé AVANT le rechargement (aucune perte) ->
     rechargement UNE fois -> N+1 démarrée (aucune page blanche, modules N+1 cohérents) ;
  4. sans service worker (cache HTTP seul) : rechargement après déploiement -> N+1 cohérente.

Usage : python scripts/e2e_update.py [webkit|chromium|all]
"""
from __future__ import annotations

import http.server
import json
import re
import shutil
import subprocess
import sys
import tempfile
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
WHICH = sys.argv[1] if len(sys.argv) > 1 else "all"
OUT = ROOT / "screenshots"
OUT.mkdir(exist_ok=True)
IOS_UA = ("Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 "
          "(KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1")
failures: list[str] = []
STATE = {"root": None}


def check(cond, msg):
    print(("  ok: " if cond else "  FAIL: ") + msg)
    if not cond:
        failures.append(msg)


def make_build(dst: Path, tag: str, rev: str) -> None:
    shutil.copytree(ROOT / "front", dst)
    vj = json.loads((dst / "version.json").read_text())
    version = f"{vj['version']}-e2e{tag}"
    (dst / "version.json").write_text(json.dumps({"version": version, "rev": rev}))
    idx = (dst / "index.html").read_text()
    idx = re.sub(r'<meta name="app-version" content="[^"]*">', f'<meta name="app-version" content="{version}">', idx)
    (dst / "index.html").write_text(idx)
    sw = (dst / "sw.js").read_text()
    (dst / "sw.js").write_text(re.sub(r'const VERSION = "[^"]*";', f'const VERSION = "{version}";', sw))
    data = dst / "assets" / "data.js"
    data.write_text(data.read_text() + f'\nexport const __e2eBuild = "{tag}";\n')
    app = dst / "assets" / "app.js"
    app.write_text(f'import {{ __e2eBuild }} from "./data.js?v={rev}";\nwindow.__e2eBuild = __e2eBuild;\n'
                   + app.read_text())
    subprocess.run([sys.executable, str(ROOT / "scripts" / "bump_asset_version.py"), "--front", str(dst)],
                   check=True, capture_output=True)


class Handler(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        # Pas de 304 sur la date (résolution 1 s : N et N+1 sont écrits dans la même
        # seconde). En prod, nginx revalide par ETag (taille + date), différent entre versions.
        del self.headers["If-Modified-Since"]
        super().do_GET()

    def translate_path(self, path):
        self.directory = str(STATE["root"])
        return super().translate_path(path)

    def end_headers(self):
        p = self.path.split("?")[0]
        if p == "/version.json":
            self.send_header("Cache-Control", "no-store")
        elif p in ("/", "/index.html", "/sw.js", "/assets/app-version.js", "/assets/config.js"):
            self.send_header("Cache-Control", "no-cache, must-revalidate")
        elif p.startswith("/assets/") and re.search(r"\.(js|mjs|css|woff2?|svg|png)$", p):
            self.send_header("Cache-Control", "public, max-age=31536000, immutable")
        else:
            self.send_header("Cache-Control", "no-cache, must-revalidate")
        super().end_headers()

    def log_message(self, *a):
        pass


STANDALONE = """
Object.defineProperty(navigator, 'standalone', { get: () => true });
const _mm = window.matchMedia.bind(window);
window.matchMedia = (q) => /display-mode:\\s*standalone/.test(q)
  ? { matches: true, media: q, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }
  : _mm(q);
"""

# Mémorise, juste avant le rechargement, l'état des enregistrements (sessionStorage survit).
BEFORE_UNLOAD = """(rev) => {
  window.addEventListener('beforeunload', () => {
    try {
      sessionStorage.setItem('e2e_unload', JSON.stringify({
        pending: (window.bonSync && window.bonSync.pendingSaves) || 0,
        build: window.__e2eBuild }));
    } catch (e) {}
  });
}"""

def scenario(p, name, browser_type, extra, base, builds):
    print(f"[{name}]")
    STATE["root"] = builds["N"]
    b = browser_type.launch()
    ctx = b.new_context(viewport={"width": 393, "height": 852}, is_mobile=True, has_touch=True,
                        service_workers="allow", locale="fr-FR", **extra)
    ctx.add_init_script(STANDALONE)
    page = ctx.new_page()
    errors: list[str] = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    try:
        url = f"{base}/index.html?demo=1&screen=today&role=chauffeur&theme=clair"
        page.goto(url, wait_until="load")
        page.wait_for_function("() => window.__bonBooted === true", timeout=15000)
        page.wait_for_function("() => navigator.serviceWorker && navigator.serviceWorker.ready.then(() => true)",
                               timeout=15000)
        # Le SW prend la main (clients.claim) : on attend qu'il contrôle la page.
        page.wait_for_function("() => !!navigator.serviceWorker.controller", timeout=15000)
        page.wait_for_timeout(1500)  # vérifications de démarrage terminées
        check(page.evaluate("() => window.__e2eBuild") == "N", f"{name}: app ouverte en N, SW actif")
        page.evaluate("() => { window.__e2eSameDoc = 1; }")
        page.evaluate(BEFORE_UNLOAD, builds["revN"])

        # Saisie en cours (champ actif) dans la quantité d'une ligne du tour.
        qty = page.locator("#tours-list .ligne-row[data-ligne-id] .f-ligne-quantite").first
        qty.click()
        qty.fill("")
        qty.type("7,5")

        # Déploiement de N+1 + vérification de version déclenchée (focus fenêtre).
        STATE["root"] = builds["N1"]
        page.evaluate("() => window.bonAppVersion && window.bonAppVersion.forceCheck()")
        page.wait_for_timeout(3000)
        same = page.evaluate("() => window.__e2eSameDoc === 1")
        check(same, f"{name}: pas de rechargement pendant la saisie (champ actif)")

        # Sortie du champ -> enregistrement puis rechargement unique vers N+1.
        with page.expect_navigation(timeout=20000):
            page.evaluate("() => document.activeElement && document.activeElement.blur()")
        page.wait_for_function("() => window.__bonBooted === true", timeout=15000)
        info = json.loads(page.evaluate("() => sessionStorage.getItem('e2e_unload') || '{}'"))
        check(info.get("pending") == 0, f"{name}: aucun enregistrement en attente au rechargement ({info})")
        check(page.evaluate("() => window.__e2eBuild") == "N1", f"{name}: N+1 démarrée, modules cohérents")
        ver = page.evaluate("() => document.querySelector('meta[name=app-version]').content")
        check(ver.endswith("-e2eN1"), f"{name}: version affichée N+1 ({ver})")
        visible = page.evaluate("() => !!document.querySelector('#tours-list .tour-card')")
        check(visible, f"{name}: écran affiché (pas de page blanche)")
        check(page.evaluate("() => sessionStorage.getItem('bon_blank_recovered')") is None,
              f"{name}: garde-fou anti page blanche non déclenché")
        page.screenshot(path=str(OUT / f"beta382-{name}-apres-maj.png"))
        check(not errors, f"{name}: aucune erreur JS {errors}")
    except Exception as exc:  # noqa: BLE001
        failures.append(f"{name}: exception {exc}")
        print("  !!", exc)
        page.screenshot(path=str(OUT / f"beta382-{name}-maj-ECHEC.png"))
    finally:
        ctx.close()

    # Sans service worker : seul le cache HTTP (modules « immutable ») entre en jeu.
    STATE["root"] = builds["N"]
    ctx = b.new_context(viewport={"width": 393, "height": 852}, service_workers="block", **extra)
    page = ctx.new_page()
    try:
        page.goto(f"{base}/index.html?demo=1&screen=today&role=chauffeur", wait_until="load")
        page.wait_for_function("() => window.__bonBooted === true", timeout=15000)
        STATE["root"] = builds["N1"]
        page.reload(wait_until="load")
        page.wait_for_function("() => window.__bonBooted === true", timeout=15000)
        check(page.evaluate("() => window.__e2eBuild") == "N1",
              f"{name}: sans SW, rechargement après déploiement -> N+1 cohérente (cache HTTP)")
    except Exception as exc:  # noqa: BLE001
        failures.append(f"{name}/sans-sw: exception {exc}")
        print("  !!", exc)
    finally:
        ctx.close()
        b.close()


def main() -> int:
    tmp = Path(tempfile.mkdtemp())
    builds = {"N": tmp / "N", "N1": tmp / "N1", "revN": "9001", "revN1": "9002"}
    make_build(builds["N"], "N", builds["revN"])
    make_build(builds["N1"], "N1", builds["revN1"])
    STATE["root"] = builds["N"]
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{srv.server_address[1]}"
    try:
        with sync_playwright() as p:
            if WHICH in ("all", "chromium"):
                scenario(p, "chromium", p.chromium, {}, base, builds)
            if WHICH in ("all", "webkit"):
                scenario(p, "webkit-iphone", p.webkit, {"user_agent": IOS_UA}, base, builds)
    finally:
        srv.shutdown()
        shutil.rmtree(tmp, ignore_errors=True)
    if failures:
        print("beta.38.2 mise à jour KO :")
        for f in failures:
            print("  -", f)
        return 1
    print("OK : beta.38.2 mise à jour N -> N+1 sans page blanche ni perte de saisie (Chromium + WebKit).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
