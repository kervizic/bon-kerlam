/*
 * Sources de la visionneuse unique dans bon-kerlam (08/12/2026) : construit les éléments
 * { id, name, load, title, thumb, blob, deletable } pour chaque endroit branché. Léger : n'importe
 * PAS la visionneuse (chargée à la demande, cf. viewer-lazy.tsx).
 */
import { docTitle, type DocRow } from "@/lib/logic/doc-store";
import { fetchBlob } from "@/lib/file-delivery";
import type { ViewerItem } from "./viewer-types";

const SIDES = [
  ["recto", "Recto"],
  ["verso", "Verso"],
] as const;

/** Nom de fichier lisible et sûr : « Permis de conduire - Recto.jpg ». */
export function fileNameOf(base: string, ext: string): string {
  const clean = base.replace(/[\\/:*?"<>|]+/g, "_").trim() || "document";
  return `${clean}.${ext || "bin"}`;
}

const extOfPath = (p: string) => (/\.([a-z0-9]+)$/i.exec(p)?.[1] ?? "").toLowerCase();

/**
 * Document du chauffeur : un élément par face présente (recto, verso). `files` : octets déjà en
 * mémoire (cache hors ligne de « Mes documents ») ; sinon `fetchSigned` (bureau, admin) charge
 * l'original par URL signée, lue par fetch, jamais ouverte.
 */
export function docViewerItems(
  doc: DocRow & { files?: Record<string, Blob | undefined> },
  fetchSigned?: (path: string) => Promise<string | null>,
): ViewerItem[] {
  const titre = docTitle(doc);
  return SIDES.flatMap(([side, label]) => {
    const path = doc[`${side}_path`];
    if (typeof path !== "string" || !path) return [];
    const local = doc.files?.[path] ?? null;
    return [
      {
        id: `${doc.id ?? "doc"}:${side}`,
        name: fileNameOf(`${titre} - ${label}`, extOfPath(path)),
        title: `${titre} · ${label}`,
        blob: local,
        deletable: false,
        load: async () => local ?? (fetchSigned ? fetchBlob(await fetchSigned(path)) : null),
      },
    ];
  });
}
