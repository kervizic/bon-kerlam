#!/usr/bin/env python3
"""beta.38.2 - version de build UNIQUE pour tous les modules / styles de l'appli.

Réécrit toutes les références à nos fichiers front/assets/*.js|*.css (index.html, imports
statiques et dynamiques des modules) avec `?v=<rev>` (rev de front/version.json). Exclut
vendor/ (bibliothèques tierces, versionnées à part) et les tests.

Pourquoi : nginx sert /assets/*.js en « immutable, 1 an ». Un module importé SANS version
(ou avec une version non bumpée) pouvait rester ancien dans le cache HTTP alors que app.js
était neuf -> erreur d'import -> page blanche après une mise à jour. Avec une version unique
changée à chaque release, toutes les URL changent ensemble : jamais de mélange N / N+1.

Usage : python3 scripts/bump_asset_version.py [--check] [--front DIR]
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

FRONT = Path(__file__).resolve().parents[1] / "front"
if "--front" in sys.argv:  # e2e : build de test dans un autre dossier
    FRONT = Path(sys.argv[sys.argv.index("--front") + 1]).resolve()
REF = re.compile(
    r"""(?P<pre>["'(])(?P<path>(?:\./|/assets/)(?!vendor/)[A-Za-z0-9_-]+\.(?:m?js|css))"""
    r"""(?:\?v=[^"')\s]*)?(?P<post>["')])"""
)


def files() -> list[Path]:
    out = [FRONT / "index.html"]
    out += [p for p in sorted((FRONT / "assets").glob("*.js")) if not p.name.endswith(".test.mjs")]
    return out


def main() -> int:
    rev = json.loads((FRONT / "version.json").read_text())["rev"]
    check = "--check" in sys.argv
    bad = []
    for f in files():
        s = f.read_text(encoding="utf-8")
        n = REF.sub(lambda m: f"{m['pre']}{m['path']}?v={rev}{m['post']}", s)
        if n != s:
            if check:
                for m in REF.finditer(s):
                    if not s[m.end("path"):m.end()].startswith(f"?v={rev}"):
                        bad.append(f"{f.relative_to(FRONT)}: {m['path']}")
            else:
                f.write_text(n, encoding="utf-8")
                print("mis à jour :", f.relative_to(FRONT))
    if check:
        if bad:
            print(f"Références sans ?v={rev} (lancer scripts/bump_asset_version.py) :")
            for b in bad:
                print("  -", b)
            return 1
        print(f"OK : toutes les références front portent ?v={rev}.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
