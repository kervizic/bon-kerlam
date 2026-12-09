/*
 * Position du téléphone (photos, « Ici », « Près de moi »). Aligné sur KERTEC
 * (map.kertec.fr, features/cloture/geoloc.ts), après le retour de Manu sur iPhone le 09/12/2026 :
 * « Il m'affiche ça après la prise sans me demander de débloquer le gps ».
 *
 *  - La demande part TOUJOURS d'un toucher, et getCurrentPosition est appelé de façon
 *    synchrone dans ce geste : c'est ce qui fait apparaître l'invite de Safari.
 *  - Aucun délai de secours autour de l'invite : le `timeout` de l'API ne compte pas le temps
 *    passé à répondre à l'invite, un minuteur externe le comptait (ancien 8,5 s).
 *  - `navigator.permissions` n'est pas consulté : sur Safari iPhone il peut annoncer un état
 *    faux. Seul le résultat réel de getCurrentPosition fait foi (code 1 = refus).
 *  - Aucun état « refusé » mémorisé : chaque nouvelle photo redemande. Seule une position
 *    OBTENUE est retenue, en mémoire, le temps de la page ouverte.
 */
import { detectEnv } from "@/lib/logic/install-detect";

export interface Position {
  lat: number;
  lng: number;
  accuracy?: number | null;
}

/** refus = code 1 ; indisponible = code 2 ; delai = code 3 ; absent = pas d'API. */
export type GeoEchec = "refus" | "indisponible" | "delai" | "absent";
export type GeoResultat =
  { ok: true; pos: Position } | { ok: false; raison: GeoEchec };

/** Délai d'obtention d'une position, une fois l'autorisation donnée (comme KERTEC). */
export const GEO_TIMEOUT_MS = 20_000;

let obtenue = false;
/** Une position a été obtenue depuis l'ouverture de la page : l'autorisation est donnée. */
export const positionObtenue = () => obtenue;
/** Tests seulement. */
export const __resetGeoSession = () => void (obtenue = false);

export function raisonGeo(code: number | undefined): GeoEchec {
  if (code === 1) return "refus";
  if (code === 3) return "delai";
  return "indisponible";
}

/** Demande de position. À appeler DANS le geste (rien d'attendu avant l'appel). */
export function demanderPosition(
  timeoutMs = GEO_TIMEOUT_MS,
): Promise<GeoResultat> {
  if (typeof navigator === "undefined" || !navigator.geolocation)
    return Promise.resolve({ ok: false, raison: "absent" });
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (p) => {
        obtenue = true;
        resolve({
          ok: true,
          pos: {
            lat: p.coords.latitude,
            lng: p.coords.longitude,
            accuracy: p.coords.accuracy,
          },
        });
      },
      (e) => resolve({ ok: false, raison: raisonGeo(e?.code) }),
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 60_000 },
    );
  });
}

/** Message court d'un échec. Indisponible et délai : discret, jamais « non autorisée ». */
export function messageEchecPosition(raison: GeoEchec): string {
  switch (raison) {
    case "refus":
      return "Position non autorisée.";
    case "delai":
      return "La position met trop de temps à arriver.";
    case "absent":
      return "Position indisponible sur cet appareil.";
    default:
      return "Position indisponible pour le moment.";
  }
}

export interface AideRefus {
  appareil: string;
  etapes: string[];
}

const SITE = "bon.kerlam.fr";

/**
 * Comment rétablir la position après un refus, pour le SEUL appareil utilisé.
 * Libellés iPhone repris de KERTEC (vérifiés sur l'iPhone de Manu le 05/12/2026) ;
 * la ligne « Demander » permet de revoir l'invite.
 */
export function aideRefusPosition(
  ua: string,
  opts: { maxTouchPoints?: number; standalone?: boolean } = {},
): AideRefus {
  const env = detectEnv(ua, {
    maxTouchPoints: opts.maxTouchPoints ?? 0,
    standalone: !!opts.standalone,
  });
  const installee = !!opts.standalone;
  if (env.os === "ios" || env.os === "ipados") {
    const nom = env.os === "ios" ? "iPhone" : "iPad";
    const service =
      "Réglages › Confidentialité et sécurité › Service de localisation : activé, puis « Sites web Safari » › « Lorsque l'app est active ».";
    return installee
      ? {
          appareil: `${nom} (appli de l'écran d'accueil)`,
          etapes: [
            service,
            "Fermez complètement l'appli (balayez-la vers le haut), rouvrez-la, puis reprenez la photo : la question sera reposée.",
          ],
        }
      : {
          appareil: `${nom} (Safari)`,
          etapes: [
            service,
            `Dans Safari, menu de la page › « Réglages pour ${SITE} » › « Position » › « Demander » ou « Autoriser ».`,
          ],
        };
  }
  if (env.os === "android") {
    return installee
      ? {
          appareil: "Android (appli de l'écran d'accueil)",
          etapes: [
            "Appui long sur l'icône de l'appli › « Infos sur l'appli » › « Autorisations » › « Position » › « Autoriser ».",
            "Vérifiez que la localisation du téléphone est activée.",
          ],
        }
      : {
          appareil: "Android (Chrome)",
          etapes: [
            "Dans Chrome, « Plus » (les trois points) › « Paramètres du site » › « Position » › « Autoriser ».",
            "Vérifiez que la localisation du téléphone est activée.",
          ],
        };
  }
  return {
    appareil: "Ordinateur",
    etapes: [
      "Cliquez l'icône à gauche de l'adresse › « Position » › « Autoriser », puis rechargez la page.",
    ],
  };
}

/** Aide de l'appareil courant (navigateur). */
export function aideRefusIci(): AideRefus {
  if (typeof navigator === "undefined") return aideRefusPosition("");
  const standalone =
    (typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(display-mode: standalone)").matches) ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return aideRefusPosition(navigator.userAgent, {
    maxTouchPoints: navigator.maxTouchPoints ?? 0,
    standalone,
  });
}
