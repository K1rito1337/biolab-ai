
import { NextResponse } from "next/server";
import { pool } from "../../lib/db";
import { getCurrentUser } from "../../lib/auth";

type CustomValue = {
  value?: unknown;
  unit?: unknown;
};

type ExperimentRow = {
  id: number;
  name: string;
  temperature: number | null;
  ph: number | null;
  hours: number | null;
  concentration: number | null;
  parameters: Record<string, unknown> | null;
};

type Anomaly = {
  experimentId: string;
  name: string;
  parameter: string;
  value: number;
  average: number;
  reason: string;
};

type NumericParameter = {
  name: string;
  value: number;
  unit: string;
};

function getNumericParameters(
  experiment: ExperimentRow,
): NumericParameter[] {
  const result: NumericParameter[] = [];

  for (const [name, rawValue] of Object.entries(
    experiment.parameters ?? {},
  )) {
    let value: unknown = rawValue;
    let unit = "";

    if (
      rawValue !== null &&
      typeof rawValue === "object" &&
      !Array.isArray(rawValue)
    ) {
      const item = rawValue as CustomValue;
      value = item.value;
      unit =
        item.unit === null || item.unit === undefined
          ? ""
          : String(item.unit).trim();
    }

    if (
      value === null ||
      value === undefined ||
      (typeof value === "string" && value.trim() === "")
    ) {
      continue;
    }

    const number = Number(value);

    if (!Number.isFinite(number)) {
      continue;
    }

    result.push({
      name,
      value: number,
      unit,
    });
  }

  return result;
}

function findAnomalies(
  experiments: ExperimentRow[],
): Anomaly[] {
  const anomalies: Anomaly[] = [];

  if (experiments.length < 4) {
    return anomalies;
  }

  const standardParameters = [
    { key: "temperature", label: "Temperature", unit: "°C" },
    { key: "ph", label: "pH", unit: "" },
    { key: "hours", label: "Duration", unit: "hours" },
    {
      key: "concentration",
      label: "Concentration",
      unit: "",
    },
  ] as const;

  for (const parameter of standardParameters) {
    const values = experiments
      .map((experiment) => ({
        experiment,
        value: experiment[parameter.key],
      }))
      .filter(
        (
          item,
        ): item is {
          experiment: ExperimentRow;
          value: number;
        } =>
          item.value !== null &&
          item.value !== undefined &&
          Number.isFinite(Number(item.value)),
      )
      .map((item) => ({
        experiment: item.experiment,
        value: Number(item.value),
      }));

    addAnomalies(
      values,
      parameter.label,
      parameter.unit,
      anomalies,
    );
  }

  // Analyze additional numeric parameters, such as Pressure.
  const customGroups = new Map<
    string,
    {
      label: string;
      unit: string;
      items: {
        experiment: ExperimentRow;
        value: number;
      }[];
    }
  >();

  for (const experiment of experiments) {
    for (const parameter of getNumericParameters(experiment)) {
      const groupKey = `${parameter.name.toLowerCase()}|${parameter.unit}`;

      if (!customGroups.has(groupKey)) {
        customGroups.set(groupKey, {
          label: parameter.name,
          unit: parameter.unit,
          items: [],
        });
      }

      customGroups.get(groupKey)!.items.push({
        experiment,
        value: parameter.value,
      });
    }
  }

  for (const group of customGroups.values()) {
    addAnomalies(
      group.items,
      group.label,
      group.unit,
      anomalies,
    );
  }

  return anomalies;
}

