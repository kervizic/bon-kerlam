import { TextAction } from "@/components/app/text-action";
import { SecondaryButton } from "@/components/app/secondary-button";
/**
 * Réglages (port de front/ #view-reglages, côté chauffeur et commun) : Mes
 * documents, thème Auto / Clair / Sombre (déplacé du pied du menu latéral),
 * appli de navigation, Face ID / clés de sécurité, installation, compte et
 * déconnexion confirmée, liens utiles. Les réglages bureau arrivent à l'étape 2b
 * (« Documenso » y deviendra « Signature électronique »).
 */
import { KeyRound, LogOut } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { confirm } from "@/components/app/confirm";
import { PageHeader } from "@/components/app/page-state";
import { RadioGroup, RadioItem } from "@/components/ui/radio-group";
import { isUserCancel } from "@/features/auth/auth-logic";
import { NAV_APP_OPTIONS, getNavApp, setNavApp, type NavApp } from "@/lib/nav-app";
import { notifyError, notifySuccess } from "@/lib/notify";
import { THEME_OPTIONS, useTheme } from "@/lib/theme";
import { useSession, type AuthApi } from "@/app/session";
import { formatDateFr } from "@/lib/format";
import { InstallSection } from "@/features/install/install-button";
import { ReglagesBureau } from "./reglages-bureau";
import { Checkbox } from "@/components/ui/checkbox";
import { setScannerEssai, useScannerEssaiInterrupteur } from "@/lib/scanner-essai";
import { TYPO } from "@/lib/typo";

function Section({ title, id, children, description }: { title: string; id: string; children: ReactNode; description?: string }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3 rounded-xl border bg-card p-4">
      <div>
        <h2 id={id} className={TYPO.titreSection}>
          {title}
        </h2>
        {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
      </div>
      {children}
    </section>
  );
}

interface PasskeyRow {
  id: string;
  friendly_name?: string | null;
  created_at?: string | null;
}

function PasskeysSection() {
  const { api } = useSession();
  const [authApi, setAuthApi] = useState<AuthApi | null>(null);
  const [items, setItems] = useState<PasskeyRow[]>([]);
  const [busy, setBusy] = useState(false);

  const refresh = async (a: AuthApi) => {
    try {
      setItems((await a.listPasskeys()) as PasskeyRow[]);
    } catch {
      setItems([]);
    }
  };

  useEffect(() => {
    void api().then((a) => {
      setAuthApi(a);
      if (a.webauthnSupported()) void refresh(a);
    });
  }, [api]);

  if (!authApi?.webauthnSupported()) return null;

  const add = async () => {
    setBusy(true);
    try {
      await authApi.registerPasskey();
      notifySuccess("Face ID activé.");
      await refresh(authApi);
    } catch (err) {
      if (!isUserCancel(err)) notifyError("Ajout impossible. Réessayez dans un instant.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (pk: PasskeyRow, label: string) => {
    if (!(await confirm({ title: `Supprimer « ${label} » ?`, confirmLabel: "Supprimer", destructive: true }))) return;
    try {
      await authApi.deletePasskey(pk.id);
      notifySuccess("Clé supprimée.");
      await refresh(authApi);
    } catch {
      notifyError("Suppression impossible. Réessayez dans un instant.");
    }
  };

  return (
    <Section id="reglages-passkeys" title="Face ID / clés de sécurité" description="Se connecter sans code, d'un regard ou d'une empreinte.">
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aucune clé enregistrée.</p>
      ) : (
        <ul className="flex flex-col divide-y">
          {items.map((pk) => {
            const label = (pk.friendly_name || "Appareil").trim();
            return (
              <li key={pk.id} className="flex items-center justify-between gap-3 py-2">
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{label}</span>
                  {pk.created_at && <span className="text-sm text-muted-foreground">ajoutée le {formatDateFr(pk.created_at)}</span>}
                </span>
                <SecondaryButton onClick={() => void remove(pk, label)}>
                  Supprimer
                </SecondaryButton>
              </li>
            );
          })}
        </ul>
      )}
      <SecondaryButton leadingIcon={KeyRound} className="self-start" loading={busy} onClick={() => void add()}>
        Ajouter Face ID / une clé
      </SecondaryButton>
    </Section>
  );
}

