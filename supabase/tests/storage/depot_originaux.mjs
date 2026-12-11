/**
 * Pile de test (CI, storage-api de la production), migration 0055 appliquée : stockage
 * « documents-originaux » par le chemin exact de l'appli (storage-js, upsert false).
 * Env : STORAGE_URL, JWT_SECRET, A (e-mail chauffeur A), BUREAU (e-mail bureau sans admin),
 * FACE_A (face actuelle de A), FACE_B (face de B), ANCIENNE_A (face remplacée de A).
 */
import { createHmac, randomUUID } from "node:crypto";
import { StorageClient } from "@supabase/storage-js";

const env = process.env;
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = (claims) => {
  const h = b64({ alg: "HS256", typ: "JWT" });
  const p = b64({ exp: Math.floor(Date.now() / 1000) + 600, aud: "authenticated", ...claims });
  return `${h}.${p}.${createHmac("sha256", env.JWT_SECRET).update(`${h}.${p}`).digest("base64url")}`;
};
const client = (claims) => {
  const t = jwt(claims);
  return new StorageClient(env.STORAGE_URL, { Authorization: `Bearer ${t}`, apikey: t }).from("documents-originaux");
};
const isDuplicate = (e) => !!e && (Number(e.statusCode || 0) === 409 || /duplicate|already exists/i.test(String(e.message || "")));
let ko = 0;
const verif = (ok, msg, detail) => {
  console.log(`${ok ? "OK " : "KO "} ${msg}${detail ? " : " + JSON.stringify(detail) : ""}`);
  if (!ok) ko++;
};
const a = client({ role: "authenticated", email: env.A, sub: randomUUID() });
const bureau = client({ role: "authenticated", email: env.BUREAU, sub: randomUUID() });
const anon = client({ role: "anon" });
const service = client({ role: "service_role" });
const blob = new Blob([Buffer.from("ffd8ffe000104a46494600", "hex")], { type: "image/jpeg" });
const opts = { contentType: "image/jpeg", upsert: false, cacheControl: "31536000" };

let r = await a.upload(env.FACE_A, blob, opts);
verif(!r.error, "chauffeur A : original de sa face actuelle déposé", r.error);
r = await a.upload(env.FACE_A, blob, opts);
verif(isDuplicate(r.error), "chauffeur A : redépôt = doublon (409)", r.error);
r = await a.upload(env.FACE_B, blob, opts);
verif(!!r.error && !isDuplicate(r.error), "chauffeur A : face du chauffeur B refusée", r.error?.message);
r = await a.upload(env.ANCIENNE_A, blob, opts);
verif(!!r.error && !isDuplicate(r.error), "chauffeur A : face remplacée refusée", r.error?.message);
r = await anon.upload(env.FACE_A.replace(/[0-9a-f-]{36}\.jpg$/, `${randomUUID()}.jpg`), blob, opts);
verif(!!r.error && !isDuplicate(r.error), "anon : dépôt refusé", r.error?.message);
for (const [nom, c] of [["chauffeur A", a], ["bureau", bureau], ["anon", anon]]) {
  const l = await c.list(env.FACE_A.split("/").slice(0, 3).join("/"));
  verif(l.error || (l.data ?? []).length === 0, `${nom} : liste vide`, l.error?.message ?? l.data);
  const d = await c.download(env.FACE_A);
  verif(!!d.error, `${nom} : lecture refusée`, d.error?.message);
  const s = await c.createSignedUrl(env.FACE_A, 60);
  verif(!!s.error, `${nom} : lien signé refusé`, s.error?.message);
  const x = await c.remove([env.FACE_A]);
  verif(x.error || (x.data ?? []).length === 0, `${nom} : suppression sans effet`, x.error?.message ?? x.data);
}
const v = await service.download(env.FACE_A);
verif(!v.error && v.data && v.data.size > 0, "clé de service : l'original est bien là", v.error);
process.exit(ko ? 1 : 0);
