// @vitest-environment node
import { describe, expect, it } from "vitest";
import { deletionDoneText, describeSelectionDeletion, isSignable, lvRowTitle, plur, rowsForFilter, signatureManageState } from "./lv-list-logic";

const lv = (o: Record<string, unknown>) => ({ id: 1, numero: null, statut: "en_cours", date_etablissement: "2026-12-03", ...o }) as never;

describe("Mes lettres : règles de front/", () => {
  it("titre : numéro, sinon « Brouillon du JJ/MM — client »", () => {
    expect(lvRowTitle(lv({ numero: "KER-00042" }))).toBe("KER-00042");
    expect(lvRowTitle(lv({ expediteur: "Syneos" }))).toBe("Brouillon du 03/12 — Syneos");
    expect(lvRowTitle(lv({ date_etablissement: null }))).toBe("Brouillon");
    const refs = { projets: [{ id: 9, client_id: 4 }], clients: [{ id: 4, raison_sociale: "Veolia" }] };
    expect(lvRowTitle(lv({ projet_id: 9, expediteur: "x" }), refs)).toBe("Brouillon du 03/12 — Veolia");
  });
  it("signable / signature en cours", () => {
    expect(isSignable(lv({ statut: "signee" }))).toBe(false);
    expect(isSignable(lv({ signature_job_state: "recording" }))).toBe(false);
    expect(isSignable(lv({ statut: "envoyee", signature_mode: "par_mail" }))).toBe(false);
    expect(isSignable(lv({ signature_job_state: "failed" }))).toBe(true);
    expect(signatureManageState(lv({ signature_job_state: "recording" }))).toBe("recording");
    expect(signatureManageState(lv({ statut: "envoyee", signature_mode: "par_mail" }))).toBe("mail");
    expect(signatureManageState(lv({}))).toBeNull();
  });
  it("plan de suppression : corbeille / annulée / signée intouchée, accords", () => {
    const p = describeSelectionDeletion([lv({ id: 1 }), lv({ id: 2, numero: "KER-1" }), lv({ id: 3, numero: "KER-2", statut: "signee" })]);
    expect(p.text).toBe("1 brouillon → corbeille, 1 lettre → annulée (1 lettre signée non modifiée)");
    expect(p.needsMotif).toBe(true);
    expect(describeSelectionDeletion([lv({ statut: "signee", numero: "K" })]).actionable).toBe(false);
    expect(describeSelectionDeletion([lv({ numero: "A" }), lv({ numero: "B" })]).text).toBe("2 lettres → annulées");
    expect(deletionDoneText({ corbeille: 2, annulee: 1 })).toBe("2 brouillons mis à la corbeille, 1 lettre annulée.");
    expect(deletionDoneText({})).toBe("Rien à supprimer.");
    expect(plur(1, "lettre", "lettres")).toBe("1 lettre");
  });
  it("filtres : non signées par défaut, signées à part, annulées masquées, 60 max", () => {
    const data = [lv({ statut: "signee" }), lv({ statut: "annulee" }), ...Array.from({ length: 70 }, () => lv({}))];
    expect(rowsForFilter(data, "a-signer")).toHaveLength(60);
    expect(rowsForFilter(data, "signees")).toHaveLength(1);
  });
});
