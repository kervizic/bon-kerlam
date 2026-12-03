import { describe, expect, it } from "vitest";
import { STORAGE } from "./storage-keys";
import { buildNavUrl, getNavApp, setNavApp, siteNavUrl } from "./nav-app";

describe("appli de navigation (parité front/)", () => {
  it("préférence locale, sinon réglage chauffeur, sinon Google Maps", () => {
    expect(getNavApp()).toBe("google_maps");
    expect(getNavApp("waze")).toBe("waze");
    setNavApp("apple_plans");
    expect(localStorage.getItem(STORAGE.local.navApp)).toBe("apple_plans");
    expect(getNavApp("waze")).toBe("apple_plans");
  });
  it("URL par appli", () => {
    expect(buildNavUrl(48.9, 2.7, "waze")).toBe("https://waze.com/ul?ll=48.9,2.7&navigate=yes");
    expect(buildNavUrl(48.9, 2.7, "apple_plans")).toBe("https://maps.apple.com/?daddr=48.9,2.7");
    expect(buildNavUrl(48.9, 2.7, "google_maps")).toBe("https://www.google.com/maps/dir/?api=1&destination=48.9,2.7");
  });
  it("lien caché sans coordonnées", () => {
    expect(siteNavUrl({ lat: null, lon: 2 })).toBeNull();
    expect(siteNavUrl(null)).toBeNull();
    expect(siteNavUrl({ lat: 1, lon: 2 }, "waze")).toContain("waze");
  });
});
