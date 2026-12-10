/**
 * Correctif « Télécharger » (Manu 10/12/2026) : sur ordinateur, téléchargement direct ; feuille
 * de partage réservée au téléphone / à la tablette ; appareil inconnu = téléchargement.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { chooseDelivery, currentDeviceEnv, deliveryModeFiles, isMobileDevice, type DeviceEnv } from "./file-delivery";

const MAC_SAFARI = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15";
const WIN_CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const CHROMEOS = "Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const partage = { hasBlob: true, hasShare: true, canShareFiles: true };

describe("isMobileDevice (pure)", () => {
  it.each<[string, DeviceEnv, boolean]>([
    ["Mac (Macintosh, maxTouchPoints 0)", { userAgent: MAC_SAFARI, maxTouchPoints: 0 }, false],
    ["Windows / Chrome", { userAgent: WIN_CHROME, maxTouchPoints: 0 }, false],
    ["ChromeOS", { userAgent: CHROMEOS }, false],
    ["PC portable tactile (souris en principal)", { userAgent: WIN_CHROME, maxTouchPoints: 10, coarsePointer: false, noHover: false }, false],
    ["iPhone", { userAgent: IPHONE, maxTouchPoints: 5 }, true],
    ["Android", { userAgent: ANDROID, maxTouchPoints: 5 }, true],
    ["iPad (se présente en Macintosh, maxTouchPoints 5)", { userAgent: MAC_SAFARI, maxTouchPoints: 5 }, true],
    ["userAgentData.mobile", { userAgent: WIN_CHROME, uaDataMobile: true }, true],
    ["tablette sans signature : pointeur grossier + pas de survol", { userAgent: "X", coarsePointer: true, noHover: true }, true],
    ["information absente", {}, false],
  ])("%s", (_n, env, attendu) => {
    expect(isMobileDevice(env)).toBe(attendu);
  });
  it("environnement nul : ordinateur", () => {
    expect(isMobileDevice(null)).toBe(false);
    expect(isMobileDevice(undefined)).toBe(false);
  });
});

describe("chooseDelivery", () => {
  it("Mac + canShare vrai -> téléchargement", () => {
    expect(chooseDelivery({ ...partage, mobile: isMobileDevice({ userAgent: MAC_SAFARI, maxTouchPoints: 0 }) })).toBe("download");
  });
  it("Windows / Chrome + canShare vrai -> téléchargement", () => {
    expect(chooseDelivery({ ...partage, mobile: isMobileDevice({ userAgent: WIN_CHROME, maxTouchPoints: 0 }) })).toBe("download");
  });
  it("iPhone, Android, iPad -> partage", () => {
    for (const env of [{ userAgent: IPHONE }, { userAgent: ANDROID }, { userAgent: MAC_SAFARI, maxTouchPoints: 5 }])
      expect(chooseDelivery({ ...partage, mobile: isMobileDevice(env) })).toBe("share");
  });
  it("information « mobile » absente -> téléchargement", () => {
    expect(chooseDelivery(partage)).toBe("download");
  });
  it("mobile sans partage de fichiers, ou sans blob -> téléchargement", () => {
    expect(chooseDelivery({ ...partage, canShareFiles: false, mobile: true })).toBe("download");
    expect(chooseDelivery({ ...partage, hasShare: false, mobile: true })).toBe("download");
    expect(chooseDelivery({ ...partage, hasBlob: false, mobile: true })).toBe("download");
  });
});

describe("décision réelle (navigateur simulé)", () => {
  const nav = (ua: string, touch: number) => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue(ua);
    Object.defineProperty(navigator, "maxTouchPoints", { value: touch, configurable: true });
    Object.defineProperty(navigator, "share", { value: vi.fn(() => Promise.resolve()), configurable: true });
    Object.defineProperty(navigator, "canShare", { value: vi.fn(() => true), configurable: true });
  };
  afterEach(() => vi.restoreAllMocks());
  const fichiers = () => [new File(["a"], "a.pdf", { type: "application/pdf" }), new File(["b"], "b.jpg")];

  it("« tout télécharger » sur Mac (canShare vrai) : téléchargement, pas de feuille", () => {
    nav(MAC_SAFARI, 0);
    expect(currentDeviceEnv().userAgent).toBe(MAC_SAFARI);
    expect(deliveryModeFiles(fichiers())).toBe("download");
  });
  it("même chose sur iPad : feuille de partage", () => {
    nav(MAC_SAFARI, 5);
    expect(deliveryModeFiles(fichiers())).toBe("share");
  });
});
