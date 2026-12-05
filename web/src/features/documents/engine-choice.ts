/** Moteur de scanner : maison (port de front/ doc-scanner.js), cf. docs/DECISIONS.md. */
import { maisonEngine, type ScannerEngine } from "./scanner-engine";

export function activeEngine(): ScannerEngine {
  return maisonEngine;
}
