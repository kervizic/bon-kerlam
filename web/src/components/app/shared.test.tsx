import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createUpdateScheduler, consumeJustUpdated, markBusy, isCalmMoment } from "@/lib/app-update";
import { deriveSyncState, resetSyncStatus, setOnline, setQueueLength, trackSave, getSyncSnapshot } from "@/lib/sync-status";
import { BrandButton } from "./brand-button";
import { confirm, ConfirmHost, dismissConfirm } from "./confirm";
import { FormField, DEFAULT_MISSING_TEXT } from "./form-field";
import { InfoPopover } from "./info-popover";
import { SyncBadge } from "./sync-badge";

afterEach(() => {
  resetSyncStatus(true);
  dismissConfirm();
});

describe("BrandButton (contour, règle Manu 06/12/2026)", () => {
  it("garde le Button @fluid, style contour : bord et texte --brand-outline, jamais de fond orange plein", () => {
    render(<BrandButton>Nouvelle lettre</BrandButton>);
    const b = screen.getByRole("button", { name: "Nouvelle lettre" });
    expect(b.className).toContain("btn-principal");
    expect(b.className).toContain("border-[color:var(--brand-outline)]");
    expect(b.className).toContain("text-[color:var(--brand-outline)]");
    expect(b.className).not.toContain("btn-brand");
    expect(b.className).not.toContain("text-background");
    expect(b.className).not.toMatch(/text-white/);
  });
});

describe("FormField (libellé au-dessus, manquant en rouge)", () => {
  it("relie libellé et contrôle, signale le manquant", () => {
    render(
      <FormField label="Camion" missing required>
        {(p) => <input {...p} />}
      </FormField>,
    );
    const input = screen.getByLabelText("Camion");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(input.getAttribute("aria-required")).toBe("true");
    expect(screen.getByText(DEFAULT_MISSING_TEXT)).toBeTruthy();
  });
  it("sans manque : pas d'aria-invalid", () => {
    render(<FormField label="Client">{(p) => <input {...p} />}</FormField>);
    expect(screen.getByLabelText("Client").getAttribute("aria-invalid")).toBeNull();
  });
});

describe("InfoPopover ⓘ", () => {
  it("bouton nommé, s'ouvre au clic", async () => {
    render(<InfoPopover label="PTAC">Poids total autorisé en charge.</InfoPopover>);
    const btn = screen.getByRole("button", { name: "Aide : PTAC" });
    fireEvent.click(btn);
    expect(await screen.findByText("Poids total autorisé en charge.")).toBeTruthy();
  });
});

describe("confirm() (AlertDialog)", () => {
  it("résout vrai sur l'action, faux sur la croix « Fermer » (Manu 09/12/2026)", async () => {
    render(<ConfirmHost />);
    let p!: Promise<boolean>;
    act(() => {
      p = confirm({ title: "Supprimer cette ligne ?", confirmLabel: "Supprimer", destructive: true });
    });
    expect(await screen.findByRole("alertdialog")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Supprimer" }));
    await expect(p).resolves.toBe(true);
    act(() => {
      p = confirm({ title: "Vider la corbeille ?" });
    });
    fireEvent.click(await screen.findByRole("button", { name: "Fermer" }));
    await expect(p).resolves.toBe(false);
  });
});

describe("synchro (badge)", () => {
  it("Enregistré / Envoi… / Hors ligne", async () => {
    render(<SyncBadge />);
    expect(screen.getByText("Enregistré")).toBeTruthy();
    let release!: () => void;
    const work = new Promise<void>((r) => (release = r));
    let tracked!: Promise<void>;
    act(() => {
      tracked = trackSave(work);
    });
    expect(screen.getByText("Envoi…")).toBeTruthy();
    await act(async () => {
      release();
      await tracked;
    });
    act(() => setOnline(false));
    expect(screen.getByText("Hors ligne")).toBeTruthy();
  });
  it("hors ligne prioritaire", () => {
    expect(deriveSyncState({ online: false, queueLength: 2, pendingSaves: 1 })).toBe("offline");
    expect(deriveSyncState({ online: true, queueLength: 0, pendingSaves: 0 })).toBe("saved");
  });
});

describe("mise à jour au moment calme (port de app-version.js)", () => {
  it("n'applique pas pendant une activité occupée ni avec une file non vide", () => {
    vi.useFakeTimers();
    const apply = vi.fn();
    const release = markBusy("signature");
    const s = createUpdateScheduler(apply, { isCalm: isCalmMoment, retryMs: 100 });
    s.request();
    vi.advanceTimersByTime(300);
    expect(apply).not.toHaveBeenCalled();
    release();
    setQueueLength(1);
    vi.advanceTimersByTime(300);
    expect(apply).not.toHaveBeenCalled();
    setQueueLength(0);
    vi.advanceTimersByTime(200);
    expect(apply).toHaveBeenCalledTimes(1);
    expect(consumeJustUpdated()).toBe(true);
    expect(consumeJustUpdated()).toBe(false);
    s.dispose();
    vi.useRealTimers();
    expect(getSyncSnapshot().queueLength).toBe(0);
  });
});
