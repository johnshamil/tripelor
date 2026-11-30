import { currentUser, isAdminEmail } from "@/lib/auth-server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const noStore = { "Cache-Control": "no-store, private" };

/**
 * Read-only merchant credential diagnostic.
 * Never creates a payment, reveals credentials, or changes booking records.
 * Only a signed-in approved Tripelor operator may invoke.
 */
export async function GET() {
  try {
    const user = await currentUser();
    if (!user?.email) {
      return Response.json({ error: "Sign in to Tripelor to run this check." }, { status: 401, headers: noStore });
    }
    const operator = process.env.BML_LIVE_DIAGNOSTIC_EMAIL?.toLowerCase();
    if (!(isAdminEmail(user.email) || (operator && user.email.toLowerCase() === operator))) {
      return Response.json({ error: "Tripelor payment administrator access required." }, { status: 403, headers: noStore });
    }
    const paymentsEnabled = process.env.BML_LIVE_PAYMENTS_ENABLED === "true";
    // Avoid diagnostics causing a charge or inadvertently enabling checkout.
    const key = process.env.BML_LIVE_API_KEY;
    const application = process.env.BML_LIVE_APPLICATION_ID;
    if (!key || !application) {
      return Response.json({
        checked: true, environment: "production",
        credentialConfigured: false, authenticatedWithBank: false,
        paymentsEnabled, action: "Check secure Vercel BML credential configuration."
      }, { headers: noStore });
    }
    // Only a non-transactional merchant identity read.
    const result = await fetch("https://api.merchants.bankofmaldives.com.mv/public/me", {
      method: "GET",
      headers: { Authorization: key, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(12000),
    });
    return Response.json({
      checked: true, environment: "production",
      credentialConfigured: true, authenticatedWithBank: result.ok,
      bankHttpStatus: result.status,
      paymentsEnabled,
      applicationIdFormatValid: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(application),
      action: result.ok
        ? "Live API key authenticated successfully. Application association, webhooks, checkout and settlement still require separate verification."
        : "Live API key was not accepted by BML's merchant lookup. Verify the API key and application in the live merchant portal."
    }, { headers: noStore });
  } catch {
    return Response.json({
      checked: false, environment: "production", authenticatedWithBank: false,
      error: "Unable to reach BML for the read-only merchant check. No payment was initiated."
    }, { status: 503, headers: noStore });
  }
}
