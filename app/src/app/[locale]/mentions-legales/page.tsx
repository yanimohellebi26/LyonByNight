import { ArrowLeft } from "lucide-react";
import { Link } from "@/i18n/navigation";

export const metadata = {
  title: "Mentions légales — Lyon Night Guide",
  description: "Mentions légales, politique de confidentialité et cookies du Lyon Night Guide.",
};

export default function MentionsLegalesPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 pb-24 pt-8 md:pt-10">
      <Link
        href="/"
        className="mb-6 flex min-h-9 items-center gap-1.5 underline underline-offset-4 hover:no-underline"
      >
        <ArrowLeft className="h-4 w-4" />
        Accueil
      </Link>

      <h1 className="mb-8 text-5xl md:text-6xl">Mentions légales</h1>

      <div className="space-y-9 text-lg leading-relaxed">
        <section>
          <h2 className="mb-3 text-3xl">1. Éditeur du site</h2>
          <p>
            Lyon Night Guide est un projet personnel à titre informatif. Les informations
            présentées (horaires, prix, contacts) sont fournies à titre indicatif et peuvent
            être inexactes ou périmées. Nous déclinons toute responsabilité quant à leur
            exactitude.
          </p>
        </section>

        <section>
          <h2 className="mb-3 text-3xl">2. Hébergement</h2>
          <p>
            Ce site est hébergé par <strong>Vercel Inc.</strong>,
            340 Pine Street, Suite 701, San Francisco, CA 94104, USA.
          </p>
        </section>

        <section>
          <h2 className="mb-3 text-3xl">3. Propriété intellectuelle</h2>
          <p>
            Les données des établissements sont issues de sources publiques. Les logos et
            marques mentionnés appartiennent à leurs propriétaires respectifs. Le code source
            de ce projet est à usage personnel.
          </p>
          <p className="mt-2">
            Les photos de quartiers viennent de Wikimedia Commons. Elles ont été recadrées,
            puis converties en trame de points ; ces versions gardent la licence de chaque
            photo, citée avec son auteur en bas de page. Le plan de Lyon est dessiné à partir
            des limites d&apos;arrondissements de l&apos;IGN (Admin Express) et des cours
            d&apos;eau d&apos;OpenStreetMap (licence ODbL).
          </p>
        </section>

        <section>
          <h2 className="mb-3 text-3xl">4. Données personnelles (RGPD)</h2>
          <p className="mb-2">
            Le guide se consulte sans compte. Un compte n&apos;est nécessaire que pour les
            groupes, les votes et la création d&apos;événements. Dans ce cas, sont enregistrés :
          </p>
          <ul className="mb-2 ml-4 list-disc space-y-1">
            <li>votre adresse e-mail et votre mot de passe (sous forme chiffrée) ;</li>
            <li>votre nom affiché, visible par les membres de vos groupes ;</li>
            <li>les groupes que vous créez ou rejoignez, vos sorties partagées et vos votes ;</li>
            <li>les événements que vous créez, qui sont publics.</li>
          </ul>
          <p className="mb-2">
            Ces données servent uniquement à faire fonctionner ces fonctions. Pour les
            consulter, les corriger ou les faire supprimer, voir la section Contact.
          </p>
          <p className="mb-2">
            Les messages envoyés à l&apos;assistant sont transmis à un fournisseur d&apos;IA
            (section 6) pour produire la réponse. Le site ne les enregistre pas. N&apos;y
            indiquez pas d&apos;informations personnelles. Votre adresse IP est gardée en
            mémoire vive, un jour au plus, pour limiter le nombre de questions.
          </p>
          <h3 className="mb-2 mt-5 text-2xl" id="sorties">Sorties par lien</h3>
          <p className="mb-2">
            Organiser une sortie ou y répondre ne demande ni compte, ni e-mail, ni numéro. Le
            site enregistre ce que vous écrivez (nom de la sortie, jours, lieux, mot), votre
            prénom ou surnom, votre réponse et vos votes. Toute personne qui a le lien peut
            les lire ; la page n&apos;est pas proposée aux moteurs de recherche.
          </p>
          <p className="mb-2">
            Chacun peut retirer sa réponse depuis l&apos;appareil qui l&apos;a donnée, et la
            personne qui organise peut supprimer la sortie à tout moment. Sinon, tout est
            effacé automatiquement 30 jours après la dernière date proposée ou retenue. Votre
            adresse IP est gardée en mémoire vive, un jour au plus, pour limiter les abus.
          </p>
          <p>
            La géolocalisation est utilisée uniquement dans votre navigateur pour calculer
            les distances.
          </p>
        </section>

        <section>
          <h2 className="mb-3 text-3xl">5. Cookies et stockage local</h2>
          <p className="mb-2">
            Voici tout ce que le site enregistre dans votre navigateur :
          </p>
          <ul className="ml-4 list-disc space-y-1">
            <li>
              <strong>lng-theme</strong> : mémorisation de votre
              préférence de thème (clair/sombre). Durée : illimitée.
            </li>
            <li>
              <strong>NEXT_LOCALE</strong> : cookie de langue
              (français ou anglais).
            </li>
            <li>
              Favoris, recherches récentes et refus d&apos;installer l&apos;application : ils
              restent dans votre navigateur jusqu&apos;à ce que vous les effaciez.
            </li>
            <li>
              <strong>lyon-night-sorties</strong> et <strong>lyon-night-prenom</strong> : les
              sorties que vous avez créées ou rejointes, avec les clés qui permettent de les
              modifier, et le dernier prénom saisi. Ils restent dans votre navigateur
              jusqu&apos;à ce que vous les effaciez.
            </li>
            <li>
              <strong>mapbox.eventData</strong> : identifiant
              aléatoire enregistré par Mapbox sur les pages qui affichent une carte, pour
              compter l&apos;usage de son service.
            </li>
            <li>
              Cookies de session Supabase : déposés seulement si vous vous connectez, ou en
              mode visiteur.
            </li>
          </ul>
          <p className="mt-2">
            Aucun cookie publicitaire ni de mesure d&apos;audience n&apos;est utilisé. Ce
            stockage sert aux fonctions que vous demandez : le site n&apos;affiche donc pas de
            bandeau de consentement.
          </p>
        </section>

        <section>
          <h2 className="mb-3 text-3xl">6. Services tiers</h2>
          <ul className="ml-4 list-disc space-y-1">
            <li>
              <strong>Mapbox</strong> — Cartographie interactive.
              Soumis à la{" "}
              <a
                href="https://www.mapbox.com/legal/privacy"
                className="underline underline-offset-2"
                target="_blank"
                rel="noopener noreferrer"
              >
                politique de confidentialité Mapbox
              </a>
              .
            </li>
            <li>
              <strong>Google</strong> (Gemini, par Google Cloud
              Vertex AI) — Assistant IA. Les messages envoyés à l&apos;assistant sont traités
              par Google selon sa{" "}
              <a
                href="https://cloud.google.com/terms/cloud-privacy-notice"
                className="underline underline-offset-2"
                target="_blank"
                rel="noopener noreferrer"
              >
                politique de confidentialité
              </a>
              .
            </li>
            <li>
              <strong>OpenAI</strong> — Assistant IA de secours,
              utilisé quand Gemini ne répond pas. Les messages sont alors traités selon sa{" "}
              <a
                href="https://openai.com/policies/privacy-policy"
                className="underline underline-offset-2"
                target="_blank"
                rel="noopener noreferrer"
              >
                politique de confidentialité
              </a>
              .
            </li>
            <li>
              <strong>Supabase</strong> — Base de données et
              connexion : comptes, profils, groupes, votes, événements créés et sorties par lien. Voir sa{" "}
              <a
                href="https://supabase.com/privacy"
                className="underline underline-offset-2"
                target="_blank"
                rel="noopener noreferrer"
              >
                politique de confidentialité
              </a>
              .
            </li>
          </ul>
        </section>

        <section>
          <h2 className="mb-3 text-3xl">7. Contact</h2>
          <p>
            Pour toute question, erreur ou demande de retrait d&apos;information concernant
            un établissement, vous pouvez contacter le site via GitHub.
          </p>
        </section>

        <p className="border-t pt-4 text-base text-muted-foreground">
          Dernière mise à jour : décembre 2026
        </p>
      </div>
    </div>
  );
}
