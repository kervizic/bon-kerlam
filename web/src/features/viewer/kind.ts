// Repris tel quel de kertec.fr (app/src/features/viewer, 08/12/2026).
/*
 * Format d'affichage d'un fichier dans la visionneuse : décidé par l'extension du nom (les fichiers du
 * stockage n'ont pas toujours un type MIME fiable), puis par le type du blob en repli.
 */
export type ViewKind = "image" | "pdf" | "text" | "other";

const IMAGE = new Set(["jpg", "jpeg", "png", "gif", "webp", "bmp", "avif", "svg"]);
const TEXT = new Set(["txt", "csv", "xml", "json", "log", "kml", "gml", "geojson"]);

export function extOf(name: string): string {
  const m = /\.([a-z0-9]+)\s*$/i.exec(String(name || ""));
  return m ? m[1]!.toLowerCase() : "";
}

export function viewKind(name: string, mime?: string | null): ViewKind {
  const e = extOf(name);
  if (e === "pdf") return "pdf";
  if (IMAGE.has(e)) return "image";
  if (TEXT.has(e)) return "text";
  const m = String(mime ?? "").toLowerCase();
  if (m === "application/pdf") return "pdf";
  if (m.startsWith("image/") && m !== "image/heic" && m !== "image/heif") return "image";
  if (m.startsWith("text/") || m === "application/xml" || m === "application/json") return "text";
  return "other";
}

/** Texte lisible : XML réindenté, longueur bornée (fichier long = début + mention). */
export const TEXT_MAX_CHARS = 200_000;
export function formatText(raw: string, name: string): { text: string; truncated: boolean } {
  let t = raw.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const truncated = t.length > TEXT_MAX_CHARS;
  if (truncated) t = t.slice(0, TEXT_MAX_CHARS);
  if (extOf(name) === "xml" || /^\s*<\?xml|^\s*<[a-z]/i.test(t)) t = indentXml(t);
  return { text: t, truncated };
}

export function indentXml(xml: string): string {
  // Déjà indenté (plusieurs lignes) : on garde tel quel.
  if (xml.trim().split("\n").length > 3) return xml;
  const tokens = xml.replace(/>\s*</g, ">\n<").split("\n");
  let depth = 0;
  return tokens.map((tok) => {
    const t = tok.trim();
    if (/^<\/[^>]+>/.test(t)) depth = Math.max(0, depth - 1);
    const line = "  ".repeat(depth) + t;
    if (/^<[^!?/][^>]*>$/.test(t) && !t.endsWith("/>") && !/^<[^>]+>.*<\/[^>]+>$/.test(t)) depth++;
    return line;
  }).join("\n");
}
