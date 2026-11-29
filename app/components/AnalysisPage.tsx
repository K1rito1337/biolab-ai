"use client";

import {
  CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import RegressionAnalysis from "./RegressionAnalysis";

type Experiment = {
  id: string; name: string; type: string; temperature: string | number | null;
  result: number | null; status: "Completed" | "In progress"; ph: number | null;
  hours: number | null; concentration: number | null; createdAt: string;
  parameters?: Record<string, unknown>;
};
type Anomaly = { experimentId: string; name: string; parameter: string; value: number; average: number; reason: string };
type AnalysisStats = { total: number; completed: number; inProgress: number; averageTemperature: number | null; averagePH: number | null; averageHours: number | null; averageConcentration: number | null; anomalyCount: number; anomalies: Anomaly[]; anomalyAnalysisAvailable: boolean };
type ParameterOption = { key: string; label: string; unit: string; kind: "standard" | "custom"; getValue: (item: Experiment) => unknown };
type ParameterGroup = { value: number; count: number; average: number | null; resultCount: number };
type UniversalParameterData = { label: string; unit: string; points: ParameterGroup[]; nonNumericValues: Array<{value:string;count:number;average:number|null;resultCount:number}>; records: unknown[]; skipped: number };
type CustomParameterStat = { name: string; unit: string; values: number[]; experiments: number; average: number; min: number; max: number; count: number };
type CustomPoint = { id: string; name: string; value: number; createdAt: string };
type ResultGroup = { label: string; temperature?: number; ph?: number; average: number; count: number };
type InsightExperiment = Experiment & { numericResult: number | null; numericTemperature: number | null; numericPH: number | null; numericHours: number | null; numericConcentration: number | null };
type ExperimentInsights = { usable: InsightExperiment[]; best: InsightExperiment | null; comparisons: Array<{key:string;label:string;unit:string;groups:Array<{value:number;average:number;count:number}>}>; warnings: string[]; nextSuggestion: string };
type AnalysisPageData = {
  items: Experiment[]; analysisStats: AnalysisStats | null; analysisLoading: boolean; analysisError: string;
  comparisonCategory: string; setComparisonCategory: (value: string) => void;
  comparisonIds: string[]; setComparisonIds: React.Dispatch<React.SetStateAction<string[]>>;
  availableTypes: string[]; formatParameterValue: (value: unknown) => string; experimentInsights: ExperimentInsights;
  universalParameter: string; setUniversalParameter: (value: string) => void; universalParameterOptions: ParameterOption[];
  parameterCategory: string; setParameterCategory: (value: string) => void; universalParameterData: UniversalParameterData;
  overallResultData: Array<{name:string;result:number}>; typeData: Array<{type:string;value:number}>; maxTypeCount: number;
  customParameterStats: CustomParameterStat[]; selectedCustomParameter: string; setSelectedCustomParameter: (value:string)=>void;
  selectedCustomParameterKey: string; customParameterChartData: CustomPoint[]; resultByTemperature: ResultGroup[]; resultByPH: ResultGroup[]; maxGroupedResult: number;
  completed: Experiment[]; active: Experiment[]; results: number[]; average: number;
};

// The analysis page receives already-loaded records and calculated summaries from the workspace.
// Keeping this view separate prevents the main route from becoming a single oversized component.
export default function AnalysisPage({ data }: { data: AnalysisPageData }) {
  const {
    items, analysisStats, analysisLoading, analysisError,
    comparisonCategory, setComparisonCategory, comparisonIds, setComparisonIds,
    availableTypes, formatParameterValue, experimentInsights,
    universalParameter, setUniversalParameter, universalParameterOptions,
    parameterCategory, setParameterCategory, universalParameterData,
    overallResultData, typeData, maxTypeCount, customParameterStats,
    setSelectedCustomParameter, selectedCustomParameterKey, customParameterChartData, resultByTemperature,
    resultByPH, maxGroupedResult, completed, active, results, average,
  } = data;
  return (
          <section className="analysis-page">
            <div className="feature-card">
              <div className="feature-symbol">✧</div>
              <h2>Research data analysis</h2>
              <p>
                A summary of your saved experiments, calculated from your
                laboratory data in PostgreSQL.
              </p>
              {analysisLoading && <p>Loading analysis...</p>}
              {analysisError && (
                <p role="alert" style={{ color: "#b42318" }}>
                  {analysisError} Make sure <code>/api/analysis</code> is set up.
                </p>
              )}
            </div>

            

            <section className="chart-card" style={{ textAlign: "left" }}>
              <div className="section-header">
                <div>
                  <h2>Compare selected experiments</h2>
                  <p>Choose specific experiments from your database. Only the selected records are compared; use the category filter to avoid mixing unrelated studies.</p>
                </div>
                <span className="chart-label">{comparisonIds.length} selected</span>
              </div>
              <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", alignItems: "center", marginBottom: "14px" }}>
                <label style={{ display: "flex", flexDirection: "column", gap: "6px", fontSize: "13px", color: "#52665f" }}>
                  Filter by category
                  <select value={comparisonCategory} onChange={(event) => setComparisonCategory(event.target.value)} style={{ minWidth: "220px", padding: "10px", border: "1px solid #d9e2dc", borderRadius: "8px", background: "white" }}>
                    <option value="All categories">All categories</option>
                    {availableTypes.map((type) => <option key={type} value={type}>{type}</option>)}
                  </select>
                </label>
                <button type="button" className="secondary-button" onClick={() => setComparisonIds([])}>Clear selection</button>
                <span style={{ color: "#718096", fontSize: "13px" }}>Choose at least 2 experiments. Only selected experiments appear in the comparison.</span>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "8px", marginBottom: "18px" }}>
                {items.filter((item) => comparisonCategory === "All categories" || (item.type?.trim() || "Unspecified") === comparisonCategory).map((item) => (
                  <label key={item.id} style={{ display: "flex", gap: "10px", alignItems: "flex-start", border: "1px solid #e0e8e3", borderRadius: "10px", padding: "10px 12px", cursor: "pointer", background: comparisonIds.includes(item.id) ? "#f0f8f2" : "white" }}>
                    <input type="checkbox" checked={comparisonIds.includes(item.id)} onChange={(event) => setComparisonIds((current) => event.target.checked ? [...current, item.id] : current.filter((id) => id !== item.id))} style={{ marginTop: "3px" }} />
                    <span style={{ minWidth: 0 }}>
                      <strong style={{ display: "block", overflowWrap: "anywhere" }}>{item.name}</strong>
                      <small style={{ color: "#718096" }}>{item.id} · {item.type || "Unspecified"} · {item.status}</small>
                      <small style={{ display: "block", color: "#52665f" }}>Result: {item.result == null ? "—" : item.result}</small>
                    </span>
                  </label>
                ))}
                {items.filter((item) => comparisonCategory === "All categories" || (item.type?.trim() || "Unspecified") === comparisonCategory).length === 0 && <p>No experiments in this category yet.</p>}
              </div>
              {comparisonIds.length < 2 ? (
                <p style={{ color: "#718096" }}>Select at least 2 experiments to see a side-by-side comparison.</p>
              ) : (() => {
                const chosen = items.filter((item) => comparisonIds.includes(item.id));
                const customKeys = Array.from(new Set(chosen.flatMap((item) => Object.keys(item.parameters ?? {}))));
                const rows: { label: string; getValue: (item: Experiment) => string }[] = [
                  { label: "Category", getValue: (item) => item.type || "—" },
                  { label: "Status", getValue: (item) => item.status || "—" },
                  { label: "Temperature (°C)", getValue: (item) => item.temperature == null || item.temperature === "" ? "—" : String(item.temperature) },
                  { label: "pH", getValue: (item) => item.ph == null || Number.isNaN(Number(item.ph)) ? "—" : item.ph == null ? "" : String(item.ph) },
                  { label: "Duration (h)", getValue: (item) => item.hours == null || Number.isNaN(Number(item.hours)) ? "—" : item.hours == null ? "" : String(item.hours) },
                  { label: "Concentration", getValue: (item) => item.concentration == null || Number.isNaN(Number(item.concentration)) ? "—" : item.concentration == null ? "" : String(item.concentration) },
                  { label: "Result", getValue: (item) => item.result == null ? "—" : String(item.result) },
                  ...customKeys.map((key) => ({ label: key, getValue: (item: Experiment) => Object.prototype.hasOwnProperty.call(item.parameters ?? {}, key) ? formatParameterValue(item.parameters?.[key]) : "—" })),
                ];
                return <div className="table-scroll"><table><thead><tr><th>Parameter</th>{chosen.map((item) => <th key={item.id}>{item.name}<small style={{ display: "block", color: "#718096", fontWeight: 400 }}>{item.id}</small></th>)}</tr></thead><tbody>{rows.map((row) => <tr key={row.label}><th>{row.label}</th>{chosen.map((item) => <td key={item.id}>{row.getValue(item)}</td>)}</tr>)}</tbody></table><p style={{ color: "#718096", fontSize: "12px", marginTop: "10px" }}>Values are displayed as recorded. A difference between experiments does not by itself prove which parameter caused the result.</p></div>;
              })()}
            </section>

            <section className="chart-card" style={{ textAlign: "left" }}>
              <div className="section-header">
                <div>
                  <h2>Best observed conditions</h2>
                  <p>Ranks recorded results in your database; this is not proof of a scientific optimum.</p>
                </div>
                <span className="chart-label">{experimentInsights.usable.length} usable results</span>
              </div>
              {!experimentInsights.best ? (
                <p>Complete an experiment and enter a numeric result to identify the best observed conditions.</p>
              ) : (
                <>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: "12px", margin: "14px 0" }}>
                    <div className="stat-card"><small>Best recorded experiment</small><strong style={{ fontSize: "18px" }}>{experimentInsights.best.name}</strong><small>Result: {experimentInsights.best.numericResult!.toFixed(2)}</small></div>
                    <div className="stat-card"><small>Temperature</small><strong>{Number.isFinite(experimentInsights.best.numericTemperature) ? `${experimentInsights.best.numericTemperature} °C` : "—"}</strong></div>
                    <div className="stat-card"><small>pH</small><strong>{experimentInsights.best.numericPH ?? "—"}</strong></div>
                    <div className="stat-card"><small>Duration</small><strong>{experimentInsights.best.numericHours == null ? "—" : `${experimentInsights.best.numericHours} h`}</strong></div>
                    <div className="stat-card"><small>Concentration</small><strong>{experimentInsights.best.numericConcentration ?? "—"}</strong></div>
                  </div>
                  <p style={{ color: "#718096", fontSize: "12px" }}>This is the highest individual numeric result among completed experiments. Results are comparable only when methods and units match.</p>
                </>
              )}
              <div style={{ marginTop: "20px" }}>
                <h3>Parameter Analysis</h3>
                <p style={{ color: "#718096", fontSize: "13px" }}>Choose any standard or custom numeric parameter. The analysis updates from saved experiment records.</p>
                <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", marginTop: "12px", marginBottom: "16px" }}>
                  <label style={{ display: "flex", flexDirection: "column", gap: "6px", fontSize: "13px", color: "#52665f" }}>
                    Parameter
                    <select value={universalParameter} onChange={(event) => setUniversalParameter(event.target.value)} style={{ minWidth: "240px", padding: "10px", border: "1px solid #d9e2dc", borderRadius: "8px", background: "white" }}>
                      {universalParameterOptions.map((option) => <option key={option.key} value={option.key}>{option.label}{option.unit ? ` (${option.unit})` : ""}</option>)}
                    </select>
                  </label>
                  <label style={{ display: "flex", flexDirection: "column", gap: "6px", fontSize: "13px", color: "#52665f" }}>
                    Experiment category
                    <select value={parameterCategory} onChange={(event) => setParameterCategory(event.target.value)} style={{ minWidth: "220px", padding: "10px", border: "1px solid #d9e2dc", borderRadius: "8px", background: "white" }}>
                      <option value="All categories">All categories</option>
                      {availableTypes.map((type) => <option key={type} value={type}>{type}</option>)}
                    </select>
                  </label>
                </div>
                {universalParameterData.points.length === 0 && universalParameterData.nonNumericValues.length === 0 ? <p>No values found for this parameter and category. Check whether the selected records contain this field. New parameters are discovered automatically from saved experiment records.</p> : (
                  <>
                    {universalParameterData.points.length > 0 && <div className="table-scroll"><table><thead><tr><th>{universalParameterData.label}{universalParameterData.unit ? ` (${universalParameterData.unit})` : ""}</th><th>Average result</th><th>Records with value</th><th>Numeric results</th></tr></thead><tbody>{universalParameterData.points.map((group) => <tr key={group.value}><td>{group.value}{universalParameterData.unit ? ` ${universalParameterData.unit}` : ""}</td><td>{group.average == null ? "No numeric results" : group.average.toFixed(2)}</td><td>n = {group.count}</td><td>{group.resultCount}</td></tr>)}</tbody></table></div>}
                    {universalParameterData.points.filter((point) => point.average != null).length >= 2 && <div style={{ marginTop: "18px", width: "100%", height: "300px" }}>
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={universalParameterData.points.filter((point) => point.average != null)} margin={{ top: 12, right: 24, left: 8, bottom: 28 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                          <XAxis dataKey="value" type="number" domain={["auto", "auto"]} tick={{ fontSize: 12 }} label={{ value: `${universalParameterData.label}${universalParameterData.unit ? ` (${universalParameterData.unit})` : ""}`, position: "insideBottom", offset: -12 }} />
                          <YAxis tick={{ fontSize: 12 }} domain={["auto", "auto"]} />
                          <Tooltip formatter={(value) => [Number(value).toFixed(2), "Average result"]} labelFormatter={(label) => `${universalParameterData.label}: ${label}${universalParameterData.unit ? ` ${universalParameterData.unit}` : ""}`} />
                          <Line type="monotone" dataKey="average" name="Average result" stroke="#197653" strokeWidth={3} dot={{ r: 5 }} />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>}
                    {universalParameterData.points.length > 0 && universalParameterData.points.filter((point) => point.average != null).length < 2 && <p style={{ color: "#718096", fontSize: "12px" }}>At least two distinct parameter values with numeric results are needed to draw a meaningful trend chart.</p>}
                    {universalParameterData.nonNumericValues.length > 0 && <><h4 style={{ marginTop: "18px" }}>Text / category values</h4><div className="table-scroll"><table><thead><tr><th>{universalParameterData.label}</th><th>Average result</th><th>Records with value</th><th>Numeric results</th></tr></thead><tbody>{universalParameterData.nonNumericValues.map((group) => <tr key={group.value}><td>{group.value}</td><td>{group.average == null ? "No numeric results" : group.average.toFixed(2)}</td><td>n = {group.count}</td><td>{group.resultCount}</td></tr>)}</tbody></table></div><p style={{ color: "#718096", fontSize: "12px" }}>Text values are grouped by exact label. The chart is only available for numeric parameter values.</p></>}
                    <p style={{ color: "#718096", fontSize: "12px" }}>Averages are descriptive only. Compare them scientifically only when result units, measurement methods, and study categories are compatible. Records missing this parameter are excluded from the parameter table.</p>
                  </>
                )}
              </div>
              <div style={{ marginTop: "20px" }}>
                <h3>Confidence warnings</h3>
                {experimentInsights.warnings.length === 0 ? <p>No automatic warnings from the basic checks. This does not prove the conclusion is statistically reliable.</p> : <ul style={{ paddingLeft: "20px", marginTop: "8px" }}>{experimentInsights.warnings.map((warning) => <li key={warning} style={{ marginBottom: "6px" }}>{warning}</li>)}</ul>}
              </div>
              <div style={{ marginTop: "20px", padding: "14px", borderRadius: "10px", background: "#f0f7f3" }}>
                <h3>Suggested next experiment</h3>
                <p>{experimentInsights.nextSuggestion}</p>
              </div>
            </section>

            <section className="chart-card">
              <div className="section-header">
                <div>
                  <h2>Overall experiment results</h2>
                  <p>Compare recorded results across completed experiments</p>
                </div>
                <span className="chart-label">{overallResultData.length} results</span>
              </div>
              {overallResultData.length === 0 ? (
                <p>Complete experiments and enter numeric results to see the overall comparison chart.</p>
              ) : (
                <div style={{ width: "100%", height: "320px", marginTop: "12px" }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={overallResultData} margin={{ top: 12, right: 20, left: 8, bottom: 58 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                      <XAxis dataKey="name" angle={-25} textAnchor="end" interval={0} height={72} tick={{ fontSize: 11, fill: "#64748b" }} />
                      <YAxis tick={{ fontSize: 12, fill: "#64748b" }} width={56} />
                      <Tooltip formatter={(value) => [`${Number(value).toFixed(2)}%`, "Result"]} labelFormatter={(label) => `Experiment: ${label}`} />
                      <Legend />
                      <Line type="monotone" dataKey="result" name="Result (%)" stroke="#27845b" strokeWidth={3} dot={{ r: 4 }} activeDot={{ r: 6 }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
              <p style={{ color: "#718096", fontSize: "12px", marginTop: "8px" }}>Only completed experiments with numeric results are shown. Use the same result scale when comparing experiments.</p>
            </section>

            <section className="chart-card">
              <div className="section-header">
                <div>
                  <h2>Experiments by type</h2>
                  <p>Distribution based on experiment records in your database</p>
                </div>
                <span className="chart-label">{items.length} total</span>
              </div>

              {typeData.length === 0 ? (
                <p>No experiments yet. Add an experiment to see the chart.</p>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                  {typeData.map((item) => (
                    <div key={item.type}>
                      <div style={{ display: "flex", justifyContent: "space-between", gap: "12px", marginBottom: "6px" }}>
                        <span>{item.type}</span>
                        <strong>{item.value} ({Math.round((item.value / items.length) * 100)}%)</strong>
                      </div>
                      <div style={{ width: "100%", height: "10px", background: "#edf0f2", borderRadius: "999px", overflow: "hidden" }}>
                        <div
                          style={{
                            width: `${(item.value / maxTypeCount) * 100}%`,
                            height: "100%",
                            background: "#27845b",
                            borderRadius: "999px",
                            transition: "width 200ms ease",
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <div className="stats-grid">
              <article className="stat-card">
                <div className="stat-top">
                  <span>Total experiments</span>
                  <span className="stat-icon">⚗</span>
                </div>
                <strong>{analysisStats?.total ?? items.length}</strong>
                <small>Records in your database</small>
              </article>
              <article className="stat-card">
                <div className="stat-top">
                  <span>Completed</span>
                  <span className="stat-icon green">✓</span>
                </div>
                <strong>{analysisStats?.completed ?? completed.length}</strong>
                <small>Experiments with a result</small>
              </article>
              <article className="stat-card">
                <div className="stat-top">
                  <span>In progress</span>
                  <span className="stat-icon orange">◷</span>
                </div>
                <strong>{analysisStats?.inProgress ?? active.length}</strong>
                <small>Experiments still running</small>
              </article>
              <article className="stat-card">
                <div className="stat-top">
                  <span>Average result</span>
                  <span className="stat-icon purple">↗</span>
                </div>
                <strong style={{ overflowWrap: "anywhere", wordBreak: "break-word" }}>{results.length ? `${Number(average.toFixed(2))}%` : "—"}</strong>
                <small>Completed results only</small>
              </article>
            </div>

            <section className="chart-card">
              <div className="section-header">
                <div>
                  <h2>Average experiment parameters</h2>
                  <p>Calculated from the records currently saved</p>
                </div>
                <span className="chart-label">Database summary</span>
              </div>
              <div className="stats-grid">
                <article className="stat-card">
                  <span>Average temperature</span>
                  <strong>
                    {analysisStats?.averageTemperature == null
                      ? "—"
                      : `${analysisStats.averageTemperature} °C`}
                  </strong>
                </article>
                <article className="stat-card">
                  <span>Average pH</span>
                  <strong>
                    {analysisStats?.averagePH == null
                      ? "—"
                      : analysisStats.averagePH}
                  </strong>
                </article>
                <article className="stat-card">
                  <span>Average duration</span>
                  <strong>
                    {analysisStats?.averageHours == null
                      ? "—"
                      : `${analysisStats.averageHours} h`}
                  </strong>
                </article>
                <article className="stat-card">
                  <span>Average concentration</span>
                  <strong>
                    {analysisStats?.averageConcentration == null
                      ? "—"
                      : `${analysisStats.averageConcentration}%`}
                  </strong>
                </article>
              </div>

              <div style={{ marginTop: "20px" }}>
                <h3>Additional parameter statistics</h3>
                <p style={{ color: "#718096", fontSize: "13px" }}>
                  Numeric custom measurements from saved experiments. Values with different units are summarized separately.
                </p>
                {customParameterStats.length === 0 ? (
                  <p>No numeric additional parameters have been recorded yet.</p>
                ) : (
                  <div className="table-scroll">
                    <table>
                      <thead>
                        <tr>
                          <th>Parameter</th>
                          <th>Measurements</th>
                          <th>Experiments</th>
                          <th>Average</th>
                          <th>Minimum</th>
                          <th>Maximum</th>
                        </tr>
                      </thead>
                      <tbody>
                        {customParameterStats.map((parameter) => (
                          <tr key={`${parameter.name}-${parameter.unit}`}>
                            <td>{parameter.name}{parameter.unit ? ` (${parameter.unit})` : ""}</td>
                            <td>{parameter.count}</td>
                            <td>{parameter.experiments}</td>
                            <td>{Number(parameter.average.toFixed(2))}{parameter.unit ? ` ${parameter.unit}` : ""}</td>
                            <td>{parameter.min}{parameter.unit ? ` ${parameter.unit}` : ""}</td>
                            <td>{parameter.max}{parameter.unit ? ` ${parameter.unit}` : ""}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div style={{ marginTop: "24px" }}>
                <div className="section-header">
                  <div>
                    <h3>Additional parameter chart</h3>
                    <p>Recorded values for one custom measurement across experiments</p>
                  </div>
                  {customParameterStats.length > 0 && (
                    <select
                      value={selectedCustomParameterKey}
                      onChange={(event) => setSelectedCustomParameter(event.target.value)}
                      aria-label="Choose additional parameter for chart"
                      style={{ maxWidth: "260px", padding: "10px", border: "1px solid #d9e2dc", borderRadius: "8px", background: "white" }}
                    >
                      {customParameterStats.map((parameter) => {
                        const key = `${parameter.name.toLowerCase()}|${parameter.unit}`;
                        return (
                          <option key={key} value={key}>
                            {parameter.name}{parameter.unit ? ` (${parameter.unit})` : ""}
                          </option>
                        );
                      })}
                    </select>
                  )}
                </div>

                {customParameterChartData.length === 0 ? (
                  <p>No numeric measurements are available for this parameter yet.</p>
                ) : (
                  <div style={{ width: "100%", height: "320px", marginTop: "16px" }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart
                        data={customParameterChartData}
                        margin={{ top: 12, right: 24, left: 8, bottom: 48 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                        <XAxis
                          dataKey="name"
                          angle={-25}
                          textAnchor="end"
                          interval={0}
                          height={64}
                          tick={{ fontSize: 12, fill: "#64748b" }}
                        />
                        <YAxis
                          tick={{ fontSize: 12, fill: "#64748b" }}
                          domain={["auto", "auto"]}
                          width={56}
                        />
                        <Tooltip
                          formatter={(value) => {
                            const unit = customParameterStats.find(
                              (parameter) =>
                                `${parameter.name.toLowerCase()}|${parameter.unit}` === selectedCustomParameterKey
                            )?.unit;
                            return [
                              `${Number(value).toFixed(2)}${unit ? ` ${unit}` : ""}`,
                              "Recorded value",
                            ];
                          }}
                          labelFormatter={(label) => `Experiment: ${label}`}
                          contentStyle={{
                            borderRadius: "10px",
                            border: "1px solid #dbe4dd",
                            boxShadow: "0 4px 14px rgba(0,0,0,0.08)",
                          }}
                        />
                        <Legend />
                        <Line
                          type="monotone"
                          dataKey="value"
                          name="Recorded value"
                          stroke="#197653"
                          strokeWidth={3}
                          dot={{ r: 5, fill: "#197653", strokeWidth: 2, stroke: "#ffffff" }}
                          activeDot={{ r: 7 }}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                )}

                {customParameterChartData.length > 0 && (
                  <div className="table-scroll" style={{ marginTop: "18px" }}>
                    <table>
                      <thead>
                        <tr>
                          <th>Experiment</th>
                          <th>Date recorded</th>
                          <th>Value</th>
                        </tr>
                      </thead>
                      <tbody>
                        {customParameterChartData.map((point) => {
                          const unit = customParameterStats.find(
                            (parameter) =>
                              `${parameter.name.toLowerCase()}|${parameter.unit}` === selectedCustomParameterKey
                          )?.unit;
                          const parsedDate = new Date(point.createdAt);
                          const dateLabel = Number.isNaN(parsedDate.getTime())
                            ? "—"
                            : parsedDate.toLocaleDateString();
                          return (
                            <tr key={point.id}>
                              <td>{point.name}</td>
                              <td>{dateLabel}</td>
                              <td>{point.value}{unit ? ` ${unit}` : ""}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </section>

            <section className="feature-card">
              <div className="section-header">
                <div>
                  <h2>Anomaly Detection</h2>
                  <p>Statistical screening of experiment parameters</p>
                </div>
                <span className="chart-label">
                  {analysisLoading
                    ? "Analyzing..."
                    : analysisStats?.anomalyAnalysisAvailable
                      ? `${analysisStats.anomalyCount} flagged`
                      : "Insufficient data"}
                </span>
              </div>

              {!analysisStats?.anomalyAnalysisAvailable ? (
                <p>
                  At least 4 experiments are needed for the preliminary
                  anomaly screening.
                </p>
              ) : analysisStats.anomalies.length === 0 ? (
                <p>
                  No unusual values were flagged by the current statistical
                  check. This does not guarantee that all experiments are
                  error-free.
                </p>
              ) : (
                <>
                  <div className="table-scroll">
                    <table>
                      <thead>
                        <tr>
                          <th>Experiment</th>
                          <th>Parameter</th>
                          <th>Observed value</th>
                          <th>Dataset average</th>
                          <th>Reason</th>
                        </tr>
                      </thead>
                      <tbody>
                        {analysisStats.anomalies.map((anomaly) => (
                          <tr key={`${anomaly.experimentId}-${anomaly.parameter}`}>
                            <td>
                              <strong>{anomaly.name}</strong>
                              <small>{anomaly.experimentId}</small>
                            </td>
                            <td>{anomaly.parameter}</td>
                            <td>{anomaly.value}</td>
                            <td>{anomaly.average}</td>
                            <td>{anomaly.reason}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
              <div className="notice">
                These are statistical warnings, not confirmed experimental
                errors. Review the original records before drawing scientific
                conclusions.
              </div>
            </section>

           

            <RegressionAnalysis items={items} availableTypes={availableTypes} />

          </section>
  );
}
