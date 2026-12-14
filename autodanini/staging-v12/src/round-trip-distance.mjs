// Educational route planning only: this is not routing or pricing.
export function roundTripDistance(raw) {
  const value = typeof raw === "string" ? raw.trim() : "";
  if (!/^\d+$/.test(value)) return null;
  const km = Number(value);
  return Number.isInteger(km) && km >= 0 && km <= 5000 ? km * 2 : null;
}
