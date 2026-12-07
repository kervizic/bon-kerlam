// @vitest-environment node
import { describe, expect, it } from "vitest";
import { deletionDoneText, describeSelectionDeletion, isSignable, lvRowTitle, plur, rowsForFilter, signatureManageState } from "./lv-list-logic";

const lv = (o: Record<string, unknown>) => ({ id: 1, numero: null, statut: "en_cours", date_etablissement: "2026-12-03", ...o }) as never;

describe("Mes lettres : règles de front/", () => {
  it("titre : numéro ; sans numéro (bon hors ligne) « Bon du JJ/MM - client », jamais « Brouillon »", () => {
    expect(lvRowTitle(lv({ numero: "KER-00042" }))).toBe("KER-00042");
    expect(lvRowTitle(lv({ expediteur: "Syneos" }))).toBe("Bon du 03/12 - Syneos");
    expect(lvRowTitle(lv({ date_etablissement: null }))).toBe("Bon en attente de numéro");
    const refs = { projets: [{ id: 9, client_id: 4 }], clients: [{ id: 4, raison_sociale: "Veolia" }] };
    expect(lvRowTitle(lv({ projet_id: 9, expediteur: "x" }), refs)).toBe("Bon du 03/12 - Veolia");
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
  it("plan d'annulation (0041) : toute non signée annulée, signée intouchée, accords", () => {
    const p = describeSelectionDeletion([lv({ id: 1 }), lv({ id: 2, numero: "KER-1" }), lv({ id: 3, numero: "KER-2", statut: "signee" })]);
    expect(p.text).toBe("2 lettres seront annulées : numéro conservé, visible dans «\u00a0Annulées\u00a0». (1 lettre signée non modifiée)");
    expect(p.needsMotif).toBe(true);
    expect(describeSelectionDeletion([lv({ statut: "signee", numero: "K" })]).actionable).toBe(false);
    expect(describeSelectionDeletion([lv({ statut: "annulee", numero: "K" })]).actionable).toBe(false);
    expect(describeSelectionDeletion([lv({ numero: "A" })]).text).toBe("1 lettre sera annulée : numéro conservé, visible dans «\u00a0Annulées\u00a0».");
    expect(deletionDoneText({ annulee: 1, ignore_signee: 2 })).toBe("1 lettre annulée, 2 lettres signées non modifiées.");
    expect(deletionDoneText({})).toBe("Rien à annuler.");
    expect(plur(1, "lettre", "lettres")).toBe("1 lettre");
  });
  it("filtres : non signées par défaut, signées à part, annulées masquées, 60 max", () => {
    const data = [lv({ statut: "signee" }), lv({ statut: "annulee" }), ...Array.from({ length: 70 }, () => lv({}))];
    expect(rowsForFilter(data, "a-signer")).toHaveLength(60);
    expect(rowsForFilter(data, "signees")).toHaveLength(1);
  });
});
