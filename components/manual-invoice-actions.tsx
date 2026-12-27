"use client";

import { Copy, MessageCircle, Printer, Share2 } from "lucide-react";
import { useEffect, useState } from "react";
import QuotationJpgButton from "@/components/quotation-jpg-button";

export default function ManualInvoiceActions({
  reference,
  total,
  balanceDue,
  currency,
  voided = false,
}: {
  reference: string;
  total: number;
  balanceDue: number;
  currency: "USD" | "MVR";
  voided?: boolean;
}) {
  const [invoiceUrl, setInvoiceUrl] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    setInvoiceUrl(`${window.location.origin}${window.location.pathname}`);
  }, [reference]);

  const shareText = voided
    ? `Tripelor invoice ${reference} has been voided. No payment is requested against this invoice.`
    : `Tripelor invoice ${reference} · Total ${currency} ${Number(total).toFixed(2)} · Balance due ${currency} ${Number(balanceDue).toFixed(2)}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${window.location.pathname}`);
      setNotice("Invoice link copied.");
    } catch {
      setNotice("Couldn’t copy the link. You can copy the address from your browser.");
    }
  }

  async function share() {
    const url = `${window.location.origin}${window.location.pathname}`;
    if (!navigator.share) {
      await copy();
      return;
    }
    try {
      await navigator.share({ title: `Tripelor Invoice ${reference}`, text: shareText, url });
      setNotice("");
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      setNotice("Couldn’t open sharing. Use Copy Link or WhatsApp instead.");
    }
  }

  return (
    <div className="no-print">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <QuotationJpgButton reference={reference} />
        <button type="button" onClick={() => window.print()} className="btn-outline justify-center gap-2">
          <Printer className="h-4 w-4" /> Save / Print PDF
        </button>
        <button type="button" onClick={share} className="btn-outline justify-center gap-2">
          <Share2 className="h-4 w-4" /> Share Invoice
        </button>
        <button type="button" onClick={copy} className="btn-outline justify-center gap-2">
          <Copy className="h-4 w-4" /> Copy Link
        </button>
      </div>
      {invoiceUrl && (
        <a
          href={`https://wa.me/?text=${encodeURIComponent(`${shareText}\n${invoiceUrl}`)}`}
          target="_blank"
          rel="noreferrer"
          className="btn-outline mt-2 w-full justify-center gap-2"
        >
          <MessageCircle className="h-4 w-4" /> Share on WhatsApp
        </a>
      )}
      <p role="status" aria-live="polite" className="mt-2 min-h-5 text-center text-sm text-white/80">{notice}</p>
    </div>
  );
}
