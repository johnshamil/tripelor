import { currentUser, isAdminEmail } from "@/lib/auth-server";
import { bankGet, db, safeJson } from "@/lib/bml-live";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Read-only production bank reconciliation for Tripelor's sole USD 1.00
 * internal test. Does NOT create/retry a charge or modify payment records.
 */
export async function GET() {
  try {
    const user = await currentUser();
    if (!user?.email || (!isAdminEmail(user.email) &&
        user.email.toLowerCase() !== process.env.BML_LIVE_DIAGNOSTIC_EMAIL?.toLowerCase())) {
      return safeJson({ error: "Tripelor payment administrator access required." }, 403);
    }
    const rows = await db(
      "bml_live_payment_intents?select=id,booking_reference,currency,approved_amount_minor,status,provider_transaction_id,local_id,customer_email&booking_reference=eq.TRP-BML-USD1-TEST-20261130&limit=1"
    );
    const intent = rows?.[0];
    if (!intent || intent.currency !== "USD" ||
        Number(intent.approved_amount_minor) !== 100 ||
        intent.customer_email?.toLowerCase() !== "johnshamil87@gmail.com") {
      return safeJson({ error: "Test payment record was not found." }, 404);
    }
    if (!intent.provider_transaction_id) {
      return safeJson({
        bankChecked: false, internalStatus: intent.status,
        message: "No BML transaction is linked. Review the payment record before creating another request.",
        safeToRetry: false
      });
    }
    const bank = await bankGet(intent.provider_transaction_id);
    const state = String(bank?.state || "").toUpperCase() || "UNKNOWN";
    const matched = (bank?.id == null || bank.id === intent.provider_transaction_id) &&
      bank?.localId === intent.local_id &&
      bank?.currency === "USD" && Number(bank?.amount) === 100;
    return safeJson({
      bankChecked: true,
      bankState: matched ? state : "MISMATCH",
      internalStatus: intent.status,
      bankRecordMatches: matched,
      safeToRetry: false,
      message: !matched
        ? "Bank details do not match the original test request. Do not retry."
        : state === "CONFIRMED"
          ? "BML reports a confirmed USD 1.00 payment. Reconcile this payment; do not create another charge."
          : ["CANCELLED","EXPIRED","FAILED","VOIDED"].includes(state)
            ? "BML reports the original payment is closed. It still requires a reviewed reconciliation before a separate new request can be issued."
            : "The original payment has not been established as closed. Do not initiate another charge.",
    });
  } catch {
    return safeJson({ error: "Unable to verify current BML transaction state. Do not initiate another payment." }, 503);
  }
}
