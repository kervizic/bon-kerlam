import { useEffect } from "react";
import { AppRouter } from "./app/router";
import { AutreEcranScreen } from "./features/auth/config-error-screen";
import { markBooted } from "./lib/app-update";
import { useEcranUnique } from "./lib/ecran-unique";

export function App() {
  // Premier rendu monté : l'appli a démarré, le garde-fou anti page blanche est désarmé.
  useEffect(() => markBooted(), []);
  // Un seul écran actif par téléphone (13/12/2026).
  const ecran = useEcranUnique();
  if (ecran.etat === "ailleurs") return <AutreEcranScreen onPrendre={ecran.prendre} />;
  return <AppRouter />;
}
