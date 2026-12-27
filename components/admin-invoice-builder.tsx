"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ArrowLeft, CheckCircle2, Copy, CreditCard, ExternalLink, FileText, Plus, RefreshCw, Search, Trash2, X } from "lucide-react";
import {
  calculateInvoiceTotals,
  invoiceDate,
  invoiceMoney,
  invoicePaymentStatus,
  maldivesInvoiceToday,
  type InvoiceItem,
  type InvoiceRecord,
} from "@/lib/manual-invoice";
import { QUOTATION_BANK_ACCOUNTS } from "@/lib/quotation-bank-details";

type EditableItem = Omit<InvoiceItem, "quantity" | "unitPrice" | "nights" | "lineTotal"> & {
  quantity: string;
  unitPrice: string;
  nights: string;
};

type InvoiceForm = {
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  customerAddress: string;
  bookingReference: string;
  sourceQuotationId: string;
  issueDate: string;
  dueDate: string;
  checkIn: string;
  checkOut: string;
  currency: "USD" | "MVR";
  items: EditableItem[];
  discountAmount: string;
  feesAmount: string;
  amountPaid: string;
  notes: string;
  terms: string;
};

type QuotationSource = {
  id: string;
  reference: string;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  check_in: string | null;
  check_out: string | null;
  currency: "USD" | "MVR";
  items: Array<{ id?: string; category: InvoiceItem["category"]; label: string; details: string; quantity: number; unitPrice: number }>;
  discount_amount: number;
  fees_amount: number;
  notes: string;
};

const field = "mt-2 min-h-12 w-full min-w-0 rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-sm text-white outline-none transition focus:border-gold/60 disabled:opacity-60";
const moneyInput = { type: "number", min: "0", max: "10000000", step: "0.01", inputMode: "decimal" as const };
const statusLabels: Record<string, string> = { unpaid: "Unpaid", partial: "Part paid", paid: "Paid", overdue: "Overdue", void: "Voided" };

function blankItem(id: string, category: InvoiceItem["category"] = "stay", nights = "1"): EditableItem {
  return { id, category, label: "", details: "", quantity: "1", unitPrice: "", nights, rateBasis: category === "stay" ? "per_night" : "per_item" };
}

function blankForm(): InvoiceForm {
  return {
    customerName: "", customerEmail: "", customerPhone: "", customerAddress: "", bookingReference: "", sourceQuotationId: "",
    issueDate: "", dueDate: "", checkIn: "", checkOut: "", currency: "USD", items: [blankItem("first-item")],
    discountAmount: "0", feesAmount: "0", amountPaid: "0", notes: "",
    terms: "Please use the invoice reference when making payment. Contact Tripelor to confirm payment arrangements and any booking changes.",
  };
}

function nightsBetween(checkIn: string, checkOut: string) {
  const nights = (Date.parse(`${checkOut}T00:00:00Z`) - Date.parse(`${checkIn}T00:00:00Z`)) / 86_400_000;
  return Number.isInteger(nights) && nights > 0 && nights <= 365 ? nights : 0;
}

function numericItems(items: EditableItem[]): InvoiceItem[] {
  return items.map(item => ({
    ...item,
    quantity: Number(item.quantity),
    unitPrice: Number(item.unitPrice),
    nights: item.rateBasis === "per_night" ? Number(item.nights) : 1,
    lineTotal: Math.round(Number(item.unitPrice) * 100) * Number(item.quantity) * (item.rateBasis === "per_night" ? Number(item.nights) : 1) / 100,
  }));
}

function invoicePath(invoice: InvoiceRecord) {
  return `/invoice/${invoice.share_token}`;
}

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

