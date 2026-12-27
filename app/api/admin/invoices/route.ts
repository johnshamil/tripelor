import { currentUser, isAdminEmail } from "@/lib/auth-server";
import { InvoiceError } from "@/lib/manual-invoice";
import { createInvoice, invoiceBody, invoiceErrorResponse, invoiceResponse, listInvoices, updateInvoice } from "@/lib/manual-invoice-server";

export const dynamic = "force-dynamic";

async function requireAdmin() {
  const user = await currentUser();
  if (!user) throw new InvoiceError("Please sign in.", 401);
  if (!isAdminEmail(user.email)) throw new InvoiceError("Admin access required.", 403);
  return user;
}

export async function GET() {
  try { await requireAdmin(); return invoiceResponse({ invoices: await listInvoices() }); }
  catch (error) { return invoiceErrorResponse(error); }
}

export async function POST(request: Request) {
  try {
    const user = await requireAdmin();
    return invoiceResponse({ invoice: await createInvoice(await invoiceBody(request), String(user.email)) }, 201);
  } catch (error) { return invoiceErrorResponse(error); }
}

export async function PATCH(request: Request) {
  try {
    const user = await requireAdmin();
    return invoiceResponse({ invoice: await updateInvoice(await invoiceBody(request), String(user.email)) });
  } catch (error) { return invoiceErrorResponse(error); }
}
