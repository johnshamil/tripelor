import { createHash, randomUUID } from "node:crypto";
import { calculateInvoiceTotals, InvoiceError, InvoiceRecord, INVOICE_UUID, invoiceMoneyCents, maldivesInvoiceToday, validateInvoice } from "@/lib/manual-invoice";
import { QUOTATION_BANK_ACCOUNTS } from "@/lib/quotation-bank-details";

const publicFields = "id,reference,share_token,source_quotation_id,booking_reference,customer_name,customer_email,customer_phone,customer_address,issue_date,due_date,check_in,check_out,currency,items,subtotal,discount_amount,fees_amount,total,amount_paid,balance_due,notes,terms,status,void_reason,issuer,bank_accounts,version,created_at,updated_at";
const issuer = { tradingName: "Tripelor", name: "Nexus Gaming Pvt Ltd", registrationNumber: "C03772023", email: "bookings@tripelor.com", phone: "+960 942 9403" };

async function invoiceDB(path: string, init: RequestInit = {}) {
  const url = process.env.SUPABASE_URL?.replace(/\/$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new InvoiceError("Invoice storage is temporarily unavailable.", 503);
  let response: Response;
  try {
    response = await fetch(`${url}/rest/v1/${path}`, {
      ...init,
      headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json", Prefer: "return=representation", ...init.headers },
      cache: "no-store", signal: AbortSignal.timeout(10000),
    });
  } catch { throw new InvoiceError("Unable to reach invoice storage. Please try again.", 503); }
  const rows = await response.json().catch(() => null);
  if (!response.ok || !Array.isArray(rows)) throw new InvoiceError("Unable to save or load invoices. Please try again.", 503);
  return rows;
}

function documentRow(row: Record<string, any>): InvoiceRecord {
  const clean = Object.fromEntries(publicFields.split(",").map(field => [field, row[field]]));
  for (const field of ["subtotal", "discount_amount", "fees_amount", "total", "amount_paid", "balance_due", "version"]) clean[field] = Number(clean[field]);
  return { ...clean, share_url: `/invoice/${row.share_token}` } as InvoiceRecord;
}

export async function listInvoices() {
  const rows = await invoiceDB(`manual_invoices?select=${publicFields}&order=created_at.desc&limit=250`);
  return rows.map(documentRow);
}

export async function getInvoiceByToken(token: string): Promise<InvoiceRecord | null> {
  if (!INVOICE_UUID.test(token)) return null;
  const rows = await invoiceDB(`manual_invoices?share_token=eq.${encodeURIComponent(token)}&select=${publicFields}&limit=1`);
  return rows[0] ? documentRow(rows[0]) : null;
}

export async function invoiceBody(request: Request) {
  const origin = request.headers.get("origin");
  const expected = new URL(request.url);
  const host = request.headers.get("host") || expected.host;
  try {
    const source = new URL(origin || "");
    if (source.origin !== origin || source.host !== host || source.protocol !== expected.protocol || request.headers.get("sec-fetch-site") === "cross-site") throw new Error();
  } catch { throw new InvoiceError("Please use the Tripelor website to manage invoices.", 403); }
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) throw new InvoiceError("Send a valid invoice request.", 415);
  if (Number(request.headers.get("content-length")) > 60000) throw new InvoiceError("The invoice details are too long.", 413);
  const reader = request.body?.getReader();
  if (!reader) throw new InvoiceError("Enter the invoice details.");
  const decoder = new TextDecoder();
  let bytes = 0, raw = "";
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      bytes += chunk.value.byteLength;
      if (bytes > 60000) { await reader.cancel(); throw new InvoiceError("The invoice details are too long.", 413); }
      raw += decoder.decode(chunk.value, { stream: true });
    }
    raw += decoder.decode();
  } finally { reader.releaseLock(); }
  try { return JSON.parse(raw); } catch { throw new InvoiceError("Check the invoice details and try again."); }
}

