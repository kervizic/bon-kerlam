// @vitest-environment node
import { describe, expect, it } from "vitest";
import { groupBySignataire, signatureBatches } from "./signature-group";

// Référentiel contacts : A (avec e-mail), B (avec e-mail), C (sans e-mail).
const CONTACTS = {
  10: { nom: "Contact A", email: "a@example.test" },
  20: { nom: "Contact B", email: "b@example.test" },
  30: { nom: "Contact C", email: "" },
};

// 5 lettres pour A, 1 pour B.
const LVS_A5_B1 = [
  { id: 1, numero: "KER-1", contact_id: 10 },
  { id: 2, numero: "KER-2", contact_id: 10 },
  { id: 3, numero: "KER-3", contact_id: 10 },
  { id: 4, numero: "KER-4", contact_id: 10 },
  { id: 5, numero: "KER-5", contact_id: 10 },
  { id: 6, numero: "KER-6", contact_id: 20 },
];

describe("signature-group", () => {
  it("groupBySignataire : 2 groupes (A=5, B=1)", () => {
    const { groups, sansContact } = groupBySignataire(LVS_A5_B1, CONTACTS);
    expect(sansContact.length).toBe(0);
    expect(groups.length).toBe(2);
    const a = groups.find((g) => g.contactId === 10);
    const b = groups.find((g) => g.contactId === 20);
    expect(a?.count).toBe(5);
    expect(a?.lvIds).toStrictEqual([1, 2, 3, 4, 5]);
    expect(a?.nom).toBe("Contact A");
    expect(a?.hasEmail).toBe(true);
    expect(b?.count).toBe(1);
    expect(b?.lvIds).toStrictEqual([6]);
  });

  it("groupBySignataire : lettre sans contact signalée", () => {
    const { groups, sansContact } = groupBySignataire(
      [{ id: 1, contact_id: 10 }, { id: 2, contact_id: null }],
      CONTACTS,
    );
    expect(groups.length).toBe(1);
    expect(sansContact.length).toBe(1);
    expect(sansContact[0].id).toBe(2);
  });

  it("groupBySignataire : contact sans e-mail -> hasEmail=false", () => {
    const { groups } = groupBySignataire([{ id: 9, contact_id: 30 }], CONTACTS);
    expect(groups[0].hasEmail).toBe(false);
  });

  it("présentiel : un seul signataire à la fois", () => {
    const { groups } = groupBySignataire(LVS_A5_B1, CONTACTS);
    // Cocher A et B en présentiel -> refus.
    const deux = signatureBatches(groups, "sur_place", [10, 20]);
    expect(deux.ok).toBe(false);
    expect(deux.reason).toMatch(/un seul signataire/i);
    // Cocher seulement A -> un lot de 5 lettres.
    const unA = signatureBatches(groups, "sur_place", [10]);
    expect(unA.ok).toBe(true);
    expect(unA.batches?.length).toBe(1);
    expect(unA.batches?.[0].lvIds).toStrictEqual([1, 2, 3, 4, 5]);
    // Cocher seulement B -> un lot de 1 lettre.
    const unB = signatureBatches(groups, "sur_place", [20]);
    expect(unB.ok).toBe(true);
    expect(unB.batches?.[0].lvIds).toStrictEqual([6]);
  });

  it("par mail : plusieurs signataires -> 2 lots", () => {
    const { groups } = groupBySignataire(LVS_A5_B1, CONTACTS);
    const r = signatureBatches(groups, "par_mail", [10, 20]);
    expect(r.ok).toBe(true);
    expect(r.batches?.length).toBe(2);
    const a = r.batches?.find((x) => x.contactId === 10);
    expect(a?.lvIds).toStrictEqual([1, 2, 3, 4, 5]);
    expect(a?.email).toBe("a@example.test");
  });

  it("signataire sans e-mail : refusé et signalé", () => {
    const { groups } = groupBySignataire([{ id: 9, contact_id: 30 }], CONTACTS);
    const r = signatureBatches(groups, "par_mail", [30]);
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/sans e-mail/i);
  });

  it("aucun signataire coché : refus", () => {
    const { groups } = groupBySignataire(LVS_A5_B1, CONTACTS);
    expect(signatureBatches(groups, "par_mail", []).ok).toBe(false);
  });
});