export default function AdminInvoiceBuilder({ quotationId = "" }: { quotationId?: string }) {
  const [form, setForm] = useState<InvoiceForm>(blankForm);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [importing, setImporting] = useState(Boolean(quotationId));
  const [importFailed, setImportFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [created, setCreated] = useState<InvoiceRecord | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [authError, setAuthError] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [editingPayment, setEditingPayment] = useState<InvoiceRecord | null>(null);
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentNote, setPaymentNote] = useState("");
  const [voiding, setVoiding] = useState<InvoiceRecord | null>(null);
  const [voidReason, setVoidReason] = useState("");
  const [busyId, setBusyId] = useState("");
  const [copiedId, setCopiedId] = useState("");
  const savingRef = useRef(false);
  const mutationRef = useRef(false);
  const lastAttempt = useRef<{ fingerprint: string; requestId: string } | null>(null);
  const importedId = useRef("");
  const feedback = useRef<HTMLDivElement>(null);

  async function requestJson(url: string, options?: RequestInit) {
    const response = await fetch(url, { ...options, cache: "no-store" });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) setAuthError(true);
      throw Object.assign(new Error(data.error || (response.status === 401 ? "Please sign in again to continue." : "Unable to complete this request. Please try again.")), { status: response.status });
    }
    return data;
  }

  async function refresh() {
    setLoading(true);
    try {
      const data = await requestJson("/api/admin/invoices");
      setInvoices(data.invoices || []);
      setEditingPayment(null);
      setVoiding(null);
    } catch (cause) {
      setError(errorMessage(cause, "Unable to load invoices."));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    setForm(current => ({ ...current, issueDate: current.issueDate || maldivesInvoiceToday() }));
    requestJson("/api/admin/invoices")
      .then(data => { if (active) setInvoices(data.invoices || []); })
      .catch(cause => { if (active) setError(errorMessage(cause, "Unable to load invoices.")); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!quotationId || importedId.current === quotationId) return;
    let active = true;
    setImporting(true);
    requestJson("/api/admin/quotations")
      .then(data => {
        if (!active || importedId.current === quotationId) return;
        const quote = (data.quotations || []).find((item: QuotationSource) => item.id === quotationId) as QuotationSource | undefined;
        if (!quote) throw new Error("This quotation could not be found in the recent quotation history. Start a blank invoice or open another quotation.");
        if (!Array.isArray(quote.items) || quote.items.length === 0 || quote.items.length > 30) throw new Error("This quotation does not have valid invoice items. Please start a blank invoice.");
        setForm({
          ...blankForm(), issueDate: maldivesInvoiceToday(),
          customerName: quote.customer_name || "", customerEmail: quote.customer_email || "", customerPhone: quote.customer_phone || "",
          bookingReference: quote.reference, sourceQuotationId: quote.id,
          checkIn: quote.check_in || "", checkOut: quote.check_out || "", currency: quote.currency,
          // Saved quotation stay prices already cover the whole stay per room.
          // Import their quantity and price as-is; multiplying nights again would overcharge.
          items: quote.items.map((item, index) => ({
            id: item.id || `quoted-item-${index + 1}`, category: item.category, label: item.label, details: item.details || "",
            quantity: String(item.quantity), unitPrice: String(item.unitPrice), rateBasis: "per_item", nights: "1",
          })),
          discountAmount: String(quote.discount_amount || 0), feesAmount: String(quote.fees_amount || 0), amountPaid: "0", notes: quote.notes || "",
        });
        importedId.current = quotationId;
        setImportFailed(false);
        setMessage(`Copied ${quote.reference}. Review the details and payment terms, then generate the invoice.`);
      })
      .catch(cause => {
        if (active) { setImportFailed(true); setError(errorMessage(cause, "Unable to import quotation.")); }
      })
      .finally(() => { if (active) setImporting(false); });
    return () => { active = false; };
  }, [quotationId]);

  const items = useMemo(() => numericItems(form.items), [form.items]);
  const preview = useMemo(() => {
    try {
      return { totals: calculateInvoiceTotals(items, Number(form.discountAmount), Number(form.feesAmount), Number(form.amountPaid)), error: "" };
    } catch (cause) {
      return { totals: null, error: errorMessage(cause, "Check the invoice amounts.") };
    }
  }, [items, form.discountAmount, form.feesAmount, form.amountPaid]);

  const visibleInvoices = useMemo(() => {
    const search = query.trim().toLowerCase();
    return invoices.filter(invoice => {
      const status = invoicePaymentStatus(invoice);
      return (filter === "all" || status === filter)
        && (!search || `${invoice.reference} ${invoice.customer_name} ${invoice.booking_reference}`.toLowerCase().includes(search));
    });
  }, [invoices, query, filter]);

  const outstanding = useMemo(() => {
    const totals = { MVR: 0, USD: 0 };
    for (const invoice of invoices) {
      if (invoice.status !== "void") totals[invoice.currency] += Math.round(Number(invoice.balance_due) * 100);
    }
    return { MVR: totals.MVR / 100, USD: totals.USD / 100 };
  }, [invoices]);

  function change<K extends keyof InvoiceForm>(key: K, value: InvoiceForm[K]) {
    setForm(current => ({ ...current, [key]: value }));
  }

  function changeDate(key: "checkIn" | "checkOut", value: string) {
    setForm(current => {
      const next = { ...current, [key]: value };
      const nights = nightsBetween(next.checkIn, next.checkOut);
      return nights ? { ...next, items: next.items.map(item => item.rateBasis === "per_night" ? { ...item, nights: String(nights) } : item) } : next;
    });
  }

  function changeItem(id: string, values: Partial<EditableItem>) {
    setForm(current => ({ ...current, items: current.items.map(item => item.id === id ? { ...item, ...values } : item) }));
  }

  function addItem(category: InvoiceItem["category"]) {
    if (form.items.length >= 30) return;
    const nights = String(nightsBetween(form.checkIn, form.checkOut) || 1);
    setForm(current => ({ ...current, items: [...current.items, blankItem(crypto.randomUUID(), category, nights)] }));
  }

  function startNew() {
    if (savingRef.current || importing) return;
    setForm({ ...blankForm(), issueDate: maldivesInvoiceToday() });
    setCreated(null);
    setImportFailed(false);
    setError("");
    setMessage("");
    lastAttempt.current = null;
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingRef.current || importing || importFailed || authError) return;
    setError("");
    setMessage("");
    if (preview.error || !preview.totals) { setError(preview.error || "Check the invoice amounts."); feedback.current?.scrollIntoView({ block: "center", behavior: "smooth" }); return; }
    savingRef.current = true;
    setSaving(true);
    const payload = {
      ...form, sourceQuotationId: form.sourceQuotationId || undefined, items,
      discountAmount: Number(form.discountAmount), feesAmount: Number(form.feesAmount), amountPaid: Number(form.amountPaid),
    };
    const fingerprint = JSON.stringify(payload);
    if (!lastAttempt.current || lastAttempt.current.fingerprint !== fingerprint) lastAttempt.current = { fingerprint, requestId: crypto.randomUUID() };
    try {
      const data = await requestJson("/api/admin/invoices", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, requestId: lastAttempt.current.requestId }),
      });
      if (!data.invoice) throw new Error("The invoice was not returned. Refresh the history before trying again.");
      setCreated(data.invoice);
      setInvoices(current => [data.invoice, ...current.filter(invoice => invoice.id !== data.invoice.id)]);
      setMessage(`Invoice ${data.invoice.reference} is saved and ready to open.`);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (cause) {
      setError(errorMessage(cause, "Unable to create invoice."));
      feedback.current?.scrollIntoView({ block: "center", behavior: "smooth" });
    } finally {
      setSaving(false);
      savingRef.current = false;
    }
  }

  async function copyLink(invoice: InvoiceRecord) {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${invoicePath(invoice)}`);
      setCopiedId(invoice.id);
      window.setTimeout(() => setCopiedId(""), 2200);
    } catch {
      setError("Unable to copy this link. Open the invoice and copy its address from your browser.");
    }
  }

  function openPayment(invoice: InvoiceRecord) {
    setEditingPayment(invoice);
    setPaymentAmount(String(invoice.amount_paid));
    setPaymentNote("");
    setVoiding(null);
    setError("");
  }

  async function updateInvoice(event: FormEvent<HTMLFormElement>, action: "payment" | "void") {
    event.preventDefault();
    const invoice = action === "payment" ? editingPayment : voiding;
    if (!invoice || mutationRef.current || authError) return;
    mutationRef.current = true;
    setBusyId(invoice.id);
    setError("");
    setMessage("");
    try {
      const data = await requestJson("/api/admin/invoices", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(action === "payment"
          ? { id: invoice.id, version: invoice.version, action, amountPaid: Number(paymentAmount), paymentNote }
          : { id: invoice.id, version: invoice.version, action, reason: voidReason }),
      });
      if (!data.invoice) throw new Error("Please refresh the history to check this invoice.");
      setInvoices(current => current.map(item => item.id === invoice.id ? data.invoice : item));
      setCreated(current => current?.id === invoice.id ? data.invoice : current);
      setEditingPayment(null);
      setVoiding(null);
      setMessage(action === "payment" ? `Payment total updated for ${invoice.reference}.` : `${invoice.reference} has been voided.`);
    } catch (cause) {
      setError(errorMessage(cause, "Unable to update this invoice. Refresh its history before trying again."));
      if (cause && typeof cause === "object" && "status" in cause && cause.status === 409) await refresh();
      feedback.current?.scrollIntoView({ block: "center", behavior: "smooth" });
    } finally {
      mutationRef.current = false;
      setBusyId("");
    }
  }

  return (
    <main className="container py-8 pb-28 md:py-14">
      <Link href="/admin" className="inline-flex min-h-11 items-center gap-2 text-sm text-gray-400 hover:text-white"><ArrowLeft className="h-4 w-4" /> Back to Admin</Link>
      <div className="mt-5 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[.22em] text-gold"><FileText className="h-4 w-4" /> Tripelor Admin</p>
          <h1 className="mt-2 text-3xl font-semibold md:text-5xl">Invoice Maker</h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-gray-400">Create an invoice, record payments and share a clear balance with your customer.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/admin/quotations" className="btn-outline min-h-11 px-4 text-xs">Quotations</Link>
          <button type="button" onClick={startNew} disabled={saving || importing} className="btn-outline min-h-11 gap-2 px-4 text-xs disabled:opacity-50"><Plus className="h-4 w-4" /> New Invoice</button>
        </div>
      </div>

      <div ref={feedback} className="scroll-mt-32">
        {error && <div role="alert" className="mt-6 rounded-xl border border-red-400/30 bg-red-400/5 p-4 text-sm leading-6"><p>{error}</p>{authError && <Link href={`/login?next=${encodeURIComponent(`/admin/invoices${quotationId ? `?quotation=${quotationId}` : ""}`)}`} className="mt-2 inline-flex font-semibold underline">Sign in again</Link>}{importFailed && <button type="button" onClick={startNew} className="btn-outline mt-3 min-h-10 px-4 text-xs">Start a blank invoice</button>}</div>}
        {message && <p role="status" className="mt-6 rounded-xl border border-gold/30 bg-gold/5 p-4 text-sm leading-6">{message}</p>}
      </div>

      {created ? (
        <section className="mt-7 rounded-2xl border border-gold/35 bg-gold/[.06] p-6 md:p-8">
          <CheckCircle2 className="h-8 w-8 text-gold" />
          <div className="mt-4 flex flex-wrap items-center gap-3"><h2 className="text-2xl font-semibold">{created.reference}</h2><StatusBadge invoice={created} /></div>
          <p className="mt-2 text-gray-400">{created.customer_name} · {invoiceMoney(created.total, created.currency)}</p>
          <p className="mt-2 text-sm text-gray-400">Balance due: <strong className="text-white">{created.status === "void" ? "Voided" : invoiceMoney(created.balance_due, created.currency)}</strong></p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href={invoicePath(created)} target="_blank" rel="noreferrer" className="btn-gold min-h-12 gap-2"><ExternalLink className="h-4 w-4" /> Open Invoice · PDF / JPG</Link>
            <button type="button" onClick={() => copyLink(created)} className="btn-outline min-h-12 gap-2"><Copy className="h-4 w-4" /> {copiedId === created.id ? "Link copied" : "Copy Invoice Link"}</button>
          </div>
          <p className="mt-4 text-xs leading-6 text-gray-500">Open the invoice to download a JPG or save / print a PDF. Your invoice is also available in the history below.</p>
        </section>
      ) : (
        <form onSubmit={generate} className="mt-8">
          <fieldset disabled={saving || importing || authError || importFailed} className="min-w-0">
            {importing && <p role="status" className="mb-5 text-sm text-gray-400">Copying quotation details…</p>}
            {form.sourceQuotationId && <p className="mb-5 rounded-xl border border-gold/25 p-4 text-sm leading-6">Based on <strong>{form.bookingReference}</strong>. The quotation amounts have been copied without recalculating the stay price. Review all details before issuing.</p>}
            <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(300px,380px)]">
              <div className="min-w-0 space-y-5">
                <Panel title="1. Customer and dates">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field title="Customer name *"><input required maxLength={120} autoComplete="name" value={form.customerName} onChange={event => change("customerName", event.target.value)} className={field} /></Field>
                    <Field title="Booking / quotation reference"><input maxLength={120} value={form.bookingReference} onChange={event => change("bookingReference", event.target.value)} className={field} placeholder="Optional reference" /></Field>
                    <Field title="Email"><input type="email" maxLength={250} autoComplete="email" value={form.customerEmail} onChange={event => change("customerEmail", event.target.value)} className={field} /></Field>
                    <Field title="Phone / WhatsApp"><input type="tel" maxLength={60} autoComplete="tel" value={form.customerPhone} onChange={event => change("customerPhone", event.target.value)} className={field} /></Field>
                    <div className="sm:col-span-2"><Field title="Billing address"><textarea rows={2} maxLength={500} autoComplete="street-address" value={form.customerAddress} onChange={event => change("customerAddress", event.target.value)} className={field} /></Field></div>
                    <Field title="Invoice date *"><input required type="date" value={form.issueDate} onChange={event => change("issueDate", event.target.value)} className={field} /></Field>
                    <Field title="Payment due date"><input type="date" min={form.issueDate || undefined} value={form.dueDate} onChange={event => change("dueDate", event.target.value)} className={field} /></Field>
                    <Field title="Stay check-in (optional)"><input type="date" value={form.checkIn} onChange={event => changeDate("checkIn", event.target.value)} className={field} /></Field>
                    <Field title="Stay check-out (optional)"><input type="date" min={form.checkIn || undefined} value={form.checkOut} onChange={event => changeDate("checkOut", event.target.value)} className={field} /></Field>
                    <Field title="Invoice currency"><select value={form.currency} onChange={event => change("currency", event.target.value as InvoiceForm["currency"])} className={field}><option value="USD">USD — US Dollar</option><option value="MVR">MVR — Maldivian Rufiyaa</option></select></Field>
                    <p className="self-end pb-3 text-xs leading-6 text-gray-500">Enter all amounts in the selected currency. Changing currency does not convert the prices.</p>
                  </div>
                </Panel>

                <Panel title="2. Invoice items">
                  <p className="-mt-1 mb-5 text-xs leading-6 text-gray-500">Accommodation can use a rate per room per night, or a total price for the whole stay. Each line shows its calculation.</p>
                  <div className="space-y-5">
                    {form.items.map((item, index) => {
                      const line = items[index];
                      const nightRate = item.rateBasis === "per_night";
                      return (
                        <section key={item.id} aria-label={`Invoice item ${index + 1}`} className="min-w-0 rounded-xl border border-white/10 bg-black/10 p-4">
                          <div className="flex items-center justify-between gap-3"><h3 className="text-sm font-semibold">Item {index + 1}</h3><button type="button" aria-label={`Remove item ${index + 1}`} disabled={form.items.length === 1} onClick={() => change("items", form.items.filter(row => row.id !== item.id))} className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg border border-white/10 text-gray-400 disabled:opacity-30"><Trash2 className="h-4 w-4" /></button></div>
                          <div className="mt-3 grid gap-4 sm:grid-cols-2">
                            <Field title="Type"><select value={item.category} onChange={event => { const category = event.target.value as InvoiceItem["category"]; changeItem(item.id, { category, rateBasis: category === "stay" ? item.rateBasis : "per_item", nights: category === "stay" ? item.nights : "1" }); }} className={field}><option value="stay">Accommodation</option><option value="transfer">Transfer</option><option value="excursion">Excursion</option><option value="other">Other service</option></select></Field>
                            <Field title="Description *"><input required maxLength={180} value={item.label} onChange={event => changeItem(item.id, { label: event.target.value })} className={field} placeholder={item.category === "stay" ? "Property · room type" : "Service name"} /></Field>
                            <div className="sm:col-span-2"><Field title="Details"><textarea rows={2} maxLength={500} value={item.details} onChange={event => changeItem(item.id, { details: event.target.value })} className={field} placeholder={item.category === "stay" ? "Meal plan, guests and inclusions" : "Service dates and inclusions"} /></Field></div>
                            {item.category === "stay" && <div className="sm:col-span-2"><Field title="Accommodation price basis"><select value={item.rateBasis} onChange={event => changeItem(item.id, { rateBasis: event.target.value as InvoiceItem["rateBasis"], nights: event.target.value === "per_night" ? String(nightsBetween(form.checkIn, form.checkOut) || Number(item.nights) || 1) : "1" })} className={field}><option value="per_night">Per room per night</option><option value="per_item">Whole stay per room</option></select></Field></div>}
                            <Field title={nightRate ? `Nightly rate (${form.currency}) *` : item.category === "stay" ? `Whole stay per room (${form.currency}) *` : `Unit price (${form.currency}) *`}><input {...moneyInput} required value={item.unitPrice} onChange={event => changeItem(item.id, { unitPrice: event.target.value })} className={field} placeholder="0.00" /></Field>
                            <Field title={item.category === "stay" ? "Rooms *" : "Quantity *"}><input type="number" inputMode="numeric" required min="1" max="1000" step="1" value={item.quantity} onChange={event => changeItem(item.id, { quantity: event.target.value })} className={field} /></Field>
                            {nightRate && <Field title="Nights *"><input type="number" inputMode="numeric" required min="1" max="365" step="1" value={item.nights} onChange={event => changeItem(item.id, { nights: event.target.value })} className={field} /></Field>}
                          </div>
                          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-4">
                            <p className="text-xs leading-5 text-gray-400">{invoiceMoney(Number(item.unitPrice) || 0, form.currency)}{nightRate ? ` × ${item.nights || "0"} night${item.nights === "1" ? "" : "s"}` : ""} × {item.quantity || "0"} {item.category === "stay" ? `room${item.quantity === "1" ? "" : "s"}` : "unit(s)"}</p>
                            <strong className="text-sm text-gold">{Number.isFinite(line.lineTotal) && line.lineTotal >= 0 ? invoiceMoney(line.lineTotal, form.currency) : "—"}</strong>
                          </div>
                        </section>
                      );
                    })}
                  </div>
                  <div className="mt-5 flex flex-wrap gap-2">
                    {([['stay', 'Add room'], ['transfer', 'Add transfer'], ['excursion', 'Add excursion'], ['other', 'Add item']] as const).map(([category, label]) => <button key={category} type="button" onClick={() => addItem(category)} disabled={form.items.length >= 30} className="btn-outline min-h-11 gap-2 px-3 text-xs disabled:opacity-40"><Plus className="h-3.5 w-3.5" /> {label}</button>)}
                  </div>
                </Panel>

                <Panel title="3. Adjustments and payment">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field title={`Discount (${form.currency})`}><input {...moneyInput} required value={form.discountAmount} onChange={event => change("discountAmount", event.target.value)} className={field} /></Field>
                    <Field title={`Additional charges (${form.currency})`}><input {...moneyInput} required value={form.feesAmount} onChange={event => change("feesAmount", event.target.value)} className={field} /></Field>
                    <Field title={`Amount already received (${form.currency})`}><input {...moneyInput} required value={form.amountPaid} onChange={event => change("amountPaid", event.target.value)} className={field} /></Field>
                    <p className="self-center text-xs leading-6 text-gray-500">Record only payments you have received. The remaining balance is calculated automatically. Add any agreed taxes or fees explicitly.</p>
                    <div className="sm:col-span-2"><Field title="Notes for the customer"><textarea rows={3} maxLength={3000} value={form.notes} onChange={event => change("notes", event.target.value)} className={field} placeholder="Payment instructions, inclusions or other notes" /></Field></div>
                    <div className="sm:col-span-2"><Field title="Payment terms"><textarea rows={4} maxLength={5000} value={form.terms} onChange={event => change("terms", event.target.value)} className={field} /></Field></div>
                  </div>
                </Panel>
              </div>

              <aside className="min-w-0 rounded-2xl border border-gold/30 bg-gold/[.035] p-5 md:p-6 xl:sticky xl:top-24">
                <p className="text-[10px] font-semibold uppercase tracking-[.2em] text-gold">Invoice summary</p>
                <h2 className="font-display mt-3 break-words text-3xl">{form.customerName || "Customer invoice"}</h2>
                <dl className="mt-5 space-y-3 text-sm text-gray-400">
                  <Summary label="Issue date" value={form.issueDate ? invoiceDate(form.issueDate) : "—"} />
                  <Summary label="Payment due" value={form.dueDate ? invoiceDate(form.dueDate) : "Not specified"} />
                  {form.checkIn && form.checkOut && <Summary label="Stay dates" value={`${invoiceDate(form.checkIn)} – ${invoiceDate(form.checkOut)}`} />}
                  {form.bookingReference && <Summary label="Reference" value={form.bookingReference} />}
                </dl>
                <div className="mt-6 space-y-3 border-y border-white/10 py-5">
                  {items.map((item, index) => <div key={item.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 text-sm"><span className="min-w-0 break-words text-gray-400">{item.label || `Item ${index + 1}`}</span><strong className="whitespace-nowrap text-white">{Number.isFinite(item.lineTotal) && item.lineTotal >= 0 ? invoiceMoney(item.lineTotal, form.currency) : "—"}</strong></div>)}
                </div>
                {preview.error && <p role="alert" className="mt-4 text-sm leading-6">{preview.error}</p>}
                <dl className="mt-5 space-y-3 text-sm text-gray-400">
                  <Summary label="Subtotal" value={preview.totals ? invoiceMoney(preview.totals.subtotal, form.currency) : "—"} />
                  {Number(form.discountAmount) > 0 && <Summary label="Discount" value={`− ${invoiceMoney(Number(form.discountAmount), form.currency)}`} />}
                  {Number(form.feesAmount) > 0 && <Summary label="Additional charges" value={invoiceMoney(Number(form.feesAmount), form.currency)} />}
                  <Summary label="Invoice total" value={preview.totals ? invoiceMoney(preview.totals.total, form.currency) : "—"} />
                  <Summary label="Already received" value={invoiceMoney(Number(form.amountPaid) || 0, form.currency)} />
                </dl>
                <p className="mt-6 text-[10px] font-semibold uppercase tracking-[.18em] text-gray-500">Balance due</p>
                <p className="font-display mt-2 break-words text-3xl text-gold sm:text-4xl" aria-live="polite">{preview.totals ? invoiceMoney(preview.totals.balanceDue, form.currency) : "—"}</p>
                {form.currency === "MVR" ? <div className="mt-6 space-y-3 border-t border-white/10 pt-5 text-xs leading-5 text-gray-400">
                  {QUOTATION_BANK_ACCOUNTS.map(account => <div key={account.bank}><p className="font-semibold text-white">{account.bank}</p><p>Account name: {account.accountName}</p><p>Account number: <span className="break-all">{account.accountNumber}</span></p></div>)}
                </div> : <p className="mt-6 border-t border-white/10 pt-5 text-xs leading-6 text-gray-500">For USD payment instructions, contact Tripelor at bookings@tripelor.com.</p>}
                <button type="submit" disabled={saving || Boolean(preview.error) || importing || importFailed || authError} className="btn-gold mt-6 min-h-12 w-full justify-center gap-2 disabled:opacity-50"><FileText className="h-4 w-4" /> {saving ? "Generating invoice…" : "Generate Invoice"}</button>
                <p className="mt-4 text-xs leading-6 text-gray-500">Check prices before generating. Saved invoices keep these amounts; payments can be updated later. Creating an invoice does not reserve rooms or collect a payment.</p>
              </aside>
            </div>
          </fieldset>
        </form>
      )}

      <section className="mt-12" id="invoice-history">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div><p className="text-[10px] font-semibold uppercase tracking-[.2em] text-gold">Invoice history</p><h2 className="mt-2 text-2xl font-semibold">Recent Invoices</h2><p className="mt-2 text-xs text-gray-500">{invoices.length} saved · Showing up to 250 recent invoices</p></div>
          <button type="button" onClick={refresh} disabled={loading || Boolean(busyId)} className="btn-outline min-h-11 gap-2 px-4 text-xs disabled:opacity-50"><RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Refresh History</button>
        </div>
        {invoices.length > 0 && <div className="mt-5 grid gap-3 sm:grid-cols-2"><div className="rounded-xl border border-white/10 p-4"><p className="text-xs text-gray-500">USD balance due · recent invoices</p><p className="mt-2 text-xl font-semibold">{invoiceMoney(outstanding.USD, "USD")}</p></div><div className="rounded-xl border border-white/10 p-4"><p className="text-xs text-gray-500">MVR balance due · recent invoices</p><p className="mt-2 text-xl font-semibold">{invoiceMoney(outstanding.MVR, "MVR")}</p></div></div>}
        <div className="mt-5 grid gap-3 sm:grid-cols-[minmax(0,1fr)_180px]">
          <div className="relative"><Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" /><input aria-label="Search invoices" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search customer, invoice or booking reference" className={`${field} !mt-0 pl-11`} /></div>
          <select aria-label="Filter invoices by payment status" value={filter} onChange={event => setFilter(event.target.value)} className={`${field} !mt-0`}><option value="all">All statuses</option>{Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
        </div>
        <div className="mt-5 grid gap-4">
          {loading && !invoices.length ? <p role="status" className="p-8 text-center text-sm text-gray-500">Loading invoices…</p> : !visibleInvoices.length ? <p className="rounded-2xl border border-white/10 p-8 text-center text-sm text-gray-500">{invoices.length ? "No invoices match your search." : "Your saved invoices will appear here."}</p> : visibleInvoices.map(invoice => (
            <article key={invoice.id} className="min-w-0 rounded-2xl border border-white/10 bg-white/[.025] p-5">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0"><div className="flex flex-wrap items-center gap-3"><span className="break-all text-[10px] font-semibold uppercase tracking-[.16em] text-gold">{invoice.reference}</span><StatusBadge invoice={invoice} /></div><h3 className="mt-3 break-words text-xl font-semibold">{invoice.customer_name}</h3><p className="mt-2 text-xs leading-6 text-gray-500">Issued {invoiceDate(invoice.issue_date)}{invoice.due_date ? ` · Due ${invoiceDate(invoice.due_date)}` : ""}{invoice.booking_reference ? ` · ${invoice.booking_reference}` : ""}</p></div>
                <div className="text-sm sm:text-right"><p className="font-semibold">{invoiceMoney(invoice.total, invoice.currency)}</p><p className="mt-2 text-gray-400">Received {invoiceMoney(invoice.amount_paid, invoice.currency)}</p><p className="mt-2 font-semibold text-gold">{invoice.status === "void" ? "Voided" : `Due ${invoiceMoney(invoice.balance_due, invoice.currency)}`}</p></div>
              </div>
              {invoice.status === "void" && invoice.void_reason && <p className="mt-4 break-words text-xs leading-6 text-gray-500">Void reason: {invoice.void_reason}</p>}
              <div className="mt-5 flex flex-wrap gap-2">
                <Link href={invoicePath(invoice)} target="_blank" rel="noreferrer" className="btn-outline min-h-11 gap-2 px-3 text-xs"><ExternalLink className="h-3.5 w-3.5" /> Open · PDF / JPG</Link>
                <button type="button" onClick={() => copyLink(invoice)} className="btn-outline min-h-11 gap-2 px-3 text-xs"><Copy className="h-3.5 w-3.5" /> {copiedId === invoice.id ? "Copied" : "Copy Link"}</button>
                {invoice.status !== "void" && <><button type="button" disabled={Boolean(busyId) || authError} onClick={() => openPayment(invoice)} className="btn-outline min-h-11 gap-2 px-3 text-xs disabled:opacity-50"><CreditCard className="h-3.5 w-3.5" /> Update Payment</button><button type="button" disabled={Boolean(busyId) || authError} onClick={() => { setVoiding(invoice); setVoidReason(""); setEditingPayment(null); setError(""); }} className="btn-outline min-h-11 px-3 text-xs disabled:opacity-50">Void Invoice</button></>}
              </div>
              {editingPayment?.id === invoice.id && <form onSubmit={event => updateInvoice(event, "payment")} className="mt-5 rounded-xl border border-gold/25 p-4"><fieldset disabled={Boolean(busyId)}><div className="flex items-center justify-between gap-3"><h4 className="text-sm font-semibold">Record payment received</h4><button type="button" aria-label="Close payment form" onClick={() => setEditingPayment(null)} className="flex min-h-10 min-w-10 items-center justify-center"><X className="h-4 w-4" /></button></div><p className="mt-2 text-xs leading-6 text-gray-500">Enter the total received so far, including earlier payments. For a correction, enter the correct total. This records payment without charging the customer.</p><div className="mt-3 grid gap-4 sm:grid-cols-2"><Field title={`Total received (${invoice.currency})`}><input {...moneyInput} max={Number(invoice.total)} required value={paymentAmount} onChange={event => setPaymentAmount(event.target.value)} className={field} /></Field><Field title="Internal payment note"><input maxLength={500} value={paymentNote} onChange={event => setPaymentNote(event.target.value)} className={field} placeholder="Bank transfer reference or correction note" /></Field></div><div className="mt-4 flex flex-wrap gap-2"><button type="submit" className="btn-gold min-h-11 px-4 text-xs">{busyId === invoice.id ? "Saving…" : "Save Payment Total"}</button><button type="button" onClick={() => setEditingPayment(null)} className="btn-outline min-h-11 px-4 text-xs">Cancel</button></div></fieldset></form>}
              {voiding?.id === invoice.id && <form onSubmit={event => updateInvoice(event, "void")} className="mt-5 rounded-xl border border-red-400/25 p-4"><fieldset disabled={Boolean(busyId)}><h4 className="text-sm font-semibold">Void {invoice.reference}?</h4><p className="mt-2 text-xs leading-6 text-gray-500">The invoice will remain in history and its shared document will show Voided. This does not refund or change a booking.</p><div className="mt-3"><Field title="Reason for voiding *"><input required maxLength={500} value={voidReason} onChange={event => setVoidReason(event.target.value)} className={field} placeholder="For example, replaced by a corrected invoice" /></Field></div><div className="mt-4 flex flex-wrap gap-2"><button type="submit" className="btn-outline min-h-11 border-red-400/40 px-4 text-xs">{busyId === invoice.id ? "Voiding…" : "Confirm Void Invoice"}</button><button type="button" onClick={() => setVoiding(null)} className="btn-outline min-h-11 px-4 text-xs">Keep Invoice</button></div></fieldset></form>}
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return <section className="min-w-0 rounded-2xl border border-white/10 bg-white/[.025] p-5 md:p-6"><h2 className="text-lg font-semibold">{title}</h2><div className="mt-5">{children}</div></section>;
}

function Field({ title, children }: { title: string; children: ReactNode }) {
  return <label className="block min-w-0 text-sm font-medium text-gray-300">{title}{children}</label>;
}

function Summary({ label, value }: { label: string; value: string }) {
  return <div className="flex items-start justify-between gap-4"><dt>{label}</dt><dd className="max-w-[65%] break-words text-right font-semibold text-white">{value}</dd></div>;
}

function StatusBadge({ invoice }: { invoice: InvoiceRecord }) {
  const status = invoicePaymentStatus(invoice);
  return <span className={`rounded-full border px-3 py-1 text-[10px] font-semibold ${status === "paid" ? "border-emerald-600/30 text-emerald-700" : status === "overdue" ? "border-red-500/30 text-red-700" : "border-white/10 text-gray-400"}`}>{statusLabels[status] || status}</span>;
}
