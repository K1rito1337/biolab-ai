
"use client";

import { useEffect, useState } from "react";
import { useExperimentAnalytics } from "./hooks/useExperimentAnalytics";
import { formatParameterValue, normalizeParameterObject, toFiniteNumber } from "./lib/experimentUtils";
import type { Experiment } from "./types/experiment";
import AIChatPanel from "./components/AIChatPanel";
import ReportsPanel from "./components/ReportsPanel";
import AnalysisPage from "./components/AnalysisPage";
import ExperimentForm from "./components/ExperimentForm";
import ExperimentDetails from "./components/ExperimentDetails";
import DashboardSection from "./components/DashboardSection";
import ExperimentsTable from "./components/ExperimentsTable";


type Anomaly = {
  experimentId: string;
  name: string;
  parameter: string;
  value: number;
  average: number;
  reason: string;
};

type AnalysisStats = {
  total: number;
  completed: number;
  inProgress: number;
  averageTemperature: number | null;
  averagePH: number | null;
  averageHours: number | null;
  averageConcentration: number | null;
  anomalyCount: number;
  anomalies: Anomaly[];
  anomalyAnalysisAvailable: boolean;
};

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

type CustomParameter = {
  name: string;
  value: string;
  unit: string;
};

const navigation = [
  ["▦", "Dashboard"],
  ["⚗", "Experiments"],
  ["✧", "AI Analysis"],
  ["◉", "AI Assistant"],
  ["▤", "Reports"],
];

