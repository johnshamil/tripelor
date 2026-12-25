"use client";

import Link from "next/link";
import { ArrowUpRight, Mail, MapPin, Phone } from "lucide-react";
import TripelorWordmark from "@/components/tripelor-wordmark";
import { useSiteLanguage } from "@/components/use-site-language";
import { translations } from "@/lib/professional-translations";
import { coastalCopy } from "@/lib/coastal-copy";
import { openYandexSettings } from "@/lib/yandex-metrica";

export default function Footer() {
  const locale = useSiteLanguage();
  const copy = translations[locale].footer;
  const brand = coastalCopy[locale];
  return <footer className="brand-footer">
    <div className="container">
      <div className="brand-footer-invitation"><div><p>{brand.small}</p><h2>{brand.footerTitle}</h2><p>{brand.footerBody}</p></div><Link prefetch={false} href="/contact" className="coastal-button">{brand.footerCta}<ArrowUpRight /></Link></div>
      <div className="brand-footer-grid">
        <div><Link prefetch={false} href="/" aria-label="Tripelor home"><TripelorWordmark /></Link><p className="brand-footer-intro">{copy.intro}</p></div>
        <div><h3>{copy.explore}</h3><Link prefetch={false} href="/stays">{copy.ourStays}</Link><Link prefetch={false} href="/island-adventures">{copy.islandPackages}</Link><Link prefetch={false} href="/excursions">{brand.experiences}</Link><Link prefetch={false} href="/speedboat">{copy.transfers}</Link><Link prefetch={false} href="/reviews">{copy.guestReviews}</Link></div>
        <div><h3>{copy.information}</h3><Link prefetch={false} href="/about">{copy.about}</Link><Link prefetch={false} href="/travel-info#faq">{copy.faq}</Link><Link prefetch={false} href="/travel-info#terms">{copy.terms}</Link><Link prefetch={false} href="/travel-info#cancellation">{copy.cancellation}</Link><Link prefetch={false} href="/travel-info#privacy">{copy.privacy}</Link><Link prefetch={false} href="/travel-info#payment-security">Payment security</Link><Link prefetch={false} href="/travel-info#merchant-details">Merchant details</Link></div>
        <div><h3>{copy.contact}</h3><a href="mailto:bookings@tripelor.com"><Mail />bookings@tripelor.com</a><a href="tel:+9609429403"><Phone />+960 942 9403</a><p><MapPin />M. Metro Villa, 6th Floor, Shaariuvarudhee, Maafannu, Malé, Republic of Maldives</p><p className="text-xs text-white/60">Tripelor · Nexus Gaming Pvt Ltd (C03772023)</p><Link prefetch={false} href="/contact" className="brand-footer-contact">{copy.enquiry}<ArrowUpRight /></Link></div>
      </div>
      <div className="brand-footer-trust">
        <span>Registered Maldives Travel Agency</span>
        <a href="https://www.tourism.gov.mv/en/registered/travel_agencies/6ac89beb575a7/travelagencies.print" target="_blank" rel="noreferrer">Verify on Maldives Tourism <ArrowUpRight /></a>
      </div>
      <div className="brand-footer-worldwide" aria-label="Tripelor worldwide">
        <span>Tripelor Worldwide</span>
        <Link prefetch={false} href="/it" hrefLang="it">Italiano</Link>
        <Link prefetch={false} href="/de" hrefLang="de">Deutsch</Link>
        <Link prefetch={false} href="/ru" hrefLang="ru">Русский</Link>
        <Link prefetch={false} href="/zh" hrefLang="zh-CN">中文</Link>
        <Link prefetch={false} href="/fr" hrefLang="fr">Français</Link>
        <Link prefetch={false} href="/es" hrefLang="es">Español</Link>
      </div>
      <div className="brand-footer-legal"><p>© {new Date().getFullYear()} Tripelor. {copy.rights}</p><button type="button" onClick={openYandexSettings} className="min-h-11 text-sm underline underline-offset-4">{locale === "ru" ? "Настройки аналитики Яндекса" : "Yandex analytics settings"}</button><p>{brand.tagline}</p></div>
    </div>
  </footer>;
}
