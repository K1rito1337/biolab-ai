"use client";

import { useMemo, useState } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { fitBestRegression, fitRegression, type RegressionModel, type RegressionRow } from "../lib/regression";

type Experiment = {
  id: string;
  name: string;
  type: string;
  temperature: string | number | null;
  result: number | null;
  status: "Completed" | "In progress";
  ph: number | null;
  hours: number | null;
  concentration: number | null;
  parameters?: Record<string, unknown>;
};

type ParameterOption = { key: string; label: string; unit: string };

function numeric(value: unknown): number | null {
  if (value && typeof value === "object" && "value" in value) return numeric((value as { value: unknown }).value);
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string" || !value.trim()) return null;
  const match = value.trim().replace(/\s+/g, "").replace(",", ".").match(/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?/i);
  if (!match) return null;
  const parsed = Number(match[0]);
  return Number.isFinite(parsed) ? parsed : null;
}

function parameterValue(item: Experiment, option: ParameterOption): number | null {
  if (option.key === "temperature") return numeric(item.temperature);
  if (option.key === "ph") return numeric(item.ph);
  if (option.key === "duration") return numeric(item.hours);
  if (option.key === "concentration") return numeric(item.concentration);
  const wanted = option.key.slice("custom:".length);
  for (const [rawName, rawValue] of Object.entries(item.parameters ?? {})) {
    const match = /^(.*?)\s*\(([^()]*)\)\s*$/.exec(rawName.trim());
    const name = (match?.[1] ?? rawName).trim().toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ");
    const rawUnit = match?.[2] ?? (rawValue && typeof rawValue === "object" && "unit" in rawValue ? String((rawValue as {unit: unknown}).unit ?? "") : "");
    const key = `${name}|${String(rawUnit).trim().toLowerCase()}`;
    if (key === wanted) return numeric(rawValue);
  }
  return null;
}

const modelOptions: Array<{ value: RegressionModel | "auto"; label: string; detail: string }> = [
  { value: "auto", label: "Auto Select Model", detail: "Compares suitable one-parameter models using cross-validation." },
  { value: "linear", label: "Linear Regression", detail: "One input parameter and a straight-line relationship." },
  { value: "polynomial", label: "Polynomial Regression (degree 2)", detail: "One input parameter with a curved relationship." },
  { value: "multiple", label: "Multiple Linear Regression", detail: "Several input parameters predict one result." },
  { value: "ridge", label: "Ridge Regression", detail: "Linear model with L2 regularization." },
  { value: "lasso", label: "Lasso Regression", detail: "Regularization that can shrink weak coefficients to zero." },
  { value: "exponential", label: "Exponential Regression", detail: "For positive results that change exponentially." },
];

