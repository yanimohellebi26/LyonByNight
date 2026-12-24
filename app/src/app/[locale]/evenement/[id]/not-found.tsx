import { useTranslations } from "next-intl";
import { ACTION_MAIN } from "@/components/sorties/styles";
import { Link } from "@/i18n/navigation";

export default function EventNotFound() {
  const t = useTranslations("event_page");
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-[84rem] flex-col justify-center gap-5 px-4 md:px-8">
      <h1 className="text-6xl md:text-8xl">{t("gone_title")}</h1>
      <p className="max-w-[50ch] text-lg">{t("gone_text")}</p>
      <p>
        <Link href="/evenements" className={ACTION_MAIN}>
          {t("back")}
        </Link>
      </p>
    </div>
  );
}
