import { describe, expect, it } from "vitest";
import type { LettreVoiture } from "@/lib/api/types";
import { linePhotos, type LinePhoto } from "./line-photos-store";

const photo = (o: Partial<LinePhoto>): LinePhoto => ({
  id: "p1", ligne_id: 1, lv_id: 1, tour_id: 1, type: "avant", taken_at: "", storage_path: "a/b/c.jpg", created_by: "marc@kerlam.fr", pending: false, ...o,
});

describe("photos par ligne : droits de suppression (front/)", () => {
  it("lettre signée : jamais de suppression", () => {
    linePhotos.setContext({ id: 1, statut: "signee" } as LettreVoiture, "marc@kerlam.fr");
    expect(linePhotos.canDelete(photo({ pending: true }))).toBe(false);
  });
  it("lettre non signée : photo en attente ou prise par l'utilisateur (casse ignorée)", () => {
    linePhotos.setContext({ id: 1, statut: "en_cours" } as LettreVoiture, "Marc@Kerlam.fr");
    expect(linePhotos.canDelete(photo({ pending: true, created_by: "autre@x.fr" }))).toBe(true);
    expect(linePhotos.canDelete(photo({}))).toBe(true);
    expect(linePhotos.canDelete(photo({ created_by: "autre@x.fr" }))).toBe(false);
  });
});