export default function RegressionAnalysis({ items, availableTypes }: { items: Experiment[]; availableTypes: string[] }) {
  const [model, setModel] = useState<RegressionModel | "auto">("linear");
  const [xKey, setXKey] = useState("concentration");
  const [yKey, setYKey] = useState("result");
  const [category, setCategory] = useState("All categories");
  const [predictionInputs, setPredictionInputs] = useState<Record<string, string>>({});
  const [selectedFeatures, setSelectedFeatures] = useState<string[]>(["temperature", "ph"]);

  const options = useMemo<ParameterOption[]>(() => {
    const found = new Map<string, ParameterOption>([
      ["temperature", { key: "temperature", label: "Temperature", unit: "°C" }],
      ["ph", { key: "ph", label: "pH", unit: "" }],
      ["duration", { key: "duration", label: "Duration", unit: "hours" }],
      ["concentration", { key: "concentration", label: "Concentration", unit: "" }],
    ]);
    for (const item of items) {
      for (const [rawName, rawValue] of Object.entries(item.parameters ?? {})) {
        const match = /^(.*?)\s*\(([^()]*)\)\s*$/.exec(rawName.trim());
        const label = (match?.[1] ?? rawName).trim();
        const unit = (match?.[2] ?? (rawValue && typeof rawValue === "object" && "unit" in rawValue ? String((rawValue as {unit: unknown}).unit ?? "") : "")).trim();
        const normalized = label.toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ");
        const key = `custom:${normalized}|${unit.toLowerCase()}`;
        if (numeric(rawValue) !== null && !found.has(key)) found.set(key, { key, label, unit });
      }
    }
    return [...found.values()];
  }, [items]);

  const targetOptions = [{ key: "result", label: "Experiment result", unit: "" }, ...options];
  const targetOption = targetOptions.find((option) => option.key === yKey) ?? targetOptions[0];
  const predictorOptions = options.filter((option) => option.key !== targetOption.key);
  const usableExperiments = useMemo(() => items.filter((item) => item.status === "Completed" &&
    (category === "All categories" || (item.type?.trim() || "Unspecified") === category)), [items, category]);

  const resolvedX = predictorOptions.some((option) => option.key === xKey) ? xKey : predictorOptions[0]?.key ?? "temperature";
  const hasMixedCategories = category === "All categories" && new Set(usableExperiments.map((item) => item.type?.trim() || "Unspecified")).size > 1;
  const resolvedFeatures = useMemo(() => selectedFeatures.filter((key) => predictorOptions.some((option) => option.key === key)), [selectedFeatures, predictorOptions]);
  const activeKeys = useMemo(() => model === "multiple" || model === "ridge" || model === "lasso" ? resolvedFeatures : [resolvedX], [model, resolvedFeatures, resolvedX]);

  const rows = useMemo<RegressionRow[]>(() => usableExperiments.map((item) => {
    const features: Record<string, number> = {};
    for (const option of predictorOptions) {
      const value = parameterValue(item, option);
      if (value !== null) features[option.key] = value;
    }
    const actual = targetOption.key === "result" ? numeric(item.result) : parameterValue(item, targetOption);
    return { id: item.id, name: item.name, actual: actual ?? Number.NaN, features };
  }).filter((row) => Number.isFinite(row.actual) && activeKeys.every((key) => Number.isFinite(row.features[key]))), [usableExperiments, predictorOptions, targetOption, activeKeys]);

  const fit = useMemo(() => model === "auto" ? fitBestRegression(rows, activeKeys) : fitRegression(rows, model, activeKeys), [rows, model, activeKeys]);
  const xOption = options.find((option) => option.key === resolvedX) ?? options[0];
  const equation = fit ? fit.featureKeys.reduce((text, key) => text.replaceAll(key, options.find((option) => option.key === key)?.label ?? key), fit.equation) : "";
  const prediction = useMemo(() => {
    if (!fit) return null;
    const values: Record<string, number> = {};
    for (const key of fit.featureKeys) {
      const parsed = Number(predictionInputs[key]);
      if (predictionInputs[key] === undefined || predictionInputs[key].trim() === "" || !Number.isFinite(parsed)) return null;
      values[key] = parsed;
    }
    return fit.predict(values);
  }, [fit, predictionInputs]);

  const chartData = useMemo(() => {
    if (!fit) return [];
    if (fit.featureKeys.length > 1) return fit.points.map((point, index) => ({ x: index + 1, actual: point.actual, fitted: point.fitted, name: point.name }));
    return [...fit.points].sort((a, b) => a.x - b.x).map((point) => ({ ...point, x: point.x }));
  }, [fit]);

  const toggleFeature = (key: string) => setSelectedFeatures((current) => current.includes(key)
    ? current.filter((item) => item !== key)
    : [...current, key]);

  return (
    <section className="chart-card" style={{ textAlign: "left" }}>
      <div className="section-header">
        <div>
          <h2>Regression Analysis</h2>
          <p>Choose a model, input parameter(s), and numeric target to analyze completed experiments.</p>
        </div>
        <span className="chart-label">{rows.length} data points</span>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: "12px", marginBottom: "16px" }}>
        <label className="regression-field">Regression model
          <select value={model} onChange={(event) => setModel(event.target.value as RegressionModel | "auto")}>
            {modelOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </label>
        <label className="regression-field">Y target
          <select value={targetOption.key} onChange={(event) => setYKey(event.target.value)}>
            {targetOptions.map((option) => <option key={option.key} value={option.key}>{option.label}{option.unit ? ` (${option.unit})` : ""}</option>)}
          </select>
        </label>
        <label className="regression-field">Experiment category
          <select value={category} onChange={(event) => setCategory(event.target.value)}>
            <option>All categories</option>
            {availableTypes.map((type) => <option key={type} value={type}>{type}</option>)}
          </select>
        </label>
        {model !== "multiple" && model !== "ridge" && model !== "lasso" && (
          <label className="regression-field">X parameter
            <select value={resolvedX} onChange={(event) => setXKey(event.target.value)}>
              {predictorOptions.map((option) => <option key={option.key} value={option.key}>{option.label}{option.unit ? ` (${option.unit})` : ""}</option>)}
            </select>
          </label>
        )}
      </div>

      {(model === "multiple" || model === "ridge" || model === "lasso") && (
        <div className="feature-card" style={{ marginBottom: "16px", padding: "14px" }}>
          <strong>Input parameters</strong>
          <p className="muted">Select numeric parameters available in the chosen experiments.</p>
          <div style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
            {predictorOptions.map((option) => <label key={option.key} style={{ display: "inline-flex", gap: "6px", alignItems: "center" }}>
              <input type="checkbox" checked={resolvedFeatures.includes(option.key)} onChange={() => toggleFeature(option.key)} />
              {option.label}{option.unit ? ` (${option.unit})` : ""}
            </label>)}
          </div>
        </div>
      )}

      {hasMixedCategories && <div className="notice" style={{ marginBottom: "12px" }}>Several experiment categories are included. Only combine them if their methods and target measurements are genuinely comparable; otherwise select one category.</div>}
      <p className="muted" style={{ marginBottom: "12px" }}>{modelOptions.find((option) => option.value === model)?.detail}{fit && model === "auto" ? ` Selected model: ${modelOptions.find((option) => option.value === fit.model)?.label}.` : ""}</p>
      {!fit ? (
        <div className="notice">Not enough compatible numeric measurements for this model. Add more completed experiments, choose another category, or select fewer input parameters. Exponential regression also requires positive result values.</div>
      ) : (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: "12px", marginBottom: "16px" }}>
            <div className="stat-card"><small>Model equation</small><strong style={{ fontSize: "16px", overflowWrap: "anywhere" }}>{equation}</strong></div>
            <div className="stat-card"><small>R²</small><strong>{fit.r2 === null ? "—" : fit.r2.toFixed(3)}</strong><small>In-sample fit indicator</small></div>
            <div className="stat-card"><small>RMSE</small><strong>{fit.rmse?.toFixed(3) ?? "—"}</strong><small>Root mean squared error</small></div>
            <div className="stat-card"><small>MAE</small><strong>{fit.mae?.toFixed(3) ?? "—"}</strong><small>Mean absolute error</small></div>
          </div>
          {fit.warning && <div className="notice" role="status">{fit.warning}</div>}
          <div className="regression-chart">
            <div className="regression-chart__plot" style={{ width: "100%", height: "360px", minWidth: 0 }}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 8, right: 24, left: 12, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                  <XAxis
                    dataKey="x"
                    type="number"
                    domain={["dataMin", "dataMax"]}
                    tick={{ fontSize: 12 }}
                    tickMargin={8}
                  />
                  <YAxis tick={{ fontSize: 12 }} domain={["auto", "auto"]} width={52} />
                  <Tooltip
                    formatter={(value) => value == null ? "—" : Number(value).toFixed(2)}
                    labelFormatter={(label) => `${fit.featureKeys.length > 1 ? "Observation" : xOption?.label}: ${label}`}
                  />
                  <Legend
                    verticalAlign="top"
                    align="left"
                    height={48}
                    wrapperStyle={{ position: "relative", paddingTop: "0px", paddingBottom: "12px", lineHeight: "22px" }}
                  />
                  <Line type="monotone" dataKey="actual" name="Recorded result" stroke="#718096" strokeWidth={0} dot={{ r: 5, fill: "#718096" }} activeDot={{ r: 6 }} />
                  <Line type="monotone" dataKey="fitted" name="Model estimate" stroke="#187b62" strokeWidth={3} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <p className="regression-chart__axis-label" style={{ display: "block", width: "100%", margin: "12px 0 0", padding: "0 8px", textAlign: "center", lineHeight: 1.5, color: "#718096", fontSize: "13px", position: "relative", clear: "both" }}>
              X parameter: {fit.featureKeys.length > 1 ? "Observation" : `${xOption?.label ?? "Parameter"}${xOption?.unit ? ` (${xOption.unit})` : ""}`}
            </p>
          </div>
          <div style={{ marginTop: "18px" }}>
            <strong>Try a prediction</strong>
            <p className="muted">Enter values for the selected input parameters.</p>
            <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", alignItems: "end" }}>
              {fit.featureKeys.map((key) => {
                const option = options.find((item) => item.key === key);
                return <label key={key} className="regression-field">{option?.label ?? key}{option?.unit ? ` (${option.unit})` : ""}
                  <input type="number" step="any" value={predictionInputs[key] ?? ""} onChange={(event) => setPredictionInputs((current) => ({ ...current, [key]: event.target.value }))} placeholder="Enter value" />
                </label>;
              })}
              <div className="stat-card" style={{ minWidth: "190px" }}><small>Predicted {targetOption.label.toLowerCase()}</small><strong>{prediction === null ? "—" : prediction.toFixed(3)}</strong></div>
            </div>
            {model !== "multiple" && model !== "ridge" && model !== "lasso" && fit.points.length > 1 && (() => {
              const values = fit.points.map((point) => point.x);
              const min = Math.min(...values); const max = Math.max(...values);
              const entered = Number(predictionInputs[fit.featureKeys[0]]);
              return Number.isFinite(entered) && (entered < min || entered > max)
                ? <p className="notice" style={{ marginTop: "12px" }}>This value is outside the observed data range ({min}–{max}). The prediction is an extrapolation and may be unreliable.</p>
                : null;
            })()}
          </div>
        </>
      )}
      <p className="muted" style={{ fontSize: "12px", marginTop: "16px" }}>Predictions are estimates from recorded data, not experimental measurements or proof of causation. Compare models using validation data before relying on them.</p>
    </section>
  );
}