function addAnomalies(
  items: {
    experiment: ExperimentRow;
    value: number;
  }[],
  label: string,
  unit: string,
  anomalies: Anomaly[],
) {
  if (items.length < 4) {
    return;
  }

  const values = items.map((item) => item.value);

  const average =
    values.reduce((sum, value) => sum + value, 0) /
    values.length;

  const squaredDifferences = values.map(
    (value) => (value - average) ** 2,
  );

  const standardDeviation = Math.sqrt(
    squaredDifferences.reduce(
      (sum, value) => sum + value,
      0,
    ) / values.length,
  );

  if (standardDeviation === 0) {
    return;
  }

  items.forEach(({ experiment, value }) => {
    if (Math.abs(value - average) > 2 * standardDeviation) {
      anomalies.push({
        experimentId: `EXP-${String(
          experiment.id,
        ).padStart(3, "0")}`,
        name: experiment.name,
        parameter: unit ? `${label} (${unit})` : label,
        value: Number(value.toFixed(2)),
        average: Number(average.toFixed(2)),
        reason:
          "This value is more than two standard deviations " +
          "from the average of the available measurements.",
      });
    }
  });
}

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    const result = await pool.query(`
      SELECT
        COUNT(*)::int AS total,
        COUNT(*) FILTER (
          WHERE status = 'Completed'
        )::int AS completed,
        COUNT(*) FILTER (
          WHERE status = 'In progress'
        )::int AS in_progress,
        ROUND(AVG(temperature)::numeric, 2) AS avg_temperature,
        ROUND(AVG(ph)::numeric, 2) AS avg_ph,
        ROUND(AVG(hours)::numeric, 2) AS avg_hours,
        ROUND(AVG(concentration)::numeric, 2)
          AS avg_concentration
      FROM experiments
      WHERE user_id = $1
    `, [user.userId]);

    const stats = result.rows[0];

    const experimentResult =
      await pool.query<ExperimentRow>(`
        SELECT
          id,
          name,
          temperature,
          ph,
          hours,
          concentration,
          parameters
        FROM experiments
        WHERE user_id = $1
        ORDER BY created_at DESC, id DESC
      `, [user.userId]);

    const experiments = experimentResult.rows;
    const anomalies = findAnomalies(experiments);

    // Collect numeric custom parameters from saved experiments.
    const customGroups = new Map<
      string,
      {
        name: string;
        unit: string;
        values: number[];
        experimentCount: number;
      }
    >();

    for (const experiment of experiments) {
      const seenInExperiment = new Set<string>();

      for (const parameter of getNumericParameters(experiment)) {
        const key =
          `${parameter.name.toLowerCase()}|${parameter.unit}`;

        if (!customGroups.has(key)) {
          customGroups.set(key, {
            name: parameter.name,
            unit: parameter.unit,
            values: [],
            experimentCount: 0,
          });
        }

        const group = customGroups.get(key)!;
        group.values.push(parameter.value);

        if (!seenInExperiment.has(key)) {
          group.experimentCount += 1;
          seenInExperiment.add(key);
        }
      }
    }

    const additionalParameterStats = Array.from(
      customGroups.values(),
    ).map((group) => {
      const average =
        group.values.reduce((sum, value) => sum + value, 0) /
        group.values.length;

      return {
        name: group.name,
        unit: group.unit,
        measurementCount: group.values.length,
        experimentCount: group.experimentCount,
        average: Number(average.toFixed(2)),
        min: Math.min(...group.values),
        max: Math.max(...group.values),
      };
    });

    return NextResponse.json({
      total: stats.total,
      completed: stats.completed,
      inProgress: stats.in_progress,
      averageTemperature:
        stats.avg_temperature === null
          ? null
          : Number(stats.avg_temperature),
      averagePH:
        stats.avg_ph === null ? null : Number(stats.avg_ph),
      averageHours:
        stats.avg_hours === null
          ? null
          : Number(stats.avg_hours),
      averageConcentration:
        stats.avg_concentration === null
          ? null
          : Number(stats.avg_concentration),
      additionalParameterStats,
      anomalyCount: anomalies.length,
      anomalies,
      anomalyAnalysisAvailable: experiments.length >= 4,
    });
  } catch (error) {
    console.error("Analysis API error:", error);

    return NextResponse.json(
      { error: "Could not analyze experiments." },
      { status: 500 },
    );
  }
}
