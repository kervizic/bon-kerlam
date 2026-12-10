// Repris de kertec.fr (app/src/features/viewer/viewer.test.ts) ; parties propres à DICT retirées.
import { describe, expect, it } from "vitest";
import { chooseDelivery } from "@/lib/file-delivery";
import { docViewerItems, fileNameOf } from "./sources";
import { formatText, indentXml, viewKind, TEXT_MAX_CHARS } from "./kind";
import { crc32, makeZip, uniqueNames } from "./zip";

describe("viewKind", () => {
  it("par extension puis par type", () => {
    expect(viewKind("a.PDF")).toBe("pdf");
    expect(viewKind("p.jpeg")).toBe("image");
    expect(viewKind("x.csv")).toBe("text");
    expect(viewKind("x.xml")).toBe("text");
    expect(viewKind("plan.docx")).toBe("other");
    expect(viewKind("archive.zip")).toBe("other");
    expect(viewKind("photo.heic", "image/heic")).toBe("other");
    expect(viewKind("sansext", "application/pdf")).toBe("pdf");
  });
});

describe("formatText", () => {
  it("XML sur une ligne réindenté", () => {
    expect(indentXml("<a><b>1</b><c/></a>")).toBe("<a>\n  <b>1</b>\n  <c/>\n</a>");
  });
  it("fichier long borné", () => {
    const r = formatText("x".repeat(TEXT_MAX_CHARS + 10), "a.txt");
    expect(r.truncated).toBe(true);
    expect(r.text.length).toBe(TEXT_MAX_CHARS);
  });
});

describe("zip", () => {
  it("CRC32 de référence", () => {
    expect(crc32(new TextEncoder().encode("123456789")).toString(16)).toBe("cbf43926");
  });
  it("noms uniques", () => {
    expect(uniqueNames(["a.pdf", "A.pdf", "b/c.pdf"])).toEqual(["a.pdf", "A (2).pdf", "b_c.pdf"]);
  });
  it("archive lisible : signatures, nombre d'entrées, contenu stocké", async () => {
    const z = new Uint8Array(await (await makeZip([{ name: "é.txt", blob: new Blob(["bonjour"]) }, { name: "b.txt", blob: new Blob(["x"]) }])).arrayBuffer());
    const v = new DataView(z.buffer);
    expect(v.getUint32(0, true)).toBe(0x04034b50);
    const end = z.length - 22;
    expect(v.getUint32(end, true)).toBe(0x06054b50);
    expect(v.getUint16(end + 10, true)).toBe(2);
    expect(new TextDecoder().decode(z.slice(30 + 6, 30 + 6 + 7))).toBe("bonjour");
  });
});

describe("remise d'un fichier (file-delivery)", () => {
  it("partage seulement avec blob + partage de fichiers, sinon téléchargement", () => {
    expect(chooseDelivery({ hasBlob: true, hasShare: true, canShareFiles: true, mobile: true })).toBe("share");
    expect(chooseDelivery({ hasBlob: true, hasShare: true, canShareFiles: true })).toBe("download");
    expect(chooseDelivery({ hasBlob: true, hasShare: true, canShareFiles: false })).toBe("download");
    expect(chooseDelivery({ hasBlob: true, hasShare: false, canShareFiles: true })).toBe("download");
  });
});

describe("sources bon-kerlam", () => {
  it("document : recto puis verso, nom d'origine lisible, jamais supprimable depuis la visionneuse", async () => {
    const recto = new Blob(["r"], { type: "image/jpeg" });
    const items = docViewerItems({ id: "d1", type: "permis", recto_path: "u/1/d1/a.jpg", verso_path: "u/1/d1/b.pdf", files: { "u/1/d1/a.jpg": recto } });
    expect(items.map((i) => i.id)).toEqual(["d1:recto", "d1:verso"]);
    expect(items.map((i) => i.name)).toEqual(["Permis de conduire - Recto.jpg", "Permis de conduire - Verso.pdf"]);
    expect(items.every((i) => i.deletable === false)).toBe(true);
    expect(await items[0]!.load()).toBe(recto);
    expect(await items[1]!.load()).toBeNull(); // hors ligne, pas de source distante
  });
  it("nom de fichier sûr", () => {
    expect(fileNameOf('a/b:c*"', "pdf")).toBe("a_b_c_.pdf");
  });
});