export async function createInvoice(value: unknown, adminEmail: string) {
  const input = validateInvoice(value);
  const fingerprint = createHash("sha256").update(JSON.stringify(input)).digest("hex");
  const requestQuery = `manual_invoices?request_id=eq.${encodeURIComponent(input.requestId)}&select=${publicFields},request_hash&limit=1`;
  const previous = (await invoiceDB(requestQuery))[0];
  if (previous) {
    if (previous.request_hash !== fingerprint) throw new InvoiceError("This request already created an invoice. Open it from history or start a new invoice.", 409);
    return documentRow(previous);
  }
  if (input.sourceQuotationId) {
    const source = await invoiceDB(`manual_quotations?id=eq.${encodeURIComponent(input.sourceQuotationId)}&select=id&limit=1`);
    if (!source.length) throw new InvoiceError("The source quotation was not found. Refresh the form or create a blank invoice.", 404);
  }
  const totals = calculateInvoiceTotals(input.items, input.discountAmount, input.feesAmount, input.amountPaid);
  const now = new Date().toISOString();
  const reference = `INV-${maldivesInvoiceToday().replace(/-/g, "").slice(2)}-${randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase()}`;
  const payload = {
    request_id: input.requestId, request_hash: fingerprint, reference,
    source_quotation_id: input.sourceQuotationId, booking_reference: input.bookingReference,
    customer_name: input.customerName, customer_email: input.customerEmail, customer_phone: input.customerPhone, customer_address: input.customerAddress,
    issue_date: input.issueDate, due_date: input.dueDate, check_in: input.checkIn, check_out: input.checkOut,
    currency: input.currency, items: input.items, subtotal: totals.subtotal, discount_amount: totals.discountAmount,
    fees_amount: totals.feesAmount, total: totals.total, amount_paid: totals.amountPaid,
    notes: input.notes, terms: input.terms, status: "issued", issuer, bank_accounts: QUOTATION_BANK_ACCOUNTS,
    payment_history: input.amountPaid > 0 ? [{ amountPaid: input.amountPaid, previousAmount: 0, note: "Recorded when the invoice was created.", recordedAt: now, recordedBy: adminEmail }] : [],
    created_by: adminEmail, updated_by: adminEmail, updated_at: now,
  };
  const rows = await invoiceDB(`manual_invoices?on_conflict=request_id&select=${publicFields}`, {
    method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=representation" }, body: JSON.stringify(payload),
  });
  if (rows[0]) return documentRow(rows[0]);
  // A second click or network retry can race the first insert. Return the one saved invoice.
  const saved = (await invoiceDB(requestQuery))[0];
  if (!saved) throw new InvoiceError("Unable to confirm the saved invoice. Check invoice history before trying again.", 503);
  if (saved.request_hash !== fingerprint) throw new InvoiceError("This request already created a different invoice. Refresh invoice history.", 409);
  return documentRow(saved);
}

export async function updateInvoice(value: unknown, adminEmail: string) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new InvoiceError("Choose an invoice to update.");
  const body = value as Record<string, unknown>;
  if (typeof body.id !== "string" || !INVOICE_UUID.test(body.id)) throw new InvoiceError("Choose a valid invoice.");
  if (typeof body.version !== "number" || !Number.isInteger(body.version) || body.version < 1 || body.version >= 2147483647) throw new InvoiceError("Refresh invoice history before updating.", 409);
  if (body.action !== "payment" && body.action !== "void") throw new InvoiceError("Choose a valid invoice action.");
  const row = (await invoiceDB(`manual_invoices?id=eq.${encodeURIComponent(body.id)}&select=${publicFields},payment_history&limit=1`))[0];
  if (!row) throw new InvoiceError("Invoice not found.", 404);
  if (Number(row.version) !== body.version) throw new InvoiceError("This invoice has changed. Refresh invoice history and try again.", 409);
  if (row.status === "void") throw new InvoiceError("This invoice is void and cannot be changed.", 409);
  const now = new Date().toISOString();
  const patch: Record<string, unknown> = { updated_by: adminEmail, updated_at: now, version: body.version + 1 };
  if (body.action === "payment") {
    const paid = invoiceMoneyCents(body.amountPaid, "Amount paid");
    if (paid > Math.round(Number(row.total) * 100)) throw new InvoiceError("Amount paid cannot exceed the invoice total.");
    if (body.paymentNote !== undefined && typeof body.paymentNote !== "string") throw new InvoiceError("Enter a valid payment note.");
    const note = String(body.paymentNote || "").trim();
    if (note.length > 500) throw new InvoiceError("Payment note must be at most 500 characters.");
    patch.amount_paid = paid / 100;
    const history = Array.isArray(row.payment_history) ? row.payment_history : [];
    patch.payment_history = [...history, { amountPaid: paid / 100, previousAmount: Number(row.amount_paid), note, recordedAt: now, recordedBy: adminEmail }];
  } else {
    if (typeof body.reason !== "string" || !body.reason.trim() || body.reason.trim().length > 500) throw new InvoiceError("Add a brief reason for voiding this invoice (up to 500 characters).");
    patch.status = "void"; patch.void_reason = body.reason.trim();
  }
  const updated = await invoiceDB(`manual_invoices?id=eq.${encodeURIComponent(body.id)}&version=eq.${body.version}&status=eq.issued&select=${publicFields}`, { method: "PATCH", body: JSON.stringify(patch) });
  if (!updated[0]) throw new InvoiceError("This invoice has changed. Refresh invoice history and try again.", 409);
  return documentRow(updated[0]);
}

export function invoiceResponse(value: unknown, status = 200) {
  return Response.json(value, { status, headers: { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex, nofollow, noarchive" } });
}

export function invoiceErrorResponse(error: unknown) {
  if (error instanceof Error && error.message === "UNAUTHORIZED") return invoiceResponse({ error: "Please sign in." }, 401);
  if (error instanceof InvoiceError) return invoiceResponse({ error: error.message }, error.status);
  return invoiceResponse({ error: "Unable to save or load invoices. Please try again." }, 503);
}
