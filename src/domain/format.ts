/**
 * Display formatting shared by server and client components.
 * Kept free of Prisma imports so it can be bundled for the browser.
 */

/**
 * "1234567.5" -> "₹12,34,567.50" using Indian digit grouping.
 * Works on the decimal string directly so no precision is lost.
 */
export function formatINR(amount: string, opts: { paise?: boolean } = {}): string {
  const showPaise = opts.paise ?? true;
  const negative = amount.startsWith("-");
  const [intRaw, fracRaw = ""] = amount.replace("-", "").split(".");
  const intPart = intRaw.replace(/^0+(?=\d)/, "");
  const last3 = intPart.slice(-3);
  const rest = intPart.slice(0, -3);
  const grouped = rest ? `${rest.replace(/\B(?=(\d{2})+(?!\d))/g, ",")},${last3}` : last3;
  const frac = (fracRaw + "00").slice(0, 2);
  return `${negative ? "-" : ""}₹${grouped}${showPaise ? `.${frac}` : ""}`;
}

/**
 * Compact form for KPI cards: ₹12.35 L, ₹1.20 Cr. Display-only, so converting
 * to a JS number here is acceptable; no stored value is derived from it.
 */
export function formatINRCompact(amount: string): string {
  const n = Number(amount);
  if (Math.abs(n) >= 1e7) return `₹${(n / 1e7).toFixed(2)} Cr`;
  if (Math.abs(n) >= 1e5) return `₹${(n / 1e5).toFixed(2)} L`;
  return formatINR(amount, { paise: false });
}

/** "2026-11-25" -> "25 Nov 2026". Date-only strings are not shifted by time zone. */
export function formatDate(isoDate: string): string {
  const [y, m, d] = isoDate.slice(0, 10).split("-").map(Number);
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${d} ${months[m - 1]} ${y}`;
}

/** Timestamp in the business time zone, e.g. "25 Nov 2026, 2:05 pm". */
export function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));
}
