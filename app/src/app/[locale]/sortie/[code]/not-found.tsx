import { useTranslations } from "next-intl";
import { ACTION_MAIN, ACTION_SECOND } from "@/components/sorties/styles";
import { Link } from "@/i18n/navigation";

export default function SortieNotFound() {
  const t = useTranslations("sortie");
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-[84rem] flex-col justify-center gap-5 px-4 md:px-8">
      <h1 className="text-6xl md:text-8xl">{t("gone_title")}</h1>
      <p className="max-w-[50ch] text-lg">{t("gone_text")}</p>
      <p className="flex flex-wrap gap-3">
        <Link href="/sortie" className={ACTION_MAIN}>
          {t("title")}
        </Link>
        <Link href="/evenements" className={ACTION_SECOND}>
          {t("see_agenda")}
        </Link>
      </p>
    </div>
  );
}
