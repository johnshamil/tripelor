const assert = require("node:assert/strict");
const { test } = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

function load(file, imports = {}, fetchMock) {
  const module = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(path.resolve(__dirname, "..", file), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  new Function("require", "module", "exports", "fetch", "process", code)(
    name => imports[name] || require(name), module, module.exports, fetchMock,
    { env: { SUPABASE_URL: "https://storage.invalid", SUPABASE_SERVICE_ROLE_KEY: "test" } },
  );
  return module.exports;
}

const booking = load("lib/manual-booking.ts");
const { quotationStay } = load("lib/quotation-stay.ts", { "@/lib/manual-booking": booking });
const nightly = { basis: "nightly", amount: 800 };
const checkIn = "2026-12-31";
const checkOut = "2027-01-02";
const nights = booking.stayNights(checkIn, checkOut);

test("MVR 800 per night for one room over two nights gives MVR 1,600", () => {
  const stay = quotationStay(nightly, 0, nights, 1, "MVR");
  assert.equal(stay.error, "");
  assert.equal(stay.breakdown, "MVR 800.00 × 2 nights × 1 room");
  assert.equal(stay.lineTotal, 1600);
  assert.equal(stay.unitPrice, 1600);
  assert.equal(stay.quantity, 1);
  assert.equal(quotationStay(nightly, 0, 1, 1, "MVR").lineTotal, 800);
  assert.equal(quotationStay(nightly, 0, 2, 2, "MVR").lineTotal, 3200);
  assert.equal(quotationStay(nightly, 0, 3, 2, "MVR").lineTotal, 4800);
});

test("published and manual whole-stay totals are multiplied only by rooms", () => {
  const published = quotationStay({ basis: "published" }, 250.01, 3, 2, "USD");
  assert.equal(published.unitPrice, 250.01);
  assert.equal(published.lineTotal, 500.02);
  assert.equal(quotationStay({ basis: "stay", amount: 800 }, 0, 3, 2, "MVR").lineTotal, 1600);
});

test("missing dates block nightly pricing while undated fixed and non-stay quotes still work", () => {
  for (const end of ["", checkIn, "2026-12-30"]) {
    const stay = quotationStay(nightly, 0, booking.stayNights(checkIn, end), 1, "MVR");
    assert.ok(stay.error);
    assert.equal(stay.lineTotal, 0);
  }
  assert.equal(quotationStay({ basis: "stay", amount: 800 }, 0, 0, 1, "MVR").error, "");
  assert.equal(quotationStay({ basis: "nightly", amount: 0 }, 0, 0, 1, "MVR").error, "");
  assert.ok(quotationStay({ basis: "published" }, 0, 0, 1, "USD").error);
  assert.ok(quotationStay({ basis: "nightly", amount: 6_000_000 }, 0, 2, 1, "MVR").error);
});

test("quotation storage keeps the preview amount, including cents and over 100 room nights", async () => {
  const { POST } = load("app/api/admin/quotations/route.ts", {
    "@/lib/auth-server": { currentUser: async () => ({ email: "admin@example.test" }), isAdminEmail: () => true },
  }, async (_, request) => Response.json([{ ...JSON.parse(request.body), share_token: "example" }]));

  for (const [rate, rooms, end, expected] of [[800, 1, checkOut, 1600], [19.99, 20, "2027-01-06", 2398.8]]) {
    const stay = quotationStay({ basis: "nightly", amount: rate }, 0, booking.stayNights(checkIn, end), rooms, "MVR");
    const response = await POST(new Request("https://example.test/api/admin/quotations", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        customerName: "Test", currency: "MVR", checkIn, checkOut: end, rooms,
        items: [
          { category: "stay", label: "Room", details: stay.breakdown, quantity: stay.quantity, unitPrice: stay.unitPrice },
          { category: "transfer", label: "Transfer", quantity: 2, unitPrice: 50 },
        ],
        discountAmount: 20, feesAmount: 5,
      }),
    }));
    assert.equal(response.status, 200);
    const { quotation } = await response.json();
    assert.equal(quotation.items[0].lineTotal, expected);
    assert.equal(quotation.items[0].lineTotal, stay.lineTotal);
    assert.equal(quotation.subtotal, expected + 100);
    assert.equal(quotation.total, expected + 85);
  }
});
