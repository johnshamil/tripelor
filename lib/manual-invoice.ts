export type InvoiceCurrency = "USD" | "MVR";
export type InvoiceItem = {
  id: string;
  category: "stay" | "transfer" | "excursion" | "other";
  label: string;
  details: string;
  quantity: number;
  unitPrice: number;
  rateBasis: "per_night" | "per_item";
  nights: number;
  lineTotal: number;
};

export type InvoiceIssuer = { tradingName: string; name: string; registrationNumber: string; email: string; phone: string };
export type InvoiceBankAccount = { bank: string; accountName: string; accountNumber: string };
export type InvoiceRecord = {
  id: string; reference: string; share_token: string; share_url: string;
  source_quotation_id: string | null; booking_reference: string;
  customer_name: string; customer_email: string; customer_phone: string; customer_address: string;
  issue_date: string; due_date: string | null; check_in: string | null; check_out: string | null;
  currency: InvoiceCurrency; items: InvoiceItem[]; subtotal: number; discount_amount: number;
  fees_amount: number; total: number; amount_paid: number; balance_due: number;
  notes: string; terms: string; status: "issued" | "void"; void_reason: string;
  issuer: InvoiceIssuer; bank_accounts: InvoiceBankAccount[];
  version: number; created_at: string; updated_at: string;
};
export type InvoiceInput = {
  requestId: string; sourceQuotationId: string | null; bookingReference: string;
  customerName: string; customerEmail: string; customerPhone: string; customerAddress: string;
  issueDate: string; dueDate: string | null; checkIn: string | null; checkOut: string | null;
  currency: InvoiceCurrency; items: InvoiceItem[]; discountAmount: number; feesAmount: number;
  amountPaid: number; notes: string; terms: string;
};

export class InvoiceError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

export const INVOICE_MAX_AMOUNT = 10_000_000;
export const INVOICE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function maldivesInvoiceToday(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Indian/Maldives", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function invoiceMoney(value: number, currency: InvoiceCurrency = "USD") {
  return `${currency} ${Number(value || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function invoiceDate(value?: string | null) {
  if (!value) return "—";
  const date = new Date(`${value.slice(0, 10)}T00:00:00Z`);
  return Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(date) : "—";
}

export function invoicePaymentStatus(row: Pick<InvoiceRecord, "status" | "total" | "amount_paid" | "due_date">, now = new Date()): "unpaid" | "partial" | "paid" | "overdue" | "void" {
  if (row.status === "void") return "void";
  const outstanding = Math.round(Number(row.total) * 100) - Math.round(Number(row.amount_paid) * 100);
  if (outstanding <= 0) return "paid";
  if (row.due_date && row.due_date < maldivesInvoiceToday(now)) return "overdue";
  return Number(row.amount_paid) > 0 ? "partial" : "unpaid";
}

function text(value: unknown, label: string, maximum: number, required = false) {
  if (value !== undefined && value !== null && typeof value !== "string") throw new InvoiceError(`Enter a valid ${label.toLowerCase()}.`);
  const result = String(value ?? "").trim();
  if (required && !result) throw new InvoiceError(`${label} is required.`);
  if (result.length > maximum) throw new InvoiceError(`${label} must be at most ${maximum} characters.`);
  return result;
}

export function invoiceMoneyCents(value: unknown, label: string) {
  if ((typeof value !== "number" && typeof value !== "string") || (typeof value === "string" && !/^\d+(?:\.\d{1,2})?$/.test(value.trim()))) {
    throw new InvoiceError(`${label} must be a valid amount with up to two decimal places.`);
  }
  const amount = Number(value);
  const cents = Math.round(amount * 100);
  if (!Number.isFinite(amount) || amount < 0 || amount > INVOICE_MAX_AMOUNT || Math.abs(amount * 100 - cents) > 0.00001) {
    throw new InvoiceError(`${label} must be between 0 and ${INVOICE_MAX_AMOUNT.toLocaleString("en-US")} with up to two decimal places.`);
  }
  return cents;
}

function integer(value: unknown, label: string, min: number, max: number) {
  if ((typeof value !== "number" && typeof value !== "string") || String(value).trim() === "") throw new InvoiceError(`Enter a valid ${label.toLowerCase()}.`);
  const number = Number(value);
  if (!Number.isInteger(number) || number < min || number > max) throw new InvoiceError(`${label} must be a whole number between ${min} and ${max}.`);
  return number;
}

function date(value: unknown, label: string, required = false): string | null {
  const result = text(value, label, 10, required);
  if (!result && !required) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(result)) throw new InvoiceError(`Enter a valid ${label.toLowerCase()}.`);
  const parsed = new Date(`${result}T00:00:00Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== result) throw new InvoiceError(`Enter a valid ${label.toLowerCase()}.`);
  return result;
}

function lineCents(item: Pick<InvoiceItem, "unitPrice" | "quantity" | "rateBasis" | "nights">, index: number) {
  const price = invoiceMoneyCents(item.unitPrice, `Item ${index + 1} price`);
  const quantity = integer(item.quantity, `Item ${index + 1} quantity`, 1, 1000);
  if (item.rateBasis !== "per_night" && item.rateBasis !== "per_item") throw new InvoiceError("Choose per night or per item for each charge.");
  const nights = item.rateBasis === "per_night" ? integer(item.nights, `Item ${index + 1} nights`, 1, 365) : 1;
  const total = price * quantity * nights;
  if (!Number.isSafeInteger(total) || total > INVOICE_MAX_AMOUNT * 100) throw new InvoiceError(`Item ${index + 1} total is too large.`);
  return total;
}

