export function normalizeUrl(value: string): string {
  return value.trim().replace(/\/$/, "");
}

export function formatRelativeDate(value: string | null): string {
  if (!value) return "Sin checks";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Fecha no valida";

  return new Intl.DateTimeFormat("es-ES", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(date);
}

export function formatLatency(value: number | null): string {
  if (value === null || value === undefined) return "-";
  if (value < 1000) return `${value} ms`;
  return `${(value / 1000).toFixed(2)} s`;
}
