// @vitest-environment node
import { describe, expect, it } from "vitest";
import { formatDistance, haversine } from "./lieu-sheet";

describe("distances (front/)", () => {
  it("haversine (R = 6 371 000 m) et format « m » / « km »", () => {
    const paris = { lat: 48.8566, lon: 2.3522 };
    const claye = { lat: 48.946, lon: 2.687 };
    const d = haversine(paris, claye);
    expect(d).toBeGreaterThan(26_000);
    expect(d).toBeLessThan(27_000);
    expect(formatDistance(850.4)).toBe("850 m");
    expect(formatDistance(26_412)).toBe("26.4 km");
    expect(haversine(paris, paris)).toBe(0);
  });
});
