import { afterEach, describe, expect, it } from "vitest";
import { startInputModality } from "./input-modality";

describe("mode de saisie", () => {
  let stop = () => {};
  afterEach(() => stop());

  it("pointeur au départ, clavier après Tab, pointeur après un toucher", () => {
    stop = startInputModality();
    const html = document.documentElement;
    expect(html.dataset.saisie).toBe("pointeur");
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab" }));
    expect(html.dataset.saisie).toBe("clavier");
    window.dispatchEvent(new Event("pointerdown"));
    expect(html.dataset.saisie).toBe("pointeur");
  });

  it("les flèches dans un champ ne passent pas en mode clavier", () => {
    stop = startInputModality();
    const input = document.createElement("input");
    document.body.append(input);
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }));
    expect(document.documentElement.dataset.saisie).toBe("pointeur");
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }));
    expect(document.documentElement.dataset.saisie).toBe("clavier");
    input.remove();
  });
});
