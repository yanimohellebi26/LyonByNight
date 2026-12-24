"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { CATEGORIES } from "@/lib/agenda/filtres";
import {
  CHAMPS_PROPOSITION,
  adresseProposition,
  verifier,
  type Erreurs,
  type Proposition,
} from "@/lib/agenda/proposition";
import { addDays } from "@/lib/calendar/paris";

const CHAMP =
  "h-12 w-full rounded-sm border bg-card px-3 text-base aria-invalid:border-2 aria-invalid:border-destructive border-input";
const BOUTON = "min-h-12 rounded-sm bg-primary px-6 text-lg font-semibold text-primary-foreground";

interface ChampProps extends React.InputHTMLAttributes<HTMLInputElement> {
  readonly nom: keyof Proposition;
  readonly label: string;
  readonly aide?: string;
  readonly erreur?: string;
  readonly facultatif?: string;
  readonly largeur?: string;
}

function Champ({ nom, label, aide, erreur, facultatif, largeur = "", ...reste }: ChampProps) {
  const decrit = [aide && `${nom}-aide`, erreur && `${nom}-erreur`].filter(Boolean).join(" ") || undefined;
  return (
    <div className={largeur}>
      <label htmlFor={nom} className="mb-1 block font-semibold">
        {label}
        {facultatif && <span className="font-normal text-muted-foreground"> ({facultatif})</span>}
      </label>
      <input
        id={nom}
        name={nom}
        aria-invalid={erreur ? true : undefined}
        aria-describedby={decrit}
        className={CHAMP}
        {...reste}
      />
      {aide && (
        <p id={`${nom}-aide`} className="mt-1 text-[0.95rem] text-muted-foreground">
          {aide}
        </p>
      )}
      {erreur && (
        <p id={`${nom}-erreur`} className="mt-1 font-semibold text-destructive">
          {erreur}
        </p>
      )}
    </div>
  );
}

/** Nothing is sent from here: the button opens a GitHub issue that the visitor reads and sends. */
export function ProposeForm({ aujourdhui }: { readonly aujourdhui: string }) {
  const t = useTranslations("propose_event");
  const tAgenda = useTranslations("agenda");
  const formulaire = useRef<HTMLFormElement>(null);
  const [erreurs, setErreurs] = useState<Erreurs>({});
  const [ouverte, setOuverte] = useState<string | null>(null);
  const nombre = Object.keys(erreurs).length;

  function envoyer(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const donnees = new FormData(e.currentTarget);
    const p = Object.fromEntries(CHAMPS_PROPOSITION.map((c) => [c, String(donnees.get(c) ?? "")])) as Record<
      keyof Proposition,
      string
    >;
    const fautes = verifier(p, aujourdhui);
    setErreurs(fautes);
    const premiere = CHAMPS_PROPOSITION.find((c) => fautes[c]);
    if (premiere) {
      setOuverte(null);
      formulaire.current?.querySelector<HTMLInputElement>(`#${premiere}`)?.focus();
      return;
    }
    const categorie = CATEGORIES.find((c) => c === p.categorie);
    const adresse = adresseProposition({ ...p, categorie: categorie ? tAgenda(`cat.${categorie}`) : "" });
    setOuverte(adresse);
    window.open(adresse, "_blank", "noopener,noreferrer");
  }

  const erreur = (c: keyof Proposition) => {
    const cle = erreurs[c];
    return cle && t(`errors.${cle}`);
  };

  return (
    <form
      ref={formulaire}
      onSubmit={envoyer}
      noValidate
      className="grid gap-x-6 gap-y-5 border-t border-border pt-6 sm:grid-cols-6"
    >
      <p role="alert" className={nombre > 0 ? "font-semibold text-destructive sm:col-span-6" : "sr-only"}>
        {nombre > 0 && t("error_summary", { count: nombre })}
      </p>
      <Champ
        nom="titre"
        label={t("name")}
        erreur={erreur("titre")}
        required
        maxLength={120}
        autoComplete="off"
        largeur="sm:col-span-6"
      />
      <Champ
        nom="date"
        label={t("date")}
        erreur={erreur("date")}
        type="date"
        required
        min={aujourdhui}
        max={addDays(aujourdhui, 366)}
        largeur="sm:col-span-2"
      />
      <Champ
        nom="heure"
        label={t("time")}
        erreur={erreur("heure")}
        type="time"
        facultatif={t("optional")}
        largeur="sm:col-span-2"
      />
      <div className="sm:col-span-2">
        <label htmlFor="categorie" className="mb-1 block font-semibold">
          {t("category")}
          <span className="font-normal text-muted-foreground"> ({t("optional")})</span>
        </label>
        <select id="categorie" name="categorie" className={CHAMP} defaultValue="">
          <option value="">{t("category_none")}</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {tAgenda(`cat.${c}`)}
            </option>
          ))}
        </select>
      </div>
      <Champ
        nom="lieu"
        label={t("place")}
        erreur={erreur("lieu")}
        required
        maxLength={100}
        autoComplete="off"
        largeur="sm:col-span-3"
      />
      <Champ
        nom="adresse"
        label={t("address")}
        erreur={erreur("adresse")}
        facultatif={t("optional")}
        maxLength={150}
        autoComplete="off"
        largeur="sm:col-span-3"
      />
      <Champ
        nom="lien"
        label={t("link")}
        erreur={erreur("lien")}
        aide={t("link_help")}
        type="url"
        inputMode="url"
        required
        placeholder="https://"
        maxLength={500}
        largeur="sm:col-span-4"
      />
      <Champ
        nom="prix"
        label={t("price")}
        erreur={erreur("prix")}
        aide={t("price_help")}
        facultatif={t("optional")}
        maxLength={40}
        autoComplete="off"
        largeur="sm:col-span-2"
      />
      <div className="sm:col-span-6">
        <button type="submit" className={BOUTON}>
          {t("submit")}
        </button>
        <p role="status" className="mt-3">
          {ouverte && (
            <>
              {t("opened")}{" "}
              <a
                href={ouverte}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold underline underline-offset-4"
              >
                {t("open_again")}
              </a>
            </>
          )}
        </p>
      </div>
    </form>
  );
}
