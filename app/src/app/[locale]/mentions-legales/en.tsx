import type { ReactNode } from "react";
import { CONTACT } from "@/lib/guide/links";
import { Link } from "@/i18n/navigation";

function Out({ href, children }: { readonly href: string; readonly children: ReactNode }) {
  return (
    <a href={href} className="underline underline-offset-2" target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}

function Section({ title, children }: { readonly title: string; readonly children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-3 text-3xl">{title}</h2>
      {children}
    </section>
  );
}

const LICENCE = "https://www.etalab.gouv.fr/licence-ouverte-open-licence/";

/** The legal notice in English; fr.tsx says the same in French, and is the reference. */
export function MentionsEn() {
  return (
    <>
      <Section title="1. Who publishes this site">
        <p>
          Lyon Night Guide is a personal, non-commercial project by <strong>Yani Mohellebi</strong>, who
          publishes it and answers for its content. The information given (hours, prices, contacts) is indicative and
          may be wrong or out of date. We accept no liability for its accuracy.
        </p>
      </Section>

      <Section title="2. Hosting">
        <p>
          The site is hosted by <strong>Vercel Inc.</strong>, 340 Pine Street, Suite 701, San Francisco, CA 94104, USA.
        </p>
      </Section>

      <Section title="3. Origin of the data and intellectual property">
        <p className="mb-2">The places of the guide come from three public databases:</p>
        <ul className="mb-2 ml-4 list-disc space-y-1" data-testid="data-sources">
          <li>
            © OpenStreetMap contributors, under the <Out href="https://www.openstreetmap.org/copyright">ODbL</Out>;
          </li>
          <li>
            ONLYLYON Tourisme et Congrès, <Out href={LICENCE}>Licence Ouverte 2.0</Out> (through data.grandlyon.com);
          </li>
          <li>Insee, SIRENE register, Licence Ouverte 2.0.</li>
        </ul>
        <p>
          The resulting database is itself available under the ODbL in the repository of the project. Each place cites its
          sources with their date, and the media that recommend it: only their name and the link to the article are kept.
          The prices of pints and the happy hours are read by hand on the menu of the bar or in OpenStreetMap, with their
          date. The site stores no rating and no review. When a place has a photo, it is under a free licence and its
          author is named on the{" "}
          <Link href="/photos" className="underline underline-offset-2">
            credits page
          </Link>
          . Trademarks belong to their owners. The source code is under the MIT licence.
        </p>
        <p className="mt-2">
          The photos of the districts come from Wikimedia Commons. They were cropped and each keeps its licence, given with
          its author at the bottom of the page. The map of Lyon is drawn from the district limits of IGN (Admin Express)
          and the rivers of OpenStreetMap (ODbL).
        </p>
        <p className="mt-2">
          The agenda gives the title, date, place and price of events, with a link to the original page. The agendas of
          Villeurbanne are published under the Licence Ouverte 2.0. The information of the Crous de Lyon is used without
          profit and without its pictures. The sources and the date they were last read are listed at the bottom of the
          agenda. An organiser can ask for an event or a source to be removed.
        </p>
      </Section>

      <Section title="4. Personal data (GDPR)">
        <p className="mb-2">
          The data controller is Yani Mohellebi. Write through the contact page (section 7) to see, correct or erase what
          concerns you. You can also complain to the French authority, the{" "}
          <Out href="https://www.cnil.fr/en/home">CNIL</Out>.
        </p>
        <p className="mb-2">The site has no accounts: everything works without signing up.</p>
        <p className="mb-2">
          An earlier version had accounts and groups. If you had one, your e-mail address, display name, groups, votes and
          events are still in the database. They are no longer used, and are erased if you ask through the{" "}
          <Out href={CONTACT}>contact page</Out>.
        </p>
        <p className="mb-2">
          Messages sent to the assistant go to an AI provider (section 6), which writes the answer. The site does not store
          them. Do not put personal information in them. Your IP address is kept in memory, for a day at most, to limit the
          number of questions.
        </p>
        <h3 className="mb-2 mt-5 text-2xl" id="sorties">
          Outings by link
        </h3>
        <p className="mb-2">
          Planning an outing or answering one takes no account, no e-mail and no phone number. The site stores what you
          write (name of the outing, days, places, note), your first name or nickname, your answer, your votes, your
          messages, what you bring and what you paid for the group. Anyone who has the link can read them; the page is kept
          out of search engines.
        </p>
        <p className="mb-2">
          The photo of a receipt is made smaller in your browser, then sent to an AI provider (section 6) that reads its
          lines. The site does not store it. Only the items and the amount you confirm are kept.
        </p>
        <p className="mb-2">
          You can take your answer back from the device that gave it or with your personal link; once it counts in a shared
          expense, the organiser takes it out. The organiser can also delete the outing at any time.
          Otherwise everything is erased automatically 30 days after the last date suggested or chosen. Your IP address is
          kept in memory, for a day at most, to limit abuse.
        </p>
        <p>
          Your position is only read if you tap &quot;Near me&quot;. It is rounded to about a hundred metres and used to
          sort places by distance: it then appears in the address of the page and in the request sent to the site, which
          puts it in no database.
        </p>
      </Section>

      <Section title="5. Cookies and local storage">
        <p className="mb-2">This is everything the site stores in your browser:</p>
        <ul className="ml-4 list-disc space-y-1">
          <li>
            <strong>lng-theme</strong>: your choice of theme (light or dark), without time limit.
          </li>
          <li>
            <strong>NEXT_LOCALE</strong>: language cookie (French or English).
          </li>
          <li>
            Favourites, recent searches and your refusal to install the app: they stay in your browser until you clear
            them.
          </li>
          <li>
            <strong>lyon-night-hors-ligne</strong>: the address, hours and phone number of your favourites, to read them
            without a network. This copy goes when you remove your favourites.
          </li>
          <li>
            <strong>lyon-night-sorties</strong> and <strong>lyon-night-prenom</strong>: the outings you created or joined,
            with the keys that let you change them, and the last first name you typed. They stay in your browser until you
            clear them.
          </li>
          <li>
            Files of the site, to show it faster and tell you when you are offline: scripts, styles, icons and the
            &quot;You are offline&quot; page. The content of outings, the pages you read and the answers of other sites are
            not among them. These files go when you clear the data of the site.
          </li>
        </ul>
        <p className="mt-2">
          There is no advertising or analytics cookie. This storage serves the functions you ask for, so the site shows no
          consent banner.
        </p>
      </Section>

      <Section title="6. Third parties">
        <ul className="ml-4 list-disc space-y-1">
          <li>
            <strong>OpenFreeMap</strong> (background map, from OpenStreetMap): your browser asks it for the pictures of the
            map, without cookie or account. See its <Out href="https://openfreemap.org/privacy/">privacy policy</Out>.
          </li>
          <li>
            <strong>Google</strong> (Gemini, through Google Cloud Vertex AI): AI assistant. Google processes the messages
            sent to the assistant under its <Out href="https://cloud.google.com/terms/cloud-privacy-notice">privacy notice</Out>.
          </li>
          <li>
            <strong>Google Maps</strong>: rating and number of reviews of some places, when this option is on. Our server
            asks for them when the page of the place opens, sends nothing about you and does not store them. The
            &quot;Directions&quot; and &quot;See reviews on Google Maps&quot; links open it, under the{" "}
            <Out href="https://policies.google.com/privacy">privacy policy of Google</Out>.
          </li>
          <li>
            <strong>OpenAI</strong>: backup AI assistant, used when Gemini does not answer. Messages are then processed
            under its <Out href="https://openai.com/policies/privacy-policy">privacy policy</Out>.
          </li>
          <li>
            <strong>Supabase</strong>: database of the outings by link, and data of the old accounts. See its{" "}
            <Out href="https://supabase.com/privacy">privacy policy</Out>.
          </li>
        </ul>
      </Section>

      <Section title="7. Contact">
        <p>
          For a question, a mistake, the removal of a piece of information or the erasure of your data, write through the{" "}
          <Out href={CONTACT}>contact page</Out>. No account is needed.
        </p>
      </Section>
    </>
  );
}
