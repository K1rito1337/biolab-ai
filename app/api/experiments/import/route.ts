import { NextRequest, NextResponse } from "next/server";
import { neon } from "@neondatabase/serverless";
import { getCurrentUser } from "../../../lib/auth";

const sql = neon(process.env.DATABASE_URL!);

const MAX_ROWS = 500;
const MAX_FILE_SIZE = 2 * 1024 * 1024;

function parseCSV(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];

    if (char === '"') {
      if (quoted && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else {
        quoted = !quoted;
      }
    } else if (char === "," && !quoted) {
      row.push(cell.trim());
      cell = "";
    } else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && text[i + 1] === "\n") i++;
      row.push(cell.trim());
      if (row.some((value) => value !== "")) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }

  if (quoted) throw new Error("CSV contains an unclosed quotation mark.");
  row.push(cell.trim());
  if (row.some((value) => value !== "")) rows.push(row);
  return rows;
}

function normalizeHeader(value: string): string {
  return value.trim().toLowerCase().replace(/^\uFEFF/, "").replace(/[\s_-]+/g, "");
}

function numberOrNull(value: string | undefined, field: string, rowNumber: number): number | null {
  if (value === undefined || value.trim() === "") return null;
  // Accept numeric values with optional display units, such as "25 °C",
  // "18 hours", "2%", and decimal commas. Standard columns already define
  // the expected measurement type; custom columns preserve their own units.
  const normalized = value.trim().replace(/\s+/g, "").replace(",", ".");
  const match = normalized.match(/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?/i);
  const number = match ? Number(match[0]) : NaN;
  if (!Number.isFinite(number)) {
    throw new Error(`Row ${rowNumber}: "${field}" must contain a numeric value.`);
  }
  return number;
}

function parseCustomValue(value: string): string | number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const normalized = trimmed.replace(",", ".");
  const number = Number(normalized);
  return normalized !== "" && Number.isFinite(number) ? number : trimmed;
}

function headerUnit(header: string): { name: string; unit: string } {
  const match = header.match(/^(.*?)\s*\(([^()]*)\)\s*$/);
  if (!match) return { name: header.trim(), unit: "" };
  return { name: match[1].trim(), unit: match[2].trim() };
}

export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Please upload a CSV file." }, { status: 400 });
    }
    if (!file.name.toLowerCase().endsWith(".csv")) {
      return NextResponse.json({ error: "Only CSV files are supported." }, { status: 400 });
    }
    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json({ error: "File must be smaller than 2 MB." }, { status: 400 });
    }

    const rows = parseCSV((await file.text()).replace(/^\uFEFF/, ""));
    if (rows.length < 2) {
      return NextResponse.json({ error: "CSV must contain a header and at least one data row." }, { status: 400 });
    }
    if (rows.length - 1 > MAX_ROWS) {
      return NextResponse.json({ error: `Import is limited to ${MAX_ROWS} experiments at a time.` }, { status: 400 });
    }

    const originalHeaders = rows[0];
    const headers = originalHeaders.map(normalizeHeader);
    if (new Set(headers).size !== headers.length) {
      return NextResponse.json({ error: "CSV contains duplicate column names." }, { status: 400 });
    }

    const findColumn = (...names: string[]) => headers.findIndex((header) => names.includes(header));
    const nameIndex = findColumn("name", "experimentname");
    const typeIndex = findColumn("category", "type", "researchcategory");

    if (nameIndex === -1 || typeIndex === -1) {
      return NextResponse.json({ error: 'CSV needs "Name" and "Category" (or "Type") columns.' }, { status: 400 });
    }

    const indexes = {
      temperature: findColumn("temperature", "temperaturec"),
      ph: findColumn("ph"),
      hours: findColumn("hours", "duration", "durationhours"),
      concentration: findColumn("concentration", "concentration%"),
      result: findColumn("result", "result%"),
      status: findColumn("status"),
    };

    const standardIndexes = new Set([
      nameIndex, typeIndex,
      ...Object.values(indexes).filter((index) => index >= 0),
      findColumn("id"), findColumn("created", "createdat", "createddate"),
    ]);

    const imported: string[] = [];
    const errors: string[] = [];

    for (let i = 1; i < rows.length; i++) {
      const rowNumber = i + 1;
      const cells = rows[i];

      try {
        if (cells.length !== headers.length) {
          throw new Error(`Row ${rowNumber}: expected ${headers.length} columns, got ${cells.length}.`);
        }

        const name = (cells[nameIndex] ?? "").trim();
        const type = (cells[typeIndex] ?? "").trim();
        if (!name || !type) throw new Error(`Row ${rowNumber}: Name and Category are required.`);

        const temperature = numberOrNull(cells[indexes.temperature], "Temperature", rowNumber);
        const ph = numberOrNull(cells[indexes.ph], "pH", rowNumber);
        const hours = numberOrNull(cells[indexes.hours], "Hours", rowNumber);
        const concentration = numberOrNull(cells[indexes.concentration], "Concentration", rowNumber);
        const result = numberOrNull(cells[indexes.result], "Result", rowNumber);

        const statusIndex = indexes.status;
        const status = statusIndex >= 0 && cells[statusIndex]?.trim()
          ? cells[statusIndex].trim()
          : "Completed";

        const parameters: Record<string, unknown> = {};
        headers.forEach((header, index) => {
          if (standardIndexes.has(index) || !cells[index]?.trim()) return;

          const { name: parameterName, unit } = headerUnit(originalHeaders[index]);
          if (!parameterName) return;

          const value = parseCustomValue(cells[index]);
          parameters[parameterName] = unit && value !== null && typeof value === "number"
            ? { value, unit }
            : value;
        });

        const inserted = await sql`
          INSERT INTO experiments (
            name, type, temperature, result, status, ph, hours, concentration, parameters, user_id
          )
          VALUES (
            ${name}, ${type}, ${temperature},
            ${result === null ? null : String(result)},
            ${status}, ${ph}, ${hours}, ${concentration},
            ${JSON.stringify(parameters)}::jsonb, ${user.userId}
          )
          RETURNING id
        `;

        imported.push(`EXP-${String(inserted[0].id).padStart(3, "0")}`);
      } catch (error) {
        errors.push(error instanceof Error ? error.message : `Row ${rowNumber}: unknown error.`);
      }
    }

    return NextResponse.json({
      success: errors.length === 0,
      importedCount: imported.length,
      imported,
      errors,
      message: `Successfully imported ${imported.length} experiment(s).`,
    });
  } catch (error) {
    console.error("CSV import error:", error);
    return NextResponse.json({
      error: error instanceof Error ? error.message : "Failed to import CSV.",
    }, { status: 500 });
  }
}
