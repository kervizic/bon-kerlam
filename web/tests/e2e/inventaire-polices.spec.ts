import { test } from "@playwright/test";
import { writeFileSync } from "node:fs";
import { SCREENS, screenUrl } from "./helpers/screens";

/** Inventaire des tailles de police rendues, par rôle : INV_OUT=/chemin.json (lecture seule). */
const OUT = process.env.INV_OUT;
test.describe("inventaire polices", () => {
  test.skip(!OUT, "INV_OUT non défini");
  test("relevé", async ({ page }, info) => {
    const res: Record<string, Record<string, number>> = {};
    const ecrans = [...SCREENS.filter((s) => !["connexion", "signature"].includes(s.name)), { name: "nouveau-bon", url: "#/mes-lv", ready: async (p: import("@playwright/test").Page) => { await p.getByRole("button", { name: "Nouvelle lettre de voiture" }).click(); await p.getByRole("region", { name: "En-tête de la lettre" }).waitFor(); } }];
    for (const s of ecrans) {
      await page.goto(screenUrl(s as never, "clair"));
      await s.ready(page);
      await page.waitForTimeout(300);
      const r = await page.evaluate(() => {
        const out: Record<string, number> = {};
        const role = (el: Element): string | null => {
          const t = el.tagName.toLowerCase();
          if (el.closest('nav[aria-label="Navigation rapide"]')) return "barre-du-bas";
          if (t === "h1") return "titre-page";
          if (t === "h2") return "titre-section";
          if (t === "h3") return "titre-carte";
          if (t === "h4") return "sous-titre";
          if (t === "label" || el.getAttribute("data-slot") === "field-label") return "libelle-champ";
          if (el.closest('[role="tab"]')) return "onglet";
          if (t === "button" || el.closest("button")) return el.closest("button")?.className.includes("brand-outline") ? "action-texte-orange" : "bouton";
          if (t === "input" || t === "select" || t === "textarea") return "champ";
          if (t === "dt") return "resume-terme";
          if (t === "dd") return "resume-valeur";
          if (t === "a") return "lien";
          return "texte";
        };
        for (const el of document.querySelectorAll("main *, nav *, input, select, textarea")) {
          const own = [...el.childNodes].some((n) => n.nodeType === 3 && (n.textContent ?? "").trim()) || ["INPUT", "SELECT", "TEXTAREA"].includes(el.tagName);
          if (!own) continue;
          const st = getComputedStyle(el);
          const r = el.getBoundingClientRect();
          if (!r.width || st.visibility === "hidden" || st.display === "none") continue;
          const k = `${role(el)} ${st.fontSize} ${st.fontWeight}`;
          out[k] = (out[k] ?? 0) + 1;
        }
        return out;
      });
      for (const [k, n] of Object.entries(r)) {
        res[k] ??= {};
        res[k][s.name] = n;
      }
    }
    writeFileSync(`${OUT}-${info.project.name}.json`, JSON.stringify(res, null, 1));
  });
});
