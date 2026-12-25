"use client";

import { useId, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { StreetPlan } from "@/components/map/StreetPlan";
import { Button } from "@/components/ui/button";
import { lastName, rememberName, rememberSortie, useInBrowser, useMesSorties } from "@/hooks/useMesSorties";
import { PhotoBand } from "@/components/shared/PhotoBand";
import type { PlacePhoto } from "@/types/guide";
import { Link, useRouter } from "@/i18n/navigation";
import { isOnPlan } from "@/lib/geo/lyon-plan";
import { boxOfVenues, CITY_BOX } from "@/lib/geo/plan-view";
import { isPublicPlace } from "@/lib/sorties/apercu";
import { sortiesApi } from "@/lib/sorties/client";
import { hasRefusedLink, shortenMaps } from "@/lib/sorties/liens";
import { hasContact, hasLink } from "@/lib/sorties/texte";
import { FORMULES, LIMITS, type Formule, type SortieLieu } from "@/lib/sorties/types";
import type { Evenement } from "@/types";
import { ClosedNote } from "./ClosedNote";
import { DayPicker } from "./DayPicker";
import { EventPicker } from "./EventPicker";
import { HourPicker } from "./HourPicker";
import { Invitation } from "./Invitation";
import { PlacePicker, toInput } from "./PlacePicker";
import { CHOSEN, FIELD, LABEL, LEFT_EDGE, LINK, UNCHOSEN } from "./styles";

type Start = "event" | "place" | "together" | "idea";
const STARTS = [
  ["event", "start_event"],
  ["place", "start_place"],
  ["together", "start_together"],
  ["idea", "start_idea"],
] as const satisfies readonly (readonly [Start, string])[];

export interface SortieFormStart {
  readonly event: Pick<Evenement, "id" | "titre" | "date" | "heure_debut"> | null;
  readonly place: SortieLieu | null;
  /** Several to choose from, from the favourites or the comparison */
  readonly places?: readonly SortieLieu[];
}

interface SortieFormProps {
  /** The photograph at the top of the page */
  readonly cover: PlacePhoto;
  readonly today: string;
  /** From a link of the agenda or of a venue page */
  readonly from: SortieFormStart;
}

type Field = "what" | "days" | "name";

/** One page, no steps: what, when, who asks. The invitation takes shape beside it on a wide screen. */
export function SortieForm({ today, cover, from }: SortieFormProps) {
  const t = useTranslations("sortie");
  const router = useRouter();
  const mine = useMesSorties();
  const inBrowser = useInBrowser();
  const id = useId();

  const [start, setStart] = useState<Start>(from.event ? "event" : "place");
  const [event, setEvent] = useState(from.event);
  const [formule, setFormule] = useState<Formule>("maison");
  const [address, setAddress] = useState("");
  const [title, setTitle] = useState("");
  const [days, setDays] = useState<string[]>(from.event && from.event.date >= today ? [from.event.date] : []);
  /* Undefined until chosen: evenings start at eight, a picnic has no usual hour */
  const [typedHour, setHour] = useState<string | null | undefined>(from.event ? from.event.heure_debut || null : undefined);
  const [places, setPlaces] = useState<SortieLieu[]>(from.place ? [from.place] : [...(from.places ?? [])]);
  const [note, setNote] = useState("");
  const [typedName, setTypedName] = useState<string | null>(null);
  const [problems, setProblems] = useState<Partial<Record<Field | "form", string>>>({});
  const [sending, setSending] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const lastPick = useRef<string | null>(null);

  /* The name kept from last time shows once the page is in the browser. */
  const name = typedName ?? (inBrowser ? lastName() : "");
  const auto =
    start === "event"
      ? (event?.titre ?? "")
      : start === "place"
        ? places.length > 1
          ? t("title_many")
          : places[0] && !isPublicPlace(places[0])
            ? t("title_typed") // the name of the outing travels with its link, an address must not
            : (places[0]?.nom ?? "")
        : start === "together"
          ? t(`formules.${formule}`)
          : "";
  const finalTitle = (title.trim() || auto).slice(0, LIMITS.titre).trim();

  const picnic = start === "together" && formule === "pique-nique";
  const hour = typedHour === undefined ? (picnic ? null : "20:00") : typedHour;
  /* Someone's home is typed, never searched in the guide; a picnic is in a park, which the guide knows. */
  const atHome = start === "together" && !picnic;
  const where = address.trim();
  const home: SortieLieu[] = where ? [{ id: "home", nom: where, adresse: null, coordonnees: null, slug: null }] : [];
  const shownPlaces = atHome ? home : places;

  async function pickEvent(picked: Evenement) {
    lastPick.current = picked.id;
    setEvent(picked);
    setDays([picked.date]);
    setHour(picked.heure_debut || null);
    setProblems({});
    const res = await fetch(`/api/places?evenement=${encodeURIComponent(picked.id)}`).catch(() => null);
    const json = await res?.json().catch(() => null);
    // Unless another event, or another start, was chosen in the meantime.
    if (lastPick.current === picked.id) setPlaces(json?.success ? json.data : []);
  }

  function changeStart(next: Start) {
    if (next === start) return;
    lastPick.current = null;
    if (start === "event" && event) {
      setEvent(null);
      setPlaces([]);
    }
    setStart(next);
    setProblems({});
  }

  function check(): Partial<Record<Field | "form", string>> {
    const found: Partial<Record<Field | "form", string>> = {};
    if (start === "event" && !event) found.what = t("missing_event");
    else if (!finalTitle) found.what = start === "place" ? t("missing_place") : t("missing_idea");
    if (days.length === 0) found.days = t("missing_day");
    if (!name.trim()) found.name = t("missing_name");
    else if (hasContact(name) || hasLink(name)) found.name = t("erreurs.contact");
    if ([title, atHome ? address : ""].some(hasLink)) found.form = t("erreurs.lien");
    else if (hasRefusedLink(note)) found.form = t("erreurs.lien_site");
    else if (shortenMaps(note).length > LIMITS.mot) found.form = t("erreurs.trop_long");
    return found;
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const found = check();
    setProblems(found);
    const first = (["what", "days", "name"] as const).find((f) => found[f]);
    if (first) {
      const section = formRef.current?.querySelector(`[data-field=${first}]`);
      section?.scrollIntoView({ block: "center" });
      section?.querySelector<HTMLElement>("input, button")?.focus({ preventScroll: true });
      return;
    }
    if (found.form) return;

    setSending(true);
    const created = await sortiesApi.create({
      titre: finalTitle,
      mot: note,
      prenom: name.trim(),
      heure: hour,
      dates: days,
      lieux: atHome ? home.map(({ nom }) => ({ nom })) : places.map(toInput),
      evenement: event?.id ?? null,
      formule: start === "together" ? formule : null,
    });
    if (!created.ok) {
      setSending(false);
      setProblems({ form: t(`erreurs.${created.error}`) });
      return;
    }
    const { code, cle } = created.data;
    rememberName(name.trim());
    const sortie = await sortiesApi.read(code);
    if (sortie.ok) rememberSortie(sortie.data, { cle });
    // Without the copy just above, the key still travels in the address, which the page then hides.
    router.push(sortie.ok ? `/sortie/${code}` : `/sortie/${code}#moi=${cle}`);
  }

  const located = useMemo(
    () => (atHome ? [] : places.filter((p) => isOnPlan(p.coordonnees))),
    [places, atHome],
  );
  const box = useMemo(
    () => (located.length > 0 ? boxOfVenues(located, { margin: 90, min: 300 }) : CITY_BOX),
    [located],
  );
  const problem = (field: Field) =>
    problems[field] && (
      <p id={`${id}-${field}-problem`} className="mt-2 font-semibold text-destructive">
        {problems[field]}
      </p>
    );

  return (
    <>
      <PhotoBand photo={cover}>
        <h1 className="text-5xl md:text-6xl">{t("title")}</h1>
        <p className="mt-2 text-lg">
          {t("intro")}{" "}
          {mine.length > 0 && (
            <Link href="/mes-sorties" className={LINK}>
              {t("mine_link", { count: mine.length })}
            </Link>
          )}
        </p>
      </PhotoBand>
      <div className="flex flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(24rem,42vw)]">
        <form ref={formRef} onSubmit={submit} noValidate className={`pb-14 pt-8 md:pt-10 ${LEFT_EDGE}`}>
          <div role="group" aria-label={t("start_label")} className="mb-5 grid grid-cols-2 border border-input sm:grid-cols-4">
            {STARTS.map(([value, key]) => (
              <button
                key={value}
                type="button"
                aria-pressed={start === value}
                onClick={() => changeStart(value)}
                className={`min-h-12 whitespace-nowrap px-1 leading-tight sm:text-lg transition-colors ${start === value ? `${CHOSEN} font-semibold` : "hover:bg-secondary"}`}
              >
                {t(key)}
              </button>
            ))}
          </div>

          <div className="space-y-8">
            <div data-field="what">
              {start === "event" &&
                (event ? (
                  <div className="flex items-start gap-4 border-l-4 border-signal py-1 pl-4">
                    <p className="min-w-0 flex-1 font-display text-3xl font-extrabold leading-none">{event.titre}</p>
                    <button
                      type="button"
                      onClick={() => {
                        setEvent(null);
                        setPlaces([]);
                      }}
                      className={LINK}
                    >
                      {t("change")}
                    </button>
                  </div>
                ) : (
                  <EventPicker today={today} onPick={pickEvent} />
                ))}
              {start === "place" && <PlacePicker label={t("where")} value={places} onChange={setPlaces} />}
              {start === "together" && (
                <>
                  <div role="group" aria-label={t("start_together")} className="grid gap-2 sm:grid-cols-3">
                    {FORMULES.map((value) => (
                      <button
                        key={value}
                        type="button"
                        aria-pressed={formule === value}
                        onClick={() => setFormule(value)}
                        className={`min-h-12 rounded-sm border px-3 text-lg ${formule === value ? `${CHOSEN} font-semibold` : UNCHOSEN}`}
                      >
                        {t(`formules.${value}`)}
                      </button>
                    ))}
                  </div>
                  <p className="mt-3 text-lg">{t("together_text")}</p>
                </>
              )}
              {start === "idea" && (
                <>
                  <label htmlFor={`${id}-idea`} className="sr-only">
                    {t("idea_label")}
                  </label>
                  <input
                    id={`${id}-idea`}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    maxLength={LIMITS.titre}
                    autoComplete="off"
                    placeholder={t("idea_placeholder")}
                    aria-invalid={Boolean(problems.what)}
                    aria-describedby={problems.what ? `${id}-what-problem` : undefined}
                    className={FIELD}
                  />
                </>
              )}
              {problem("what")}
            </div>

            <fieldset data-field="days" className="min-w-0">
              <legend className={LABEL}>{t("when")}</legend>
              <DayPicker today={today} value={days} onChange={setDays} />
              {problem("days")}
            </fieldset>

            <fieldset className="min-w-0">
              <legend className={LABEL}>{t("hour")}</legend>
              <HourPicker value={hour} onChange={setHour} />
              {start === "event" && event && !event.heure_debut && (
                <p className="mt-2 text-muted-foreground">{t("event_hour_unknown")}</p>
              )}
            </fieldset>

            {atHome && (
              <div>
                <label htmlFor={`${id}-address`} className={LABEL}>
                  {t("where")} <span className="font-normal text-muted-foreground">{t("optional")}</span>
                </label>
                <input
                  id={`${id}-address`}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  maxLength={LIMITS.lieu}
                  autoComplete="off"
                  placeholder={t("address_placeholder")}
                  aria-describedby={`${id}-address-hint`}
                  className={FIELD}
                />
                <p id={`${id}-address-hint`} className="mt-2 text-muted-foreground">
                  {t("address_hint")}
                </p>
              </div>
            )}

            {(start === "idea" || picnic || (start === "event" && event)) && (
              <fieldset className="min-w-0">
                <legend className={LABEL}>
                  {t("where")} <span className="font-normal text-muted-foreground">{t("optional")}</span>
                </legend>
                <PlacePicker label={t("where")} value={places} onChange={setPlaces} />
              </fieldset>
            )}

            {/* The hours of a theatre are those of its desk: an event sets its own. */}
            {!event && !atHome && <ClosedNote lieux={places} dates={days} heure={hour} />}

            <div className="grid gap-x-6 gap-y-8 sm:grid-cols-2">
              <div data-field="name">
                <label htmlFor={`${id}-name`} className={LABEL}>
                  {t("your_name")}
                </label>
                <input
                  id={`${id}-name`}
                  value={name}
                  onChange={(e) => setTypedName(e.target.value)}
                  maxLength={LIMITS.prenom}
                  autoComplete="given-name"
                  placeholder={t("name_placeholder")}
                  aria-invalid={Boolean(problems.name)}
                  aria-describedby={problems.name ? `${id}-name-problem` : undefined}
                  className={FIELD}
                />
                {problem("name")}
              </div>
              {start !== "idea" && (
                <div>
                  <label htmlFor={`${id}-title`} className={LABEL}>
                    {t("outing_name")} <span className="font-normal text-muted-foreground">{t("optional")}</span>
                  </label>
                  <input
                    id={`${id}-title`}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    maxLength={LIMITS.titre}
                    autoComplete="off"
                    placeholder={auto || t("title_placeholder")}
                    className={FIELD}
                  />
                </div>
              )}
              <div className="sm:col-span-2">
                <label htmlFor={`${id}-note`} className={LABEL}>
                  {t("note")} <span className="font-normal text-muted-foreground">{t("optional")}</span>
                </label>
                <textarea
                  id={`${id}-note`}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  maxLength={LIMITS.mot * 4}
                  rows={2}
                  placeholder={t("note_placeholder")}
                  className={`${FIELD} resize-y py-2.5`}
                />
              </div>
            </div>

            <div>
              <Button type="submit" size="lg" disabled={sending} className="h-14 w-full text-xl sm:w-auto sm:px-10">
                {sending ? t("creating") : t("create")}
              </Button>
              <p role="alert" className="mt-2 font-semibold text-destructive empty:hidden">
                {problems.form}
              </p>
              <p className="mt-4 max-w-[60ch] text-muted-foreground">
                {t("privacy_create", { days: LIMITS.garde })}{" "}
                <Link href="/mentions-legales" className="underline underline-offset-2">
                  {t("legal")}
                </Link>
              </p>
            </div>
          </div>
        </form>

        <aside
          aria-label={t("preview")}
          className="night hidden flex-col lg:sticky lg:top-16 lg:flex lg:h-[calc(100dvh-4rem)]"
        >
          <div className="px-8 pb-6 pt-10">
            {finalTitle || days.length > 0 ? (
              <Invitation
                as="p"
                organisateur={name.trim()}
                titre={finalTitle || "…"}
                mot={note.trim()}
                heure={hour}
                dates={days}
                lieux={shownPlaces}
                date={days.length === 1 ? days[0] : null}
                lieu={shownPlaces.length === 1 ? shownPlaces[0] : null}
              />
            ) : (
              <p className="max-w-[24ch] font-display text-5xl font-extrabold leading-[0.95]">{t("preview_empty")}</p>
            )}
          </div>
          <StreetPlan
            venues={located.length === 1 ? located : []}
            stops={located.length > 1 ? located : []}
            activeId={located.length === 1 ? located[0].id : null}
            box={box}
            label={t("plan_label")}
            className="min-h-0 w-full flex-1"
          />
        </aside>
      </div>
    </>
  );
}
