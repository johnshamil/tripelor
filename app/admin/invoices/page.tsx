import { redirect } from "next/navigation";
import AdminInvoiceBuilder from "@/components/admin-invoice-builder";
import { currentUser, isAdminEmail } from "@/lib/auth-server";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Invoice Maker | Tripelor Admin",
  robots: { index: false, follow: false },
};

export default async function AdminInvoicesPage({ searchParams }: { searchParams?: { quotation?: string | string[] } }) {
  const quotationId = typeof searchParams?.quotation === "string" ? searchParams.quotation : "";
  const user = await currentUser().catch(() => null);
  if (!user) redirect(`/login?next=${encodeURIComponent(`/admin/invoices${quotationId ? `?quotation=${encodeURIComponent(quotationId)}` : ""}`)}`);
  if (!isAdminEmail(user.email)) return <main className="container py-16">Admin access required.</main>;
  return <AdminInvoiceBuilder quotationId={quotationId} />;
}