export function calculateInvoiceTotals(items: InvoiceItem[], discountAmount: number, feesAmount: number, amountPaid: number) {
  if (!Array.isArray(items) || items.length < 1 || items.length > 30) throw new InvoiceError("Add between 1 and 30 invoice items.");
  const subtotalCents = items.reduce((sum, item, index) => sum + lineCents(item, index), 0);
  const discountCents = invoiceMoneyCents(discountAmount, "Discount");
  const feesCents = invoiceMoneyCents(feesAmount, "Additional charges");
  const paidCents = invoiceMoneyCents(amountPaid, "Amount paid");
  if (subtotalCents > INVOICE_MAX_AMOUNT * 100) throw new InvoiceError("The invoice subtotal is too large.");
  if (discountCents > subtotalCents) throw new InvoiceError("Discount cannot exceed the subtotal.");
  const totalCents = subtotalCents - discountCents + feesCents;
  if (totalCents > INVOICE_MAX_AMOUNT * 100) throw new InvoiceError("The invoice total is too large.");
  if (paidCents > totalCents) throw new InvoiceError("Amount paid cannot exceed the invoice total.");
  return { subtotal: subtotalCents / 100, discountAmount: discountCents / 100, feesAmount: feesCents / 100, total: totalCents / 100, amountPaid: paidCents / 100, balanceDue: (totalCents - paidCents) / 100 };
}

export function validateInvoice(value: unknown): InvoiceInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new InvoiceError("Enter the invoice details.");
  const body = value as Record<string, unknown>;
  if (typeof body.requestId !== "string" || !INVOICE_UUID.test(body.requestId)) throw new InvoiceError("Refresh the invoice form and try again.");
  if (body.currency !== "USD" && body.currency !== "MVR") throw new InvoiceError("Choose USD or MVR.");
  const sourceQuotationId = text(body.sourceQuotationId, "Quotation reference", 36) || null;
  if (sourceQuotationId && !INVOICE_UUID.test(sourceQuotationId)) throw new InvoiceError("Choose a valid source quotation.");
  const issueDate = date(body.issueDate, "Issue date", true)!;
  const dueDate = date(body.dueDate, "Due date");
  if (dueDate && dueDate < issueDate) throw new InvoiceError("The due date cannot be before the issue date.");
  const checkIn = date(body.checkIn, "Check-in date");
  const checkOut = date(body.checkOut, "Check-out date");
  if (Boolean(checkIn) !== Boolean(checkOut) || (checkIn && checkOut && checkOut <= checkIn)) throw new InvoiceError("Choose both stay dates, with check-out after check-in.");
  const customerEmail = text(body.customerEmail, "Customer email", 250).toLowerCase();
  if (customerEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)) throw new InvoiceError("Enter a valid customer email or leave it blank.");
  if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 30) throw new InvoiceError("Add between 1 and 30 invoice items.");
  const ids = new Set<string>();
  const items = body.items.map((raw: unknown, index): InvoiceItem => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new InvoiceError(`Check invoice item ${index + 1}.`);
    const item = raw as Record<string, unknown>;
    const id = text(item.id, "Item ID", 80) || `item-${index + 1}`;
    if (ids.has(id)) throw new InvoiceError("Each invoice item must have a different ID. Refresh the form and try again.");
    ids.add(id);
    const category = item.category;
    if (category !== "stay" && category !== "transfer" && category !== "excursion" && category !== "other") throw new InvoiceError("Choose a valid item category.");
    const rateBasis = item.rateBasis;
    if (rateBasis !== "per_night" && rateBasis !== "per_item") throw new InvoiceError("Choose per night or per item for each charge.");
    if (rateBasis === "per_night" && category !== "stay") throw new InvoiceError("Per-night pricing is available for accommodation items.");
    const normalized: InvoiceItem = {
      id, category, label: text(item.label, `Item ${index + 1} description`, 180, true), details: text(item.details, "Item details", 500),
      quantity: integer(item.quantity, `Item ${index + 1} quantity`, 1, 1000), unitPrice: invoiceMoneyCents(item.unitPrice, `Item ${index + 1} price`) / 100,
      rateBasis, nights: rateBasis === "per_night" ? integer(item.nights, `Item ${index + 1} nights`, 1, 365) : 1, lineTotal: 0,
    };
    normalized.lineTotal = lineCents(normalized, index) / 100;
    return normalized;
  });
  const totals = calculateInvoiceTotals(items, (body.discountAmount ?? 0) as number, (body.feesAmount ?? 0) as number, (body.amountPaid ?? 0) as number);
  if (totals.total <= 0) throw new InvoiceError("The invoice total must be greater than zero.");
  return {
    requestId: body.requestId, sourceQuotationId, bookingReference: text(body.bookingReference, "Booking reference", 120),
    customerName: text(body.customerName, "Customer name", 120, true), customerEmail,
    customerPhone: text(body.customerPhone, "Customer phone", 60), customerAddress: text(body.customerAddress, "Billing address", 500),
    issueDate, dueDate, checkIn, checkOut, currency: body.currency, items,
    discountAmount: totals.discountAmount, feesAmount: totals.feesAmount, amountPaid: totals.amountPaid,
    notes: text(body.notes, "Notes", 3000), terms: text(body.terms, "Payment terms", 5000),
  };
}
