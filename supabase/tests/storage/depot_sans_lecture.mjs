/**
 * Pile de test (CI, storage-api de la production) : un dépôt fonctionne-t-il avec la SEULE
 * règle INSERT, sans règle de lecture, par le chemin exact de l'appli (storage-js,
 * `upload(..., { upsert: false })`) ? Préalable à la migration 0055 (originaux).
 * Usage : STORAGE_URL=http://127.0.0.1:5000 JWT_SECRET=... BUCKET=... node depot_sans_lecture.mjs
 * Sort en code 1 au premier écart.
 */
import { createHmac, randomUUID } from "node:crypto";
import { StorageClient } from "@supabase/storage-js";

const { STORAGE_URL, JWT_SECRET, BUCKET } = process.env;
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = (claims) => {
  const h = b64({ alg: "HS256", typ: "JWT" });
  const p = b64({ exp: Math.floor(Date.now() / 1000) + 600, ...claims });
  return `${h}.${p}.${createHmac("sha256", JWT_SECRET).update(`${h}.${p}`).digest("base64url")}`;
};
const client = (claims) => {
  const t = jwt(claims);
  return new StorageClient(STORAGE_URL, { Authorization: `Bearer ${t}`, apikey: t }).from(BUCKET);
};
const isDuplicate = (e) => !!e && (Number(e.status || e.statusCode || 0) === 409 || /duplicate|already exists/i.test(String(e.message || e.error || "")));
let ko = 0;
const verif = (ok, msg, detail) => {
  console.log(`${ok ? "OK " : "KO "} ${msg}${detail ? " : " + JSON.stringify(detail) : ""}`);
  if (!ok) ko++;
};

const user = client({ role: "authenticated", sub: randomUUID(), aud: "authenticated" });
const anon = client({ role: "anon" });
const service = client({ role: "service_role" });
const path = `u/1/${randomUUID()}/${randomUUID()}.jpg`;
const blob = new Blob([Buffer.from("ffd8ffe000104a46494600", "hex")], { type: "image/jpeg" });
const opts = { contentType: "image/jpeg", upsert: false, cacheControl: "31536000" };

const a = await user.upload(path, blob, opts);
verif(!a.error, "dépôt (authenticated, upsert false, INSERT seul)", a.error);
const b = await user.upload(path, blob, opts);
verif(!!b.error && isDuplicate(b.error), "redépôt du même chemin = doublon (409), compté comme succès", b.error);
const l = await user.list(path.split("/").slice(0, 3).join("/"));
verif(!l.error ? (l.data ?? []).length === 0 : true, "liste (authenticated) : rien de visible", l.error ?? l.data);
const d = await user.download(path);
verif(!!d.error, "lecture (authenticated) refusée", d.error?.message);
const s = await user.createSignedUrl(path, 60);
verif(!!s.error, "lien signé (authenticated) refusé", s.error?.message);
const n = await anon.upload(`u/1/${randomUUID()}/${randomUUID()}.jpg`, blob, opts);
verif(!!n.error && !isDuplicate(n.error), "dépôt anon refusé", n.error?.message);
const v = await service.download(path);
verif(!v.error && v.data && v.data.size > 0, "lecture technique (clé de service) : l'objet existe", v.error);
process.exit(ko ? 1 : 0);
