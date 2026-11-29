export function toFiniteNumber(value: unknown): number | null {
  if (value !== null && typeof value === "object" && "value" in value) {
    return toFiniteNumber((value as { value: unknown }).value);
  }
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && value.trim() !== "") {
    const normalized = value.trim().replace(/\s+/g, "").replace(",", ".");
    const match = normalized.match(/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?/i);
    if (!match) return null;
    const parsed = Number(match[0]);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function formatParameterValue(value: unknown): string {
  if (value !== null && typeof value === "object" && "value" in value) {
    const parameter = value as { value: unknown; unit?: unknown };
    const numberOrText = String(parameter.value ?? "");
    const unit = typeof parameter.unit === "string" ? parameter.unit.trim() : "";
    return unit ? `${numberOrText} ${unit}` : numberOrText;
  }
  if (value === null || value === undefined) return "—";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

export function normalizeParameterObject(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === "object" && !Array.isArray(raw)) return raw as Record<string, unknown>;
  if (typeof raw === "string" && raw.trim()) {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
    } catch { /* Malformed imported JSON is ignored safely. */ }
  }
  return {};
}

export function canonicalParameterName(name: string): string {
  return name.trim().toLocaleLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ");
}

export function splitParameterName(rawName: string, rawValue?: unknown): { name: string; unit: string } {
  const match = /^(.*?)\s*\(([^()]*)\)\s*$/.exec(rawName.trim());
  const objectUnit = rawValue && typeof rawValue === "object" && "unit" in rawValue && typeof (rawValue as {unit?: unknown}).unit === "string"
    ? String((rawValue as {unit: string}).unit).trim() : "";
  return { name: (match?.[1] ?? rawName).trim(), unit: (match?.[2] ?? objectUnit).trim() };
}
