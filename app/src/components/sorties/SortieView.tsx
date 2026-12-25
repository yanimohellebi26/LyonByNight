"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { StreetPlan } from "@/components/map/StreetPlan";
import { forgetSortie, identityOf, rememberSortie, sortieLocale, useMesSorties } from "@/hooks/useMesSorties";
import { Link, useRouter } from "@/i18n/navigation";
import { longDay } from "@/lib/calendar/paris";
import { isOnPlan } from "@/lib/geo/lyon-plan";
import { CONTACT } from "@/lib/guide/links";
import { boxOfVenues } from "@/lib/geo/plan-view";
import { sortiesApi } from "@/lib/sorties/client";
import { isSettled, messageOf, publicTitle } from "@/lib/sorties/apercu";
import { destination, directionsUrl } from "@/lib/sorties/itineraire";
import { nextReading } from "@/lib/sorties/rythme";
import { decided, type SortieLieu, type SortiePublique } from "@/lib/sorties/types";
import { formatHour } from "@/lib/utils/event-time";
import { AnswerForm } from "./AnswerForm";
import { BringList } from "./BringList";
import { ClosedNote } from "./ClosedNote";
import { Expenses } from "./Expenses";
import { HostTools } from "./HostTools";
import { ManageLink, MyLink } from "./KeyLinks";
import { Invitation } from "./Invitation";
import { Discussion } from "./Discussion";
import { DecidePanel, ManagePanel } from "./OrganiserPanel";
import { SharePanel, TellGroup } from "./SharePanel";
import { SortieCalendar } from "./SortieCalendar";
import { LEFT_EDGE, LINK } from "./styles";
import { WhoComes } from "./WhoComes";

interface SortieViewProps {
  readonly initial: SortiePublique;
  readonly today: string;
  readonly origin: string;
}

