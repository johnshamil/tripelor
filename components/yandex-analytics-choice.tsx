"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useSiteLanguage } from "@/components/use-site-language";
import {
  readYandexChoice, sanitizedMetricaUrl, setYandexChoice, stopYandexMetrica,
  syncYandexMetrica, YANDEX_CHOICE_EVENT, YANDEX_CHOICE_KEY,
  YANDEX_SETTINGS_EVENT, type YandexChoice,
} from "@/lib/yandex-metrica";

export default function YandexAnalyticsChoice() {
  const pathname = usePathname();
  const locale = useSiteLanguage();
  const [ready, setReady] = useState(false);
  const [choice, setChoice] = useState<YandexChoice>(null);
  const [opened, setOpened] = useState(false);
  const russian = pathname === "/ru" || locale === "ru";

  useEffect(() => {
    const refresh = () => { setChoice(readYandexChoice()); syncYandexMetrica(); };
    const storage = (event: StorageEvent) => { if (event.key === YANDEX_CHOICE_KEY || event.key === null) refresh(); };
    const open = () => setOpened(true);
    refresh();
    setReady(true);
    window.addEventListener("storage", storage);
    window.addEventListener(YANDEX_CHOICE_EVENT, refresh);
    window.addEventListener(YANDEX_SETTINGS_EVENT, open);
    return () => {
      window.removeEventListener("storage", storage);
      window.removeEventListener(YANDEX_CHOICE_EVENT, refresh);
      window.removeEventListener(YANDEX_SETTINGS_EVENT, open);
      stopYandexMetrica();
    };
  }, []);

  useEffect(() => { if (ready) syncYandexMetrica(); }, [pathname, ready]);

  const publicPage = Boolean(pathname && sanitizedMetricaUrl(`https://www.tripelor.com${pathname}`));
  if (!ready || (!opened && (choice !== null || !publicPage))) return null;

  function choose(value: "granted" | "declined") {
    setYandexChoice(value);
    setChoice(value);
    setOpened(false);
  }

  return <section aria-labelledby="yandex-choice-heading" className="fixed inset-x-3 bottom-3 z-[100] mx-auto max-h-[85vh] max-w-2xl overflow-y-auto rounded-2xl border border-white/30 bg-[#071922] p-5 text-white shadow-2xl sm:p-6">
    <h2 id="yandex-choice-heading" className="text-lg font-semibold">{russian ? "Аналитика Яндекса — по вашему выбору" : "Your choice about Yandex analytics"}</h2>
    <p className="mt-3 text-base leading-6 text-gray-200">{russian
      ? "С вашего разрешения Яндекс Метрика поможет нам измерять посещения сайта и успешно полученные заявки. Сервис может использовать файлы cookie и данные браузера, устройства и соединения. Вы можете отказаться и продолжить пользоваться сайтом. Изменить выбор можно внизу любой страницы."
      : "With your permission, Yandex Metrica helps us measure visits and successfully received travel enquiries. It may use cookies and browser, device and connection information. You can decline and still use the site. Change your choice anytime in the footer."}</p>
    <Link href="/travel-info#yandex-analytics" className="mt-3 inline-flex min-h-11 items-center text-sm text-sky-200 underline underline-offset-4 hover:text-white focus-visible:outline-white">{russian ? "Подробнее об аналитике и данных" : "Read about analytics and your data"}</Link>
    <div className="mt-3 flex flex-wrap gap-3">
      <button type="button" onClick={() => choose("declined")} className="min-h-12 flex-1 rounded-xl border border-white/60 px-5 py-3 text-base font-semibold text-white hover:bg-white/10 focus-visible:outline-white">{russian ? "Отказаться" : "Decline"}</button>
      <button type="button" onClick={() => choose("granted")} className="min-h-12 flex-1 rounded-xl border border-white/60 px-5 py-3 text-base font-semibold text-white hover:bg-white/10 focus-visible:outline-white">{russian ? "Разрешить аналитику" : "Allow analytics"}</button>
      {choice !== null && <button type="button" onClick={() => setOpened(false)} className="min-h-12 rounded-xl px-4 py-3 text-sm underline underline-offset-4">{russian ? "Закрыть" : "Close"}</button>}
    </div>
  </section>;
}
