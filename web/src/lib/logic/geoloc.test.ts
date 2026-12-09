/* geoloc.test.ts - demande de position (Manu 09/12/2026 : « il m'affiche ça après la prise
 * sans me demander de débloquer le gps »). Codes d'erreur, aucun délai qui coupe l'invite,
 * aucun état « refusé » mémorisé, aide du seul appareil utilisé. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  aideRefusPosition,
  demanderPosition,
  messageEchecPosition,
  positionObtenue,
  raisonGeo,
  __resetGeoSession,
} from "./geoloc";

type Ok = (p: GeolocationPosition) => void;
type Ko = (e: GeolocationPositionError) => void;
let appels: Array<{ ok: Ok; ko: Ko; options?: PositionOptions }> = [];

function installerGeo() {
  appels = [];
  Object.defineProperty(navigator, "geolocation", {
    configurable: true,
    value: {
      getCurrentPosition: (ok: Ok, ko: Ko, options?: PositionOptions) =>
        appels.push({ ok, ko, options }),
    },
  });
}
const position = {
  coords: { latitude: 48.85, longitude: 2.35, accuracy: 12 },
  timestamp: Date.now(),
} as GeolocationPosition;
const erreur = (code: number) =>
  ({ code, message: "" }) as GeolocationPositionError;

describe("geoloc", () => {
  beforeEach(() => {
    __resetGeoSession();
    installerGeo();
  });
  afterEach(() => vi.useRealTimers());

  it("raisonGeo : 1 refus, 2 indisponible, 3 délai", () => {
    expect(raisonGeo(1)).toBe("refus");
    expect(raisonGeo(2)).toBe("indisponible");
    expect(raisonGeo(3)).toBe("delai");
    expect(raisonGeo(undefined)).toBe("indisponible");
  });

  it("position reçue : ok, et mémorisée pour la session (photos suivantes sans attente)", async () => {
    expect(positionObtenue()).toBe(false);
    const r = demanderPosition();
    appels[0]!.ok(position);
    expect(await r).toEqual({
      ok: true,
      pos: { lat: 48.85, lng: 2.35, accuracy: 12 },
    });
    expect(positionObtenue()).toBe(true);
  });

  it("appel SYNCHRONE dans le geste, haute précision", () => {
    void demanderPosition(20_000);
    expect(appels).toHaveLength(1);
    expect(appels[0]!.options).toMatchObject({
      enableHighAccuracy: true,
      timeout: 20_000,
    });
  });

  it.each([
    [1, "refus"],
    [2, "indisponible"],
    [3, "delai"],
  ] as const)(
    "code %i : échec « %s », rien de mémorisé (on redemande la fois suivante)",
    async (code, raison) => {
      const r = demanderPosition();
      appels[0]!.ko(erreur(code));
      expect(await r).toEqual({ ok: false, raison });
      expect(positionObtenue()).toBe(false);
      void demanderPosition();
      expect(appels).toHaveLength(2);
    },
  );

  it("une réponse à l'invite après 30 s n'est PAS coupée (plus de délai de secours de 8,5 s)", async () => {
    vi.useFakeTimers();
    const r = demanderPosition(8000);
    await vi.advanceTimersByTimeAsync(30_000);
    appels[0]!.ok(position);
    expect(await r).toMatchObject({ ok: true });
  });

  it("navigateur sans géolocalisation : « absent »", async () => {
    Object.defineProperty(navigator, "geolocation", {
      configurable: true,
      value: undefined,
    });
    expect(await demanderPosition()).toEqual({ ok: false, raison: "absent" });
  });

  it("messages : indisponible et délai sont discrets, jamais « non autorisée »", () => {
    expect(messageEchecPosition("indisponible")).not.toMatch(/autoris/i);
    expect(messageEchecPosition("delai")).not.toMatch(/autoris/i);
    expect(messageEchecPosition("refus")).toBe("Position non autorisée.");
  });

  const IPHONE =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1";
  const ANDROID =
    "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36";
  const PC =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36";

  it("aide : le texte du SEUL appareil utilisé", () => {
    const tout = (a: ReturnType<typeof aideRefusPosition>) =>
      a.etapes.join(" ");
    const ios = aideRefusPosition(IPHONE, {
      maxTouchPoints: 5,
      standalone: false,
    });
    expect(ios.appareil).toBe("iPhone (Safari)");
    expect(tout(ios)).toContain("Sites web Safari");
    expect(tout(ios)).toContain("bon.kerlam.fr");
    expect(tout(ios)).not.toMatch(/Chrome|Android/);
    const iosApp = aideRefusPosition(IPHONE, {
      maxTouchPoints: 5,
      standalone: true,
    });
    expect(iosApp.appareil).toBe("iPhone (appli de l'écran d'accueil)");
    expect(tout(iosApp)).not.toMatch(/menu de la page/);
    const android = aideRefusPosition(ANDROID, { standalone: false });
    expect(android.appareil).toBe("Android (Chrome)");
    expect(tout(android)).not.toMatch(/Safari|iPhone/);
    const androidApp = aideRefusPosition(ANDROID, { standalone: true });
    expect(tout(androidApp)).toContain("Infos sur l'appli");
    const pc = aideRefusPosition(PC, {});
    expect(pc.appareil).toBe("Ordinateur");
    for (const a of [ios, iosApp, android, androidApp, pc])
      expect(tout(a)).not.toContain("—");
  });
});
