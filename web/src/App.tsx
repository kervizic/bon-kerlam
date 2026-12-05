import { useEffect } from "react";
import { AppRouter } from "./app/router";
import { markBooted } from "./lib/app-update";

export function App() {
  // Premier rendu monté : l'appli a démarré, le garde-fou anti page blanche est désarmé.
  useEffect(() => markBooted(), []);
  return <AppRouter />;
}
