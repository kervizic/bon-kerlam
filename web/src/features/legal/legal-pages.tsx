/**
 * Pages annexes reconstruites (mêmes textes que front/conditions/ et
 * front/confidentialite/, tirets simples) : #/conditions et #/confidentialite,
 * accessibles sans connexion.
 */
import { KERLAM_ADRESSE } from "@/lib/kerlam";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { Logo } from "@/components/app/logo";
import { TYPO } from "@/lib/typo";

export type LegalPageId = "conditions" | "confidentialite";

export function legalPageFromHash(hash: string): LegalPageId | null {
  const id = hash.replace(/^#\/?/, "").replace(/\/$/, "");
  return id === "conditions" || id === "confidentialite" ? id : null;
}

const MAIL = <a href="mailto:contact@kerlam.fr">contact@kerlam.fr</a>;

function Shell({ title, children, other }: { title: string; children: ReactNode; other: { href: string; label: string } }) {
  return (
    <main id="main" className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-8 md:py-12">
      <a href="#/" className="flex items-center gap-1 self-start text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
        <ArrowLeft className="size-4" aria-hidden="true" />
        Retour à l'application
      </a>
      <Logo className="self-start text-3xl" />
      <article className="legal-doc flex flex-col gap-3 rounded-xl border bg-card p-5 text-sm leading-relaxed md:p-8 md:text-base [&_a]:underline [&_a]:underline-offset-4 [&_h2]:mt-4 [&_h2]:text-base [&_h2]:font-semibold [&_li]:ml-5 [&_li]:list-disc [&_td]:border [&_td]:p-2 [&_td]:align-top [&_th]:border [&_th]:p-2 [&_th]:text-left">
        <h1 className={TYPO.titrePage}>{title}</h1>
        <p className="text-muted-foreground">Applications KERLAM (bon.kerlam.fr et services associés) - mise à jour le 11 novembre 2026</p>
        {children}
      </article>
      <nav aria-label="Liens utiles" className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
        <a href="#/" className="text-muted-foreground underline underline-offset-4 hover:text-foreground">
          Application
        </a>
        <a href="/installer/" className="text-muted-foreground underline underline-offset-4 hover:text-foreground">
          Installer l'appli
        </a>
        <a href={other.href} className="text-muted-foreground underline underline-offset-4 hover:text-foreground">
          {other.label}
        </a>
      </nav>
    </main>
  );
}

export function ConditionsPage() {
  return (
    <Shell title="Conditions d'utilisation" other={{ href: "#/confidentialite", label: "Confidentialité" }}>
      <h2>Objet</h2>
      <p>Ces conditions encadrent l'utilisation des applications de KERLAM, SARL, {KERLAM_ADRESSE} (contact : {MAIL}). L'application bon.kerlam.fr sert à établir, consulter et faire signer les lettres de voiture des transports réalisés par KERLAM.</p>
      <h2>Accès</h2>
      <p>L'accès est réservé aux personnes autorisées par KERLAM : salariés, dirigeants, et contacts des clients pour la signature des documents qui les concernent. Chaque accès est personnel. La connexion se fait avec un compte Google ou par un code envoyé par e-mail. KERLAM peut suspendre ou retirer un accès à tout moment, notamment au départ d'un salarié.</p>
      <h2>Engagements de l'utilisateur</h2>
      <ul>
        <li>Saisir des informations exactes et à jour, en particulier sur les lettres de voiture (lieux, marchandises, quantités, horaires), qui ont une valeur réglementaire.</li>
        <li>Garder ses moyens de connexion confidentiels et prévenir KERLAM en cas de perte ou de vol du téléphone.</li>
        <li>Utiliser l'application uniquement dans le cadre de son activité pour KERLAM.</li>
      </ul>
      <h2>Signature électronique</h2>
      <p>Les lettres de voiture peuvent être signées électroniquement, sur place ou par e-mail, au moyen du service de signature de KERLAM (sign.kerlam.fr). Le signataire reconnaît que sa signature électronique l'engage comme une signature manuscrite sur le document signé.</p>
      <h2>Disponibilité</h2>
      <p>KERLAM s'efforce d'assurer le bon fonctionnement de l'application, sans garantie de disponibilité permanente. Les saisies faites sans réseau sont conservées sur l'appareil et envoyées dès le retour de la connexion. En cas d'indisponibilité, la lettre de voiture papier reste utilisable.</p>
      <h2>Données personnelles</h2>
      <p>
        Le traitement des données est décrit dans la <a href="#/confidentialite">politique de confidentialité</a>.
      </p>
      <h2>Évolution des conditions</h2>
      <p>KERLAM peut modifier ces conditions. La version en vigueur est celle publiée sur cette page.</p>
      <h2>Droit applicable</h2>
      <p>Ces conditions sont soumises au droit français.</p>
    </Shell>
  );
}

const ROWS: [string, string, string][] = [
  ["Connexion aux applications", "Nom, adresse e-mail, identifiant de compte Google si la connexion Google est utilisée, codes de connexion envoyés par e-mail", "Exécution du contrat de travail ; intérêt légitime (sécurité)"],
  ["Lettres de voiture et transports", "Chauffeur, véhicule, dates et heures, lieux de chargement et de déchargement, nature et quantité des marchandises, heure et position GPS au départ de chaque tour", "Obligation légale (arrêté du 9 novembre 1999 relatif aux documents de transport) ; exécution des contrats clients"],
  ["Signature des lettres de voiture", "Nom et adresse e-mail du signataire client, signature, date et heure", "Exécution des contrats clients"],
  ["Conformité des conducteurs", "Permis de conduire, carte de qualification, carte conducteur, CACES, AIPR, dates de validité et copies", "Obligations légales du transporteur"],
  ["Traçabilité", "Journal des modifications (qui, quoi, quand)", "Intérêt légitime (preuve, sécurité)"],
];

export function ConfidentialitePage() {
  return (
    <Shell title="Politique de confidentialité" other={{ href: "#/conditions", label: "Conditions" }}>
      <h2>Responsable du traitement</h2>
      <p>KERLAM, SARL, {KERLAM_ADRESSE}, France. Contact : {MAIL}.</p>
      <h2>Personnes concernées</h2>
      <p>Les salariés et dirigeants de KERLAM qui utilisent les applications, et les contacts des clients de KERLAM (personnes qui signent les lettres de voiture).</p>
      <h2>Données traitées et finalités</h2>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse">
          <thead>
            <tr>
              <th scope="col">Finalité</th>
              <th scope="col">Données</th>
              <th scope="col">Base légale</th>
            </tr>
          </thead>
          <tbody>
            {ROWS.map(([a, b, c]) => (
              <tr key={a}>
                <td>{a}</td>
                <td>{b}</td>
                <td>{c}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>La position GPS est enregistrée uniquement au moment où le chauffeur déclare un départ, crée un lieu ou fait signer un document. Il n'y a aucun suivi continu des déplacements.</p>
      <p>La connexion avec Google sert uniquement à vérifier l'identité : seuls le nom, l'adresse e-mail et l'identifiant du compte sont utilisés. Aucune autre donnée du compte Google n'est consultée.</p>
      <h2>Destinataires</h2>
      <ul>
        <li>Le personnel habilité de KERLAM (bureau et chauffeurs, selon leurs droits).</li>
        <li>Les clients concernés par une prestation, pour les lettres de voiture qui les concernent.</li>
        <li>Les autorités de contrôle des transports, sur demande.</li>
        <li>Les sous-traitants techniques : OVHcloud (hébergement et stockage, France) et Google (service de connexion, pour les utilisateurs qui choisissent la connexion Google).</li>
      </ul>
      <p>Les données ne sont ni vendues ni utilisées à des fins publicitaires.</p>
      <h2>Durées de conservation</h2>
      <ul>
        <li>Lettres de voiture : au moins 2 ans (obligation réglementaire), et jusqu'à 10 ans lorsqu'elles sont jointes à une facture (pièce comptable).</li>
        <li>Documents des conducteurs : pendant la durée d'emploi, puis supprimés au départ du salarié.</li>
        <li>Comptes utilisateurs : pendant la durée d'emploi ou de la relation commerciale.</li>
        <li>Sauvegardes : 30 jours.</li>
      </ul>
      <h2>Sécurité</h2>
      <p>Les données sont hébergées en France, chiffrées lors des échanges (HTTPS) et accessibles uniquement aux personnes autorisées, selon leur rôle.</p>
      <h2>Vos droits</h2>
      <p>
        Vous disposez d'un droit d'accès, de rectification, d'effacement, de limitation et d'opposition, dans les limites des obligations légales de conservation. Pour les exercer : {MAIL}. Vous pouvez aussi adresser une réclamation à la CNIL (<a href="https://www.cnil.fr">www.cnil.fr</a>).
      </p>
      <p>
        Voir aussi les <a href="#/conditions">conditions d'utilisation</a>.
      </p>
    </Shell>
  );
}
