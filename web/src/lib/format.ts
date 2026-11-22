export const numberFormat = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 });
export const integerFormat = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });

export function formatNumber(value: number | null | undefined, digits = 2) {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return new Intl.NumberFormat("id-ID", { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);
}

export function formatDate(value: string | null | undefined) {
  if (!value) return "—";
  const parsed = new Date(value.replace(" ", "T"));
  if (Number.isNaN(parsed.getTime())) return value;
  return new Intl.DateTimeFormat("id-ID", { day: "2-digit", month: "short", year: "numeric" }).format(parsed);
}

export function formatElapsed(seconds: number) {
  if (seconds >= 3600) return `${formatNumber(seconds / 3600, 1)} jam`;
  if (seconds >= 60) return `${formatNumber(seconds / 60, 0)} menit`;
  return `${seconds} detik`;
}
