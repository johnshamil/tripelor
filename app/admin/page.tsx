"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  CalendarPlus,
  BarChart3,
  Building2,
  CheckCircle2,
  CircleDollarSign,
  Clock3,
  CreditCard,
  FileText,
  Search,
  LockKeyhole,
  Share2,
  Sparkles,
  ShieldCheck,
  Ship,
  Trophy,
  Users,
  XCircle,
} from "lucide-react";
import AdminCommandCenter from "@/components/admin-command-center";
import AdminPreArrival from "@/components/admin-pre-arrival";
import AdminBookingReminders from "@/components/admin-booking-reminders";
import AdminBookingDetails, { BookingDetailsButton, bookingGuestCounts, type BookingDetailsRecord } from "@/components/admin-booking-details";
import { bookingCurrencyTotals, bookingMoney } from "@/lib/manual-booking";

type BookingFilter = "all" | "pending" | "confirmed" | "completed" | "cancelled";
type PaymentFilter = "all" | "paid" | "due";

const bookingStatusOrder: Record<string, number> = {
  pending: 0,
  confirmed: 1,
  completed: 2,
  cancelled: 3,
};

export default function AdminPage() {
  const [bookings, setBookings] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [customerCounts, setCustomerCounts] = useState({ customers: 0, confirmedCustomers: 0, signedInCustomers: 0, registeredAccounts: 0 });
  const [referralPromotion, setReferralPromotion] = useState<any>({
    promotion: null,
    participants: [],
  });
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState("");
  const [busyId, setBusyId] = useState("");
  const [selectedBooking, setSelectedBooking] = useState<BookingDetailsRecord | null>(null);
  const [query, setQuery] = useState("");
  const [bookingFilter, setBookingFilter] = useState<BookingFilter>("all");
  const [paymentFilter, setPaymentFilter] = useState<PaymentFilter>("all");
  const [winnerBusy, setWinnerBusy] = useState(false);

  async function load() {
    const [bookingResponse, userResponse, referralResponse] = await Promise.all([
      fetch("/api/admin/bookings", { cache: "no-store" }),
      fetch("/api/admin/users", { cache: "no-store" }),
      fetch("/api/admin/referral-promotion", { cache: "no-store" }),
    ]);

    const [bookingResult, userResult, referralResult] = await Promise.all([
      bookingResponse.json().catch(() => ({})),
      userResponse.json().catch(() => ({})),
      referralResponse.json().catch(() => ({})),
    ]);

    const errors: string[] = [];

    if (bookingResponse.ok) {
      setBookings(bookingResult.bookings || []);
    } else {
      errors.push(bookingResult.error || "Unable to load bookings.");
    }

    if (userResponse.ok) {
      const customerUsers = Array.isArray(userResult.customers)
        ? userResult.customers
        : Array.isArray(userResult.users)
          ? userResult.users.filter((account: any) => !account.isAdmin)
          : [];

      setUsers(customerUsers);
      setCustomerCounts({
        customers: Number(userResult?.counts?.customers ?? customerUsers.length),
        confirmedCustomers: Number(
          userResult?.counts?.confirmedCustomers ??
            customerUsers.filter((account: any) => Boolean(account.confirmedAt)).length,
        ),
        signedInCustomers: Number(
          userResult?.counts?.signedInCustomers ??
            customerUsers.filter((account: any) => Boolean(account.lastSignInAt)).length,
        ),
        registeredAccounts: Number(
          userResult?.counts?.registeredAccounts ??
            (Array.isArray(userResult.users) ? userResult.users.length : customerUsers.length),
        ),
      });
    } else {
      errors.push(userResult.error || "Unable to load customers.");
    }

    if (referralResponse.ok) {
      setReferralPromotion(referralResult || { promotion: null, participants: [] });
    } else {
      errors.push(referralResult.error || "Unable to load referral promotion.");
    }

    if (errors.length) setStatus(errors.join(" · "));
  }

  useEffect(() => {
    (async () => {
      try {
        const me = await fetch("/api/auth/me", { cache: "no-store" });
        const meResult = await me.json();
        if (!meResult.user) {
          window.location.href = "/login";
          return;
        }
        if (!meResult.user.isAdmin) {
          setStatus("You do not have admin access.");
          return;
        }
        await load();
      } catch (error) {
        setStatus(error instanceof Error ? error.message : "Unable to load admin dashboard.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  async function changeStatus(id: string, nextStatus: string) {
    if (!id) return;
    setBusyId(id);
    try {
      const response = await fetch("/api/admin/bookings/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reservationId: id, status: nextStatus }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to update booking.");
      setStatus(
        nextStatus === "completed"
          ? `Stay completed. ${Number(result?.loyalty?.points_awarded || 0)} loyalty points awarded.`
          : `Booking ${nextStatus}.`,
      );
      await load();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Unable to update booking.");
    } finally {
      setBusyId("");
    }
  }

  async function selectReferralWinner() {
    if (winnerBusy) return;
    setWinnerBusy(true);
    setStatus("");
    try {
      const response = await fetch("/api/admin/referral-promotion", {
        method: "POST",
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to select winner.");
      setStatus(
        `Referral Lucky Draw winner selected: ${result?.winner?.fullName || result?.winner?.email || "winner"}.`,
      );
      await load();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Unable to select referral winner.");
    } finally {
      setWinnerBusy(false);
    }
  }

  const bookingCounts = useMemo(() => {
    const counts = { all: bookings.length, pending: 0, confirmed: 0, completed: 0, cancelled: 0 };
    bookings.forEach((booking) => {
      const key = String(booking.status || "pending").toLowerCase();
      if (key in counts && key !== "all") counts[key as keyof typeof counts] += 1;
    });
    return counts;
  }, [bookings]);

  const bookingValue = useMemo(
    () => bookingCurrencyTotals(bookings.filter((booking) => String(booking.status || "").toLowerCase() !== "cancelled")),
    [bookings],
  );

  const paymentDueCount = useMemo(
    () =>
      bookings.filter(
        (booking) =>
          !["cancelled", "completed"].includes(String(booking.status || "").toLowerCase()) &&
          String(booking.payment_status || "unpaid").toLowerCase() !== "paid",
      ).length,
    [bookings],
  );

  const visibleBookings = useMemo(() => {
    const search = query.trim().toLowerCase();
    return [...bookings]
      .filter((booking) => {
        const bookingStatus = String(booking.status || "pending").toLowerCase();
        const paymentStatus = String(booking.payment_status || "unpaid").toLowerCase();
        const text = [
          booking.guest_name,
          booking.guest_email,
          booking.guest_phone,
          booking.property_name,
          booking.room_type,
          booking.booking_source,
          booking.booking_reference,
          booking.external_reference,
          booking.meal_plan,
          booking.package_name,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();

        const matchesSearch = !search || text.includes(search);
        const matchesBooking = bookingFilter === "all" || bookingStatus === bookingFilter;
        const matchesPayment =
          paymentFilter === "all" ||
          (paymentFilter === "paid" && paymentStatus === "paid") ||
          (paymentFilter === "due" && paymentStatus !== "paid");

        return matchesSearch && matchesBooking && matchesPayment;
      })
      .sort((a, b) => {
        const aStatus = String(a.status || "pending").toLowerCase();
        const bStatus = String(b.status || "pending").toLowerCase();
        const statusDiff =
          (bookingStatusOrder[aStatus] ?? 9) - (bookingStatusOrder[bStatus] ?? 9);
        if (statusDiff !== 0) return statusDiff;
        return String(a.check_in || "9999-99-99").localeCompare(String(b.check_in || "9999-99-99"));
      });
  }, [bookings, query, bookingFilter, paymentFilter]);

  if (loading) {
    return <main className="container py-20 text-gray-400">Loading admin dashboard...</main>;
  }

  return (
    <main className="container py-8 pb-28 md:py-14">
      <div className="rounded-2xl border border-white/10 bg-white/[.02] p-5 md:p-7">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[.24em] text-gold">
              <ShieldCheck className="h-4 w-4" /> Tripelor Admin
            </p>
            <h1 className="mt-2 text-3xl font-semibold md:text-5xl">Business Dashboard</h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-gray-400 md:text-base">
              See bookings, sales, payments and guest movement without digging through multiple screens.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
            <Link href="/admin/manual-bookings" className="btn-gold min-h-[46px] gap-2 px-4 text-xs">
              <CalendarPlus className="h-4 w-4" /> Manual Booking
            </Link>
            <Link href="/admin/sales" className="btn-outline min-h-[46px] gap-2 px-4 text-xs">
              <CircleDollarSign className="h-4 w-4" /> Sales
            </Link>
            <Link href="/admin/analytics" className="btn-outline min-h-[46px] gap-2 px-4 text-xs">
              <BarChart3 className="h-4 w-4" /> Analytics
            </Link>
            <Link href="/admin/room-calendar" className="btn-outline min-h-[46px] gap-2 px-4 text-xs">
              <CalendarDays className="h-4 w-4" /> Calendar
            </Link>
            <Link href="/admin/properties" className="btn-outline min-h-[46px] gap-2 px-4 text-xs">
              <Building2 className="h-4 w-4" /> Properties
            </Link>
            <Link href="/admin/quotations" className="btn-outline min-h-[46px] gap-2 px-4 text-xs">
              <FileText className="h-4 w-4" /> Quotations
            </Link>
            <a href="/admin/invoices" className="btn-outline min-h-[46px] gap-2 px-4 text-xs">
              <CreditCard className="h-4 w-4" /> Invoices
            </a>
            <Link href="/admin/transfers" className="btn-outline min-h-[46px] gap-2 px-4 text-xs">
              <Ship className="h-4 w-4" /> Transfers
            </Link>
            <Link href="/admin/shared-excursions" className="btn-outline min-h-[46px] gap-2 px-4 text-xs">
              <Users className="h-4 w-4" /> Shared trips
            </Link>
            <Link href="/admin/partner-enquiries" className="btn-outline min-h-[46px] gap-2 px-4 text-xs">
              <Building2 className="h-4 w-4" /> Partner Enquiries
            </Link>
            <Link href="/admin/matchmaker-leads" className="btn-outline min-h-[46px] gap-2 px-4 text-xs">
              <Sparkles className="h-4 w-4" /> Matchmaker Leads
            </Link>
            <Link href="/admin/secret-deal-leads" className="btn-outline min-h-[46px] gap-2 px-4 text-xs">
              <LockKeyhole className="h-4 w-4" /> Secret Deal Leads
            </Link>
            <Link href="#bookings" className="btn-outline min-h-[46px] px-4 text-xs">
              Bookings
            </Link>
            <Link href="#pre-arrival-concierge" className="btn-outline min-h-[46px] px-4 text-xs">
              Concierge
            </Link>
          </div>
        </div>
      </div>

      {status && (
        <div className="mt-4 rounded-xl border border-gold/20 bg-gold/[.05] p-4 text-sm text-white/80">
          {status}
        </div>
      )}

      <AdminBookingReminders />

      <section
        id="referral-promotion"
        className="mt-6 overflow-hidden rounded-2xl border border-gold/30 bg-[radial-gradient(circle_at_top_right,rgba(217,189,123,.14),transparent_32%),rgba(255,255,255,.02)] p-5 md:p-6"
      >
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[.22em] text-gold">
              <Trophy className="h-4 w-4" /> Tripelor Share & Win
            </p>
            <h2 className="mt-2 text-2xl font-semibold md:text-3xl">
              Qualified Referral Participants
            </h2>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-gray-400">
              Grand prize: 5 nights at Uhoo’s Lavish Oasis in V. Felidhoo with Half Board
              meals and a day visit to Thinadhoo. The promotion closes on 28 February 2027.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center sm:flex sm:text-left">
            <SummaryPill
              label="Participants"
              value={referralPromotion?.promotion?.totalParticipants || 0}
              icon={Users}
            />
            <SummaryPill
              label="Entries"
              value={referralPromotion?.promotion?.totalEntries || 0}
              icon={Trophy}
            />
            <SummaryPill
              label="Share actions"
              value={referralPromotion?.promotion?.totalShareActions || 0}
              icon={Share2}
            />
          </div>
        </div>

        <div className="mt-5 grid gap-4 lg:grid-cols-[1fr_auto]">
          <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
            <p className="text-xs font-semibold text-white">Lucky Draw entry rules</p>
            <p className="mt-2 text-xs leading-6 text-gray-500">
              First recorded Share/Copy = 1 entry · Each unique referred friend with an eligible booking = +3 entries ·
              Each completed referred stay = +5 bonus entries. Repeated Share/Copy actions do not
              create additional base entries.
            </p>
          </div>

          <div className="flex min-w-[230px] items-center">
            <button
              type="button"
              onClick={selectReferralWinner}
              disabled={
                winnerBusy ||
                !referralPromotion?.promotion?.ended ||
                Boolean(referralPromotion?.winner) ||
                Number(referralPromotion?.promotion?.totalEntries || 0) <= 0
              }
              className="btn-gold min-h-[48px] w-full justify-center gap-2 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Trophy className="h-4 w-4" />
              {referralPromotion?.winner
                ? "Winner Selected"
                : winnerBusy
                  ? "Selecting…"
                  : referralPromotion?.promotion?.ended
                    ? "Select Winner"
                    : "Select After 28 Feb"}
            </button>
          </div>
        </div>

        {referralPromotion?.winner && (
          <div className="mt-5 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-5">
            <p className="text-[10px] font-semibold uppercase tracking-[.16em] text-emerald-300">
              Selected Winner
            </p>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-xl font-bold text-white">
                  {referralPromotion.winner.fullName || referralPromotion.winner.email}
                </p>
                <p className="mt-1 text-sm text-white/60">{referralPromotion.winner.email}</p>
                <p className="mt-1 font-mono text-sm text-gold">
                  {referralPromotion.winner.referralCode}
                </p>
              </div>
              <div className="text-sm text-emerald-200">
                {referralPromotion.winner.entriesAtSelection} entries · selected{" "}
                {formatReferralTime(referralPromotion.winner.selectedAt)}
              </div>
            </div>
          </div>
        )}

        <div className="mt-5 overflow-x-auto rounded-2xl border border-white/10 bg-black/20">
          {(referralPromotion?.participants || []).length === 0 ? (
            <div className="p-8 text-center">
              <Share2 className="mx-auto h-5 w-5 text-gold" />
              <p className="mt-3 text-sm text-gray-400">No qualified referral participants yet.</p>
              <p className="mt-1 text-xs text-gray-600">
                Customers are automatically added here as Qualified after their first recorded Share, WhatsApp, or Copy action.
              </p>
            </div>
          ) : (
            <div className="min-w-[940px]">
              <div className="grid grid-cols-[1.3fr_.8fr_.55fr_.8fr_.8fr_1fr] gap-4 border-b border-white/10 bg-white/[.03] p-4 text-[9px] font-semibold uppercase tracking-[.12em] text-gray-600">
                <span>Qualified member</span>
                <span>Referral code</span>
                <span>Entries</span>
                <span>Referrals</span>
                <span>Share activity</span>
                <span>Last activity</span>
              </div>

              <div className="divide-y divide-white/10">
                {(referralPromotion.participants || []).map((participant: any) => (
                  <div
                    key={participant.userId || participant.email}
                    className="grid grid-cols-[1.3fr_.8fr_.55fr_.8fr_.8fr_1fr] gap-4 p-4 text-sm"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="truncate font-semibold">
                          {participant.fullName || "Tripelor Member"}
                        </p>
                        <span className="shrink-0 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-[.08em] text-emerald-300">
                          Qualified
                        </span>
                      </div>
                      <p className="mt-1 truncate text-xs text-gray-500">{participant.email}</p>
                      <p className="mt-1 text-[10px] text-gray-600">
                        Qualified {formatReferralTime(participant.qualifiedAt || participant.firstSharedAt)}
                      </p>
                    </div>

                    <p className="font-mono font-bold text-gold">{participant.referralCode}</p>

                    <div>
                      <p className="text-xl font-black text-gold">{participant.totalEntries || 0}</p>
                      <p className="mt-1 text-[10px] text-gray-600">
                        1 + {participant.bookingEntries || 0} + {participant.completedBonusEntries || 0}
                      </p>
                    </div>

                    <div>
                      <p className="font-semibold">{participant.referredBookings || 0} friend(s)</p>
                      <p className="mt-1 text-[10px] text-gray-500">
                        {participant.rewardedReferrals || 0} completed
                      </p>
                    </div>

                    <div>
                      <p className="font-semibold">
                        {participant.shareCount} action{participant.shareCount === 1 ? "" : "s"}
                      </p>
                      <p className="mt-1 text-[10px] text-gray-500">
                        {participant.nativeShares} shared · {participant.linkCopies} copied
                      </p>
                    </div>

                    <div className="text-xs text-gray-300">
                      {formatReferralTime(participant.lastSharedAt)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <p className="mt-3 text-[11px] leading-5 text-gray-600">
          Tripelor records website Copy and Share actions while the member is signed in.
          It cannot see what a customer does inside WhatsApp, Instagram, or another app after leaving Tripelor.
          Winner selection is weighted by eligible entries and saved permanently after the draw.
        </p>
      </section>

      <Link href="/admin/quotations" className="mt-6 flex min-h-14 items-center justify-between gap-4 rounded-2xl border border-gold/35 bg-gold/[.07] p-5"><span className="flex items-start gap-3"><FileText className="mt-1 h-5 w-5 shrink-0 text-gold" /><span><strong>Quotation Builder</strong><span className="mt-1 block text-sm text-gray-400">Create customer quotations with stays, transfers, excursions, discounts and shareable links.</span></span></span><span className="text-gold">Create quote →</span></Link>
      <a href="/admin/invoices" className="mt-4 flex min-h-14 items-center justify-between gap-4 rounded-2xl border border-gold/35 bg-gold/[.07] p-5"><span className="flex items-start gap-3"><CreditCard className="mt-1 h-5 w-5 shrink-0 text-gold" /><span><strong>Invoice Maker</strong><span className="mt-1 block text-sm text-gray-400">Create invoices in MVR or USD, record payments, and download a PDF or JPG.</span></span></span><span className="shrink-0 text-gold">Create invoice →</span></a>
      <Link href="/admin/secret-deal-leads" className="mt-4 flex min-h-14 items-center justify-between gap-4 rounded-2xl border border-gold/30 bg-gold/[.06] p-5"><span><strong>Secret Deal Leads</strong><span className="mt-1 block text-sm text-gray-400">Visitors who unlocked private offers by travel month, budget and holiday style.</span></span><span className="text-gold">Open leads →</span></Link>
      <Link href="/admin/matchmaker-leads" className="mt-6 flex min-h-14 items-center justify-between gap-4 rounded-2xl border border-gold/30 bg-gold/[.04] p-5"><span><strong>Maldives Matchmaker Leads</strong><span className="mt-1 block text-sm text-gray-400">Follow up new visitors who shared their dates, budget, style and contact details.</span></span><span className="text-gold">Open leads →</span></Link>
      <Link href="/admin/trip-requests" className="mt-6 flex min-h-14 items-center justify-between gap-4 rounded-2xl border border-gold/25 p-5"><span><strong>Trip Planning Requests</strong><span className="mt-1 block text-sm text-gray-400">Review guests’ trip plans, preferred dates and contact details.</span></span><span className="text-gold">Open →</span></Link>
      <Link href="/admin/host-questions" className="mt-6 flex min-h-14 items-center justify-between gap-4 rounded-2xl border border-gold/25 p-5"><span><strong>Host Questions</strong><span className="mt-1 block text-sm text-gray-400">Read guest enquiries and publish personal text or voice replies.</span></span><span className="text-gold">Open inbox →</span></Link>
      <AdminCommandCenter />

      <section id="bookings" className="mt-9 scroll-mt-24">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[.22em] text-gold">Booking workspace</p>
            <h2 className="mt-2 text-2xl font-semibold md:text-3xl">Bookings & payments</h2>
            <p className="mt-1 text-sm text-gray-400">Search a guest, check payment, and update booking status from one place.</p>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center sm:flex sm:text-left">
            <SummaryPill label="Bookings" value={bookings.length} icon={CalendarDays} />
            <SummaryPill label="Payment due" value={paymentDueCount} icon={CreditCard} />
            <SummaryPill label="Booking value" value={<><span className="block text-sm">{bookingMoney(bookingValue.USD)}</span>{bookingValue.MVR > 0 && <span className="block text-sm">{bookingMoney(bookingValue.MVR, "MVR")}</span>}</>} icon={CircleDollarSign} />
          </div>
        </div>

        <div className="mt-5 rounded-2xl border border-white/10 bg-white/[.02] p-4 md:p-5">
          <div className="grid gap-3 lg:grid-cols-[1fr_auto]">
            <div className="relative">
              <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
              <input
                value={query}
                aria-label="Search bookings"
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search guest, phone or booking reference"
                className="min-h-[50px] w-full rounded-xl border border-white/10 bg-black/25 pl-11 pr-4 text-sm outline-none transition focus:border-gold/50"
              />
            </div>
            <select
              value={paymentFilter}
              onChange={(event) => setPaymentFilter(event.target.value as PaymentFilter)}
              className="min-h-[50px] rounded-xl border border-white/10 bg-black px-4 text-sm"
            >
              <option value="all">All payments</option>
              <option value="due">Payment due</option>
              <option value="paid">Paid</option>
            </select>
          </div>

          <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
            {(["all", "pending", "confirmed", "completed", "cancelled"] as BookingFilter[]).map(
              (filter) => (
                <button
                  key={filter}
                  type="button"
                  onClick={() => setBookingFilter(filter)}
                  className={`min-h-[42px] whitespace-nowrap rounded-full border px-4 text-xs font-semibold capitalize transition ${
                    bookingFilter === filter
                      ? "border-gold bg-gold text-black"
                      : "border-white/10 bg-white/[.03] text-gray-400 hover:border-gold/30 hover:text-white"
                  }`}
                >
                  {filter} · {bookingCounts[filter]}
                </button>
              ),
            )}
          </div>
        </div>

        <div className="mt-4 grid gap-3 md:hidden">
          {visibleBookings.length === 0 ? (
            <EmptyBookings />
          ) : (
            visibleBookings.map((booking, index) => (
              <BookingMobileCard
                key={booking.id || index}
                booking={booking}
                busyId={busyId}
                onViewDetails={setSelectedBooking}
                changeStatus={changeStatus}
              />
            ))
          )}
        </div>

        <div className="mt-4 hidden overflow-x-auto rounded-2xl border border-white/10 md:block">
          <table className="min-w-[1050px] w-full text-left text-sm">
            <thead className="bg-white/[.04] text-xs uppercase tracking-[.08em] text-gray-400">
              <tr>
                <th className="p-4">Guest</th>
                <th className="p-4">Stay</th>
                <th className="p-4">Dates</th>
                <th className="p-4">Payment</th>
                <th className="p-4">Source</th>
                <th className="p-4">Booking status</th>
                <th className="p-4">Action</th>
              </tr>
            </thead>
            <tbody>
              {visibleBookings.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-10 text-center text-gray-500">No bookings match these filters.</td>
                </tr>
              ) : (
                visibleBookings.map((booking, index) => (
                  <BookingTableRow
                    key={booking.id || index}
                    booking={booking}
                    busyId={busyId}
                    onViewDetails={setSelectedBooking}
                    changeStatus={changeStatus}
                  />
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <AdminBookingDetails booking={selectedBooking} onClose={() => setSelectedBooking(null)}/>
      <AdminPreArrival />

      <section className="mt-9 rounded-2xl border border-white/10 bg-white/[.02] p-5 md:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <Users className="h-5 w-5 text-gold" />
            <div>
              <h2 className="text-lg font-semibold">Customers</h2>
              <p className="text-xs text-gray-500">
                {customerCounts.customers} customer account{customerCounts.customers === 1 ? "" : "s"}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center text-xs sm:min-w-[340px]">
            <div className="rounded-xl border border-white/10 bg-white/[.03] px-3 py-2">
              <p className="text-[9px] uppercase tracking-[.12em] text-gray-500">Customers</p>
              <p className="mt-1 text-lg font-semibold text-gold">{customerCounts.customers}</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[.03] px-3 py-2">
              <p className="text-[9px] uppercase tracking-[.12em] text-gray-500">Confirmed</p>
              <p className="mt-1 text-lg font-semibold text-emerald-300">{customerCounts.confirmedCustomers}</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[.03] px-3 py-2">
              <p className="text-[9px] uppercase tracking-[.12em] text-gray-500">Signed in</p>
              <p className="mt-1 text-lg font-semibold text-sky-300">{customerCounts.signedInCustomers}</p>
            </div>
          </div>
        </div>

        {users.length === 0 ? (
          <div className="mt-4 rounded-xl border border-white/10 bg-black/20 p-5 text-center text-sm text-gray-500">
            No customer accounts were returned. If this remains at zero, check the customer API warning shown above.
          </div>
        ) : (
          <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            {users.slice(0, 12).map((user: any) => (
              <div key={user.id} className="rounded-xl bg-white/[.035] p-4">
                <p className="truncate text-sm font-semibold">{user.fullName || "Tripelor Customer"}</p>
                <p className="mt-1 truncate text-xs text-gray-500">{user.email}</p>
                <div className="mt-3 flex flex-wrap gap-2 text-[9px] uppercase tracking-[.08em]">
                  <span className={user.confirmedAt ? "text-emerald-300" : "text-amber-300"}>
                    {user.confirmedAt ? "Confirmed" : "Unconfirmed"}
                  </span>
                  <span className={user.lastSignInAt ? "text-sky-300" : "text-gray-600"}>
                    {user.lastSignInAt ? "Signed in" : "Never signed in"}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

function formatReferralTime(value?: string | null) {
  if (!value) return "—";
  try {
    return new Date(value).toLocaleString("en-GB", {
      timeZone: "Indian/Maldives",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return String(value);
  }
}

function SummaryPill({ label, value, icon: Icon }: { label: string; value: any; icon: any }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/[.025] px-3 py-3 sm:min-w-[130px] sm:px-4">
      <div className="flex items-center justify-center gap-1.5 sm:justify-start">
        <Icon className="h-3.5 w-3.5 text-gold" />
        <span className="hidden text-[10px] uppercase tracking-[.1em] text-gray-500 sm:inline">{label}</span>
      </div>
      <p className="mt-1 text-lg font-semibold sm:text-xl">{value}</p>
      <p className="text-[9px] text-gray-500 sm:hidden">{label}</p>
    </div>
  );
}

function statusTone(status: string) {
  if (status === "confirmed") return "border-emerald-500/30 bg-emerald-500/10 text-emerald-300";
  if (status === "completed") return "border-sky-500/30 bg-sky-500/10 text-sky-300";
  if (status === "cancelled") return "border-red-500/30 bg-red-500/10 text-red-300";
  return "border-amber-500/30 bg-amber-500/10 text-amber-300";
}

function BookingMobileCard({
  booking,
  busyId,
  changeStatus,
  onViewDetails,
}: {
  booking: any;
  busyId: string;
  changeStatus: (id: string, status: string) => void;
  onViewDetails: (booking: BookingDetailsRecord) => void;
}) {
  const bookingStatus = String(booking.status || "pending").toLowerCase();
  const paymentStatus = String(booking.payment_status || "unpaid").toLowerCase();
  const id = String(booking.id || "");
  const value = Number(booking.estimated_total || 0) + Number(booking.speedboat_total || 0);
  const guests = bookingGuestCounts(booking);

  return (
    <article className="rounded-2xl border border-white/10 bg-white/[.025] p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-semibold">{booking.guest_name || "Guest"}</p>
          <p className="mt-1 truncate text-xs text-gray-500">{booking.guest_email || "No email"}</p>
        </div>
        <span className={`rounded-full border px-3 py-1.5 text-[10px] font-semibold capitalize ${statusTone(bookingStatus)}`}>
          {bookingStatus}
        </span>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
        <InfoCell label="Stay" value={booking.property_name || "—"} sub={`${booking.rooms || 1} room(s) · ${booking.room_type || ""}`} />
        <InfoCell label="Dates" value={booking.check_in || "—"} sub={booking.check_out ? `to ${booking.check_out}` : ""} />
        <InfoCell label="Guests" value={guests.label} sub={guests.breakdown} />
        <InfoCell label="Meal plan" value={booking.meal_plan || "Not recorded"} />
        <InfoCell
          label="Payment"
          value={paymentStatus}
          sub={booking.estimated_total !== null ? bookingMoney(value, booking.currency) : ""}
          accent={paymentStatus === "paid" ? "text-emerald-300" : "text-amber-300"}
        />
        <InfoCell label="Source" value={booking.booking_source || "website"} sub={booking.booking_reference || ""} />
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <BookingDetailsButton booking={booking} onViewDetails={onViewDetails}/>
        <BookingActions bookingStatus={bookingStatus} id={id} busyId={busyId} changeStatus={changeStatus} compact/>
      </div>
    </article>
  );
}

function BookingTableRow({
  booking,
  busyId,
  changeStatus,
  onViewDetails,
}: {
  booking: any;
  busyId: string;
  changeStatus: (id: string, status: string) => void;
  onViewDetails: (booking: BookingDetailsRecord) => void;
}) {
  const bookingStatus = String(booking.status || "pending").toLowerCase();
  const paymentStatus = String(booking.payment_status || "unpaid").toLowerCase();
  const id = String(booking.id || "");
  const value = Number(booking.estimated_total || 0) + Number(booking.speedboat_total || 0);
  const guests = bookingGuestCounts(booking);

  return (
    <tr className="border-t border-white/10 align-top hover:bg-white/[.02]">
      <td className="p-4">
        <strong>{booking.guest_name || "Guest"}</strong>
        <div className="mt-1 text-xs text-gray-500">{booking.guest_email || ""}</div>
        <div className="mt-2 text-xs font-semibold">{guests.label}</div>
        <div className="mt-1 text-xs text-gray-500">{guests.breakdown}</div>
        {booking.booking_reference && (
          <div className="mt-1 text-[10px] uppercase tracking-[.08em] text-gold">{booking.booking_reference}</div>
        )}
      </td>
      <td className="p-4">
        {booking.property_name}
        <div className="mt-1 text-xs text-gray-500">{booking.rooms || 1} room(s) · {booking.room_type}</div>
      </td>
      <td className="p-4">
        {booking.check_in}
        <div className="mt-1 text-xs text-gray-500">to {booking.check_out}</div>
      </td>
      <td className="p-4">
        <span className={paymentStatus === "paid" ? "text-emerald-300" : "text-amber-300"}>{paymentStatus}</span>
        {booking.estimated_total !== null && <div className="mt-1 text-xs text-gray-500">{bookingMoney(value, booking.currency)}</div>}
      </td>
      <td className="p-4">
        {booking.booking_source || "website"}
        {booking.package_name && <div className="mt-1 text-xs text-gray-500">{booking.package_name}</div>}
      </td>
      <td className="p-4">
        <span className={`inline-flex rounded-full border px-3 py-1.5 text-xs font-semibold capitalize ${statusTone(bookingStatus)}`}>
          {bookingStatus}
        </span>
      </td>
      <td className="p-4">
        <div className="space-y-3">
          <BookingDetailsButton booking={booking} onViewDetails={onViewDetails}/>
          <BookingActions bookingStatus={bookingStatus} id={id} busyId={busyId} changeStatus={changeStatus} compact/>
        </div>
      </td>
    </tr>
  );
}

function BookingActions({
  bookingStatus,
  id,
  busyId,
  changeStatus,
  compact = false,
}: {
  bookingStatus: string;
  id: string;
  busyId: string;
  changeStatus: (id: string, status: string) => void;
  compact?: boolean;
}) {
  const busy = busyId === id;
  if (["completed", "cancelled"].includes(bookingStatus)) return null;

  return (
    <div className={`${compact ? "mt-0 min-w-[185px]" : "mt-4"} flex flex-wrap gap-2`}>
      {bookingStatus === "pending" && (
        <button
          disabled={busy}
          onClick={() => changeStatus(id, "confirmed")}
          className="min-h-[40px] rounded-full border border-emerald-500/30 px-3 text-xs font-semibold text-emerald-300 disabled:opacity-40"
        >
          <CheckCircle2 className="mr-1 inline h-3.5 w-3.5" /> Confirm
        </button>
      )}
      {bookingStatus === "confirmed" && (
        <button
          disabled={busy}
          onClick={() => changeStatus(id, "completed")}
          className="min-h-[40px] rounded-full bg-gold px-3 text-xs font-semibold text-black disabled:opacity-40"
        >
          <CheckCircle2 className="mr-1 inline h-3.5 w-3.5" /> Complete
        </button>
      )}
      <button
        disabled={busy}
        onClick={() => changeStatus(id, "cancelled")}
        className="min-h-[40px] rounded-full border border-red-500/30 px-3 text-xs text-red-300 disabled:opacity-40"
      >
        <XCircle className="mr-1 inline h-3.5 w-3.5" /> Cancel
      </button>
    </div>
  );
}

function InfoCell({
  label,
  value,
  sub,
  accent = "text-white",
}: {
  label: string;
  value: string;
  sub?: string;
  accent?: string;
}) {
  return (
    <div className="rounded-xl bg-white/[.035] p-3">
      <p className="text-[9px] uppercase tracking-[.1em] text-gray-500">{label}</p>
      <p className={`mt-1 truncate font-semibold capitalize ${accent}`}>{value}</p>
      {sub && <p className="mt-1 truncate text-[10px] text-gray-500">{sub}</p>}
    </div>
  );
}

function EmptyBookings() {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[.02] p-8 text-center">
      <Clock3 className="mx-auto h-5 w-5 text-gold" />
      <p className="mt-3 text-sm text-gray-400">No bookings match these filters.</p>
    </div>
  );
}
