import { ArrowLeft } from "lucide-react";
import { Link } from "@/i18n/navigation";

export const metadata = {
  title: "Mentions légales — Lyon Night Guide",
  description: "Mentions légales, politique de confidentialité et cookies du Lyon Night Guide.",
};

export default function MentionsLegalesPage() {
  return (
    <div lang="fr" className="mx-auto max-w-3xl px-4 pb-24 pt-8 md:pt-10">
      <Link href="/" className="mb-6 flex min-h-9 items-center gap-1.5 underline underline-offset-4 hover:no-underline">
        <ArrowLeft className="h-4 w-4" />
        Accueil
      </Link>

      <h1 className="mb-8 text-5xl md:text-6xl">Mentions légales</h1>

      <div className="space-y-9 text-lg leading-relaxed">
        <section>
          <h2 className="mb-3 text-3xl">1. Éditeur du site</h2>
          <p>
            Lyon Night Guide est un projet personnel à titre informatif. Les informations présentées (horaires, prix,
            contacts) sont fournies à titre indicatif et peuvent être inexactes ou périmées. Nous déclinons toute
            responsabilité quant à leur exactitude.
          </p>
        </section>

        <section>
          <h2 className="mb-3 text-3xl">2. Hébergement</h2>
          <p>
            Ce site est hébergé par <strong>Vercel Inc.</strong>, 340 Pine Street, Suite 701, San Francisco, CA 94104,
            USA.
          </p>
        </section>

        <section>
          <h2 className="mb-3 text-3xl">3. Origine des données et propriété intellectuelle</h2>
          <p className="mb-2">Les adresses du guide sont réunies à partir de trois bases publiques :</p>
          <ul className="mb-2 ml-4 list-disc space-y-1" data-testid="data-sources">
            <li>
              © les contributeurs d&apos;OpenStreetMap, sous licence{" "}
              <a
                href="https://www.openstreetmap.org/copyright"
                className="underline underline-offset-2"
                target="_blank"
                rel="noopener noreferrer"
              >
                ODbL
              </a>{" "}
              ;
            </li>
            <li>
              ONLYLYON Tourisme et Congrès,{" "}
              <a
                href="https://www.etalab.gouv.fr/licence-ouverte-open-licence/"
                className="underline underline-offset-2"
                target="_blank"
                rel="noopener noreferrer"
              >
                Licence Ouverte 2.0
              </a>{" "}
              (par data.grandlyon.com) ;
            </li>
            <li>Insee, base SIRENE, Licence Ouverte 2.0.</li>
          </ul>
          <p>
            La base obtenue est elle-même disponible sous licence ODbL dans le dépôt du projet. Chaque fiche cite ses
            sources avec leur date, ainsi que les médias qui recommandent le lieu : seuls leur nom et le lien vers
            l&apos;article sont repris. Les prix marqués « indicatif » viennent d&apos;une liste plus ancienne et
            n&apos;ont pas été vérifiés depuis. Le site n&apos;enregistre ni note, ni avis, ni photo
            d&apos;établissement. Les marques citées appartiennent à leurs propriétaires. Le code source est sous
            licence MIT.
          </p>
          <p className="mt-2">
            Les photos de quartiers viennent de Wikimedia Commons. Elles ont été recadrées, puis converties en trame de
            points ; ces versions gardent la licence de chaque photo, citée avec son auteur en bas de page. Le plan de
            Lyon est dessiné à partir des limites d&apos;arrondissements de l&apos;IGN (Admin Express) et des cours
            d&apos;eau d&apos;OpenStreetMap (licence ODbL).
          </p>
          <p className="mt-2">
            L&apos;agenda reprend le titre, la date, le lieu et le prix des événements, avec un
            lien vers la page d&apos;origine. Les agendas de Villeurbanne sont publiés sous
            Licence Ouverte 2.0. Les informations du Crous de Lyon sont reprises sans but
            lucratif et sans leurs images. La liste des sources et la date de leur dernière
            lecture figurent en bas de l&apos;agenda. Un organisateur peut demander le retrait
            d&apos;un événement ou d&apos;une source.
          </p>
        </section>

        <section>
          <h2 className="mb-3 text-3xl">4. Données personnelles (RGPD)</h2>
          <p className="mb-2">
            Le guide se consulte sans compte. Un compte n&apos;est nécessaire que pour les groupes, les votes et la
            création d&apos;événements. Dans ce cas, sont enregistrés :
          </p>
          <ul className="mb-2 ml-4 list-disc space-y-1">
            <li>votre adresse e-mail et votre mot de passe (sous forme chiffrée) ;</li>
            <li>votre nom affiché, visible par les membres de vos groupes ;</li>
            <li>les groupes que vous créez ou rejoignez, vos sorties partagées et vos votes ;</li>
            <li>les événements que vous créez, qui sont publics.</li>
          </ul>
          <p className="mb-2">
            Ces données servent uniquement à faire fonctionner ces fonctions. Pour les consulter, les corriger ou les
            faire supprimer, voir la section Contact.
          </p>
          <p className="mb-2">
            Les messages envoyés à l&apos;assistant sont transmis à un fournisseur d&apos;IA (section 6) pour produire
            la réponse. Le site ne les enregistre pas. N&apos;y indiquez pas d&apos;informations personnelles. Votre
            adresse IP est gardée en mémoire vive, un jour au plus, pour limiter le nombre de questions.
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
            Votre position n&apos;est lue que si vous touchez « Près de moi ». Elle est arrondie à une centaine de
            mètres et sert à trier les adresses par distance : elle figure alors dans l&apos;adresse de la page et dans
            la demande envoyée au site, qui ne la met dans aucune base.
          </p>
        </section>

        <section>
          <h2 className="mb-3 text-3xl">5. Cookies et stockage local</h2>
          <p className="mb-2">Voici tout ce que le site enregistre dans votre navigateur :</p>
          <ul className="ml-4 list-disc space-y-1">
            <li>
              <strong>lng-theme</strong> : mémorisation de votre préférence de thème (clair/sombre). Durée : illimitée.
            </li>
            <li>
              <strong>NEXT_LOCALE</strong> : cookie de langue (français ou anglais).
            </li>
            <li>
              Favoris, recherches récentes et refus d&apos;installer l&apos;application : ils restent dans votre
              navigateur jusqu&apos;à ce que vous les effaciez.
            </li>
            <li>
              <strong>lyon-night-sorties</strong> et <strong>lyon-night-prenom</strong> : les sorties que vous avez
              créées ou rejointes, avec les clés qui permettent de les modifier, et le dernier prénom saisi. Ils restent
              dans votre navigateur jusqu&apos;à ce que vous les effaciez.
            </li>
            <li>
              <strong>mapbox.eventData</strong> : identifiant aléatoire enregistré par Mapbox sur les pages qui
              affichent une carte, pour compter l&apos;usage de son service.
            </li>
            <li>Cookies de session Supabase : déposés seulement si vous vous connectez, ou en mode visiteur.</li>
          </ul>
          <p className="mt-2">
            Aucun cookie publicitaire ni de mesure d&apos;audience n&apos;est utilisé. Ce stockage sert aux fonctions
            que vous demandez : le site n&apos;affiche donc pas de bandeau de consentement.
          </p>
        </section>

        <section>
          <h2 className="mb-3 text-3xl">6. Services tiers</h2>
          <ul className="ml-4 list-disc space-y-1">
            <li>
              <strong>Mapbox</strong> — Cartographie interactive. Soumis à la{" "}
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
              <strong>Google</strong> (Gemini, par Google Cloud Vertex AI) — Assistant IA. Les messages envoyés à
              l&apos;assistant sont traités par Google selon sa{" "}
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
              <strong>Google Maps</strong> : note et nombre d&apos;avis de certaines fiches, quand cette option est
              active. Ils sont demandés par notre serveur à l&apos;ouverture de la fiche, sans rien transmettre sur
              vous, et ne sont pas enregistrés. Les liens « Itinéraire » et « Voir les avis » ouvrent Google Maps,
              soumis aux{" "}
              <a
                href="https://policies.google.com/privacy"
                className="underline underline-offset-2"
                target="_blank"
                rel="noopener noreferrer"
              >
                règles de confidentialité de Google
              </a>
              .
            </li>
            <li>
              <strong>OpenAI</strong> — Assistant IA de secours, utilisé quand Gemini ne répond pas. Les messages sont
              alors traités selon sa{" "}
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
              <strong>Supabase</strong> — Base de données et connexion : comptes, profils, groupes, votes, événements
              créés et sorties par lien. Voir sa{" "}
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
            Pour toute question, erreur ou demande de retrait d&apos;information concernant un établissement, utilisez «
            Signaler une erreur » au bas de sa fiche, ou ouvrez une demande sur GitHub.
          </p>
        </section>

        <p className="border-t pt-4 text-base text-muted-foreground">Dernière mise à jour : décembre 2026</p>
      </div>
    </div>
  );
}
