import { randomUUID } from "node:crypto";
import { isValidDuneDeparture } from "@/lib/dune-enquiry-date";

const vessels = new Set(["DUNE Theia", "DUNE Black Manta"]);

export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await req.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Invalid request");
    body = parsed as Record<string, unknown>;
  } catch {
    return Response.json({ error: "Please enter valid enquiry details." }, { status: 400 });
  }
  const field = (key: string, max = 200) => {
    const value = body[key];
    return typeof value === "string" ? value.trim().slice(0, max) : "";
  };
  const vessel = field("vessel"), departure = field("departure", 20), name = field("name", 120);
  const email = field("email"), phone = field("phone", 60), cabin = field("cabin"), notes = field("notes", 1000);
  const guests = typeof body.guests === "string" || typeof body.guests === "number" ? Number(body.guests) : NaN;
  if (!vessels.has(vessel) || !name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !phone ||
      !Number.isInteger(guests) || guests < 1 || guests > 30) {
    return Response.json({ error: "Please enter valid enquiry details." }, { status: 400 });
  }
  if (!isValidDuneDeparture(departure)) {
    return Response.json({ error: "Choose today or a future departure date (Maldives time)." }, { status: 400 });
  }

  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return Response.json({ error: "Enquiry email service unavailable." }, { status: 503 });
  const reference = "TRP-DUNE-" + randomUUID().slice(0, 8).toUpperCase();
  const details = [
    `Reference: ${reference}`, `Vessel: ${vessel}`, `Preferred departure date (Maldives time): ${departure}`,
    `Guests: ${guests}`, `Cabin preference: ${cabin || "To be confirmed"}`,
  ].join("\n");
  const headers = { Authorization: "Bearer " + apiKey, "Content-Type": "application/json" };
  const send = (payload: Record<string, unknown>) => fetch("https://api.resend.com/emails", {
    method: "POST", headers,
    body: JSON.stringify({ from: "Tripelor Bookings <bookings@tripelor.com>", ...payload }),
  });
  try {
    const admin = await send({
      to: ["bookings@tripelor.com"], reply_to: email,
      subject: reference + " · DUNE liveaboard enquiry",
      text: details + "\n" + [`Name: ${name}`, `Email: ${email}`, `Phone: ${phone}`, `Special requests: ${notes}`,
        "Pending supplier confirmation. No fare quoted, no payment collected and no cabin held. Verify dates, availability, full price and terms with DUNE."].join("\n"),
    });
    if (!admin.ok) return Response.json({ error: "Unable to deliver the enquiry. Please contact Tripelor." }, { status: 502 });
    await send({
      to: [email], subject: reference + " · DUNE enquiry received",
      text: `Dear ${name},\n\nWe have received your DUNE liveaboard enquiry.\n\n${details}\n\nThis is not a confirmed booking. No payment has been taken and no cabin is held. We’ll confirm the sailing, cabin availability, final price and terms with DUNE before asking for payment.\n\nTripelor`,
    }).catch(() => {});
    return Response.json({ success: true, reference, status: "pending_supplier_confirmation" });
  } catch {
    return Response.json({ error: "Unable to deliver the enquiry. Please contact Tripelor." }, { status: 502 });
  }
}
