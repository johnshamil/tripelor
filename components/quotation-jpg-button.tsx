"use client";

import { ImageDown } from "lucide-react";
import { useState } from "react";

const labels = {
  en: { download: "Download JPG", saving: "Creating JPG…", error: "Couldn’t save the JPG. Try again or use Save / Print PDF." },
  it: { download: "Scarica JPG", saving: "Creazione JPG…", error: "Impossibile salvare il JPG. Riprova o scarica il PDF." },
  ru: { download: "Скачать JPG", saving: "Создаём JPG…", error: "Не удалось сохранить JPG. Повторите попытку или скачайте PDF." },
};

async function renderJpg(sheet: HTMLElement) {
  const { default: html2canvas } = await import("html2canvas");
  await document.fonts.ready;
  // Render the full document at the same width on a phone or a desktop.
  // Limit memory use for quotes with many line items or long conditions.
  const width = 1000;
  const height = Math.max(sheet.scrollHeight, 1);
  const scale = Math.min(2, Math.sqrt(12_000_000 / (width * height)), 15000 / height);
  const canvas = await html2canvas(sheet, {
    backgroundColor: "#ffffff",
    windowWidth: 1200,
    scrollX: 0,
    scrollY: 0,
    scale,
    logging: false,
    onclone(doc, copy) {
      const style = doc.createElement("style");
      style.textContent = `
        .route-transition, .quote-sheet, .quote-sheet * {
          animation: none !important;
          transition: none !important;
          transform: none !important;
        }
        .quote-sheet {
          width: ${width}px !important;
          max-width: none !important;
          height: auto !important;
          box-shadow: none !important;
          overflow-wrap: anywhere;
        }
        .quote-sheet .truncate { white-space: normal; overflow: visible; }
        /* The desktop table header already explains the mobile cell labels. */
        .quote-sheet .quote-items td[data-label] html2canvaspseudoelement,
        .quote-sheet .no-print { display: none !important; }
        .quote-sheet .quote-reference-dates, .quote-sheet .quote-total .quote-small {
          color: #bfcacf !important;
        }
        .quote-sheet .quote-bank-account-number { font-size: 14px; line-height: 1.5; }
      `;
      doc.head.appendChild(style);
      copy.querySelectorAll("img").forEach(image => { image.loading = "eager"; });
    },
  });
  try {
    const file = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", 0.94));
    if (!file || file.type !== "image/jpeg") throw new Error("JPG export failed");
    return file;
  } finally {
    canvas.width = canvas.height = 0;
  }
}

export default function QuotationJpgButton({
  reference, locale = "en", compact = false,
}: {
  reference: string;
  locale?: keyof typeof labels;
  compact?: boolean;
}) {
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const copy = labels[locale];

  async function download() {
    if (saving) return;
    setSaving(true);
    setFailed(false);
    try {
      const sheet = document.querySelector<HTMLElement>(".quote-sheet");
      if (!sheet) throw new Error("Missing quotation");
      const file = await renderJpg(sheet);
      const url = URL.createObjectURL(file);
      const link = document.createElement("a");
      link.href = url;
      link.download = `Tripelor-${reference.replace(/[^A-Za-z0-9_-]/g, "-")}.jpg`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={download}
        disabled={saving}
        aria-busy={saving}
        className={compact
          ? "min-h-11 rounded-xl border border-white/10 px-3 text-xs text-white/75 disabled:opacity-60"
          : "btn-gold justify-center gap-2 disabled:opacity-60"}
      >
        <ImageDown className={compact ? "mx-auto mb-1 h-4 w-4 text-gold" : "h-4 w-4"} />
        {saving ? copy.saving : copy.download}
      </button>
      {failed && <p role="alert" className="col-span-full text-sm">{copy.error}</p>}
    </>
  );
}
