import { SecondaryButton } from "@/components/app/secondary-button";
/**
 * Connexion (port de front/ : #screen-login, app.js wirePasskeyLogin /
 * wireEmailOtpLogin). Ordre décidé par Manu : Face ID / clé d'accès quand
 * l'appareil le permet, puis code par mail, puis Google. UNE seule action mise
 * en avant (bouton marque) : Face ID si disponible, sinon le code par mail
 * (point M6 de l'audit). Mêmes mécanismes serveur que front/.
 */
import { TextAction } from "@/components/app/text-action";
import { BackAction } from "@/components/app/back-action";
import { InstallButton } from "@/features/install/install-button";
import { KeyRound, Mail, RotateCw } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { BrandButton } from "@/components/app/brand-button";
import { FormField } from "@/components/app/form-field";
import { Logo } from "@/components/app/logo";
import { Input } from "@/components/ui/input";
import { readConfig } from "@/lib/api/config";
import { demoFaceIdDelai, demoFaceIdEnAttente, isDemoMode } from "@/lib/demo";
import { markBusy } from "@/lib/app-update";

/** Limite de temps de la demande Face ID (au-delà : bouton réactivé et message). */
export const FACE_ID_DELAI_MS = 60_000;
class DelaiDepasse extends Error {}
function avecDelai(travail: () => Promise<void>, ms: number): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    const t = setTimeout(() => reject(new DelaiDepasse("délai dépassé")), ms);
    travail().then(
      () => (clearTimeout(t), resolve()),
      (e: unknown) => (clearTimeout(t), reject(e)),
    );
  });
}
import { useSession, type AuthApi } from "@/app/session";
import { OfflineDocsButton } from "@/features/documents/offline-docs";
import { OTP_RESEND_SECONDS, otpErrorMessage, passkeyLoginErrorMessage } from "./auth-logic";
import { TYPO } from "@/lib/typo";

type Step = "choice" | "otp-request" | "otp-verify";

/** `?demo=1&faceid=1` : affiche l'option Face ID en démo (captures). */
function demoFaceId(): boolean {
  return isDemoMode() && ["1", "attente"].includes(new URLSearchParams(window.location.search).get("faceid") ?? "");
}