export function SettingsPage() {
  const { preference, setPreference } = useTheme();
  const [navApp, setNavAppState] = useState(getNavApp());
  const { profile, email, logout } = useSession();
  // Titre réservé aux lecteurs d'écran, chauffeur et bureau (Manu 10/12/2026 : le menu le dit déjà).

  const askLogout = async () => {
    const ok = await confirm({
      title: "Se déconnecter ?",
      description: "Vous devrez vous reconnecter (Face ID conservé). Une signature en cours sera fermée.",
      confirmLabel: "Se déconnecter",
      destructive: true,
    });
    if (ok) await logout();
  };

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <PageHeader title="Réglages" titleId="page-title" hideTitle />

      {/* Documents : onglet de la barre du bas (Manu 08/12/2026), plus ici. */}
      <Section id="reglages-theme" title="Thème" description="« Auto » suit le réglage clair / sombre du téléphone.">
        <RadioGroup aria-labelledby="reglages-theme" value={preference} onValueChange={(v) => setPreference(v as typeof preference)}>
          {THEME_OPTIONS.map((o, i) => (
            <RadioItem key={o.value} index={i} value={o.value} label={o.label} />
          ))}
        </RadioGroup>
      </Section>

      <Section id="reglages-nav" title="Application de navigation" description="Ouverte par le bouton d'itinéraire d'un site.">
        <RadioGroup
          aria-labelledby="reglages-nav"
          value={navApp}
          onValueChange={(v) => {
            setNavApp(v as NavApp);
            setNavAppState(v);
          }}
        >
          {NAV_APP_OPTIONS.map((o, i) => (
            <RadioItem key={o.value} index={i} value={o.value} label={o.label} />
          ))}
        </RadioGroup>
      </Section>

      <PasskeysSection />

      <ReglagesBureau />

      <ScannerEssaiSection />

      <InstallSection />

      <Section id="reglages-compte" title="Compte">
        <div>
          {profile?.nom && <p className="font-medium">{profile.nom}</p>}
          <p className="text-sm break-all text-muted-foreground">{profile?.email ?? email}</p>
        </div>
        <TextAction tone="danger"  icon={LogOut} className="self-start" onClick={() => void askLogout()}>
          Se déconnecter
        </TextAction>
      </Section>

      <nav aria-label="Liens utiles" className="flex flex-wrap gap-x-6 gap-y-2 px-1 pb-4 text-sm">
        {[
          ["Guide d'installation", "/installer/"],
          ["Confidentialité", "#/confidentialite"],
          ["Conditions", "#/conditions"],
          ["Licences", "/LICENSES-THIRD-PARTY.txt"],
        ].map(([label, href]) => (
          <a key={href} href={href} className="text-muted-foreground underline underline-offset-4 hover:text-foreground">
            {label}
          </a>
        ))}
      </nav>
    </div>
  );
}

/**
 * Essai du nouveau scanner (Manu 10/12/2026) : compte avec le rôle bureau seulement, éteint par
 * défaut, mémorisé sur cet appareil. Éteint : scanner actuel inchangé pour tout le monde.
 */
function ScannerEssaiSection() {
  const { profile } = useSession();
  const on = useScannerEssaiInterrupteur();
  if (!profile?.roles.includes("bureau")) return null;
  return (
    <Section id="reglages-scanner-essai" title="Nouveau scanner (essai)" description="Photo dans l'appli avec lampe si possible, coins détectés et déplaçables, zoom. Sur cet appareil seulement.">
      <label className="flex min-h-12 items-center gap-3">
        <Checkbox checked={on} onCheckedChange={(c) => setScannerEssai(c === true)} />
        Nouveau scanner (essai)
      </label>
    </Section>
  );
}
