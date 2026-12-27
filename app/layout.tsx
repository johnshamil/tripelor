import "../styles/globals.css";
import "../styles/mobile-comfort.css";
import "../styles/coastal.css";
import type { Metadata } from "next";
import { CartProvider } from "@/components/cart-provider";
import Navbar from "@/components/navbar";
import Footer from "@/components/footer";
import WhatsAppFloat from "@/components/whatsapp-float";
import SmoothExperience from "@/components/smooth-experience";
import AnalyticsTracker from "@/components/analytics-tracker";
import SignupExitPrompt from "@/components/signup-exit-prompt";
import YandexAnalyticsChoice from "@/components/yandex-analytics-choice";

export const metadata: Metadata = {
  metadataBase: new URL("https://tripelor.com"),
  title: {
    default: "Tripelor | Maldives Guesthouses, Packages & Local Island Holidays",
    template: "%s | Tripelor",
  },
  description:
    "Plan a Maldives local island holiday with Tripelor. Book guesthouses in Felidhoo, couple packages, snorkeling, manta and dolphin experiences, and speedboat transfers.",
  keywords: [
    "Tripelor",
    "Maldives guesthouse",
    "Maldives local island holiday",
    "Maldives holiday packages",
    "Felidhoo guesthouse",
    "Vaavu Atoll guesthouse",
    "Uhoo's Lavish Oasis",
    "Maldives couple packages",
    "Maldives snorkeling package",
    "Maldives manta package",
    "Felidhoo Maldives",
  ],
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
  icons: {
    icon: [{ url: "/brand/tripelor-globe-icon.png", type: "image/png", sizes: "96x96" }],
    shortcut: "/brand/tripelor-globe-icon.png",
    apple: [{ url: "/brand/tripelor-globe-apple.png", sizes: "180x180", type: "image/png" }],
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: "https://tripelor.com",
    siteName: "Tripelor",
    title: "Tripelor | Maldives Guesthouses, Packages & Local Island Holidays",
    description:
      "Stay on a real Maldives island. Discover Felidhoo guesthouses, couple packages, snorkeling, marine adventures and speedboat transfers with Tripelor.",
  },
  twitter: {
    card: "summary_large_image",
    title: "Tripelor | Maldives Local Island Holidays",
    description:
      "Guesthouses, couple packages, snorkeling experiences and transfers in the Maldives.",
  },
};

const organization = {
  "@context": "https://schema.org",
  "@type": "TravelAgency",
  "@id": "https://tripelor.com/#organization",
  name: "Tripelor",
  legalName: "Nexus Gaming Pvt Ltd",
  url: "https://tripelor.com",
  logo: "https://tripelor.com/brand/tripelor-globe-gold.webp",
  sameAs: ["https://www.tourism.gov.mv/en/registered/travel_agencies/6ac89beb575a7/travelagencies.print"],
  email: "bookings@tripelor.com",
  telephone: "+9609429403",
  description:
    "Maldives travel agency offering local island guesthouse stays, couple packages, marine experiences and transfer assistance.",
  areaServed: { "@type": "Country", name: "Maldives" },
  address: { "@type": "PostalAddress", addressCountry: "MV" },
};
const website = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  "@id": "https://tripelor.com/#website",
  url: "https://tripelor.com",
  name: "Tripelor",
  inLanguage: "en",
  publisher: { "@id": "https://tripelor.com/#organization" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `
              if (!/^\\/(?:invoice(?:\\/|$)|admin\\/invoices(?:\\/|$))/.test(window.location.pathname)) {
                window.dataLayer = window.dataLayer || [];
                window.gtag = function(){window.dataLayer.push(arguments);};
                window.gtag('js', new Date());
                window.gtag('config', 'AW-18458548937');
                var tag = document.createElement('script');
                tag.async = true;
                tag.src = 'https://www.googletagmanager.com/gtag/js?id=AW-18458548937';
                document.head.appendChild(tag);
              }
            `,
          }}
        />
      </head>
      <body>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(organization) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(website) }} />
        <CartProvider>
        <Navbar />
        <main><SmoothExperience>{children}</SmoothExperience></main>
        <Footer />
        <WhatsAppFloat />
        <AnalyticsTracker />
        <SignupExitPrompt />
        <YandexAnalyticsChoice />
        </CartProvider>
      </body>
    </html>
  );
}
