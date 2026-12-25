import { CONTACT } from "@/lib/guide/links";
import { Link } from "@/i18n/navigation";

/** The legal notice in French; en.tsx says the same in English. */
export function MentionsFr() {
  return (
    <>
        <section>
          <h2 className="mb-3 text-3xl">1. Éditeur du site</h2>
          <p>
            Lyon Night Guide est un projet personnel et non commercial de <strong>Yani Mohellebi</strong>,
            qui l&apos;édite et répond de son contenu. Les informations présentées (horaires, prix,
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
            l&apos;article sont repris. Les prix des pintes et les happy hours sont relevés à la main sur la
            carte du bar ou dans OpenStreetMap, avec leur date. Le site n&apos;enregistre ni note ni avis. Quand une fiche a une photo,
            celle-ci est sous licence libre et son auteur est cité sur la page des{" "}
            <Link href="/photos" className="underline underline-offset-2">
              crédits
            </Link>
            . Les marques citées appartiennent à leurs propriétaires. Le code source est sous
            licence MIT.
          </p>
          <p className="mt-2">
            Les photos de quartiers viennent de Wikimedia Commons. Elles ont été recadrées et gardent chacune leur
            licence, citée avec l&apos;auteur en bas de page. Le plan de Lyon est dessiné à partir des limites
            d&apos;arrondissements de l&apos;IGN (Admin Express) et des cours d&apos;eau d&apos;OpenStreetMap (licence
            ODbL).
          </p>
          <p className="mt-2">
            L&apos;agenda reprend le titre, la date, le lieu et le prix des événements, avec un lien vers la page
            d&apos;origine. Les agendas de Villeurbanne sont publiés sous Licence Ouverte 2.0. Les informations du Crous
            de Lyon sont reprises sans but lucratif et sans leurs images. La liste des sources et la date de leur
            dernière lecture figurent en bas de l&apos;agenda. Un organisateur peut demander le retrait d&apos;un
            événement ou d&apos;une source.
          </p>
        </section>

        <section>
          <h2 className="mb-3 text-3xl">4. Données personnelles (RGPD)</h2>
          <p className="mb-2">
            Le responsable du traitement est Yani Mohellebi. Il répond par la page de contact (section 7) si vous voulez
            consulter, corriger ou effacer ce qui vous concerne. Vous pouvez aussi saisir la{" "}
            <a
              href="https://www.cnil.fr/fr/plaintes"
              className="underline underline-offset-2"
              target="_blank"
              rel="noopener noreferrer"
            >
              CNIL
            </a>
            .
          </p>
          <p className="mb-2">Le site n&apos;a pas de comptes : tout s&apos;utilise sans inscription.</p>
          {/* To take out, here and in en.tsx, once supabase/migrations/013_fin_des_comptes.sql has been run. */}
          <p className="mb-2">
            Une version précédente proposait des comptes et des groupes. Si vous en aviez un, votre adresse e-mail,
            votre nom affiché, vos groupes, vos votes et vos événements sont encore dans la base de données. Ils ne sont
            plus utilisés, et sont effacés si vous le demandez par la{" "}
            <a href={CONTACT} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
              page de contact
            </a>
            .
          </p>
          <p className="mb-2">
            Les messages envoyés à l&apos;assistant sont transmis à un fournisseur d&apos;IA (section 6) pour produire
            la réponse. Le site ne les enregistre pas. N&apos;y indiquez pas d&apos;informations personnelles. Votre
            adresse IP est gardée en mémoire vive, un jour au plus, pour limiter le nombre de questions.
          </p>
          <h3 className="mb-2 mt-5 text-2xl" id="sorties">
            Sorties par lien
          </h3>
          <p className="mb-2">
            Organiser une sortie ou y répondre ne demande ni compte, ni e-mail, ni numéro. Le site enregistre ce que
            vous écrivez (nom de la sortie, jours, lieux, mot), votre prénom ou surnom, votre réponse, vos votes, vos
            messages, ce que vous apportez et vos dépenses pour le groupe. Toute personne qui a le lien peut les lire ; la page n&apos;est pas proposée aux moteurs de recherche.
          </p>
          <p className="mb-2">
            La photo d&apos;un ticket de caisse est réduite dans votre navigateur, transmise à un fournisseur d&apos;IA
            (section 6) qui en lit les lignes, et le site ne l&apos;enregistre pas. Seuls les articles et le montant que
            vous validez sont gardés.
          </p>
          <p className="mb-2">
            Chacun peut retirer sa réponse depuis l&apos;appareil qui l&apos;a donnée ou avec son lien personnel ; si elle
            compte dans une dépense partagée, c&apos;est la personne qui organise qui la retire. Celle-ci peut aussi supprimer la sortie à tout moment. Sinon, tout est effacé automatiquement 30 jours après la dernière date
            proposée ou retenue. Votre adresse IP est gardée en mémoire vive, un jour au plus, pour limiter les abus.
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
              <strong>lyon-night-hors-ligne</strong> : l&apos;adresse, les horaires et le téléphone de vos favoris, pour
              les lire sans réseau. Cette copie disparaît quand vous retirez vos favoris.
            </li>
            <li>
              <strong>lyon-night-sorties</strong> et <strong>lyon-night-prenom</strong> : les sorties que vous avez
              créées ou rejointes, avec les clés qui permettent de les modifier, et le dernier prénom saisi. Ils restent
              dans votre navigateur jusqu&apos;à ce que vous les effaciez.
            </li>
            <li>
              Des fichiers du site, pour l&apos;afficher plus vite et prévenir quand vous êtes hors ligne : programmes,
              styles, icônes et page « Vous êtes hors ligne ». Le contenu des sorties, les pages que vous lisez et les
              réponses des autres sites n&apos;en font pas partie. Ces fichiers disparaissent quand vous effacez les
              données du site.
            </li>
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
              <strong>OpenFreeMap</strong> (fond de carte, d&apos;après OpenStreetMap) : votre navigateur lui demande
              les images de la carte, sans cookie ni compte. Voir sa{" "}
              <a
                href="https://openfreemap.org/privacy/"
                className="underline underline-offset-2"
                target="_blank"
                rel="noopener noreferrer"
              >
                politique de confidentialité
              </a>
              .
            </li>
            <li>
              <strong>Google</strong> (Gemini, par Google Cloud Vertex AI) : assistant IA. Les messages envoyés à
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
              <strong>OpenAI</strong> : assistant IA de secours, utilisé quand Gemini ne répond pas. Les messages sont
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
              <strong>Supabase</strong> : base de données des sorties par lien, et données des anciens comptes. Voir sa{" "}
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
            Pour une question, une erreur, le retrait d&apos;une information ou l&apos;effacement de vos données,
            écrivez par la{" "}
            <a href={CONTACT} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
              page de contact
            </a>
            . Aucun compte n&apos;est nécessaire.
          </p>
        </section>
    </>
  );
}
