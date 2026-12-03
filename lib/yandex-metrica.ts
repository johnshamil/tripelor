// This counter is intentionally separate from the existing Google/first-party analytics.
export const YANDEX_COUNTER_ID = 114849211;
export const YANDEX_ENQUIRY_GOAL = "booking_enquiry_success";
export const YANDEX_CHOICE_KEY = "tripelor_yandex_analytics_choice_v1";
export const YANDEX_SETTINGS_EVENT = "tripelor:yandex-analytics-settings";
export const YANDEX_CHOICE_EVENT = "tripelor:yandex-analytics-choice";
const SENT_KEY = "tripelor_yandex_enquiries_v1";
const SITE_ORIGIN = "https://www.tripelor.com";
const SCRIPT_ID = "tripelor-yandex-metrica";
const SCRIPT_URL = "https://mc.yandex.ru/metrika/tag.js";

export type YandexChoice = "granted" | "declined" | null;
type Ym = ((...args: unknown[]) => void) & { a?: unknown[][]; l?: number };
type MetricaWindow = Window & { ym?: Ym };

// Deny unknown/new routes by default. These contain public content or enquiry forms,
// never account, payment, quote-token, story-token or booking-confirmation pages.
const PUBLIC_ROUTES = new Set([
  "/", "/ru", "/it", "/de", "/fr", "/es", "/zh", "/about", "/contact",
  "/travel-info", "/reviews", "/destinations", "/stays", "/excursions",
  "/island-adventures", "/tours", "/speedboat", "/experience-bundles",
  "/shared-excursions", "/stories", "/build-your-trip", "/my-trip", "/booking",
  "/booking/rivethi", "/maldives-budget-calculator", "/free-maldives-itinerary",
]);
const PUBLIC_COLLECTIONS = ["/stays/", "/excursions/", "/island-adventures/", "/tours/"];
const CAMPAIGN_PARAMS: Record<string, string> = {
  utm_source: "yandex", utm_medium: "cpc", utm_campaign: "tripelor_russia_ru",
};
const REFERRER_HOSTS = new Set([
  "yandex.ru", "www.yandex.ru", "yandex.com", "www.yandex.com", "ya.ru",
  "google.com", "www.google.com", "bing.com", "www.bing.com",
]);

export function sanitizedMetricaUrl(input: string): string | null {
  try {
    const source = new URL(input, SITE_ORIGIN);
    if (source.protocol !== "https:" || !["tripelor.com", "www.tripelor.com"].includes(source.hostname) || source.port || source.username || source.password) return null;
    const path = source.pathname.replace(/\/+$/, "") || "/";
    // Product routes are grouped, so an unknown slug can never become analytics data.
    const publicPath = PUBLIC_ROUTES.has(path) ? path : PUBLIC_COLLECTIONS.find(prefix => path.startsWith(prefix))?.slice(0, -1);
    if (!publicPath) return null;
    const clean = new URL(publicPath, SITE_ORIGIN);
    for (const [key, value] of Object.entries(CAMPAIGN_PARAMS)) {
      if (source.searchParams.get(key) === value) clean.searchParams.set(key, value);
    }
    const yclid = source.searchParams.get("yclid");
    if (yclid && /^\d{1,30}$/.test(yclid)) clean.searchParams.set("yclid", yclid);
    return clean.href;
  } catch { return null; }
}

export function sanitizedMetricaReferrer(input: string): string {
  try {
    const source = new URL(input);
    const internal = sanitizedMetricaUrl(source.href);
    if (internal) return new URL(internal).origin + new URL(internal).pathname;
    if (source.protocol === "https:" && REFERRER_HOSTS.has(source.hostname) && !source.port && !source.username && !source.password) return source.origin + "/";
  } catch { /* An empty/unknown referrer becomes the neutral public site URL. */ }
  // Explicit nonempty value avoids relying on undocumented empty-string fallbacks.
  return SITE_ORIGIN + "/";
}

let memoryChoice: YandexChoice | undefined;
let script: HTMLScriptElement | null = null;
let loaded = false;
let active = false;
let generation = 0;
let lastPage = "";
const sent = new Set<string>();

export function readYandexChoice(): YandexChoice {
  if (typeof window === "undefined") return null;
  if (memoryChoice !== undefined) return memoryChoice;
  try {
    const stored = window.localStorage.getItem(YANDEX_CHOICE_KEY);
    return stored === "granted" || stored === "declined" ? stored : null;
  } catch { return null; }
}

function allowedPage() {
  return typeof window !== "undefined" && readYandexChoice() === "granted"
    ? sanitizedMetricaUrl(window.location.href) : null;
}

export function stopYandexMetrica() {
  generation += 1;
  if (typeof window === "undefined") return;
  if (active) {
    try { (window as MetricaWindow).ym?.(YANDEX_COUNTER_ID, "destruct"); } catch { /* Analytics must never break navigation. */ }
  }
  active = false;
  lastPage = "";
  if (script && !loaded) {
    script.onload = null;
    script.onerror = null;
    script.remove();
    script = null;
  }
}

