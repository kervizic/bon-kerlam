import { render, screen } from "@testing-library/react";
import { useReducedMotionConfig } from "motion/react";
import { describe, expect, it } from "vitest";
import { mockMatchMedia } from "@/test/match-media";
import { AppProviders } from "./providers";

function Probe() {
  return <span data-testid="reduced">{String(useReducedMotionConfig())}</span>;
}

describe("AppProviders", () => {
  it("respecte « réduire les animations » du système (MotionConfig reducedMotion=user)", () => {
    mockMatchMedia((q) => q.includes("prefers-reduced-motion"));
    render(
      <AppProviders>
        <Probe />
      </AppProviders>,
    );
    expect(screen.getByTestId("reduced").textContent).toBe("true");
  });
});
