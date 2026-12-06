/* Remplaçant de demo-data.ts dans le build de PRODUCTION (vite.config.ts) :
 * aucune fausse donnée n'est embarquée ; ces valeurs ne sont jamais lues
 * (isDemoMode() est toujours faux en production). */
export const todayIso = () => { throw new Error("démo absente du build de production"); };
export const CAMIONS = undefined;
export const CHAUFFEURS = undefined;
export const CLIENTS = undefined;
export const CONTACTS = undefined;
export const PROJETS = undefined;
export const SITES = undefined;
export const SITE_SOCIETES = undefined;
export const DOUBLONS_SITES = undefined;
export const CLIENT_ADRESSES = undefined;
export const ARTICLES = undefined;
export const MATERIELS = undefined;
export const PRESTATIONS = undefined;
export const UTILISATEURS = undefined;
export const REGLAGES = undefined;
export const LETTRES_VOITURE = undefined;
export const TOURS = undefined;
export const TOUR_LIGNES = undefined;
export const LV_PRESTATIONS = undefined;
export const nextId = () => { throw new Error("démo absente du build de production"); };
export const cloneSeed = () => { throw new Error("démo absente du build de production"); };
export const DEMO_PROFILE = undefined;
export const DEMO_CHAUFFEUR = undefined;
export const DEMO_PDF_B64 = undefined;
export const DEMO_ADDRESS_SUGGESTIONS = undefined;
