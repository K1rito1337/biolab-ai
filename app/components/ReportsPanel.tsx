"use client";

import type { ChangeEvent } from "react";

type ReportExperiment = { id: string; name: string; type: string; temperature: string | number | null; result: number | null; status: string };

export default function ReportsPanel({
  items, selection, importLoading, importMessage, importError,
  onSelectionChange, onSelectAll, onClear, onPdf, onCsv, onImport,
}: {
  items: ReportExperiment[];
  selection: string[];
  importLoading: boolean;
  importMessage: string;
  importError: string;
  onSelectionChange: (id: string, checked: boolean) => void;
  onSelectAll: () => void;
  onClear: () => void;
  onPdf: () => void;
  onCsv: () => void;
  onImport: (event: ChangeEvent<HTMLInputElement>) => void;
}) {
  return (
    <section className="feature-card">
      <div className="feature-symbol">▤</div>
      <h2>Research reports</h2>
      <p>Select experiments for a printable PDF report, or export all records to CSV. CSV import remains available below.</p>
      <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", margin: "16px 0" }}>
        <button type="button" className="secondary-button" onClick={onSelectAll} disabled={items.length === 0}>Select all</button>
        <button type="button" className="secondary-button" onClick={onClear} disabled={selection.length === 0}>Clear selection</button>
      </div>
      <div className="table-scroll"><table><thead><tr><th>Select</th><th>Experiment</th><th>Category</th><th>Temperature</th><th>Result</th><th>Status</th></tr></thead>
        <tbody>{items.map((item) => <tr key={item.id}>
          <td><input type="checkbox" checked={selection.includes(item.id)} onChange={(event) => onSelectionChange(item.id, event.target.checked)} aria-label={`Include ${item.name} in report`} /></td>
          <td><strong>{item.name}</strong><small>{item.id}</small></td><td>{item.type}</td><td>{item.temperature} °C</td><td>{item.result == null ? "—" : `${item.result}%`}</td><td>{item.status}</td>
        </tr>)}</tbody>
      </table></div>
      <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", marginTop: "18px" }}>
        <button className="primary-button" onClick={onPdf} disabled={selection.length === 0}>Generate PDF report ({selection.length})</button>
        <button className="secondary-button" onClick={onCsv} disabled={items.length === 0}>Export all to CSV</button>
        <label className="secondary-button" style={{ display: "inline-flex", alignItems: "center", cursor: importLoading ? "wait" : "pointer", opacity: importLoading ? 0.65 : 1 }}>
          {importLoading ? "Importing CSV..." : "Import CSV"}
          <input type="file" accept=".csv,text/csv" onChange={onImport} disabled={importLoading} style={{ display: "none" }} />
        </label>
      </div>
      {importMessage && <p role="status" style={{ color: "#167447", marginTop: "14px" }}>{importMessage}</p>}
      {importError && <p role="alert" style={{ color: "#b42318", marginTop: "14px" }}>{importError}</p>}
      <p style={{ color: "#718096", fontSize: "12px", marginTop: "12px" }}>PDF opens a print window; choose “Save as PDF”. CSV import/export and existing experiment functions are retained.</p>
    </section>
  );
}
