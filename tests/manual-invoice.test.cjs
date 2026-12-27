const { test, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

const root = path.resolve(__dirname, "..");
const cache = new Map();
const admin = { id: "11111111-1111-4111-8111-111111111111", email: "admin@example.test" };
let user = admin;
function load(name) {
  if (name === "@/lib/auth-server") return {
    currentUser: async () => user,
    isAdminEmail: email => email === admin.email,
  };
  const filename = path.join(root, name.replace(/^@\//, "") + ".ts");
  if (cache.has(filename)) return cache.get(filename).exports;
  const module = { exports: {} };
  cache.set(filename, module);
  const code = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  new Function("require", "module", "exports", code)(
    dependency => dependency.startsWith("@/") ? load(dependency) : require(dependency),
    module,
    module.exports,
  );
  return module.exports;
}

const pure = load("@/lib/manual-invoice");
const server = load("@/lib/manual-invoice-server");
const route = load("@/app/api/admin/invoices/route");
const originalFetch = global.fetch;
const originalEnv = { ...process.env };
const requestId = "22222222-2222-4222-8222-222222222222";
const invoiceId = "33333333-3333-4333-8333-333333333333";
const shareToken = "44444444-4444-4444-8444-444444444444";
const sourceId = "55555555-5555-4555-8555-555555555555";
const origin = "https://www.tripelor.com";

beforeEach(() => {
  user = admin;
  process.env.SUPABASE_URL = "https://invoice-db.example.test";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "test-only-invoice-key";
  global.fetch = async () => { throw new Error("Unexpected database access in an isolated invoice test."); };
});
afterEach(() => {
  global.fetch = originalFetch;
  process.env = { ...originalEnv };
  user = admin;
});

function item(change = {}) {
  return { id: "stay", category: "stay", label: "Example Stay — Deluxe Room", details: "Room only", quantity: 1, unitPrice: 800, rateBasis: "per_night", nights: 2, ...change };
}
function input(change = {}) {
  return {
    requestId, sourceQuotationId: null, bookingReference: "",
    customerName: "Invoice Test Guest", customerEmail: "guest@example.test", customerPhone: "", customerAddress: "",
    issueDate: "2026-12-27", dueDate: "2026-12-30", checkIn: "2026-12-27", checkOut: "2026-12-29",
    currency: "MVR", items: [item()], discountAmount: 0, feesAmount: 0, amountPaid: 0,
    notes: "", terms: "Payment is due by the date shown.", ...change,
  };
}
function request(body = input(), options = {}) {
  const headers = new Headers({ "Content-Type": "application/json", origin });
  if (options.origin === null) headers.delete("origin");
  else if (options.origin !== undefined) headers.set("origin", options.origin);
  for (const [key, value] of Object.entries(options.headers || {})) headers.set(key, value);
  return new Request(`${origin}/api/admin/invoices`, {
    method: options.method || "POST", headers,
    body: options.raw === undefined ? JSON.stringify(body) : options.raw,
  });
}
function payment(change = {}) {
  return { id: invoiceId, version: 1, action: "payment", amountPaid: 400, paymentNote: "Bank transfer verified manually", ...change };
}
function row(change = {}) {
  const normalized = pure.validateInvoice(input());
  return {
    id: invoiceId, reference: "INV-261227-TEST0001", share_token: shareToken,
    request_id: requestId, request_hash: "internal-request-fingerprint",
    source_quotation_id: null, booking_reference: "", customer_name: "Invoice Test Guest",
    customer_email: "guest@example.test", customer_phone: "", customer_address: "",
    issue_date: "2026-12-27", due_date: "2026-12-30", check_in: "2026-12-27", check_out: "2026-12-29",
    currency: "MVR", items: normalized.items, subtotal: 1600, discount_amount: 0, fees_amount: 0,
    total: 1600, amount_paid: 0, balance_due: 1600, status: "issued", void_reason: "",
    notes: "", terms: "Payment is due by the date shown.",
    issuer: { tradingName: "Tripelor", name: "Nexus Gaming Pvt Ltd", registrationNumber: "C03772023", email: "bookings@tripelor.com", phone: "+960 942 9403" },
    bank_accounts: [
      { bank: "Maldives Islamic Bank", accountName: "Nexus Gaming Pvt Ltd", accountNumber: "90101480022311000" },
      { bank: "Bank of Maldives", accountName: "Nexus Gaming Pvt Ltd", accountNumber: "7770000269824" },
    ],
    payment_history: [], created_by: admin.email, updated_by: admin.email,
    version: 1, created_at: "2026-12-27T06:00:00.000Z", updated_at: "2026-12-27T06:00:00.000Z", ...change,
  };
}

// In-memory PostgREST fixture. It never delegates to native fetch, and only permits
// the two tables used by the invoice module. Generated columns are simulated here;
// database migration constraints are deliberately not claimed as integration-tested.
function fakeDB({ initial = [], sourceExists = true, raceRead } = {}) {
  const records = new Map(initial.map(value => [value.id, structuredClone(value)]));
  const calls = [];
  let sequence = 0;
  let readCount = 0;
  const readers = [];
  function project(value, select) {
    const copy = structuredClone(value);
    return select ? Object.fromEntries(select.split(",").map(key => [key, copy[key]])) : copy;
  }
  global.fetch = async (address, init = {}) => {
    const url = new URL(String(address));
    assert.equal(url.origin, "https://invoice-db.example.test");
    const method = init.method || "GET";
    const payload = init.body ? JSON.parse(init.body) : undefined;
    calls.push({ url, method, payload, headers: init.headers });
    if (url.pathname === "/rest/v1/manual_quotations") {
      assert.equal(method, "GET", "Invoice creation must not modify source quotations.");
      return Response.json(sourceExists ? [{ id: sourceId }] : []);
    }
    assert.equal(url.pathname, "/rest/v1/manual_invoices", "Invoice operations must not write bookings, sales or payment gateways.");
    const query = url.searchParams;
    if (method === "GET") {
      let found = [...records.values()];
      for (const field of ["id", "request_id", "share_token"]) {
        if (query.has(field)) found = found.filter(value => `eq.${value[field]}` === query.get(field));
      }
      const result = found.map(value => project(value, query.get("select")));
      if (raceRead && query.has(raceRead) && readCount < 2) {
        readCount++;
        await new Promise(resolve => {
          readers.push(resolve);
          if (readCount === 2) readers.splice(0).forEach(release => release());
        });
      }
      return Response.json(result);
    }
    if (method === "POST") {
      assert.equal(query.get("on_conflict"), "request_id");
      assert.match(init.headers.Prefer, /resolution=ignore-duplicates/);
      if ([...records.values()].some(value => value.request_id === payload.request_id)) return Response.json([]);
      sequence++;
      const saved = row({ ...payload, id: sequence === 1 ? invoiceId : `33333333-3333-4333-8333-${String(sequence).padStart(12, "0")}`, balance_due: payload.total - payload.amount_paid });
      records.set(saved.id, structuredClone(saved));
      return Response.json([project(saved, query.get("select"))]);
    }
    if (method === "PATCH") {
      const saved = records.get(query.get("id")?.slice(3));
      if (!saved || query.get("version") !== `eq.${saved.version}` || query.get("status") !== `eq.${saved.status}`) return Response.json([]);
      Object.assign(saved, structuredClone(payload));
      saved.balance_due = Math.round((saved.total - saved.amount_paid) * 100) / 100;
      return Response.json([project(saved, query.get("select"))]);
    }
    throw new Error(`Unexpected fake database operation: ${method}`);
  };
  return { records, calls };
}

test("nightly rates multiply by both nights and room quantity using exact cents", () => {
  const single = pure.validateInvoice(input());
  assert.equal(single.items[0].lineTotal, 1600);
  assert.deepEqual(pure.calculateInvoiceTotals(single.items, 0, 0, 0), {
    subtotal: 1600, discountAmount: 0, feesAmount: 0, total: 1600, amountPaid: 0, balanceDue: 1600,
  });
  const multi = pure.validateInvoice(input({ currency: "USD", items: [item({ quantity: 5, nights: 3, unitPrice: 19.99 })], discountAmount: 9.85, feesAmount: 15, amountPaid: 100 }));
  assert.equal(multi.items[0].lineTotal, 299.85);
  assert.deepEqual(pure.calculateInvoiceTotals(multi.items, multi.discountAmount, multi.feesAmount, multi.amountPaid), {
    subtotal: 299.85, discountAmount: 9.85, feesAmount: 15, total: 305, amountPaid: 100, balanceDue: 205,
  });
  assert.equal(pure.invoiceMoney(1600, "MVR"), "MVR 1,600.00");
});

test("imported full-stay quotation prices are not multiplied by nights again", () => {
  const invoice = pure.validateInvoice(input({ sourceQuotationId: sourceId, items: [item({ rateBasis: "per_item", unitPrice: 1600, nights: 2, quantity: 2, lineTotal: 6400 })] }));
  assert.equal(invoice.items[0].nights, 1);
  assert.equal(invoice.items[0].lineTotal, 3200);
  assert.equal(pure.calculateInvoiceTotals(invoice.items, 0, 0, 0).total, 3200);
});

test("invalid amounts, overpayment, unsupported currencies and invalid dates are rejected", () => {
  const invalid = [
    { currency: "EUR" }, { currency: "mvr" }, { requestId: "invalid" }, { sourceQuotationId: "invalid" },
    { customerName: " " }, { customerEmail: "not-an-email" },
    { issueDate: "2026-02-30" }, { issueDate: "" }, { dueDate: "2026-12-26" },
    { checkIn: "2026-02-30" }, { checkOut: null }, { checkIn: null }, { checkOut: "2026-12-27" },
    { discountAmount: -1 }, { discountAmount: 1600.01 }, { feesAmount: -1 }, { amountPaid: -0.01 },
    { amountPaid: 1600.01 }, { amountPaid: 0.001 }, { discountAmount: 1600 },
  ];
  for (const change of invalid) assert.throws(() => pure.validateInvoice(input(change)), pure.InvoiceError, JSON.stringify(change));
  for (const unitPrice of [-1, NaN, Infinity, "", "1e2", "0.001", 0.001, {}, true]) {
    assert.throws(() => pure.validateInvoice(input({ items: [item({ unitPrice })] })), pure.InvoiceError);
  }
  assert.equal(pure.validateInvoice(input({ currency: "USD", items: [item({ unitPrice: "19.99" })] })).items[0].unitPrice, 19.99);
});

test("item counts, quantities, nights and aggregate totals are bounded", () => {
  const invalidItems = [
    [], Array.from({ length: 31 }, (_, index) => item({ id: `item-${index}` })),
    [item(), item()], [null], [item({ label: "" })], [item({ category: "unknown" })],
    [item({ category: "transfer", rateBasis: "per_night" })], [item({ rateBasis: "unknown" })],
    ...[0, 1.5, 1001, ""].map(quantity => [item({ quantity })]),
    ...[0, 1.5, 366, ""].map(nights => [item({ nights })]),
    [item({ unitPrice: 10000000, quantity: 2, rateBasis: "per_item" })],
    [item({ id: "a", unitPrice: 6000000, rateBasis: "per_item" }), item({ id: "b", unitPrice: 6000000, rateBasis: "per_item" })],
  ];
  for (const items of invalidItems) assert.throws(() => pure.validateInvoice(input({ items })), pure.InvoiceError);
  assert.throws(() => pure.validateInvoice(input({ items: [item({ unitPrice: 10000000, rateBasis: "per_item" })], feesAmount: 0.01 })), pure.InvoiceError);
  assert.equal(pure.validateInvoice(input({ items: [item({ unitPrice: 0.01, quantity: 1000, nights: 365 })] })).items[0].lineTotal, 3650);
});

test("payment labels and overdue dates follow the Maldives calendar", () => {
  assert.equal(pure.maldivesInvoiceToday(new Date("2026-12-27T19:30:00Z")), "2026-12-28");
  const unpaid = { status: "issued", total: 1600, amount_paid: 0, due_date: "2026-12-27" };
  const beforeMidnight = new Date("2026-12-27T18:59:00Z");
  assert.equal(pure.invoicePaymentStatus(unpaid, beforeMidnight), "unpaid");
  assert.equal(pure.invoicePaymentStatus({ ...unpaid, amount_paid: 400 }, beforeMidnight), "partial");
  assert.equal(pure.invoicePaymentStatus(unpaid, new Date("2026-12-27T19:01:00Z")), "overdue");
  assert.equal(pure.invoicePaymentStatus({ ...unpaid, amount_paid: 1600 }), "paid");
  assert.equal(pure.invoicePaymentStatus({ ...unpaid, status: "void", amount_paid: 1600 }), "void");
});

test("POST recalculates forged totals and snapshots both beneficiary names", async () => {
  const db = fakeDB();
  const result = await route.POST(request(input({ items: [item({ lineTotal: 1 })], subtotal: 1, total: 1, balance_due: 1, amountPaid: 400 })));
  assert.equal(result.status, 201);
  assert.equal(result.headers.get("Cache-Control"), "private, no-store");
  assert.equal(result.headers.get("Referrer-Policy"), "no-referrer");
  assert.match(result.headers.get("X-Robots-Tag"), /noindex/);
  const saved = (await result.json()).invoice;
  assert.equal(saved.items[0].lineTotal, 1600);
  assert.equal(saved.subtotal, 1600);
  assert.equal(saved.total, 1600);
  assert.equal(saved.amount_paid, 400);
  assert.equal(saved.balance_due, 1200);
  assert.equal(saved.issuer.name, "Nexus Gaming Pvt Ltd");
  assert.equal(saved.issuer.registrationNumber, "C03772023");
  assert.deepEqual(saved.bank_accounts, row().bank_accounts);
  assert.equal(saved.share_url, `/invoice/${shareToken}`);
  for (const field of ["request_hash", "request_id", "created_by", "updated_by", "payment_history"]) assert.equal(Object.hasOwn(saved, field), false);
  const stored = db.records.get(invoiceId);
  assert.equal(stored.payment_history.length, 1);
  assert.equal(stored.payment_history[0].previousAmount, 0);
  assert.equal(stored.payment_history[0].recordedBy, admin.email);
});

test("normal POST retry returns the saved invoice without a second insert", async () => {
  const db = fakeDB();
  const first = await route.POST(request());
  const second = await route.POST(request());
  assert.equal(first.status, 201);
  assert.equal(second.status, 201);
  assert.equal((await first.json()).invoice.id, (await second.json()).invoice.id);
  assert.equal(db.records.size, 1);
  assert.equal(db.calls.filter(call => call.method === "POST").length, 1);
});

test("concurrent duplicate POST requests return one saved invoice", async () => {
  const db = fakeDB({ raceRead: "request_id" });
  const responses = await Promise.all([route.POST(request()), route.POST(request())]);
  assert.deepEqual(responses.map(response => response.status), [201, 201]);
  const values = await Promise.all(responses.map(response => response.json()));
  assert.equal(values[0].invoice.id, values[1].invoice.id);
  assert.equal(values[0].invoice.reference, values[1].invoice.reference);
  assert.equal(db.records.size, 1);
  assert.equal(db.calls.filter(call => call.method === "POST").length, 2);
});

test("changed payload with a reused request ID conflicts instead of overwriting", async () => {
  const db = fakeDB();
  assert.equal((await route.POST(request())).status, 201);
  const result = await route.POST(request(input({ customerName: "Changed Guest" })));
  assert.equal(result.status, 409);
  assert.equal(db.records.get(invoiceId).customer_name, "Invoice Test Guest");
  assert.equal(db.calls.filter(call => call.method === "POST").length, 1);
});

test("concurrent different payloads sharing a request ID reject the losing request", async () => {
  const db = fakeDB({ raceRead: "request_id" });
  const responses = await Promise.all([route.POST(request()), route.POST(request(input({ amountPaid: 400 })))]);
  assert.deepEqual(responses.map(response => response.status).sort(), [201, 409]);
  assert.equal(db.records.size, 1);
});

test("source quotations are checked without being altered, and missing sources fail", async () => {
  const db = fakeDB();
  const result = await route.POST(request(input({ sourceQuotationId: sourceId, items: [item({ rateBasis: "per_item", unitPrice: 1600 })] })));
  assert.equal(result.status, 201);
  const sourceCalls = db.calls.filter(call => call.url.pathname.endsWith("/manual_quotations"));
  assert.equal(sourceCalls.length, 1);
  assert.equal(sourceCalls[0].method, "GET");
  assert.equal((await result.json()).invoice.total, 1600);
  const missing = fakeDB({ sourceExists: false });
  assert.equal((await route.POST(request(input({ sourceQuotationId: sourceId })))).status, 404);
  assert.equal(missing.records.size, 0);
  assert.equal(missing.calls.some(call => call.method === "POST"), false);
});

test("anonymous and non-admin users cannot list, create or update invoices", async () => {
  let databaseCalls = 0;
  global.fetch = async () => { databaseCalls++; throw new Error("No database access is permitted."); };
  for (const [account, status] of [[null, 401], [{ email: "customer@example.test" }, 403]]) {
    user = account;
    assert.equal((await route.GET()).status, status);
    assert.equal((await route.POST(request())).status, status);
    assert.equal((await route.PATCH(request(payment(), { method: "PATCH" }))).status, status);
  }
  assert.equal(databaseCalls, 0);
});

test("missing, foreign and cross-site origins are rejected before database access", async () => {
  let databaseCalls = 0;
  global.fetch = async () => { databaseCalls++; throw new Error("No database access is permitted."); };
  for (const options of [{ origin: null }, { origin: "https://other.example.test" }, { origin: `${origin}/` }, { origin: "http://www.tripelor.com" }, { headers: { "sec-fetch-site": "cross-site" } }]) {
    assert.equal((await route.POST(request(input(), options))).status, 403);
    assert.equal((await route.PATCH(request(payment(), { ...options, method: "PATCH" }))).status, 403);
  }
  assert.equal(databaseCalls, 0);
});

test("malformed, wrong-type and oversized JSON requests are rejected", async () => {
  let databaseCalls = 0;
  global.fetch = async () => { databaseCalls++; throw new Error("No database access is permitted."); };
  for (const [options, expected] of [
    [{ raw: "{" }, 400], [{ raw: "null" }, 400], [{ raw: "[]" }, 400],
    [{ headers: { "Content-Type": "text/plain" } }, 415],
    [{ headers: { "Content-Length": "60001" } }, 413],
    [{ raw: JSON.stringify({ notes: "x".repeat(60001) }) }, 413],
    [{ raw: JSON.stringify({ notes: "é".repeat(31000) }) }, 413],
  ]) assert.equal((await route.POST(request(input(), options))).status, expected);
  assert.equal(databaseCalls, 0);
});

test("PATCH records cumulative payment and an audit entry without changing invoice prices", async () => {
  const db = fakeDB({ initial: [row({ amount_paid: 100, balance_due: 1500, payment_history: [{ amountPaid: 100, previousAmount: 0, note: "Initial" }] })] });
  const result = await route.PATCH(request(payment(), { method: "PATCH" }));
  assert.equal(result.status, 200);
  const saved = (await result.json()).invoice;
  assert.equal(saved.total, 1600);
  assert.equal(saved.amount_paid, 400);
  assert.equal(saved.balance_due, 1200);
  assert.equal(saved.version, 2);
  const stored = db.records.get(invoiceId);
  assert.equal(stored.payment_history.length, 2);
  assert.equal(stored.payment_history[1].previousAmount, 100);
  assert.equal(stored.payment_history[1].amountPaid, 400);
  assert.equal(stored.payment_history[1].recordedBy, admin.email);
  const update = db.calls.find(call => call.method === "PATCH");
  assert.equal(update.url.searchParams.get("version"), "eq.1");
  assert.equal(update.url.searchParams.get("status"), "eq.issued");
  assert.equal(Object.hasOwn(update.payload, "total"), false);
  assert.equal(Object.hasOwn(saved, "payment_history"), false);
});

test("PATCH rejects negative, overpaid and malformed amounts and stale versions", async () => {
  for (const [change, status] of [
    [{ amountPaid: -1 }, 400], [{ amountPaid: 1600.01 }, 400], [{ amountPaid: 1.001 }, 400],
    [{ amountPaid: "" }, 400], [{ paymentNote: "x".repeat(501) }, 400],
    [{ version: 2 }, 409], [{ version: "1" }, 409], [{ version: 0 }, 409],
    [{ action: "change-total" }, 400], [{ id: "invalid" }, 400],
  ]) {
    const db = fakeDB({ initial: [row()] });
    const result = await route.PATCH(request(payment(change), { method: "PATCH" }));
    assert.equal(result.status, status, JSON.stringify(change));
    assert.equal(db.calls.some(call => call.method === "PATCH"), false);
    assert.equal(db.records.get(invoiceId).amount_paid, 0);
  }
});

test("concurrent payment edits allow one update and reject the stale write", async () => {
  const db = fakeDB({ initial: [row()], raceRead: "id" });
  const responses = await Promise.all([
    route.PATCH(request(payment({ amountPaid: 400 }), { method: "PATCH" })),
    route.PATCH(request(payment({ amountPaid: 800 }), { method: "PATCH" })),
  ]);
  assert.deepEqual(responses.map(response => response.status).sort(), [200, 409]);
  const saved = db.records.get(invoiceId);
  assert.equal(saved.version, 2);
  assert.equal(saved.payment_history.length, 1);
  assert.ok([400, 800].includes(saved.amount_paid));
  assert.equal(saved.balance_due, 1600 - saved.amount_paid);
});

test("voiding needs a reason, retains the original amount and blocks later changes", async () => {
  const db = fakeDB({ initial: [row({ amount_paid: 400, balance_due: 1200 })] });
  assert.equal((await route.PATCH(request(payment({ action: "void", reason: " " }), { method: "PATCH" }))).status, 400);
  const result = await route.PATCH(request(payment({ action: "void", reason: " Superseded by corrected invoice " }), { method: "PATCH" }));
  assert.equal(result.status, 200);
  const saved = (await result.json()).invoice;
  assert.equal(saved.status, "void");
  assert.equal(saved.void_reason, "Superseded by corrected invoice");
  assert.equal(saved.total, 1600);
  assert.equal(saved.amount_paid, 400);
  assert.equal((await route.PATCH(request(payment({ version: 2 }), { method: "PATCH" }))).status, 409);
  assert.equal((await route.PATCH(request(payment({ action: "void", version: 2, reason: "Again" }), { method: "PATCH" }))).status, 409);
  assert.equal(db.calls.filter(call => call.method === "PATCH").length, 1);
});

test("public loader validates tokens and uses an explicit projection without internal audit data", async () => {
  let attempted = 0;
  global.fetch = async () => { attempted++; throw new Error("Invalid tokens must not query storage."); };
  for (const token of ["", "not-a-token", "x".repeat(36), `${shareToken}&select=*`, "333333333333333333333333333333333333"])
    assert.equal(await server.getInvoiceByToken(token), null);
  assert.equal(attempted, 0);
  const db = fakeDB({ initial: [row()] });
  const invoice = await server.getInvoiceByToken(shareToken);
  assert.equal(invoice.reference, "INV-261227-TEST0001");
  const query = db.calls[0].url.searchParams;
  assert.equal(query.get("share_token"), `eq.${shareToken}`);
  assert.equal(query.get("select").includes("*"), false);
  for (const field of ["request_hash", "request_id", "created_by", "updated_by", "payment_history"]) {
    assert.equal(query.get("select").split(",").includes(field), false);
    assert.equal(Object.hasOwn(invoice, field), false);
  }
  assert.deepEqual(invoice.bank_accounts, row().bank_accounts);
});

test("invoice listing converts numeric storage values and never exposes internal fields", async () => {
  const db = fakeDB({ initial: [row({ total: "1600.00", amount_paid: "400.00", balance_due: "1200.00", version: "2" })] });
  const result = await route.GET();
  assert.equal(result.status, 200);
  const invoice = (await result.json()).invoices[0];
  assert.equal(invoice.total, 1600);
  assert.equal(invoice.amount_paid, 400);
  assert.equal(invoice.balance_due, 1200);
  assert.equal(invoice.version, 2);
  assert.equal(Object.hasOwn(invoice, "request_hash"), false);
  assert.equal(Object.hasOwn(invoice, "created_by"), false);
  assert.equal(db.calls.length, 1);
});

test("storage failures return a controlled error without exposing database details", async () => {
  global.fetch = async () => Response.json({ message: "private database connection details" }, { status: 500 });
  const result = await route.GET();
  assert.equal(result.status, 503);
  assert.doesNotMatch(await result.text(), /private database connection/);
});
