import { NextRequest, NextResponse } from "next/server";
import { neon } from "@neondatabase/serverless";
import { getCurrentUser } from "../../lib/auth";

const sql = neon(process.env.DATABASE_URL!);

type Experiment = {
  id: number;
  name: string;
  type: string;
  temperature: number | null;
  result: string | number | null;
  status: string;
  ph: number | null;
  hours: number | null;
  concentration: number | null;
  parameters: Record<string, unknown>;
  created_at: string;
};

// Ensure older databases have the same nullable fields as new installations.
async function ensureSchema() {
  await sql`
    CREATE TABLE IF NOT EXISTS experiments (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      type TEXT NOT NULL,
      temperature DOUBLE PRECISION,
      result TEXT,
      status TEXT NOT NULL DEFAULT 'Completed',
      ph DOUBLE PRECISION,
      hours DOUBLE PRECISION,
      concentration DOUBLE PRECISION,
      parameters JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`
    ALTER TABLE experiments
      ADD COLUMN IF NOT EXISTS parameters JSONB NOT NULL DEFAULT '{}'::jsonb
  `;

  await sql`CREATE TABLE IF NOT EXISTS users (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`;
  await sql`ALTER TABLE experiments ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(id) ON DELETE CASCADE`;

  // If an older version created these columns as NOT NULL, allow them to be empty.
  await sql`ALTER TABLE experiments ALTER COLUMN temperature DROP NOT NULL`;
  await sql`ALTER TABLE experiments ALTER COLUMN ph DROP NOT NULL`;
  await sql`ALTER TABLE experiments ALTER COLUMN hours DROP NOT NULL`;
  await sql`ALTER TABLE experiments ALTER COLUMN concentration DROP NOT NULL`;
  await sql`ALTER TABLE experiments ALTER COLUMN result DROP NOT NULL`;
}

function formatExperiment(row: Experiment) {
  return {
    id: `EXP-${String(row.id).padStart(3, "0")}`,
    name: row.name,
    type: row.type,
    temperature: row.temperature == null ? "" : `${row.temperature} °C`,
    result: row.result,
    status: row.status,
    ph: row.ph,
    hours: row.hours,
    concentration: row.concentration,
    parameters: row.parameters ?? {},
    createdAt: row.created_at,
  };
}

function toNumberOrNull(value: unknown): number | null {
  if (value === "" || value === null || value === undefined) return null;
  if (typeof value === "string" && value.trim() === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function validParameters(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return {};
  return value as Record<string, unknown>;
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    await ensureSchema();
    const rows = await sql`SELECT * FROM experiments WHERE user_id = ${user.userId} ORDER BY created_at DESC`;
    return NextResponse.json(rows.map((row) => formatExperiment(row as Experiment)));
  } catch (error) {
    console.error("GET experiments error:", error);
    return NextResponse.json(
      { error: "Failed to load experiments", details: errorMessage(error) },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    await ensureSchema();
    const body = await request.json();
    const name = String(body.name ?? "").trim();
    const type = String(body.type ?? "").trim();

    if (!name || !type) {
      return NextResponse.json(
        { error: "Experiment name and type are required" },
        { status: 400 }
      );
    }

    const temperature = toNumberOrNull(body.temperature);
    const ph = toNumberOrNull(body.ph);
    const hours = toNumberOrNull(body.hours);
    const concentration = toNumberOrNull(body.concentration);
    const result =
      body.result === "" || body.result === undefined || body.result === null
        ? null
        : String(body.result);
    const status = String(body.status ?? "Completed");
    const parameters = validParameters(body.parameters);

    const rows = await sql`
      INSERT INTO experiments (
        name, type, temperature, result, status, ph, hours, concentration, parameters, user_id
      ) VALUES (
        ${name}, ${type}, ${temperature}, ${result}, ${status}, ${ph}, ${hours},
        ${concentration}, ${JSON.stringify(parameters)}::jsonb, ${user.userId}
      )
      RETURNING *
    `;

    return NextResponse.json(formatExperiment(rows[0] as Experiment), { status: 201 });
  } catch (error) {
    console.error("POST experiment error:", error);
    return NextResponse.json(
      { error: "Failed to create experiment", details: errorMessage(error) },
      { status: 500 }
    );
  }
}

export async function PUT(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    await ensureSchema();
    const body = await request.json();
    const idValue = String(body.id ?? "");
    const id = Number(idValue.replace(/^EXP-/i, ""));

    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ error: "Valid experiment ID is required" }, { status: 400 });
    }

    const name = String(body.name ?? "").trim();
    const type = String(body.type ?? "").trim();
    if (!name || !type) {
      return NextResponse.json(
        { error: "Experiment name and type are required" },
        { status: 400 }
      );
    }

    const temperature = toNumberOrNull(body.temperature);
    const ph = toNumberOrNull(body.ph);
    const hours = toNumberOrNull(body.hours);
    const concentration = toNumberOrNull(body.concentration);
    const result =
      body.result === "" || body.result === undefined || body.result === null
        ? null
        : String(body.result);
    const status = String(body.status ?? "Completed");
    const parameters = validParameters(body.parameters);

    const rows = await sql`
      UPDATE experiments SET
        name = ${name}, type = ${type}, temperature = ${temperature},
        result = ${result}, status = ${status}, ph = ${ph}, hours = ${hours},
        concentration = ${concentration}, parameters = ${JSON.stringify(parameters)}::jsonb
      WHERE id = ${id} AND user_id = ${user.userId}
      RETURNING *
    `;

    if (rows.length === 0) {
      return NextResponse.json({ error: "Experiment not found" }, { status: 404 });
    }
    return NextResponse.json(formatExperiment(rows[0] as Experiment));
  } catch (error) {
    console.error("PUT experiment error:", error);
    return NextResponse.json(
      { error: "Failed to update experiment", details: errorMessage(error) },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    await ensureSchema();
    const { searchParams } = new URL(request.url);
    const idValue = searchParams.get("id");
    if (!idValue) {
      return NextResponse.json({ error: "Experiment ID is required" }, { status: 400 });
    }

    const id = Number(idValue.replace(/^EXP-/i, ""));
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ error: "Invalid experiment ID" }, { status: 400 });
    }

    const rows = await sql`DELETE FROM experiments WHERE id = ${id} AND user_id = ${user.userId} RETURNING id`;
    if (rows.length === 0) {
      return NextResponse.json({ error: "Experiment not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("DELETE experiment error:", error);
    return NextResponse.json(
      { error: "Failed to delete experiment", details: errorMessage(error) },
      { status: 500 }
    );
  }
}