function sendPage() {
  const page = allowedPage();
  const ym = (window as MetricaWindow).ym;
  if (!page || !loaded || !ym) return;
  const referrer = sanitizedMetricaReferrer(lastPage || document.referrer);
  try {
    if (!active) {
      ym(YANDEX_COUNTER_ID, "init", {
        // defer suppresses the pageview count, not the SDK's initialization request.
        // Its supported URL overrides keep that request from using ambient details.
        url: page, referrer,
        defer: true, webvisor: false, clickmap: false, ecommerce: false,
        trackLinks: false, trackHash: false, accurateTrackBounce: false,
        sendTitle: false, childIframe: false,
      });
      active = true;
    }
    if (lastPage === page) return;
    ym(YANDEX_COUNTER_ID, "hit", page, {
      title: "Tripelor", referer: referrer,
    });
    lastPage = page;
  } catch { stopYandexMetrica(); }
}

export function syncYandexMetrica() {
  if (typeof window === "undefined") return;
  if (!allowedPage()) { stopYandexMetrica(); return; }
  if (loaded) { sendPage(); return; }
  if (script) return;
  const target = window as MetricaWindow;
  if (!target.ym) {
    const queue: Ym = (...args) => { (queue.a ||= []).push(args); };
    queue.l = Date.now();
    target.ym = queue;
  }
  const currentGeneration = generation;
  script = document.createElement("script");
  script.id = SCRIPT_ID;
  script.async = true;
  script.referrerPolicy = "no-referrer";
  script.src = SCRIPT_URL;
  script.onload = () => {
    if (currentGeneration !== generation) return;
    loaded = true;
    // Recheck live consent and route; neither is captured when the load starts.
    if (allowedPage()) sendPage(); else stopYandexMetrica();
  };
  script.onerror = () => {
    if (currentGeneration !== generation) return;
    script?.remove();
    script = null;
  };
  document.head.appendChild(script);
}

export function setYandexChoice(choice: Exclude<YandexChoice, null>) {
  memoryChoice = choice;
  try { window.localStorage.setItem(YANDEX_CHOICE_KEY, choice); memoryChoice = undefined; } catch { /* This page can still honour the choice. */ }
  syncYandexMetrica();
  window.dispatchEvent(new Event(YANDEX_CHOICE_EVENT));
}

export function openYandexSettings() {
  window.dispatchEvent(new Event(YANDEX_SETTINGS_EVENT));
}

type AcceptedEnquiry =
  | { kind: "cart" | "booking"; ok: boolean; result: unknown }
  | { kind: "contact"; ok: boolean; result: unknown; enquiryType: unknown; submissionKey: string };
const NEW_TRAVEL_TYPES = new Set(["Guesthouse stay", "Island package", "Transfer", "Activities / excursions"]);

function acceptedKey(input: AcceptedEnquiry): string | null {
  if (!input.ok || !input.result || typeof input.result !== "object") return null;
  const result = input.result as Record<string, unknown>;
  if (input.kind === "contact") {
    return result.success === true && typeof input.enquiryType === "string" && NEW_TRAVEL_TYPES.has(input.enquiryType) && input.submissionKey
      ? `contact:${input.submissionKey}` : null;
  }
  const reference = result.bookingReference;
  if (typeof reference !== "string" || !reference.trim()) return null;
  if (input.kind === "booking" && result.success !== true) return null;
  if (input.kind === "cart" && (typeof result.total !== "number" || !Number.isFinite(result.total) || result.total < 0)) return null;
  return `${input.kind}:${reference}`;
}

// Response data is inspected locally. Only the fixed goal name is sent to Yandex.
// Never queue an enquiry for later consent or delay booking navigation indefinitely.
export async function reportAcceptedEnquiry(input: AcceptedEnquiry): Promise<void> {
  const key = acceptedKey(input);
  if (!key || !active || !loaded || !allowedPage()) return;
  try {
    const stored: unknown = JSON.parse(window.sessionStorage.getItem(SENT_KEY) || "[]");
    if (Array.isArray(stored)) for (const item of stored) if (typeof item === "string") sent.add(item);
  } catch { /* In-memory de-duplication remains available. */ }
  if (sent.has(key)) return;
  const ym = (window as MetricaWindow).ym;
  if (!ym) return;
  sent.add(key);
  try { window.sessionStorage.setItem(SENT_KEY, JSON.stringify(Array.from(sent).slice(-100))); } catch { /* This tab still de-duplicates. */ }
  await new Promise<void>(resolve => {
    let finished = false;
    const finish = () => { if (!finished) { finished = true; window.clearTimeout(timer); resolve(); } };
    const timer = window.setTimeout(finish, 600);
    try { ym(YANDEX_COUNTER_ID, "reachGoal", YANDEX_ENQUIRY_GOAL, {}, finish); } catch { finish(); }
  });
}
