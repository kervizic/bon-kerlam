/**
 * Appli de navigation (port de front/assets/app.js getNavApp / setNavApp /
 * buildNavUrl) : préférence LOCALE à l'appareil, repli sur le réglage du
 * chauffeur puis Google Maps.
 */
import { readStorage, writeStorage } from "./safe-storage";
import { STORAGE } from "./storage-keys";

export type NavApp = "google_maps" | "waze" | "apple_plans";

export const NAV_APP_OPTIONS: ReadonlyArray<{ value: NavApp; label: string }> = [
  { value: "google_maps", label: "Google Maps" },
  { value: "waze", label: "Waze" },
  { value: "apple_plans", label: "Plans (Apple)" },
];

export function getNavApp(chauffeurNavApp?: string | null): string {
  return readStorage(STORAGE.local.navApp) || chauffeurNavApp || "google_maps";
}

export function setNavApp(v: NavApp): void {
  writeStorage(STORAGE.local.navApp, v);
}

export function buildNavUrl(lat: number, lon: number, navApp = getNavApp()): string {
  if (navApp === "waze") return `https://waze.com/ul?ll=${lat},${lon}&navigate=yes`;
  if (navApp === "apple_plans") return `https://maps.apple.com/?daddr=${lat},${lon}`;
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}`;
}

/** Lien de navigation d'un site : null (lien caché) sans coordonnées. */
export function siteNavUrl(site: { lat?: number | null; lon?: number | null } | null | undefined, navApp?: string): string | null {
  if (!site || site.lat == null || site.lon == null) return null;
  return buildNavUrl(site.lat, site.lon, navApp);
}
