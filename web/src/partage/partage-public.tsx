import { TYPO } from "@/lib/typo";
import { Etiquette } from "@/components/app/etiquette";
/**
 * Page publique « KERLAM - documents de <nom> » (Manu 09/12/2026) : sans compte,
 * sans appli ; liste type / échéance / valide ou périmé ; un toucher ouvre la
 * visionneuse de l'appli (affichage + téléchargement de l'original) ; après 1 h
 * ou arrêt du partage : « Lien expiré ».
 */
import { KERLAM_ADRESSE, KERLAM_SITE } from "@/lib/kerlam";
import { useEffect, useState } from "react";
import { Logo } from "@/components/app/logo";
import { LazyViewer } from "@/features/viewer/viewer-lazy";
import type { ViewerItem } from "@/features/viewer/viewer-types";
import { docTitle, expiryStatus, formatDateFr } from "@/lib/logic/doc-store";
import { chargerContenu, chargerFichier, ErreurPartage, type ContenuPartage, type DocPartage } from "./api";

/** Nom du document : titre donné par le serveur (documents d'entreprise / clients), sinon la
 *  liste unique des types (doc-store) ; « Autre » : son nom libre s'il est transmis. */
const nomDoc = (d: DocPartage) => d.titre || docTitle({ type: d.type, libelle: d.libelle ?? null });
/** Libellé d'une face : Recto / Verso ; page d'un album : « 2 / 3 ». */
const nomFace = (d: DocPartage, face: string) =>
  face === "recto" ? "Recto" : face === "verso" ? "Verso" : `${d.faces.findIndex((f) => f.face === face) + 1} / ${d.faces.length}`;

type Etat = { kind: "chargement" } | { kind: "ok"; contenu: ContenuPartage } | { kind: "erreur"; titre: string; texte: string };

function messageErreur(e: unknown): { titre: string; texte: string } {
  const s = e instanceof ErreurPartage ? e.statut : 0;
  if (s === 410) return { titre: "Lien expiré", texte: "Ce partage a pris fin. Demandez un nouveau lien au chauffeur." };
  if (s === 404) return { titre: "Lien inconnu", texte: "Vérifiez le lien ou demandez-en un nouveau au chauffeur." };
  if (s === 429) return { titre: "Trop de tentatives", texte: "Réessayez dans quelques minutes." };
  return { titre: "Documents indisponibles", texte: "Vérifiez la connexion puis rechargez la page." };
}

export function PartagePublic() {
  const jeton = decodeURIComponent(location.hash.replace(/^#/, ""));
  const [etat, setEtat] = useState<Etat>(jeton ? { kind: "chargement" } : { kind: "erreur", titre: "Lien incomplet", texte: "Le lien reçu est incomplet : ouvrez-le en entier." });
  const [ouvert, setOuvert] = useState<DocPartage | null>(null);
  const [dernier, setDernier] = useState<DocPartage | null>(null);

  useEffect(() => {
    if (!jeton) return;
    let vivant = true;
    chargerContenu(jeton).then(
      (contenu) => vivant && setEtat({ kind: "ok", contenu }),
      (e) => vivant && setEtat({ kind: "erreur", ...messageErreur(e) }),
    );
    return () => {
      vivant = false;
    };
  }, [jeton]);

  // Un autre lien ouvert dans le même onglet (seul le fragment change) : on recharge.
  useEffect(() => {
    const recharger = () => location.reload();
    window.addEventListener("hashchange", recharger);
    return () => window.removeEventListener("hashchange", recharger);
  }, []);

  useEffect(() => {
    if (etat.kind === "ok") document.title = `KERLAM - documents de ${etat.contenu.titulaire}`;
  }, [etat]);

  const montre = ouvert ?? dernier;
  const items: ViewerItem[] = montre
    ? montre.faces.map((f, i) => ({
        id: `${montre.id}:${f.face}`,
        name: `${nomDoc(montre)} - ${f.face === "recto" || f.face === "verso" ? f.face : i + 1}.${f.pdf ? "pdf" : "jpg"}`,
        title: `${nomDoc(montre)} · ${nomFace(montre, f.face)}`,
        deletable: false,
        load: async () => {
          try {
            return await chargerFichier(jeton, montre.id, f.face);
          } catch (e) {
            if (e instanceof ErreurPartage && e.statut === 410) setEtat({ kind: "erreur", ...messageErreur(e) });
            return null;
          }
        },
      }))
    : [];

  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col gap-4 px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-10">
      <Logo className="text-2xl" />
      {etat.kind === "chargement" && <p className="text-muted-foreground" role="status">Chargement des documents…</p>}
      {etat.kind === "erreur" && (
        <div role="alert" className="flex flex-col gap-2 rounded-xl border bg-card p-5">
          <h1 className={TYPO.titrePage}>{etat.titre}</h1>
          <p className="text-muted-foreground">{etat.texte}</p>
        </div>
      )}
      {etat.kind === "ok" && (
        <>
          <div className="flex flex-col gap-1">
            <h1 className={TYPO.titrePage}>Documents de {etat.contenu.titulaire}</h1>
            <p className="font-medium">Valable jusqu'à {etat.contenu.expire_hhmm}</p>
            <p className="text-sm text-muted-foreground">Touchez un document pour l'afficher et le télécharger.</p>
          </div>
          <ul className="flex flex-col gap-2" aria-label="Documents partagés">
            {etat.contenu.documents.map((d) => {
              const st = expiryStatus(d.expiration);
              return (
                <li key={d.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setDernier(d);
                      setOuvert(d);
                    }}
                    className="flex min-h-16 w-full items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--focus-ring)]"
                  >
                    <span className="min-w-0">
                      <span className="block font-medium">{nomDoc(d)}</span>
                      <span className="block text-sm text-muted-foreground">
                        {d.expiration ? `${st === "expired" ? "Expiré depuis le" : "Valable jusqu'au"} ${formatDateFr(d.expiration)}` : "Sans date de fin"}
                      </span>
                    </span>
                    <Etiquette ton={st === "expired" ? "alerte" : "ok"} className="shrink-0">
                      {st === "expired" ? "Périmé" : "Valide"}
                    </Etiquette>
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="text-sm text-muted-foreground">KERLAM - {KERLAM_ADRESSE} - {KERLAM_SITE}</p>
        </>
      )}
      <LazyViewer
        open={ouvert !== null}
        items={items}
        startId={montre ? `${montre.id}:${montre.faces[0]?.face ?? "recto"}` : null}
        title={montre ? nomDoc(montre) : "Document"}
        noun="document"
        zipName={montre ? nomDoc(montre) : "Documents"}
        onClose={() => setOuvert(null)}
      />
    </main>
  );
}
