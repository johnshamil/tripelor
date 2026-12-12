import { bookingMoney } from "@/lib/manual-booking";
import type { QuoteCurrency } from "@/lib/quote-currency";

export type RoomPrice =
  | { basis: "nightly" | "stay"; amount: number }
  | { basis: "published" };

export function quotationStay(
  price: RoomPrice,
  publishedPerRoom: number,
  nights: number,
  rooms: number,
  currency: QuoteCurrency,
) {
  const nightly = price.basis === "nightly";
  const amount = price.basis === "published" ? publishedPerRoom : price.amount;
  const nightLabel = `${nights} night${nights === 1 ? "" : "s"}`;
  const roomLabel = `${rooms} room${rooms === 1 ? "" : "s"}`;
  // The quotation API counts rooms. Its unit price covers all nights in one room.
  const centsPerRoom = Math.round(amount * 100) * (nightly ? nights : 1);
  const unitPrice = centsPerRoom / 100;
  const lineTotal = centsPerRoom * rooms / 100;
  const rate = bookingMoney(amount, currency);
  const breakdown = nightly
    ? `${rate} × ${nightLabel} × ${roomLabel}`
    : `${rate} × ${roomLabel} for the whole stay`;

  let error = "";
  if (nightly && amount > 0 && !nights) {
    error = "Choose check-in and check-out dates for a nightly rate, or select Whole stay.";
  } else if (price.basis === "published" && !publishedPerRoom) {
    error = "Choose dates and a room with published rates, or enter a manual price.";
  } else if (amount > 0 && (!Number.isFinite(lineTotal) || lineTotal <= 0 || lineTotal > 10_000_000)) {
    error = "The accommodation total must be between 0.01 and 10,000,000.";
  }

  return { amount, nightLabel, roomLabel, quantity: rooms, unitPrice, lineTotal, breakdown, error };
}
