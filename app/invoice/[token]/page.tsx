import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Headphones } from "lucide-react";
import ManualInvoiceActions from "@/components/manual-invoice-actions";
import TripelorEmblem from "@/components/tripelor-emblem";
import { invoiceDate, invoiceMoney, invoicePaymentStatus } from "@/lib/manual-invoice";
import { getInvoiceByToken } from "@/lib/manual-invoice-server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Invoice",
  description: "Private Tripelor invoice.",
  referrer: "no-referrer",
  robots: {
    index: false,
    follow: false,
    noarchive: true,
    googleBot: { index: false, follow: false, noimageindex: true, "max-snippet": 0 },
  },
  openGraph: { title: "Tripelor Invoice", description: "Private Tripelor invoice." },
  twitter: { title: "Tripelor Invoice", description: "Private Tripelor invoice." },
};

const statusLabels = {
  unpaid: "Unpaid",
  partial: "Partially paid",
  paid: "Paid",
  overdue: "Overdue",
  void: "Void",
};

export default async function ManualInvoicePage({ params }: { params: { token: string } }) {
  const invoice = await getInvoiceByToken(params.token);
  if (!invoice) notFound();

  const currency = invoice.currency;
  const status = invoicePaymentStatus(invoice);
  const voided = status === "void";
  const issuer = invoice.issuer;

  return (
    <main className="manual-invoice-page bg-[#e9e2d5] py-6 text-[#071922] md:py-10">
      <style dangerouslySetInnerHTML={{ __html: `
        @page { size: A4 portrait; margin: 9mm; }
        .manual-invoice-page .quote-sheet { overflow-wrap: anywhere; }
        .manual-invoice-page .invoice-summary > *, .manual-invoice-page .invoice-parties > * { min-width: 0; }
        .manual-invoice-page .invoice-screen-actions .btn-outline { color: #ffffff; border-color: #84979f; }
        .manual-invoice-page .invoice-item-details { white-space: pre-line; }
        .manual-invoice-page .invoice-items { table-layout: fixed; }
        .manual-invoice-page .invoice-items th:first-child { width: 48%; }
        .manual-invoice-page .invoice-items th:nth-child(2) { width: 10%; }
        .manual-invoice-page .invoice-items th:nth-child(3) { width: 20%; }
        .manual-invoice-page .invoice-items th:nth-child(4) { width: 22%; }
        @media screen and (max-width: 639px) {
          .manual-invoice-page .invoice-items, .manual-invoice-page .invoice-items tbody { display: block; }
          .manual-invoice-page .invoice-items thead {
            position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%);
          }
          .manual-invoice-page .invoice-items tbody tr {
            display: grid; grid-template-columns: minmax(0, .65fr) minmax(0, 1fr) minmax(0, 1.15fr);
          }
          .manual-invoice-page .invoice-items td:first-child { grid-column: 1 / -1; padding-bottom: 10px; }
          .manual-invoice-page .invoice-items td[data-label] { background: #f7f2e9; padding: 9px 7px; }
          .manual-invoice-page .invoice-items td[data-label]::before {
            content: attr(data-label); display: block; margin-bottom: 3px; font-size: 10px; font-weight: 600; color: #58656c;
          }
        }
        @media print {
          html, body { background: #fff !important; height: auto !important; min-height: 0 !important; margin: 0 !important; padding: 0 !important; }
          header, footer, .no-print, .mobile-booking-bar, .floating-plan, [data-mobile-float] { display: none !important; }
          body main, .route-transition, .manual-invoice-page { margin: 0 !important; padding: 0 !important; min-height: 0 !important; background: #fff !important; }
          .route-transition { animation: none !important; transform: none !important; filter: none !important; opacity: 1 !important; }
          .manual-invoice-page .quote-sheet {
            width: 100% !important; max-width: none !important; min-height: 0 !important; height: auto !important;
            margin: 0 !important; overflow: visible !important; box-shadow: none !important; border: 0 !important;
            color: #26353b !important; font-size: 10px !important; line-height: 1.4 !important;
          }
          .manual-invoice-page .invoice-header { padding: 0 0 4mm !important; background: #fff !important; border-bottom: 2px solid #b39458; break-inside: avoid; }
          .manual-invoice-page .invoice-header * { color: #26353b !important; }
          .manual-invoice-page .invoice-header-layout { grid-template-columns: minmax(0, 1fr) auto !important; gap: 5mm !important; }
          .manual-invoice-page .invoice-logo { width: 42px !important; height: 42px !important; color: #8d7037 !important; }
          .manual-invoice-page .invoice-brand { font-size: 9px !important; color: #8d7037 !important; }
          .manual-invoice-page .invoice-header h1 { font-size: 31px !important; margin-top: 4px !important; }
          .manual-invoice-page .invoice-reference { text-align: right !important; }
          .manual-invoice-page .invoice-reference-number { font-size: 16px !important; }
          .manual-invoice-page .invoice-status { margin-top: 5px !important; padding: 2px 8px !important; font-size: 10px !important; border: 1px solid #8d7037 !important; background: #f7f2e9 !important; }
          .manual-invoice-page .invoice-body { padding: 4mm 0 0 !important; }
          .manual-invoice-page .invoice-parties { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; gap: 5mm !important; padding-bottom: 3mm !important; break-inside: avoid; }
          .manual-invoice-page .invoice-parties p { margin-top: 3px !important; }
          .manual-invoice-page .invoice-customer-name { font-size: 12px !important; }
          .manual-invoice-page .invoice-details { grid-template-columns: repeat(3, minmax(0, 1fr)) !important; padding: 3mm 0 !important; gap: 3mm !important; break-inside: avoid; }
          .manual-invoice-page .invoice-detail-value { margin-top: 3px !important; font-size: 10px !important; }
          .manual-invoice-page .invoice-notice { margin: 3mm 0 !important; padding: 3mm !important; border: 1px solid #8d7037 !important; color: #26353b !important; background: #f7f2e9 !important; break-inside: avoid; }
          .manual-invoice-page .invoice-items-wrap { margin-top: 3mm !important; overflow: visible !important; }
          .manual-invoice-page .invoice-items { font-size: 10px !important; line-height: 1.35 !important; }
          .manual-invoice-page .invoice-items thead { display: table-header-group; background: #f7f2e9 !important; color: #26353b !important; }
          .manual-invoice-page .invoice-items tr { break-inside: avoid; }
          .manual-invoice-page .invoice-items td, .manual-invoice-page .invoice-items th { padding: 4px 7px !important; }
          .manual-invoice-page .invoice-items td p + p { margin-top: 2px !important; }
          .manual-invoice-page .invoice-items .invoice-item-details, .manual-invoice-page .invoice-items .invoice-calculation { font-size: 9px !important; line-height: 1.35 !important; }
          .manual-invoice-page .invoice-summary { grid-template-columns: minmax(0, 1fr) 66mm !important; margin-top: 4mm !important; gap: 5mm !important; align-items: start; }
          .manual-invoice-page .invoice-note-block { margin-top: 3mm !important; padding-top: 2mm !important; }
          .manual-invoice-page .invoice-note-block:first-child { margin-top: 0 !important; padding-top: 0 !important; }
          .manual-invoice-page .invoice-note-copy { margin-top: 3px !important; font-size: 9px !important; line-height: 1.4 !important; }
          .manual-invoice-page .invoice-bank-account { margin-top: 2mm !important; break-inside: avoid; }
          .manual-invoice-page .invoice-bank-account p { font-size: 9px !important; line-height: 1.4 !important; }
          .manual-invoice-page .quote-bank-account-number { font-size: 10px !important; letter-spacing: 0 !important; }
          .manual-invoice-page .invoice-total { padding: 3mm !important; background: #f7f2e9 !important; border: 1px solid #b39458 !important; break-inside: avoid; }
          .manual-invoice-page .invoice-total * { color: #26353b !important; }
          .manual-invoice-page .invoice-total-amount { margin-top: 4px !important; font-size: 26px !important; line-height: 1.15 !important; }
          .manual-invoice-page .invoice-total-breakdown { margin-top: 3mm !important; padding: 2mm 0 !important; border-color: #ded5c5 !important; font-size: 10px !important; }
          .manual-invoice-page .invoice-total-breakdown p { margin-top: 4px !important; }
          .manual-invoice-page .invoice-balance { margin-top: 2mm !important; padding-top: 2mm !important; border-color: #ded5c5 !important; }
          .manual-invoice-page .invoice-balance-amount { font-size: 21px !important; }
          .manual-invoice-page .invoice-footer { margin-top: 4mm !important; padding-top: 3mm !important; font-size: 9px !important; line-height: 1.4 !important; break-inside: avoid; }
          .manual-invoice-page .invoice-footer p { margin-top: 3px !important; }
        }
      ` }} />

      <article className="quote-sheet mx-auto w-[min(100%-1rem,1120px)] overflow-hidden border border-[#cbbfa9] bg-white shadow-[0_30px_100px_rgba(30,35,38,.18)]" aria-label={`Invoice ${invoice.reference}`}>
        <section className="invoice-header bg-[#06151c] px-5 py-7 text-white sm:px-8 md:px-9 md:py-8">
          <div className="invoice-header-layout grid gap-5 sm:grid-cols-[1fr_auto] sm:items-start">
            <div className="flex min-w-0 items-start gap-4">
              <TripelorEmblem className="invoice-logo h-14 w-14 shrink-0 text-[#ead7aa] md:h-16 md:w-16" />
              <div className="min-w-0">
                <p className="invoice-brand text-[10px] font-bold uppercase tracking-[.25em] text-[#d9bd7b]">{issuer.tradingName} · Maldives Travel</p>
                <h1 className="font-display mt-2 text-4xl leading-none md:text-5xl">Invoice</h1>
              </div>
            </div>
            <div className="invoice-reference min-w-0 text-left sm:text-right">
              <p className="text-[9px] uppercase tracking-[.16em] text-white/70">Invoice number</p>
              <p className="invoice-reference-number mt-1 font-display text-2xl text-[#ead7aa]">{invoice.reference}</p>
              <span className={`invoice-status mt-3 inline-flex rounded-full border px-3 py-1 text-xs font-bold ${voided ? "border-red-300/60 bg-red-300/10 text-red-100" : status === "paid" ? "border-emerald-300/60 bg-emerald-300/10 text-emerald-100" : "border-[#d9bd7b]/60 bg-[#d9bd7b]/10 text-[#ead7aa]"}`}>
                {statusLabels[status]}
              </span>
            </div>
          </div>
        </section>

        <section className="invoice-body px-5 py-6 sm:px-8 md:px-9 md:py-7">
          {voided && (
            <div className="invoice-notice mb-5 border border-red-200 bg-red-50 p-4 text-sm leading-6 text-red-900">
              <strong>VOID — no payment is requested against this invoice.</strong>
              <p>This document is kept for your records. Contact Tripelor for any replacement invoice or payment adjustment.</p>
            </div>
          )}

          <div className="invoice-parties grid gap-5 border-b border-[#ded5c5] pb-5 text-xs sm:grid-cols-2">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#8d7037]">Bill to</p>
              <p className="invoice-customer-name mt-2 text-base font-semibold text-[#26353b]">{invoice.customer_name}</p>
              {invoice.customer_address && <p className="mt-1 whitespace-pre-line leading-5 text-[#58656c]">{invoice.customer_address}</p>}
              {invoice.customer_email && <p className="mt-1 leading-5 text-[#58656c]">{invoice.customer_email}</p>}
              {invoice.customer_phone && <p className="mt-1 leading-5 text-[#58656c]">{invoice.customer_phone}</p>}
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#8d7037]">Issued by</p>
              <p className="mt-2 font-semibold text-[#26353b]">{issuer.tradingName} · {issuer.name}</p>
              <p className="mt-1 leading-5 text-[#58656c]">Company registration: {issuer.registrationNumber}</p>
              <p className="mt-1 leading-5 text-[#58656c]">Maldives</p>
              <p className="mt-1 leading-5 text-[#58656c]">{issuer.email}</p>
              <p className="mt-1 leading-5 text-[#58656c]">{issuer.phone}</p>
            </div>
          </div>

          <dl className="invoice-details grid grid-cols-2 gap-4 border-b border-[#ded5c5] py-5 text-xs sm:grid-cols-3">
            <Detail label="Invoice date" value={invoiceDate(invoice.issue_date)} />
            <Detail label="Due date" value={invoice.due_date ? invoiceDate(invoice.due_date) : "Not specified"} />
            <Detail label="Currency" value={currency} />
            {invoice.booking_reference && <Detail label="Booking / quotation reference" value={invoice.booking_reference} />}
            {invoice.check_in && <Detail label="Check-in" value={invoiceDate(invoice.check_in)} />}
            {invoice.check_out && <Detail label="Check-out" value={invoiceDate(invoice.check_out)} />}
          </dl>

          <div className="invoice-items-wrap mt-5 overflow-hidden border border-[#ded5c5]">
            <table className="quote-items invoice-items w-full border-collapse text-left text-xs">
              <caption className="sr-only">Invoice items and charges in {currency}</caption>
              <thead className="bg-[#071922] text-[#ead7aa]">
                <tr>
                  <th scope="col" className="px-3 py-3 font-semibold">Description</th>
                  <th scope="col" className="px-3 py-3 text-center font-semibold">Qty</th>
                  <th scope="col" className="px-3 py-3 text-right font-semibold">Rate</th>
                  <th scope="col" className="px-3 py-3 text-right font-semibold">Amount</th>
                </tr>
              </thead>
              <tbody>
                {invoice.items.map((item, index) => (
                  <tr key={item.id || index} className="border-t border-[#e5ddcf] align-top">
                    <td className="px-3 py-3">
                      <p className="font-semibold leading-5 text-[#26353b]">{item.label}</p>
                      {item.details && <p className="invoice-item-details mt-1 text-[11px] leading-5 text-[#58656c]">{item.details}</p>}
                      {item.rateBasis === "per_night" && (
                        <p className="invoice-calculation mt-1 text-[11px] leading-5 text-[#58656c]">
                          {invoiceMoney(item.unitPrice, currency)} × {item.nights} night{item.nights === 1 ? "" : "s"} × {item.quantity} room{item.quantity === 1 ? "" : "s"}
                        </p>
                      )}
                    </td>
                    <td data-label={item.rateBasis === "per_night" ? "Rooms" : "Qty"} className="px-3 py-3 text-center text-[#58656c]">{item.quantity}</td>
                    <td data-label={item.rateBasis === "per_night" ? "Per night" : "Rate"} className="px-3 py-3 text-right text-[#58656c]">
                      {invoiceMoney(item.unitPrice, currency)}
                      {item.rateBasis === "per_night" && <span className="mt-1 block text-[10px]">per room / night</span>}
                    </td>
                    <td data-label="Amount" className="px-3 py-3 text-right font-semibold text-[#26353b]">{invoiceMoney(item.lineTotal, currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="invoice-summary mt-6 grid gap-5 md:grid-cols-[1fr_310px]">
            <div className="space-y-4">
              {invoice.notes && (
                <section className="invoice-note-block">
                  <h2 className="text-[10px] font-bold uppercase tracking-[.16em] text-[#8d7037]">Notes</h2>
                  <p className="invoice-note-copy mt-2 whitespace-pre-line text-xs leading-6 text-[#58656c]">{invoice.notes}</p>
                </section>
              )}
              {invoice.terms && (
                <section className="invoice-note-block border-t border-[#ded5c5] pt-4">
                  <h2 className="text-[10px] font-bold uppercase tracking-[.16em] text-[#8d7037]">Payment terms</h2>
                  <p className="invoice-note-copy mt-2 whitespace-pre-line text-xs leading-6 text-[#58656c]">{invoice.terms}</p>
                </section>
              )}
              {!voided && (
                <section className="invoice-note-block border-t border-[#ded5c5] pt-4">
                  <h2 className="text-[10px] font-bold uppercase tracking-[.16em] text-[#8d7037]">Payment details</h2>
                  {currency === "MVR" ? (
                    <>
                      {invoice.bank_accounts.map(account => (
                        <div key={account.bank} className="invoice-bank-account mt-3">
                          <p className="text-xs leading-5 text-[#58656c]">{account.bank}</p>
                          <p className="text-xs leading-5 text-[#26353b]">Account name: <strong>{account.accountName}</strong></p>
                          <p className="quote-bank-account-number break-all text-sm font-semibold leading-6 text-[#26353b]">Account number: {account.accountNumber}</p>
                        </div>
                      ))}
                      <p className="invoice-note-copy mt-3 text-xs leading-5 text-[#58656c]">Use <strong>{invoice.reference}</strong> as your payment reference.</p>
                    </>
                  ) : (
                    <p className="invoice-note-copy mt-2 text-xs leading-6 text-[#58656c]">Contact Tripelor to confirm payment details for this USD invoice. Quote <strong>{invoice.reference}</strong> when arranging payment.</p>
                  )}
                </section>
              )}
            </div>

            <aside className="invoice-total quote-total bg-[#071922] p-5 text-white" aria-label="Invoice totals">
              <p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#d9bd7b]">Invoice total</p>
              <p className="invoice-total-amount font-display mt-2 text-4xl leading-tight text-[#ead7aa]">{invoiceMoney(invoice.total, currency)}</p>
              <div className="invoice-total-breakdown mt-4 space-y-2 border-y border-white/20 py-4 text-xs">
                <AmountRow label="Subtotal" amount={invoiceMoney(invoice.subtotal, currency)} />
                {Number(invoice.discount_amount) > 0 && <AmountRow label="Discount" amount={`− ${invoiceMoney(invoice.discount_amount, currency)}`} />}
                {Number(invoice.fees_amount) > 0 && <AmountRow label="Other charges" amount={invoiceMoney(invoice.fees_amount, currency)} />}
                <AmountRow label="Amount paid (recorded)" amount={invoiceMoney(invoice.amount_paid, currency)} />
              </div>
              <div className="invoice-balance mt-4">
                <p className="text-[10px] font-bold uppercase tracking-[.16em] text-white/75">{voided ? "Payment not requested" : "Balance due"}</p>
                <p className="invoice-balance-amount mt-1 font-display text-3xl text-[#ead7aa]">{voided ? "VOID" : invoiceMoney(invoice.balance_due, currency)}</p>
              </div>
              <p className="invoice-note-copy quote-small mt-4 text-[11px] leading-5 text-white/75">
                {voided ? "This invoice has been voided." : status === "paid" ? "The full invoice amount has been recorded as paid. Thank you." : "Payments shown here are recorded by Tripelor. Contact us if you have already paid and the balance has not been updated."}
              </p>
            </aside>
          </div>

          <div className="invoice-footer mt-6 border-t border-[#ded5c5] pt-4 text-xs leading-5 text-[#58656c]">
            <p className="flex items-center gap-2 font-semibold text-[#8d7037]"><Headphones className="h-4 w-4 shrink-0" /> Tripelor Travel Advisor</p>
            <p className="mt-1">{issuer.email} · {issuer.phone}</p>
            <p className="mt-2">Booking confirmation and service availability are communicated separately by Tripelor.</p>
          </div>
        </section>
      </article>

      <div className="invoice-screen-actions no-print mx-auto mt-5 w-[min(100%-1rem,1120px)] rounded-xl bg-[#06151c] p-4 text-white">
        <ManualInvoiceActions
          reference={invoice.reference}
          total={Number(invoice.total)}
          balanceDue={Number(invoice.balance_due)}
          currency={currency}
          voided={voided}
        />
      </div>
    </main>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return <div className="min-w-0"><dt className="text-[9px] font-bold uppercase tracking-[.14em] text-[#8d7037]">{label}</dt><dd className="invoice-detail-value mt-2 font-semibold leading-5 text-[#39484e]">{value}</dd></div>;
}

function AmountRow({ label, amount }: { label: string; amount: string }) {
  return <p className="flex justify-between gap-3 text-white/75"><span>{label}</span><strong className="text-right text-white">{amount}</strong></p>;
}
