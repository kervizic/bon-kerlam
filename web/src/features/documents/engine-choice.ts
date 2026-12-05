/** Moteur de scanner retenu (cf. comparaison dans docs/SCANNER.md). */
import { maisonEngine, type ScannerEngine } from "./scanner-engine";

export function activeEngine(): ScannerEngine {
  return maisonEngine;
}
