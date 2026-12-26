export function money(value: number, decimals = 0) {
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

export function usd(value: number, decimals = 2) {
  return `${money(value, decimals)} USDC`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function parseDate(value: string | Date) {
  if (typeof value !== "string") return value;
  // Calendar dates and timestamps are rendered in UTC so server and client agree.
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00Z`) : new Date(value);
}

export function shortDate(value: string | Date) {
  const date = parseDate(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}`;
}

export function longDate(value: string | Date) {
  const date = parseDate(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

export function monthYear(value: string | Date) {
  const date = parseDate(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return `${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

export function dateTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const time = date.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "UTC",
  });
  return `${shortDate(date)} · ${time} UTC`;
}

export function shortHash(value: string) {
  if (!value || value.length < 18) return value;
  return `${value.slice(0, 8)}…${value.slice(-6)}`;
}

export function shortAddress(value: string) {
  if (!value || value.length <= 10) return value;
  return `${value.slice(0, 4)}…${value.slice(-4)}`;
}

export function relativeTime(value: string) {
  const then = new Date(value).getTime();
  const now = Date.now();
  const minutes = Math.max(1, Math.round((now - then) / 60000));
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  return `${days}d ago`;
}

export function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function billingPeriod(intervalDays: number, now = new Date()) {
  if (intervalDays === 0) return "per-purchase";
  if (intervalDays >= 180) return `${now.getUTCFullYear()}`;
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
}

function stepChargeDate(date: Date, intervalDays: number) {
  if (intervalDays === 30) date.setMonth(date.getMonth() + 1);
  else if (intervalDays === 365) date.setFullYear(date.getFullYear() + 1);
  else date.setDate(date.getDate() + intervalDays);
}

function formatChargeDate(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function parseChargeDate(value: string) {
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.getTime()) ? new Date() : date;
}

export function advanceNextCharge(nextCharge: string, intervalDays: number) {
  if (intervalDays <= 0) return nextCharge;
  const date = parseChargeDate(nextCharge);
  const now = new Date();
  stepChargeDate(date, intervalDays);
  let guard = 0;
  while (date.getTime() <= now.getTime() && guard < 240) {
    stepChargeDate(date, intervalDays);
    guard += 1;
  }
  return formatChargeDate(date);
}

export function rollForwardNextCharge(nextCharge: string, intervalDays: number) {
  if (intervalDays <= 0) return nextCharge;
  const date = parseChargeDate(nextCharge);
  const now = new Date();
  let guard = 0;
  while (date.getTime() <= now.getTime() && guard < 240) {
    stepChargeDate(date, intervalDays);
    guard += 1;
  }
  return formatChargeDate(date);
}

export function randomCode() {
  const chunks: string[] = [];
  for (let i = 0; i < 4; i += 1) {
    chunks.push(String(Math.floor(1000 + Math.random() * 9000)));
  }
  return chunks.join(" ");
}

export function randomHex(length = 64) {
  const chars = "0123456789abcdef";
  let output = "";
  for (let i = 0; i < length; i += 1) output += chars[Math.floor(Math.random() * chars.length)];
  return output;
}

export function initials(name: string) {
  return name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}
