// @vitest-environment node
import { describe, expect, it } from "vitest";
import { basculerEtat, deletionDoneText, describeSelectionDeletion, estASigner, isSignable, lireEtats, lvRowTitle, plur, rowsForEtats, rowsForFilter, signatureManageState } from "./lv-list-logic";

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

describe("états de la Liste (interrupteurs)", () => {
  const lv = (id: number, statut: string, date: string) => ({ id, numero: `KER-${id}`, statut, date_etablissement: date }) as never;
  it("lecture tolérante : défaut « À signer » seul", () => {
    expect(lireEtats(null)).toEqual(["a-signer"]);
    expect(lireEtats("pas du json")).toEqual(["a-signer"]);
    expect(lireEtats("[]")).toEqual(["a-signer"]);
    expect(lireEtats('["annulees","inconnu","a-signer"]')).toEqual(["a-signer", "annulees"]);
  });
  it("au moins un état reste allumé, ordre stable", () => {
    expect(basculerEtat(["a-signer"], "a-signer")).toEqual(["a-signer"]);
    expect(basculerEtat(["annulees"], "a-signer")).toEqual(["a-signer", "annulees"]);
    expect(basculerEtat(["a-signer", "signees"], "a-signer")).toEqual(["signees"]);
  });
  it("mélange par date, plus récente d'abord", () => {
    const data = [lv(1, "en_cours", "2026-12-08"), lv(2, "signee", "2026-12-09"), lv(3, "annulee", "2026-12-10")];
    const ann = [lv(4, "annulee", "2026-12-07")];
    expect(rowsForEtats(data, ann, ["a-signer"]).map((x: { id: number }) => x.id)).toEqual([1]);
    expect(rowsForEtats(data, ann, ["a-signer", "signees", "annulees"]).map((x: { id: number }) => x.id)).toEqual([2, 1, 4]);
  });
  it("à signer : ni signée ni annulée", () => {
    expect(estASigner(lv(1, "annulee", ""))).toBe(false);
    expect(estASigner(lv(1, "signee", ""))).toBe(false);
    expect(estASigner(lv(1, "en_cours", ""))).toBe(true);
  });
});
