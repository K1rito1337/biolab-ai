import { useMemo } from "react";
import type { Experiment } from "../types/experiment";
import { canonicalParameterName, formatParameterValue, normalizeParameterObject, splitParameterName, toFiniteNumber } from "../lib/experimentUtils";

export function useExperimentAnalytics({
  items, today, selectedCustomParameter, universalParameter, parameterCategory,
}: {
  items: Experiment[]; today: string | null; selectedCustomParameter: string;
  universalParameter: string; parameterCategory: string;
}) {
  const chartData = useMemo(() => {
    if (!today) {
      return Array.from({ length: 7 }, (_, index) => ({
        day: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][index],
        value: 0,
      }));
    }

    const endDate = new Date(`${today}T00:00:00`);
    return Array.from({ length: 7 }, (_, index) => {
      const date = new Date(endDate);
      date.setDate(endDate.getDate() - (6 - index));
      const nextDate = new Date(date);
      nextDate.setDate(nextDate.getDate() + 1);

      const count = items.filter((item) => {
        const createdAt = new Date(item.createdAt);
        return createdAt >= date && createdAt < nextDate;
      }).length;

      return {
        day: date.toLocaleDateString("en-US", { weekday: "short" }),
        value: count,
      };
    });
  }, [items, today]);

  const universalParameterOptions = useMemo(() => {
    type ParameterOption = { key: string; label: string; unit: string; kind: "standard" | "custom"; getValue: (item: Experiment) => unknown };
    const options = new Map<string, ParameterOption>();
    options.set("standard:temperature", { key: "standard:temperature", label: "Temperature", unit: "°C", kind: "standard", getValue: (item) => item.temperature });
    options.set("standard:ph", { key: "standard:ph", label: "pH", unit: "", kind: "standard", getValue: (item) => item.ph });
    options.set("standard:duration", { key: "standard:duration", label: "Duration", unit: "h", kind: "standard", getValue: (item) => item.hours });
    options.set("standard:concentration", { key: "standard:concentration", label: "Concentration", unit: "", kind: "standard", getValue: (item) => item.concentration });

    // Discover custom parameters from every saved record. Match by normalized
    // name + unit at read time, rather than closing over one record's raw key.
    // This supports newly added CSV columns without code changes and handles
    // key variants such as "Light_Intensity (lux)" vs "Light Intensity" + unit.
    for (const item of items) {
      const parameters = normalizeParameterObject(item.parameters);
      for (const [rawName, rawValue] of Object.entries(parameters)) {
        const { name, unit } = splitParameterName(rawName, rawValue);
        if (!name) continue;
        const key = `custom:${canonicalParameterName(name)}|${unit.toLocaleLowerCase()}`;
        if (!options.has(key)) {
          const wantedName = canonicalParameterName(name);
          const wantedUnit = unit.toLocaleLowerCase();
          options.set(key, {
            key, label: name, unit, kind: "custom",
            getValue: (record) => {
              const recordParameters = normalizeParameterObject(record.parameters);
              for (const [candidateName, candidateValue] of Object.entries(recordParameters)) {
                const candidate = splitParameterName(candidateName, candidateValue);
                if (canonicalParameterName(candidate.name) === wantedName && candidate.unit.toLocaleLowerCase() === wantedUnit) return candidateValue;
              }
              return undefined;
            },
          });
        }
      }
    }
    return Array.from(options.values()).sort((a, b) => {
      if (a.kind === "standard" && b.kind !== "standard") return -1;
      if (a.kind !== "standard" && b.kind === "standard") return 1;
      return a.label.localeCompare(b.label);
    });
  }, [items]);

  const activeUniversalParameter = universalParameterOptions.some((option) => option.key === universalParameter)
    ? universalParameter
    : universalParameterOptions[0]?.key ?? "standard:temperature";

  const universalParameterData = useMemo(() => {
    const option = universalParameterOptions.find((entry) => entry.key === activeUniversalParameter) ?? universalParameterOptions[0];
    if (!option) return { label: "", unit: "", points: [] as { value: number; count: number; average: number | null; resultCount: number }[], records: [] as { id: string; name: string; value: number; result: number | null; category: string }[], nonNumericValues: [] as { value: string; count: number; average: number | null; resultCount: number }[], skipped: 0 };
    const groups = new Map<string, { value: number; results: number[]; count: number }>();
    const textGroups = new Map<string, { value: string; results: number[]; count: number }>();
    const points: { id: string; name: string; value: number; result: number | null; category: string }[] = [];
    let skipped = 0;
    for (const item of items) {
      const category = item.type?.trim() || "Unspecified";
      if (parameterCategory !== "All categories" && category !== parameterCategory) continue;
      const rawValue = option.getValue(item);
      if (rawValue === null || rawValue === undefined || String(rawValue).trim() === "") { skipped++; continue; }
      const value = toFiniteNumber(rawValue);
      const result = toFiniteNumber(item.result);
      if (value === null) {
        const textValue = formatParameterValue(rawValue).trim();
        const key = textValue.toLocaleLowerCase();
        if (!textGroups.has(key)) textGroups.set(key, { value: textValue, results: [], count: 0 });
        const group = textGroups.get(key)!;
        group.count += 1;
        if (result !== null) group.results.push(result);
        continue;
      }
      points.push({ id: item.id, name: item.name, value, result, category });
      const key = String(value);
      if (!groups.has(key)) groups.set(key, { value, results: [], count: 0 });
      const group = groups.get(key)!;
      group.count += 1;
      if (result !== null) group.results.push(result);
    }
    return {
      label: option.label,
      unit: option.unit,
      points: Array.from(groups.values()).sort((a, b) => a.value - b.value).map((group) => ({
        value: group.value, count: group.count,
        average: group.results.length ? group.results.reduce((sum, n) => sum + n, 0) / group.results.length : null,
        resultCount: group.results.length,
      })),
      nonNumericValues: Array.from(textGroups.values()).sort((a, b) => a.value.localeCompare(b.value)).map((group) => ({
        value: group.value, count: group.count,
        average: group.results.length ? group.results.reduce((sum, n) => sum + n, 0) / group.results.length : null,
        resultCount: group.results.length,
      })),
      records: points,
      skipped,
    };
  }, [items, universalParameterOptions, activeUniversalParameter, parameterCategory]);

  const maxActivity = Math.max(1, ...chartData.map((item) => item.value));

  const typeData = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of items) {
      const label = item.type?.trim() || "Unspecified";
      counts.set(label, (counts.get(label) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([type, value]) => ({ type, value }))
      .sort((a, b) => b.value - a.value);
  }, [items]);

  const maxTypeCount = Math.max(1, ...typeData.map((item) => item.value));

  // Summarize numeric custom measurements from the actual experiment records.
  // Units are part of the key (for example, Pressure (bar)) so unlike units
  // are never mixed in the same average.
  const customParameterStats = useMemo(() => {
    const groups = new Map<
      string,
      { name: string; unit: string; values: number[]; experiments: number }
    >();

    for (const item of items) {
      const seenInExperiment = new Set<string>();
      for (const [rawName, rawValue] of Object.entries(item.parameters ?? {})) {
        const match = /^(.*) \(([^()]*)\)$/.exec(rawName);
        const name = (match?.[1] ?? rawName).trim();
        const unit = (match?.[2] ?? "").trim();
        if (!name) continue;

        const value = toFiniteNumber(rawValue);
        if (value === null) continue;

        const key = `${name.toLowerCase()}|${unit}`;
        if (!groups.has(key)) {
          groups.set(key, { name, unit, values: [], experiments: 0 });
        }
        const group = groups.get(key)!;
        group.values.push(value);
        if (!seenInExperiment.has(key)) {
          group.experiments += 1;
          seenInExperiment.add(key);
        }
      }
    }

    return Array.from(groups.values())
      .map((group) => ({
        ...group,
        average: group.values.reduce((sum, value) => sum + value, 0) / group.values.length,
        min: Math.min(...group.values),
        max: Math.max(...group.values),
        count: group.values.length,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [items]);

  const selectedCustomParameterKey = useMemo(() => {
    const selectedExists = customParameterStats.some(
      (parameter) => `${parameter.name.toLowerCase()}|${parameter.unit}` === selectedCustomParameter,
    );
    if (selectedExists) return selectedCustomParameter;
    const first = customParameterStats[0];
    return first ? `${first.name.toLowerCase()}|${first.unit}` : "";
  }, [customParameterStats, selectedCustomParameter]);

  const customParameterChartData = useMemo(() => {
    if (!selectedCustomParameterKey) return [];
    const [nameKey, unit] = selectedCustomParameterKey.split("|");
    const points: { id: string; name: string; value: number; createdAt: string }[] = [];

    for (const item of items) {
      for (const [rawName, rawValue] of Object.entries(item.parameters ?? {})) {
        const match = /^(.*) \(([^()]*)\)$/.exec(rawName);
        const name = (match?.[1] ?? rawName).trim();
        const itemUnit = (match?.[2] ?? "").trim();
        if (name.toLowerCase() !== nameKey || itemUnit !== unit) continue;
        const value = toFiniteNumber(rawValue);
        if (value !== null) {
          points.push({ id: item.id, name: item.name, value, createdAt: item.createdAt });
        }
      }
    }

    // Sort measurements chronologically so the line follows the recording sequence.
    return points.sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );
  }, [items, selectedCustomParameterKey]);


  // Compare recorded results at the same temperature and pH.
  // These are descriptive summaries, not proof that a parameter caused a result.
  const resultByTemperature = useMemo(() => {
    const groups = new Map<number, number[]>();
    for (const item of items) {
      if (item.result == null || !Number.isFinite(Number(item.result))) continue;
      if (item.temperature == null || item.temperature === "") continue;
      const temperatureValue = Number(item.temperature);
      if (!Number.isFinite(temperatureValue)) continue;
      const values = groups.get(temperatureValue) ?? [];
      values.push(Number(item.result));
      groups.set(temperatureValue, values);
    }
    return Array.from(groups.entries())
      .map(([temperature, values]) => ({
        label: `${temperature} °C`,
        temperature,
        average: values.reduce((sum, value) => sum + value, 0) / values.length,
        count: values.length,
      }))
      .sort((a, b) => a.temperature - b.temperature);
  }, [items]);

  const resultByPH = useMemo(() => {
    const groups = new Map<number, number[]>();
    for (const item of items) {
      if (item.result == null || !Number.isFinite(Number(item.result))) continue;
      const phValue = Number(item.ph);
      if (!Number.isFinite(phValue)) continue;
      const values = groups.get(phValue) ?? [];
      values.push(Number(item.result));
      groups.set(phValue, values);
    }
    return Array.from(groups.entries())
      .map(([ph, values]) => ({
        label: `pH ${ph}`,
        ph,
        average: values.reduce((sum, value) => sum + value, 0) / values.length,
        count: values.length,
      }))
      .sort((a, b) => a.ph - b.ph);
  }, [items]);

  const maxGroupedResult = Math.max(
    1,
    ...resultByTemperature.map((item) => item.average),
    ...resultByPH.map((item) => item.average),
  );

  // Specialized analysis: best recorded condition, comparison across all four
  // standard parameters, confidence warnings, and a cautious next-test idea.
  const experimentInsights = useMemo(() => {
    const usable = items
      .filter((item) => item.status === "Completed")
      .map((item) => ({
        ...item,
        numericResult: toFiniteNumber(item.result),
        numericTemperature: toFiniteNumber(item.temperature),
        numericPH: toFiniteNumber(item.ph),
        numericHours: toFiniteNumber(item.hours),
        numericConcentration: toFiniteNumber(item.concentration),
      }))
      .filter((item) => item.numericResult !== null);

    const best = usable.reduce<(typeof usable)[number] | null>((current, item) => {
      if (!current || item.numericResult! > current.numericResult!) return item;
      return current;
    }, null);

    const dimensions = [
      { key: "numericTemperature", label: "Temperature", unit: "°C" },
      { key: "numericPH", label: "pH", unit: "" },
      { key: "numericHours", label: "Duration", unit: "hours" },
      { key: "numericConcentration", label: "Concentration", unit: "" },
    ] as const;

    const comparisons = dimensions.map((dimension) => {
      const groups = new Map<number, number[]>();
      for (const item of usable) {
        const value = item[dimension.key];
        if (typeof value !== "number" || !Number.isFinite(value)) continue;
        const group = groups.get(value) ?? [];
        group.push(item.numericResult!);
        groups.set(value, group);
      }
      return {
        ...dimension,
        groups: Array.from(groups.entries())
          .map(([value, values]) => ({
            value,
            average: values.reduce((sum, result) => sum + result, 0) / values.length,
            count: values.length,
          }))
          .sort((a, b) => a.value - b.value),
      };
    });

    const warnings: string[] = [];
    if (usable.length === 0) {
      warnings.push("No completed experiments with numeric results are available yet.");
    } else {
      if (usable.length < 3) warnings.push("Fewer than 3 completed numeric results: treat the ranking as preliminary.");
      const bestReplicates = usable.filter((item) =>
        item.numericTemperature === best?.numericTemperature &&
        item.numericPH === best?.numericPH &&
        item.numericHours === best?.numericHours &&
        item.numericConcentration === best?.numericConcentration
      ).length;
      if (bestReplicates < 2) warnings.push("The best condition has not been repeated, so its reproducibility is unknown.");
      if (comparisons.some((comparison) => comparison.groups.length < 2)) {
        warnings.push("At least one parameter has fewer than two tested levels, so its effect cannot be compared from these records.");
      }
      if (new Set(usable.map((item) => item.type)).size > 1) {
        warnings.push("Multiple experiment categories are present. Compare only records that use compatible methods and result scales.");
      }
    }

    let nextSuggestion = "Add completed experiments with recorded results to generate a data-based suggestion.";
    if (best) {
      const bestReplicates = usable.filter((item) =>
        item.numericTemperature === best.numericTemperature &&
        item.numericPH === best.numericPH &&
        item.numericHours === best.numericHours &&
        item.numericConcentration === best.numericConcentration
      ).length;
      if (bestReplicates < 2) {
        nextSuggestion = `Repeat “${best.name}” using the same temperature, pH, duration and concentration to check whether the result is reproducible.`;
      } else {
        const leastExplored = [...comparisons].sort((a, b) => a.groups.length - b.groups.length)[0];
        nextSuggestion = `Run a follow-up experiment that changes only ${leastExplored.label.toLowerCase()} while keeping the other conditions close to the best recorded experiment (“${best.name}”). This is exploratory, not a proven optimum.`;
      }
    }

    return { usable, best, comparisons, warnings, nextSuggestion };
  }, [items]);


  const completed = useMemo(() => items.filter((item) => item.status === "Completed"), [items]);
  const active = useMemo(() => items.filter((item) => item.status === "In progress"), [items]);
  const results = useMemo(() => completed.map((item) => toFiniteNumber(item.result)).filter((value): value is number => value !== null), [completed]);
  const average = results.length ? results.reduce((sum, value) => sum + value, 0) / results.length : 0;
  const overallResultData = useMemo(() => completed.map((item) => ({ name: item.name, result: toFiniteNumber(item.result), createdAt: item.createdAt }))
    .filter((item): item is { name: string; result: number; createdAt: string } => item.result !== null)
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()), [completed]);
  const availableTypes = useMemo(() => Array.from(new Set(items.map((item) => item.type?.trim() || "Unspecified"))).sort((a, b) => a.localeCompare(b)), [items]);

  return {
    chartData, universalParameterOptions, activeUniversalParameter, universalParameterData,
    maxActivity, typeData, maxTypeCount, customParameterStats, selectedCustomParameterKey,
    customParameterChartData, resultByTemperature, resultByPH, maxGroupedResult, experimentInsights,
    completed, active, results, average, overallResultData, availableTypes,
  };
}