export default function Home() {
  const [activePage, setActivePage] = useState("Dashboard");
  const [items, setItems] = useState<Experiment[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [search, setSearch] = useState("");
  const [reportSelection, setReportSelection] = useState<string[]>([]);
  const [statusFilter, setStatusFilter] = useState("All statuses");
  const [typeFilter, setTypeFilter] = useState("All categories");
  const [minTemperatureFilter, setMinTemperatureFilter] = useState("");
  const [maxTemperatureFilter, setMaxTemperatureFilter] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [selected, setSelected] = useState<Experiment | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [analysisStats, setAnalysisStats] = useState<AnalysisStats | null>(null);
  const [analysisLoading, setAnalysisLoading] = useState(false);
  const [analysisError, setAnalysisError] = useState("");
  const [chatInput, setChatInput] = useState("");
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState("");
  const [importLoading, setImportLoading] = useState(false);
  const [importMessage, setImportMessage] = useState("");
  const [importError, setImportError] = useState("");

  const [today, setToday] = useState<string | null>(null);
  const [selectedCustomParameter, setSelectedCustomParameter] = useState("");
  const [comparisonCategory, setComparisonCategory] = useState("All categories");
  const [comparisonIds, setComparisonIds] = useState<string[]>([]);
  const [universalParameter, setUniversalParameter] = useState("temperature");
  const [parameterCategory, setParameterCategory] = useState("All categories");
  const analytics = useExperimentAnalytics({ items, today, selectedCustomParameter, universalParameter, parameterCategory });
  const {
    chartData, universalParameterOptions, activeUniversalParameter, universalParameterData,
    maxActivity, typeData, maxTypeCount, customParameterStats, selectedCustomParameterKey,
    customParameterChartData, resultByTemperature, resultByPH, maxGroupedResult, experimentInsights,
    completed, active, results, average, overallResultData, availableTypes,
  } = analytics;

  useEffect(() => {
    // Read the current date on the client, after the initial render.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Initialize the client-local date after hydration to avoid server/client date mismatches.
    setToday(new Date().toISOString().slice(0, 10));
  }, []);

  const [name, setName] = useState("");
  const [type, setType] = useState("Biotechnology");
  const [temperature, setTemperature] = useState("");
  const [ph, setPh] = useState("");
  const [hours, setHours] = useState("");
  const [concentration, setConcentration] = useState("");
  const [result, setResult] = useState("");
  const [customParameters, setCustomParameters] = useState<CustomParameter[]>([]);

  // Load experiments from PostgreSQL through the Next.js API.
  async function loadExperiments() {
    try {
      setError("");
      const response = await fetch("/api/experiments", { cache: "no-store" });
      const data: unknown = await response.json();

      if (!response.ok) {
        throw new Error(
          typeof data === "object" && data !== null && "error" in data
            ? String((data as { error: unknown }).error)
            : "Could not load experiments."
        );
      }

      if (!Array.isArray(data)) {
        throw new Error("The server returned an unexpected response.");
      }

      setItems((data as unknown[]).map((raw) => {
        const record = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
        return {
          ...record,
          id: String(record.id ?? ""),
          name: String(record.name ?? "Unnamed experiment"),
          type: String(record.type ?? record.category ?? "Unspecified"),
          temperature: record.temperature == null ? "" : String(record.temperature),
          ph: record.ph == null ? NaN : Number(record.ph),
          hours: record.hours == null ? NaN : Number(record.hours),
          concentration: record.concentration == null ? NaN : Number(record.concentration),
          result: toFiniteNumber(record.result),
          status: String(record.status ?? "Completed") as Experiment["status"],
          parameters: normalizeParameterObject(record.parameters),
          createdAt: String(record.createdAt ?? record.created_at ?? new Date().toISOString()),
        } as Experiment;
      }));
    } catch (err) {
      console.error("Could not load experiments:", err);
      setError(
        err instanceof Error
          ? err.message
          : "Could not connect to the database."
      );
    } finally {
      setLoaded(true);
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Fetching initial records is the intended mount side effect.
    void loadExperiments();
  }, []);

  useEffect(() => {
    if (activePage !== "AI Analysis") return;

    let cancelled = false;

    async function loadAnalysis() {
      setAnalysisLoading(true);
      setAnalysisError("");

      try {
        const response = await fetch("/api/analysis", { cache: "no-store" });
        const data: unknown = await response.json();

        if (!response.ok) {
          throw new Error(
            typeof data === "object" && data !== null && "error" in data
              ? String((data as { error: unknown }).error)
              : "Could not load analysis."
          );
        }

        if (cancelled) return;
        setAnalysisStats(data as AnalysisStats);
      } catch (err) {
        if (cancelled) return;
        setAnalysisError(
          err instanceof Error ? err.message : "Could not load analysis."
        );
      } finally {
        if (!cancelled) setAnalysisLoading(false);
      }
    }

    void loadAnalysis();

    return () => {
      cancelled = true;
    };
  }, [activePage, items.length]);

  const filtered = items.filter((item) => {
    const matchesSearch = `${item.name} ${item.type} ${item.id}`
      .toLowerCase()
      .includes(search.trim().toLowerCase());
    const matchesStatus = statusFilter === "All statuses" || item.status === statusFilter;
    const itemType = item.type?.trim() || "Unspecified";
    const matchesType = typeFilter === "All categories" || itemType === typeFilter;
    const temperatureValue = toFiniteNumber(item.temperature);
    const minValue = minTemperatureFilter.trim() === "" ? Number.NEGATIVE_INFINITY : Number(minTemperatureFilter);
    const maxValue = maxTemperatureFilter.trim() === "" ? Number.POSITIVE_INFINITY : Number(maxTemperatureFilter);
    const noTemperatureBounds = minTemperatureFilter.trim() === "" && maxTemperatureFilter.trim() === "";
    const matchesTemperature = noTemperatureBounds || (temperatureValue != null &&
      Number.isFinite(temperatureValue) &&
      temperatureValue >= minValue && temperatureValue <= maxValue);
    return matchesSearch && matchesStatus && matchesType && matchesTemperature;
  });

  function resetExperimentFilters() {
    setSearch("");
    setStatusFilter("All statuses");
    setTypeFilter("All categories");
    setMinTemperatureFilter("");
    setMaxTemperatureFilter("");
  }

  function resetForm() {
    setName("");
    setType("Biotechnology");
    setTemperature("");
    setPh("");
    setHours("");
    setConcentration("");
    setResult("");
    setCustomParameters([]);
    setEditingId(null);
    setError("");
  }

  function openNewForm() {
    resetForm();
    setSelected(null);
    setShowForm(true);
  }

  function editExperiment(item: Experiment) {
    setName(item.name);
    setType(item.type);
    setTemperature(item.temperature == null ? "" : String(item.temperature).replace(" °C", ""));
    setPh(item.ph == null ? "" : item.ph == null ? "" : String(item.ph));
    setHours(item.hours == null ? "" : item.hours == null ? "" : String(item.hours));
    setConcentration(item.concentration == null ? "" : item.concentration == null ? "" : String(item.concentration));
    setResult(item.result === null ? "" : String(item.result));
    setCustomParameters(
      Object.entries(item.parameters ?? {}).map(([name, rawValue]) => {
        const match = /^(.*) \(([^()]*)\)$/.exec(name);
        return {
          name: match ? match[1] : name,
          unit: match ? match[2] : "",
          value: String(rawValue),
        };
      })
    );
    setEditingId(item.id);
    setSelected(null);
    setError("");
    setShowForm(true);
  }

  async function saveExperiment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    const temp = temperature.trim() === "" ? null : Number(temperature);
    const p = ph.trim() === "" ? null : Number(ph);
    const duration = hours.trim() === "" ? null : Number(hours);
    const amount = concentration.trim() === "" ? null : Number(concentration);
    const measured = result.trim() === "" ? null : Number(result);

    if (!name.trim() || !type.trim()) {
      setError("Experiment name and research category are required.");
      return;
    }

    const optionalNumbers = [temp, p, duration, amount, measured];
    if (optionalNumbers.some((value) => value !== null && !Number.isFinite(value))) {
      setError("Enter a valid number in each field you choose to fill, or leave it blank.");
      return;
    }

    if (
      (p !== null && (p < 0 || p > 14)) ||
      (duration !== null && duration < 0) ||
      (amount !== null && amount < 0) ||
      (measured !== null && (measured < 0 || measured > 100))
    ) {
      setError("pH must be 0–14; duration and concentration cannot be negative; result must be 0–100.");
      return;
    }

    const payload = {
      ...(editingId ? { id: editingId } : {}),
      name: name.trim(),
      type,
      temperature: temp,
      ph: p,
      hours: duration,
      concentration: amount,
      result: measured,
      status: measured === null ? "In progress" : "Completed",
      parameters: Object.fromEntries(
        customParameters
          .filter((parameter) => parameter.name.trim() && parameter.value.trim())
          .map((parameter) => {
            const key = parameter.unit.trim()
              ? `${parameter.name.trim()} (${parameter.unit.trim()})`
              : parameter.name.trim();
            const numericValue = Number(parameter.value);
            return [key, parameter.value.trim() !== "" && Number.isFinite(numericValue)
              ? numericValue
              : parameter.value.trim()];
          })
      ),
    };

    try {
      const response = await fetch("/api/experiments", {
        method: editingId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data: unknown = await response.json();

      if (!response.ok) {
        throw new Error(
          typeof data === "object" && data !== null && "error" in data
            ? String((data as { error: unknown }).error)
            : "Could not save experiment."
        );
      }

      await loadExperiments();
      resetForm();
      setShowForm(false);
      setActivePage("Experiments");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not save experiment to the database."
      );
    }
  }

  async function deleteExperiment(id: string) {
    if (!window.confirm("Delete this experiment?")) return;

    setError("");

    try {
      const response = await fetch(
        `/api/experiments?id=${encodeURIComponent(id)}`,
        { method: "DELETE" }
      );
      const data: unknown = await response.json();

      if (!response.ok) {
        throw new Error(
          typeof data === "object" && data !== null && "error" in data
            ? String((data as { error: unknown }).error)
            : "Could not delete experiment."
        );
      }

      setItems((previous) => previous.filter((item) => item.id !== id));
      setSelected(null);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not delete experiment from the database."
      );
    }
  }

  async function sendChatMessage(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const question = chatInput.trim();

    if (!question || chatLoading) return;

    setChatInput("");
    setChatError("");
    setChatMessages((previous) => [
      ...previous,
      { role: "user", content: question },
    ]);
    setChatLoading(true);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: question }),
      });

      const data: unknown = await response.json();

      if (!response.ok) {
        throw new Error(
          typeof data === "object" && data !== null && "error" in data
            ? String((data as { error: unknown }).error)
            : "Could not get an AI response."
        );
      }

      const answer =
        typeof data === "object" &&
        data !== null &&
        "answer" in data &&
        typeof (data as { answer: unknown }).answer === "string"
          ? (data as { answer: string }).answer
          : "";

      if (!answer) throw new Error("The AI returned an empty response.");

      setChatMessages((previous) => [
        ...previous,
        { role: "assistant", content: answer },
      ]);
    } catch (err) {
      setChatError(
        err instanceof Error
          ? err.message
          : "Could not connect to the AI assistant."
      );
    } finally {
      setChatLoading(false);
    }
  }

  async function importCSV(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // Allow selecting the same file again after a failed or completed import.
    event.target.value = "";
    if (!file) return;

    if (!file.name.toLowerCase().endsWith(".csv")) {
      setImportError("Please choose a .csv file.");
      setImportMessage("");
      return;
    }

    setImportLoading(true);
    setImportError("");
    setImportMessage("");

    try {
      const formData = new FormData();
      formData.append("file", file);
      const response = await fetch("/api/experiments/import", {
        method: "POST",
        body: formData,
      });
      const data: unknown = await response.json();

      if (!response.ok) {
        throw new Error(
          typeof data === "object" && data !== null && "error" in data
            ? String((data as { error: unknown }).error)
            : "Could not import the CSV file."
        );
      }

      const result = data as { imported?: number; errors?: string[]; message?: string };
      await loadExperiments();
      const count = typeof result.imported === "number" ? result.imported : 0;
      const details = Array.isArray(result.errors) && result.errors.length
        ? ` ${result.errors.length} row(s) could not be imported.`
        : "";
      setImportMessage(`Successfully imported ${count} experiment(s).${details}`);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : "Could not import the CSV file.");
    } finally {
      setImportLoading(false);
    }
  }

  function exportReport() {
    const header = [
      "ID",
      "Name",
      "Category",
      "Temperature",
      "pH",
      "Duration (hours)",
      "Concentration (%)",
      "Result (%)",
      "Status",
      "Created",
      "Additional parameters (JSON)",
    ];

    const rows = items.map((item) => [
      item.id,
      item.name,
      item.type,
      item.temperature,
      item.ph == null ? "" : String(item.ph),
      item.hours == null ? "" : String(item.hours),
      item.concentration == null ? "" : String(item.concentration),
      item.result === null ? "" : String(item.result),
      item.status,
      item.createdAt,
      JSON.stringify(item.parameters ?? {}),
    ]);

    const csv = [header, ...rows]
      .map((row) =>
        row
          .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
          .join(",")
      )
      .join("\r\n");

    const blob = new Blob(["\uFEFF" + csv], {
      type: "text/csv;charset=utf-8;",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "biolab-report.csv";
    link.click();

    URL.revokeObjectURL(url);
  }

  function exportPdfReport() {
    const selectedItems = items.filter((item) => reportSelection.includes(item.id));
    if (selectedItems.length === 0) return;

    const reportWindow = window.open("", "_blank", "width=1000,height=800");
    if (!reportWindow) {
      setError("The report window was blocked. Allow pop-ups for this site and try again.");
      return;
    }

    const escapeHtml = (value: unknown) =>
      String(value ?? "").replace(/[&<>\"']/g, (character) => {
        const entities: Record<string, string> = {
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          "\"": "&quot;",
          "'": "&#39;",
        };
        return entities[character] ?? character;
      });

    // Normalize numeric values, then avoid mixing results from different categories in one statistic/chart.
    const numericResults = selectedItems
      .map((item) => ({ item, value: toFiniteNumber(item.result) }))
      .filter((entry): entry is { item: Experiment; value: number } => entry.value !== null);
    const categories = [...new Set(numericResults.map((entry) => entry.item.type || "Uncategorized"))];
    const categoriesComparable = categories.length <= 1;
    const averageResult = numericResults.length && categoriesComparable
      ? numericResults.reduce((sum, entry) => sum + entry.value, 0) / numericResults.length
      : null;

    // Build a separate chart per category, rather than comparing potentially different measurement types.
    const chartWidth = 760;
    const chartHeight = 260;
    const chartTop = 22;
    const chartBottom = 190;
    const chartPlotHeight = chartBottom - chartTop;
    const chartGroups = new Map<string, typeof numericResults>();
    for (const entry of numericResults) {
      const category = entry.item.type || "Uncategorized";
      const current = chartGroups.get(category) ?? [];
      current.push(entry);
      chartGroups.set(category, current);
    }
    const chartSvg = numericResults.length < 2
      ? `<section class="chart-section"><h2>Result comparison</h2><p class="sub">A chart needs at least two selected experiments with numeric results. No values were invented.</p></section>`
      : [...chartGroups.entries()].map(([category, entries]) => {
          if (entries.length < 2) {
            return `<section class="chart-section"><h2>${escapeHtml(category)} — result</h2><p class="sub">Only one numeric result is available in this category, so a comparison chart is not shown for it.</p></section>`;
          }
          const chartMax = Math.max(1, ...entries.map((entry) => entry.value));
          const barSlot = chartWidth / entries.length;
          const bars = entries.map((entry, index) => {
            const barHeight = Math.max(2, (Math.max(0, entry.value) / chartMax) * chartPlotHeight);
            const x = index * barSlot + barSlot * 0.18;
            const width = barSlot * 0.64;
            const y = chartBottom - barHeight;
            const label = `${entry.item.name}`.slice(0, 22);
            return `<g><rect x="${x}" y="${y}" width="${width}" height="${barHeight}" rx="4" fill="#218568"/><text x="${x + width / 2}" y="${Math.max(14, y - 6)}" text-anchor="middle" font-size="11" fill="#183b35">${escapeHtml(entry.value)}</text><text x="${x + width / 2}" y="${chartBottom + 17}" text-anchor="middle" font-size="10" fill="#526761">${escapeHtml(label)}</text></g>`;
          }).join("");
          return `<section class="chart-section"><h2>Result comparison — ${escapeHtml(category)}</h2><p class="sub">Only numeric results in this category are shown. This comparison does not establish causation.</p><svg role="img" aria-label="Result comparison for ${escapeHtml(category)}" viewBox="0 0 ${chartWidth} ${chartHeight}" width="100%" height="auto" xmlns="http://www.w3.org/2000/svg"><line x1="20" y1="${chartBottom}" x2="${chartWidth - 10}" y2="${chartBottom}" stroke="#b8c9c2"/>${bars}</svg></section>`;
        }).join("");
    const categoryWarning = categories.length > 1
      ? `<section class="notice"><strong>Results from different categories were selected.</strong> They are shown in separate groups and are not combined into one average because their measurement scales may differ. Confirm the result units before comparing categories.</section>`
      : `<section class="notice">The report assumes results within this category use a comparable measurement scale. Check the original records and units before drawing conclusions.</section>`;

    const rows = selectedItems.map((item) => `
      <tr>
        <td>${escapeHtml(item.id)}</td>
        <td>${escapeHtml(item.name)}</td>
        <td>${escapeHtml(item.type)}</td>
        <td>${escapeHtml(item.temperature ?? "—")}${item.temperature == null ? "" : " °C"}</td>
        <td>${escapeHtml(item.ph ?? "—")}</td>
        <td>${escapeHtml(item.hours ?? "—")}${item.hours == null ? "" : " h"}</td>
        <td>${escapeHtml(item.concentration ?? "—")}${item.concentration == null ? "" : "%"}</td>
        <td>${item.result == null ? "Not recorded" : escapeHtml(item.result)}</td>
        <td>${escapeHtml(item.status)}</td>
        <td>${escapeHtml(item.createdAt ? new Date(item.createdAt).toLocaleDateString() : "—")}</td>
      </tr>`).join("");

    reportWindow.document.write(`<!doctype html>
      <html><head><meta charset="utf-8"><title>BioLab AI Research Report</title>
      <style>
        body{font-family:Arial,sans-serif;color:#172b2b;margin:24px;font-size:11px}
        h1{font-size:25px;margin-bottom:4px} .sub{color:#607575;margin-top:0}
        .summary{display:flex;gap:10px;margin:18px 0;flex-wrap:wrap}
        .summary div{border:1px solid #dbe5e2;border-radius:8px;padding:10px;flex:1;min-width:110px}
        .summary strong{display:block;font-size:18px;margin-top:6px}
        .chart-section{border:1px solid #dbe5e2;border-radius:8px;padding:14px;margin:18px 0;break-inside:avoid}.chart-section h2{font-size:17px;margin:0 0 5px}.chart-section svg{display:block;max-width:100%;overflow:visible}
        table{width:100%;table-layout:fixed;border-collapse:collapse;margin-top:18px;font-size:10px}
        th,td{border:1px solid #dbe5e2;padding:6px 5px;text-align:left;overflow-wrap:anywhere;word-break:normal;vertical-align:top}
        th{background:#f1f6f4} footer{margin-top:18px;color:#607575;font-size:10px}.notice{border-left:3px solid #d6a243;background:#fff9eb;padding:10px 12px;margin:12px 0;color:#5d5138;font-size:11px}.report-table-wrap{width:100%;overflow:visible}
        @page{size:A4 landscape;margin:10mm}@media print{body{margin:0;font-size:10px}.no-print{display:none}tr{break-inside:avoid}.chart-section{break-inside:avoid}.report-table-wrap{overflow:visible}}
      </style></head><body>
      <h1>BioLab AI — Research Report</h1>
      <p class="sub">Generated on ${escapeHtml(new Date().toLocaleString())}</p>
      <div class="summary">
        <div>Selected experiments<strong>${selectedItems.length}</strong></div>
        <div>Completed<strong>${selectedItems.filter((item) => item.status === "Completed").length}</strong></div>
        <div>In progress<strong>${selectedItems.filter((item) => item.status === "In progress").length}</strong></div>
        <div>Average result<strong>${averageResult === null ? "—" : averageResult.toFixed(2)}</strong></div>
      </div>
      ${categoryWarning}
      ${chartSvg}
      <div class="report-table-wrap"><table><colgroup><col style="width:7%"><col style="width:18%"><col style="width:11%"><col style="width:9%"><col style="width:6%"><col style="width:8%"><col style="width:10%"><col style="width:8%"><col style="width:10%"><col style="width:13%"></colgroup><thead><tr><th>ID</th><th>Name</th><th>Category</th><th>Temperature</th><th>pH</th><th>Duration</th><th>Concentration</th><th>Result</th><th>Status</th><th>Created</th></tr></thead>
      <tbody>${rows}</tbody></table></div>
      <footer>Report generated from experiment records saved in BioLab AI. Verify the original records before drawing scientific conclusions.</footer>
      <p class="no-print"><button onclick="window.print()">Print / Save as PDF</button></p>
      <script>window.onload=()=>{setTimeout(()=>window.print(),300)};</script>
      </body></html>`);
    reportWindow.document.close();
  }


  const experimentsTableData = {
    activePage, search, setSearch, typeFilter, setTypeFilter, statusFilter, setStatusFilter,
    minTemperatureFilter, setMinTemperatureFilter, maxTemperatureFilter, setMaxTemperatureFilter,
    availableTypes, resetExperimentFilters, filtered, items, setSelected, editExperiment, deleteExperiment,
  };

  const experimentFormData = {
    editingId, name, setName, type, setType, temperature, setTemperature,
    ph, setPh, hours, setHours, concentration, setConcentration, result, setResult,
    customParameters, setCustomParameters, error, resetForm, setShowForm, saveExperiment,
  };

  const analysisPageData = {
    items, analysisStats, analysisLoading, analysisError,
    comparisonCategory, setComparisonCategory, comparisonIds, setComparisonIds,
    availableTypes, formatParameterValue, experimentInsights,
    universalParameter: activeUniversalParameter, setUniversalParameter, universalParameterOptions,
    parameterCategory, setParameterCategory, universalParameterData,
    overallResultData, typeData, maxTypeCount, customParameterStats,
    selectedCustomParameter, setSelectedCustomParameter, selectedCustomParameterKey, customParameterChartData, resultByTemperature,
    resultByPH, maxGroupedResult, completed, active, results, average,
  };

  return (
    <main className="app-shell biolab-redesign">
      <style jsx global>{`
        .biolab-redesign { --lab-ink:#183b35; --lab-muted:#71827d; --lab-green:#187b62; --lab-pale:#edf7f1; --lab-line:#e2ebe6; display:flex; min-height:100vh; background:#f5f8f6; color:var(--lab-ink); font-family:Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
        .biolab-redesign * { box-sizing:border-box; }
        .biolab-redesign .sidebar { width:252px; flex:0 0 252px; padding:27px 18px 20px; background:#fff; border-right:1px solid var(--lab-line); display:flex; flex-direction:column; min-height:100vh; position:sticky; top:0; height:100vh; }
        .biolab-redesign .brand { display:flex; align-items:center; gap:12px; padding:4px 10px 30px; color:inherit; text-decoration:none; }
        .biolab-redesign .brand-icon { display:grid; place-items:center; width:43px; height:43px; border-radius:14px; background:linear-gradient(145deg,#dff4e7,#a8dfc0); color:#17634e; font-size:26px; box-shadow:0 7px 18px #1a75541c; }
        .biolab-redesign .brand strong { display:block; font-size:19px; letter-spacing:-.5px; }
        .biolab-redesign .brand small { display:block; color:var(--lab-muted); font-size:11px; margin-top:3px; }
        .biolab-redesign .nav-heading { padding:0 12px; margin:0 0 11px; font-size:10px; font-weight:800; letter-spacing:1.5px; color:#9aa9a3; }
        .biolab-redesign .nav-link { width:100%; display:flex; align-items:center; gap:13px; border:0; border-radius:12px; padding:13px 14px; margin:3px 0; background:transparent; color:#62746d; text-align:left; font-family:inherit; font-size:13px; font-weight:600; cursor:pointer; transition:background .18s ease,color .18s ease,transform .18s ease; }
        .biolab-redesign .nav-link span { width:22px; text-align:center; font-size:18px; }
        .biolab-redesign .nav-link:hover { background:#f1f7f3; color:#176b54; transform:translateX(2px); }
        .biolab-redesign .nav-link.active { background:#eaf6ee; color:#176b54; box-shadow:inset 3px 0 #278766; }
        .biolab-redesign .sidebar-bottom { margin-top:auto; }
        .biolab-redesign .status-card { display:flex; align-items:center; gap:10px; padding:13px; background:#f6faf7; border:1px solid #e5eee8; border-radius:13px; margin-bottom:18px; }
        .biolab-redesign .status-card strong,.biolab-redesign .profile strong { display:block; font-size:12px; }
        .biolab-redesign .status-card small,.biolab-redesign .profile small { display:block; margin-top:3px; color:var(--lab-muted); font-size:10px; }
        .biolab-redesign .status-dot { display:inline-block; flex:0 0 8px; width:8px; height:8px; border-radius:50%; background:#35ad78; box-shadow:0 0 0 4px #dff4e8; }
        .biolab-redesign .profile { display:flex; align-items:center; gap:11px; padding:15px 7px 0; border-top:1px solid var(--lab-line); }
        .biolab-redesign .avatar { display:grid; place-items:center; width:37px; height:37px; border-radius:50%; background:#dcefe4; color:#17634e; font-weight:800; }
        .biolab-redesign .main-area { min-width:0; flex:1; }
        .biolab-redesign .topbar { height:68px; padding:0 38px; display:flex; align-items:center; justify-content:space-between; background:#fff; border-bottom:1px solid var(--lab-line); }
        .biolab-redesign .breadcrumb { color:#7c8c85; font-size:12px; }
        .biolab-redesign .top-status { display:flex; align-items:center; gap:10px; color:#557067; font-size:11px; font-weight:650; }
        .biolab-redesign .content { width:100%; max-width:1600px; margin:0 auto; padding:30px 38px 26px; }
        .biolab-redesign .welcome-row { position:relative; overflow:hidden; display:flex; align-items:center; justify-content:space-between; gap:24px; min-height:195px; padding:32px 34px; margin-bottom:25px; border:1px solid #dcece1; border-radius:22px; background:linear-gradient(105deg,#f1faf3 0%,#e7f5ec 49%,#d6eddf 100%); box-shadow:0 8px 28px #244b3810; }
        .biolab-redesign .welcome-row:after { content:""; position:absolute; right:0; top:0; bottom:0; width:43%; background:linear-gradient(90deg,#e7f5ec 0%,#e7f5ec35 36%,#e7f5ec00 100%),url('https://images.unsplash.com/photo-1579154204601-01588f351e67?auto=format&fit=crop&w=1100&q=85') center 46%/cover no-repeat; opacity:.86; mask-image:linear-gradient(90deg,transparent 0%,#000 30%); pointer-events:none; }
        .biolab-redesign .welcome-row > * { position:relative; z-index:1; }
        .biolab-redesign .eyebrow { margin:0 0 12px; color:#368065; font-size:10px; font-weight:850; letter-spacing:1.8px; }
        .biolab-redesign .welcome-row h1 { margin:0; color:#173e33; font-size:clamp(27px,3vw,37px); line-height:1.14; letter-spacing:-1.2px; font-weight:760; }
        .biolab-redesign .subtitle { max-width:520px; margin:12px 0 0; color:#5f7970; font-size:13px; line-height:1.65; }
        .biolab-redesign .primary-button { display:inline-flex; align-items:center; justify-content:center; gap:8px; border:0; border-radius:11px; padding:12px 17px; background:#187b62; color:#fff; font-size:12px; font-weight:750; cursor:pointer; box-shadow:0 7px 16px #187b622b; transition:transform .18s ease,background .18s ease; }
        .biolab-redesign .primary-button:hover { background:#12664f; transform:translateY(-1px); }
        .biolab-redesign .primary-button:disabled { opacity:.48; cursor:not-allowed; box-shadow:none; transform:none; }
        .biolab-redesign .secondary-button { display:inline-flex; align-items:center; justify-content:center; gap:7px; border:1px solid #d7e4dc; border-radius:10px; padding:10px 14px; background:#fff; color:#315e4e; font-size:12px; font-weight:700; cursor:pointer; transition:background .18s ease,border-color .18s ease; }
        .biolab-redesign .secondary-button:hover { background:#f2f8f4; border-color:#b6d4c2; }
        .biolab-redesign .feature-card,.biolab-redesign .chart-card,.biolab-redesign .table-card,.biolab-redesign .form-card { padding:23px; margin-bottom:20px; border:1px solid var(--lab-line); border-radius:17px; background:#fff; box-shadow:0 5px 20px #203c3010; }
        .biolab-redesign .feature-card h2,.biolab-redesign .chart-card h2,.biolab-redesign .form-card h2 { color:#1c4338; font-size:17px; letter-spacing:-.35px; }
        .biolab-redesign .feature-card p { color:#6b7e76; font-size:12px; line-height:1.7; }
        .biolab-redesign .feature-symbol { display:grid; place-items:center; width:43px; height:43px; margin-bottom:13px; border-radius:13px; background:#eaf6ee; color:#187b62; font-size:22px; }
        .biolab-redesign .stats-grid { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:16px; margin:0 0 21px; }
        .biolab-redesign .stat-card { min-width:0; padding:20px; border:1px solid var(--lab-line); border-radius:16px; background:#fff; box-shadow:0 5px 20px #203c3009; transition:transform .18s ease,box-shadow .18s ease; }
        .biolab-redesign .stat-card:hover { transform:translateY(-2px); box-shadow:0 10px 25px #203c3012; }
        .biolab-redesign .stat-top { display:flex; align-items:center; justify-content:space-between; gap:10px; color:#7a8b83; font-size:11px; }
        .biolab-redesign .stat-icon { display:grid; place-items:center; width:36px; height:36px; border-radius:11px; background:#eaf6ee; color:#187b62; font-size:18px; }
        .biolab-redesign .stat-icon.green { background:#e4f7ec; color:#16845c; } .biolab-redesign .stat-icon.orange { background:#fff3df; color:#ba7a17; } .biolab-redesign .stat-icon.purple { background:#f1eafd; color:#8055b4; }
        .biolab-redesign .stat-card strong { display:block; margin-top:14px; color:#1b3c33; font-size:28px; line-height:1.1; letter-spacing:-1px; }
        .biolab-redesign .stat-card small { display:block; margin-top:8px; color:#87968f; font-size:10px; }
        .biolab-redesign .section-header { display:flex; align-items:center; justify-content:space-between; gap:15px; margin-bottom:17px; }
        .biolab-redesign .section-header h2,.biolab-redesign .section-header h3 { margin:0; color:#204438; font-size:15px; }
        .biolab-redesign .chart-label { padding:6px 9px; border-radius:8px; background:#f2f7f3; color:#6b8075; font-size:10px; font-weight:700; }
        .biolab-redesign input:not([type=checkbox]):not([type=file]),.biolab-redesign select,.biolab-redesign textarea { width:100%; min-height:42px; padding:10px 12px; border:1px solid #dbe6df; border-radius:9px; background:#fbfdfb; color:#24473b; font:inherit; font-size:12px; outline:none; transition:border-color .15s ease,box-shadow .15s ease; }
        .biolab-redesign input:focus,.biolab-redesign select:focus,.biolab-redesign textarea:focus { border-color:#67b994; box-shadow:0 0 0 3px #dff3e7; }
        .biolab-redesign label { color:#4d685d; font-size:11px; font-weight:700; }
        .biolab-redesign .form-card form { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:16px; }
        .biolab-redesign .form-card form label { display:flex; flex-direction:column; gap:8px; }
        .biolab-redesign .table-scroll { width:100%; overflow-x:auto; border:1px solid #e7eee9; border-radius:12px; }
        .biolab-redesign table { width:100%; border-collapse:collapse; font-size:12px; }
        .biolab-redesign th { padding:13px 14px; background:#f4f8f5; color:#6a8075; text-align:left; font-size:10px; font-weight:800; letter-spacing:.3px; white-space:nowrap; }
        .biolab-redesign td { padding:14px; border-top:1px solid #edf2ee; color:#4c665b; vertical-align:middle; }
        .biolab-redesign tbody tr:hover { background:#f9fcfa; }
        .biolab-redesign td small { display:block; margin-top:4px; color:#93a199; font-size:10px; }
        .biolab-redesign .notice { padding:13px 15px; border:1px solid #dcece1; border-radius:11px; background:#f3faf5; color:#4f7161; font-size:12px; line-height:1.6; }
        .biolab-redesign .analysis-observations { padding-left:20px; color:#4f6d60; font-size:12px; line-height:1.8; }
        .biolab-redesign .analysis-page { display:grid; gap:18px; }
        .biolab-redesign .footer { display:flex; align-items:center; justify-content:space-between; gap:12px; padding:18px 2px 0; color:#91a098; font-size:10px; }
        .biolab-redesign .demo-label { padding:6px 9px; border-radius:8px; background:#eaf6ee; color:#477560; }
        .biolab-redesign button:focus-visible { outline:3px solid #b5e2c8; outline-offset:2px; }
        @media(max-width:1050px){ .biolab-redesign .sidebar{width:220px;flex-basis:220px}.biolab-redesign .content{padding:24px}.biolab-redesign .topbar{padding:0 24px}.biolab-redesign .stats-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.biolab-redesign .welcome-row:after{width:38%;opacity:.55} }
        @media(max-width:720px){ .biolab-redesign{display:block}.biolab-redesign .sidebar{position:relative;width:100%;height:auto;min-height:0;padding:15px}.biolab-redesign .brand{padding:0 5px 14px}.biolab-redesign .nav-heading,.biolab-redesign .sidebar-bottom{display:none}.biolab-redesign .sidebar{display:block}.biolab-redesign .nav-link{display:inline-flex;width:auto;padding:10px 11px;margin:2px;font-size:11px}.biolab-redesign .nav-link span{width:auto}.biolab-redesign .topbar{height:54px;padding:0 17px}.biolab-redesign .content{padding:18px 14px}.biolab-redesign .welcome-row{align-items:flex-start;flex-direction:column;padding:23px;min-height:0}.biolab-redesign .welcome-row:after{width:48%;opacity:.25}.biolab-redesign .stats-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.biolab-redesign .stat-card{padding:14px}.biolab-redesign .stat-card strong{font-size:24px}.biolab-redesign .feature-card,.biolab-redesign .chart-card,.biolab-redesign .table-card,.biolab-redesign .form-card{padding:16px}.biolab-redesign .form-card form{grid-template-columns:1fr}.biolab-redesign .footer{align-items:flex-start;flex-direction:column} }
        @media(max-width:420px){ .biolab-redesign .stats-grid{grid-template-columns:1fr}.biolab-redesign .nav-link{padding:8px}.biolab-redesign .top-status{font-size:0}.biolab-redesign .top-status .status-dot{font-size:initial} }
      `}</style>
      <aside className="sidebar">
        <a
          className="brand"
          href="#"
          onClick={(event) => {
            event.preventDefault();
            setActivePage("Dashboard");
            setShowForm(false);
            setSelected(null);
          }}
        >
          <span className="brand-icon">✳</span>
          <span>
            <strong>BioLab AI</strong>
            <small>Research workspace</small>
          </span>
        </a>

        <p className="nav-heading">WORKSPACE</p>

        {navigation.map(([icon, label]) => (
          <button
            key={label}
            className={`nav-link ${
              activePage === label ? "active" : ""
            }`}
            onClick={() => {
              setActivePage(label);
              setShowForm(false);
              setSelected(null);
              setError("");
            }}
          >
            <span>{icon}</span>
            {label}
          </button>
        ))}

        <div className="sidebar-bottom">
          <div className="status-card">
            <span className="status-dot" />
            <div>
              <strong>Workspace active</strong>
              <small>Your lab is ready</small>
            </div>
          </div>

          <div className="profile">
            <div className="avatar">R</div>
            <div>
              <strong>Personal account</strong>
              <small>Private lab workspace</small>
            </div>
            <button
              className="logout-button"
              type="button"
              onClick={async () => {
                await fetch("/api/auth/logout", { method: "POST" });
                window.location.assign("/login");
              }}
            >
              Sign out
            </button>
          </div>
        </div>
      </aside>

      <section className="main-area">
        <header className="topbar">
          <span className="breadcrumb">
            Workspace / {activePage}
          </span>
          <span className="top-status">
            <span className="status-dot" />
            System online
          </span>
        </header>

        <div className="content">
          {error && (
            <p
              role="alert"
              style={{
                color: "#b42318",
                background: "#fff1f0",
                padding: "12px 16px",
                borderRadius: "8px",
                marginBottom: "16px",
              }}
            >
              {error}
            </p>
          )}

          <div className="welcome-row">
            <div>
              <p className="eyebrow">LABORATORY WORKSPACE</p>
              <h1>
                {activePage === "Dashboard"
                  ? "Good day, Researcher"
                  : activePage}
              </h1>
              <p className="subtitle">
                {activePage === "Dashboard"
                  ? "Manage your experiments and explore your research data."
                  : "Manage your research data in one place."}
              </p>
            </div>

            <button className="primary-button" onClick={openNewForm}>
              ＋ New experiment
            </button>
          </div>

          {showForm && <ExperimentForm data={experimentFormData} />}

          {selected && (
            <ExperimentDetails item={selected} onBack={() => setSelected(null)} onEdit={editExperiment} onDelete={deleteExperiment} formatValue={formatParameterValue} />
          )}

          {!selected && activePage === "Dashboard" && (
            <DashboardSection total={items.length} completed={completed.length} active={active.length} average={average} chartData={chartData} maxActivity={maxActivity} />
          )}

          {!selected && (activePage === "Dashboard" || activePage === "Experiments") && (
            <ExperimentsTable data={experimentsTableData} />
          )}

          {!selected && activePage === "AI Analysis" && (
            <AnalysisPage data={analysisPageData} />
          )}


          {!selected && activePage === "AI Assistant" && (
            <AIChatPanel
              messages={chatMessages}
              input={chatInput}
              loading={chatLoading}
              error={chatError}
              onInputChange={setChatInput}
              onSubmit={sendChatMessage}
            />
          )}

          {!selected && activePage === "Reports" && (
            <ReportsPanel
              items={items}
              selection={reportSelection}
              importLoading={importLoading}
              importMessage={importMessage}
              importError={importError}
              onSelectionChange={(id, checked) => setReportSelection((previous) => checked ? [...previous, id] : previous.filter((itemId) => itemId !== id))}
              onSelectAll={() => setReportSelection(items.map((item) => item.id))}
              onClear={() => setReportSelection([])}
              onPdf={exportPdfReport}
              onCsv={exportReport}
              onImport={importCSV}
            />
          )}

          <footer className="footer">
            BioLab AI <span>•</span> Laboratory research workspace
            <span className="demo-label">
              {loaded ? "PostgreSQL connected" : "Loading data..."}
            </span>
          </footer>
        </div>
      </section>
    </main>
  );
}
