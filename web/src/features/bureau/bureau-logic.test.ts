// @vitest-environment node
import { describe, expect, it } from "vitest";
import { alerteJours, dashboardAlertes, echeancePill, editableRoles, rolePrincipal, toggleRole } from "./bureau-logic";

const today = new Date(2026, 11, 5);

describe("règles bureau (front/ app.js)", () => {
  it("alerte_jours : réglage sinon 60", () => {
    expect(alerteJours([{ cle: "alerte_jours", valeur: "30" }])).toBe(30);
    expect(alerteJours([])).toBe(60);
  });
  it("pastille d'échéance : expiré / dans N j / date", () => {
    expect(echeancePill("2026-12-01", 60, today)).toEqual({ label: "Expiré (01/12/2026)", tone: "expired" });
    expect(echeancePill("2026-12-25", 60, today)).toEqual({ label: "Dans 20 j (25/12/2026)", tone: "soon" });
    expect(echeancePill("2027-06-01", 60, today)?.tone).toBe("ok");
    expect(echeancePill(null)).toBeNull();
  });
  it("alertes du tableau de bord : camions actifs et chauffeurs présents, triées", () => {
    const rows = dashboardAlertes(
      [
        { immatriculation: "AA-1", actif: true, ct_echeance: "2026-12-20", chrono_echeance: "2026-12-01" },
        { immatriculation: "BB-2", actif: false, ct_echeance: "2026-12-06", chrono_echeance: null },
      ],
      [
        { nom: "Parti", date_sortie: "2026-01-01", fco_echeance: "2026-12-06", carte_echeance: null },
        { nom: "Léa", date_sortie: null, fco_echeance: null, carte_echeance: "2026-12-10" },
      ],
      60,
      today,
    );
    expect(rows.map((r) => `${r.sujet}|${r.detail}|${r.j}`)).toEqual(["Camion AA-1|Chronotachygraphe|-4", "Léa|Carte conducteur|5", "Camion AA-1|Contrôle technique|15"]);
  });
  it("rôles : principal recalculé ; Admin modifiable seulement par un admin", () => {
    expect(rolePrincipal(["chauffeur", "bureau"])).toBe("bureau");
    expect(rolePrincipal([])).toBe("desactive");
    expect(editableRoles(["bureau"])).not.toContain("admin");
    expect(toggleRole(["bureau"], "admin", true, ["bureau"])).toBeNull();
    expect(toggleRole(["bureau"], "admin", true, ["bureau", "admin"])).toEqual(["bureau", "admin"]);
  });
});