/** The page behind the link: the same for everyone, plus the controls of whoever holds the organiser's key. */
export function SortieView({ initial, today, origin }: SortieViewProps) {
  const t = useTranslations("sortie");
  const locale = useLocale();
  const router = useRouter();
  const [sortie, setSortie] = useState(initial);
  const [notice, setNotice] = useState<string | null>(null);
  const local = useMesSorties().find((s) => s.code === initial.code);
  const cle = local?.cle ?? null;
  const mine = useMemo(() => identityOf(local, initial.organisateurId), [local, initial.organisateurId]);
  /* A reading that started before a change must not undo it on screen. */
  const version = useRef(0);
  const shown = useRef({ text: JSON.stringify(initial), at: 0 });

  const change = useCallback((next: SortiePublique) => {
    version.current++;
    shown.current = { text: JSON.stringify(next), at: Date.now() };
    setSortie(next);
  }, []);

  useEffect(() => {
    if (local) rememberSortie(sortie);
  }, [local, sortie]);

  /* Management and personal links carry a key after "#", which browsers never send. It leaves the address at once. */
  useEffect(() => {
    async function open() {
      const [, kind, key] = window.location.hash.match(/^#(gestion|moi)=([\w-]{20,64})$/) ?? [];
      if (!key) return;
      window.history.replaceState(window.history.state, "", window.location.pathname);
      const known = sortieLocale(initial.code);
      const host = Boolean(known?.cle && !known.parLien);
      if (kind === "gestion") {
        const result = await sortiesApi.read(initial.code, key);
        if (!result.ok) return setNotice(t(result.error === "cle" ? "bad_manage_link" : `erreurs.${result.error}`));
        // Whoever helps to organise keeps their own name.
        rememberSortie(result.data, { cle: key, ...(!host && { parLien: true }) });
        return change(result.data);
      }
      const result = await sortiesApi.whoHolds(initial.code, key);
      if (!result.ok) return setNotice(t(result.error === "cle" ? "bad_my_link" : `erreurs.${result.error}`));
      const { id, sortie: read } = result.data;
      if (id === read.organisateurId) rememberSortie(read, { cle: key, parLien: undefined, participant: undefined });
      else if (host) setNotice(t("my_link_of", { name: read.participants.find((p) => p.id === id)?.prenom ?? "" }));
      else rememberSortie(read, { participant: { id, cle: key } });
      change(read);
    }
    void open();
    // The link pasted while the page is already open changes nothing but the end of the address.
    const again = () => void open();
    window.addEventListener("hashchange", again);
    return () => window.removeEventListener("hashchange", again);
  }, [initial.code, change, t]);

  /* The others' answers, while the page is in view: nothing is read when it is hidden. */
  const myId = mine?.id;
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const wait = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void refresh().finally(wait), nextReading(shown.current.at));
    };
    // Back on the page: read at once, then at the pace of a conversation.
    const back = () => {
      if (document.hidden) return clearTimeout(timer);
      shown.current.at = Date.now();
      void refresh().finally(wait);
    };
    async function refresh() {
      if (document.hidden) return;
      const before = version.current;
      const result = await sortiesApi.read(initial.code);
      if (result.ok && version.current === before) {
        const text = JSON.stringify(result.data);
        if (text !== shown.current.text) shown.current = { text, at: Date.now() };
        setSortie(result.data);
        // My answer was taken away, by the organiser or from another tab: I may answer again.
        if (myId && !result.data.participants.some((p) => p.id === myId)) {
          rememberSortie(result.data, { participant: undefined });
        }
      }
      if (!result.ok && result.error === "introuvable") {
        forgetSortie(initial.code);
        router.refresh(); // the server says it is gone
      }
    }
    shown.current.at = Date.now();
    wait();
    document.addEventListener("visibilitychange", back);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", back);
    };
  }, [initial.code, myId, router]);

  const { date, lieu } = decided(sortie);
  const places = useMemo(() => {
    const settled = decided(sortie).lieu;
    return settled ? [settled] : sortie.lieux;
  }, [sortie]);
  const located = useMemo(() => places.filter((l) => isOnPlan(l.coordonnees)), [places]);
  const box = useMemo(() => boxOfVenues(located, { margin: 90, min: 300 }), [located]);
  const url = `${origin}/sortie/${sortie.code}`;
  const when = date
    ? [longDay(date, locale, today), sortie.heure && t("at_hour", { hour: formatHour(sortie.heure, locale) })].filter(Boolean).join(" ")
    : t("days_open", { count: sortie.dates.length });
  const title = publicTitle(sortie) ?? t(sortie.formule ? `formules.${sortie.formule}` : "untitled");
  const settled = isSettled(sortie);
  const sending = { url, title, message: messageOf(sortie, { title, when }, t) };

  async function removePerson(id: string) {
    if (!cle) return;
    const result = await sortiesApi.withdraw(sortie.code, id, cle);
    if (result.ok) change(result.data);
    else setNotice(t(`erreurs.${result.error}`));
  }

  async function withdraw() {
    if (!mine) return;
    const result = await sortiesApi.withdraw(sortie.code, mine.id, mine.cle);
    if (!result.ok) return setNotice(t(`erreurs.${result.error}`));
    change(result.data);
    if (cle) rememberSortie(result.data, { participant: undefined });
    else forgetSortie(sortie.code);
  }

  const { passee: over } = sortie;
  const group = { sortie, mine, cle, onChange: change };
  /* On a phone the two columns are one, in this order. */
  const blocks = {
    share: over ? "max-lg:order-5" : cle ? "max-lg:order-1" : "max-lg:order-8",
    decide: "max-lg:order-2",
    answer: "max-lg:order-3",
    who: "max-lg:order-4",
    bring: "max-lg:order-5",
    expenses: over ? "max-lg:order-3" : "max-lg:order-6",
    discussion: "max-lg:order-7",
    calendar: "max-lg:order-7",
    manage: "max-lg:order-9",
    end: "max-lg:order-10",
  } as const;

  const answer = over ? (
    <section aria-labelledby="answer">
      <h2 id="answer" className="text-3xl md:text-4xl">
        {date ? t("was_on", { date: longDay(date, locale, today) }) : t("was_over")}
      </h2>
      <p className="mt-1 max-w-[60ch] text-lg">
        {t("over_text", { date: longDay(sortie.expireLe, locale, today) })} {cle && t("over_put_off")}
      </p>
      {mine && mine.id !== sortie.organisateurId && <MyLink url={url} cle={mine.cle} />}
    </section>
  ) : (
    <section aria-labelledby="answer">
      <h2 id="answer" className={sortie.close ? "sr-only" : "mb-4 text-3xl md:text-4xl"}>
        {mine ? t("your_answer") : t("are_you_coming")}
      </h2>
      {cle && !mine && (
        <p className="mb-4 border-l-4 border-signal pl-4 text-lg" data-testid="who-are-you">
          {t("helping", { name: sortie.organisateur })}{" "}
          <button type="button" onClick={() => rememberSortie(sortie, { parLien: undefined })} className={LINK}>
            {t("i_am", { name: sortie.organisateur })}
          </button>
        </p>
      )}
      <AnswerForm sortie={sortie} mine={mine} url={url} onChange={change} />
    </section>
  );
  /* Afterwards there is only one thing left to send: the accounts. */
  const share = (!over || (sortie.depenses.length > 0 && (cle || mine))) && (
    <section aria-labelledby="share" className={blocks.share}>
      <h2 id="share" className="text-3xl md:text-4xl">
        {over ? t("send_accounts") : !cle ? t("invite_others") : settled ? t("tell") : t("ready")}
      </h2>
      <p className="mb-3 mt-1 text-lg">
        {over || (cle && settled) ? t("tell_text") : cle ? t("ready_text") : t("invite_others_text")}
      </p>
      <SharePanel {...sending} announce={over || settled} />
      {cle && <ManageLink url={url} cle={cle} />}
    </section>
  );
  const expenses = (
    <div className={`empty:hidden ${blocks.expenses}`}>
      <Expenses {...group} />
    </div>
  );

  return (
    <div className={`flex flex-col ${located.length > 0 ? "lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(24rem,44vw)]" : ""}`}>
      <header className={`night pb-8 pt-7 md:pb-12 md:pt-10 lg:flex lg:min-h-[25rem] lg:flex-col lg:justify-center ${LEFT_EDGE}`}>
        <Invitation {...sortie} date={date} lieu={lieu} />
        {/* Without a place on the plan there is no list below: the way there is given here. */}
        {located.length === 0 && (
          <ul>
            {places.map((l) => (
              <li key={l.id} className="empty:hidden">
                <Directions lieu={l} formule={sortie.formule} named={places.length > 1} />
              </li>
            ))}
          </ul>
        )}
        {!sortie.evenement && !over && (
          <ClosedNote
            lieux={lieu ? [lieu] : sortie.lieux}
            dates={date ? [date] : sortie.dates}
            heure={sortie.heure}
            className="mt-5"
          />
        )}
        {sortie.evenement && (
          <p className="mt-4">
            <Link href={`/evenement/${sortie.evenement.id}`} className="inline-flex min-h-11 items-center underline underline-offset-4">
              {t("see_event")}
            </Link>
          </p>
        )}
      </header>

      {located.length > 0 && (
        <section aria-label={t("where")} className="night order-3 flex flex-col lg:order-none">
          {/* On a wide screen the plan takes the height of the invitation, not its own. */}
          <div className="relative lg:flex-1">
            <StreetPlan
              venues={located.length === 1 ? located : []}
              stops={located.length > 1 ? located : []}
              activeId={located.length === 1 ? located[0].id : null}
              box={box}
              label={t("plan_places", { names: located.map((l) => l.nom).join(", ") })}
              className="h-72 w-full md:h-96 lg:absolute lg:inset-0 lg:h-full"
            />
          </div>
          <ul className="border-t">
            {places.map((l) => (
              <li key={l.id} className="flex flex-wrap items-center gap-x-4 px-4 py-1 md:px-8">
                {located.length > 1 && located.includes(l) && (
                  <span aria-hidden="true" className="grid size-7 place-items-center rounded-full bg-signal font-bold text-signal-foreground">
                    {located.indexOf(l) + 1}
                  </span>
                )}
                {l.slug ? (
                  <Link href={`/lieu/${l.slug}`} className="inline-flex min-h-11 items-center underline underline-offset-4">
                    {l.nom}
                  </Link>
                ) : (
                  <span>{l.nom}</span>
                )}
                <Directions lieu={l} formule={sortie.formule} className="ml-auto" />
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="order-2 lg:order-none lg:col-span-2">
        <div className="mx-auto grid max-w-[84rem] grid-cols-1 gap-x-16 gap-y-12 px-4 pb-14 pt-8 md:px-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:pt-12">
          {notice && (
            <p role="alert" className="border-l-4 border-signal py-1 pl-4 text-lg max-lg:order-first lg:col-span-2">
              {notice}
            </p>
          )}
          <div className="max-lg:contents lg:space-y-12">
            {cle && !over && share}
            {cle && !(over && date) && (
              <div className={`empty:hidden ${blocks.decide}`}>
                <DecidePanel sortie={sortie} cle={cle} onChange={change}>
                  {settled && !over && (
                    <div className="mt-4" data-testid="tell">
                      <TellGroup {...sending} />
                    </div>
                  )}
                </DecidePanel>
              </div>
            )}
            <div className={blocks.answer}>{answer}</div>
            {over && expenses}
            {sortie.formule && !over && (
              <div className={blocks.bring}>
                <BringList {...group} />
              </div>
            )}
            {!over && expenses}
            <div className={blocks.discussion}>
              <Discussion {...group} />
            </div>
            {!over && (
              <div className={blocks.calendar}>
                <SortieCalendar sortie={sortie} origin={origin} />
              </div>
            )}
          </div>
          <div className="max-lg:contents lg:space-y-12">
            <div className={blocks.who}>
              <WhoComes sortie={sortie} meId={mine?.id ?? null} onRemove={cle ? removePerson : undefined}>
                {cle && <HostTools sortie={sortie} cle={cle} url={url} onChange={change} />}
              </WhoComes>
            </div>
            {(!cle || over) && share}
            {cle && (
              <div className={blocks.manage}>
                <ManagePanel
                  sortie={sortie}
                  cle={cle}
                  today={today}
                  onChange={change}
                  onDeleted={() => {
                    forgetSortie(sortie.code);
                    router.push("/mes-sorties");
                  }}
                />
              </div>
            )}
            <div className={`border-t pt-4 text-muted-foreground ${blocks.end}`}>
              <p className="max-w-[60ch]">
                {t("privacy", { date: longDay(sortie.expireLe, locale, today) })}{" "}
                <Link href="/mentions-legales" className="underline underline-offset-2">
                  {t("legal")}
                </Link>
              </p>
              <p className="flex flex-wrap gap-x-6">
                {mine && mine.id !== sortie.organisateurId && (
                  <button type="button" onClick={() => void withdraw()} className="min-h-11 underline underline-offset-4">
                    {t("withdraw")}
                  </button>
                )}
                <Link href="/mes-sorties" className={LINK}>
                  {t("mine")}
                </Link>
                <a href={CONTACT} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center underline underline-offset-4">
                  {t("report_page")}
                </a>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

interface DirectionsProps {
  readonly lieu: SortieLieu;
  readonly formule: SortiePublique["formule"];
  /** Says which place, when several are still proposed */
  readonly named?: boolean;
  readonly className?: string;
}

function Directions({ lieu, formule, named = false, className = "" }: DirectionsProps) {
  const t = useTranslations("sortie");
  const where = destination(lieu, formule);
  if (!where) return null;
  const label = t("directions_to", { name: lieu.nom });
  return (
    <a
      href={directionsUrl(where)}
      target="_blank"
      rel="noopener noreferrer"
      className={`inline-flex min-h-11 items-center underline underline-offset-4 ${className}`}
      aria-label={label}
    >
      {named ? label : t("directions")}
    </a>
  );
}