export function LoginScreen() {
  const { api, onOtpSignedIn } = useSession();
  const [authApi, setAuthApi] = useState<AuthApi | null>(null);
  const [step, setStep] = useState<Step>("choice");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const codeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let alive = true;
    api()
      .then((a) => alive && setAuthApi(a))
      .catch(() => alive && setError("Configuration de l'application indisponible. Contactez le bureau."));
    return () => {
      alive = false;
      if (timer.current) clearInterval(timer.current);
    };
  }, [api]);

  useEffect(() => {
    if (step === "otp-request") emailRef.current?.focus();
    if (step === "otp-verify") codeRef.current?.focus();
  }, [step]);

  const passkey = demoFaceId() || (authApi?.webauthnSupported() ?? false);
  const google = readConfig().GOOGLE_ENABLED !== false;

  const go = (next: Step) => {
    setError(null);
    setStep(next);
  };

  const startCountdown = () => {
    if (timer.current) clearInterval(timer.current);
    setCountdown(OTP_RESEND_SECONDS);
    timer.current = setInterval(() => {
      setCountdown((c) => {
        if (c <= 1 && timer.current) {
          clearInterval(timer.current);
          timer.current = null;
        }
        return Math.max(0, c - 1);
      });
    }, 1000);
  };

  const run = async (work: () => Promise<void>, onError: (err: unknown) => string) => {
    if (!authApi) return;
    setError(null);
    setBusy(true);
    // Connexion en cours (Face ID, code, Google) : aucune mise à jour de l'appli ne doit
    // recharger la page pendant ce temps (cause du blocage Face ID, 09/12/2026).
    const liberer = markBusy("connexion");
    try {
      await work();
    } catch (err) {
      setError(onError(err));
    } finally {
      liberer();
      setBusy(false);
    }
  };

  const sendCode = (e?: FormEvent) => {
    e?.preventDefault();
    const value = email.trim();
    if (!value) return;
    void run(async () => {
      await authApi!.sendEmailOtp(value);
      setCode("");
      go("otp-verify");
      startCountdown();
    }, otpErrorMessage);
  };

  const verify = (e: FormEvent) => {
    e.preventDefault();
    const value = code.trim();
    if (!value) return;
    void run(async () => {
      await authApi!.verifyEmailOtp(email.trim(), value);
      // onAuthStateChange ouvre la session ; on signale l'origine (offre Face ID).
      onOtpSignedIn();
    }, otpErrorMessage);
  };

  const passkeyLogin = () =>
    void run(
      () =>
        // Limite de temps : sans réponse de Face ID, bouton réactivé et message court.
        avecDelai(async () => {
          if (demoFaceIdEnAttente()) return new Promise<void>(() => {}); // fenêtre Face ID restée ouverte
          if (isDemoMode()) throw new Error("NotAllowedError");
          await authApi!.signInWithPasskey();
        }, demoFaceIdDelai() ?? FACE_ID_DELAI_MS),
      (err) => (err instanceof DelaiDepasse ? "Face ID n'a pas répondu. Réessayez." : passkeyLoginErrorMessage(err)),
    );

  return (
    <main id="main" className="flex min-h-svh flex-col items-center justify-between gap-8 px-6 pt-[max(3rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <div className="flex w-full max-w-sm flex-1 flex-col justify-center gap-8">
        <div className="flex flex-col items-center gap-2 text-center">
          <Logo className="text-[2.75rem]" />
          <h1 className={TYPO.titrePage}>Lettres de voiture</h1>
        </div>

        <div className="flex flex-col gap-3 rounded-xl border bg-card p-5">
          {step === "choice" && (
            <>
              <h2 className={TYPO.titreSection}>Connexion</h2>
              <OfflineDocsButton />
              {passkey && (
                <BrandButton leadingIcon={KeyRound} className="w-full" onClick={passkeyLogin} loading={busy} disabled={!authApi}>
                  Se connecter avec Face ID
                </BrandButton>
              )}
              {passkey ? (
                <SecondaryButton leadingIcon={Mail} className="w-full" onClick={() => go("otp-request")}>
                  Recevoir un code par mail
                </SecondaryButton>
              ) : (
                <BrandButton leadingIcon={Mail} className="w-full" onClick={() => go("otp-request")}>
                  Recevoir un code par mail
                </BrandButton>
              )}
              {google && (
                <SecondaryButton
                  className="w-full"
                  disabled={!authApi}
                  onClick={() => void run(async () => void (await authApi!.signInWithGoogle()), otpErrorMessage)}
                >
                  Continuer avec Google
                </SecondaryButton>
              )}
            </>
          )}

          {step === "otp-request" && (
            <form className="flex flex-col gap-4" onSubmit={sendCode} noValidate>
              <h2 className={TYPO.titreSection}>Code par mail</h2>
              <FormField label="Adresse e-mail" required>
                {(p) => (
                  <Input
                    {...p}
                    ref={emailRef}
                    type="email"
                    autoComplete="email"
                    inputMode="email"
                    placeholder="prenom.nom@kerlam.fr"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                )}
              </FormField>
              <BrandButton type="submit" className="w-full" loading={busy} disabled={!email.trim()}>
                Recevoir le code
              </BrandButton>
              <BackAction onClick={() => go("choice")}>Retour</BackAction>
            </form>
          )}

          {step === "otp-verify" && (
            <form className="flex flex-col gap-4" onSubmit={verify} noValidate>
              <h2 className={TYPO.titreSection}>Saisir le code</h2>
              <p className="text-sm text-muted-foreground">Code envoyé à {email.trim()}</p>
              <FormField label="Code reçu par e-mail" required>
                {(p) => (
                  <Input
                    {...p}
                    ref={codeRef}
                    inputMode="numeric"
                    pattern="[0-9]*"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                  />
                )}
              </FormField>
              <BrandButton type="submit" className="w-full" loading={busy} disabled={!code.trim()}>
                Valider
              </BrandButton>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <BackAction className="ml-0" onClick={() => go("otp-request")}>
                  Changer d'adresse
                </BackAction>
                <TextAction icon={RotateCw} className="-mr-3" disabled={countdown > 0 || busy} onClick={() => sendCode()}>
                  {countdown > 0 ? `Renvoyer le code (${countdown} s)` : "Renvoyer le code"}
                </TextAction>
              </div>
            </form>
          )}

          {error && (
            <p role="alert" className="rounded-xl bg-status-expired-bg px-3 py-2 text-sm text-status-expired">
              {error}
            </p>
          )}
        </div>
      </div>

      <InstallButton variant="texte" />
      <nav aria-label="Liens utiles" className="flex gap-6 text-sm">
        <a className="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline" href="#/confidentialite">
          Confidentialité
        </a>
        <a className="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline" href="#/conditions">
          Conditions
        </a>
      </nav>
    </main>
  );
}
