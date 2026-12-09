import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RecapCard } from "./recap-cards";

describe("récapitulatif avant signature (écran)", () => {
  it("« Aller » retiré, « Retour » gardé (le PDF du worker n'est pas concerné)", () => {
    render(
      <RecapCard
        letter={{ id: 1, numero: "KER-1", statut: "en_cours", chauffeur_id: 1 } as never}
        recap={{
          lv: { numero: "KER-1" },
          tours: [
            { chargement_nom: "RFM Bondy", dechargement_nom: "Veolia - Noisy", sens_aff: "Aller", lignes: [] },
            { chargement_nom: "Veolia - Noisy", dechargement_nom: "RFM Bondy", sens_aff: "Retour", lignes: [] },
          ],
        }}
      />,
    );
    expect(screen.queryByText("Aller")).toBeNull();
    expect(screen.getByText("Retour")).toBeTruthy();
  });
});
