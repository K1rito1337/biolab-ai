"use client";

type Experiment = { id: string; name: string; type: string; temperature: string | number | null; result: number | null; status: "Completed" | "In progress"; ph: number | null; hours: number | null; concentration: number | null; createdAt: string; parameters?: Record<string, unknown> };

type TableData = {
  activePage: string; search: string; setSearch: (value: string) => void;
  typeFilter: string; setTypeFilter: (value: string) => void;
  statusFilter: string; setStatusFilter: (value: string) => void;
  minTemperatureFilter: string; setMinTemperatureFilter: (value: string) => void;
  maxTemperatureFilter: string; setMaxTemperatureFilter: (value: string) => void;
  availableTypes: string[]; resetExperimentFilters: () => void; filtered: Experiment[]; items: Experiment[];
  setSelected: (item: Experiment) => void; editExperiment: (item: Experiment) => void; deleteExperiment: (id: string) => void;
};

export default function ExperimentsTable({ data }: { data: TableData }) {
  const { activePage, search, setSearch, typeFilter, setTypeFilter, statusFilter, setStatusFilter,
    minTemperatureFilter, setMinTemperatureFilter, maxTemperatureFilter, setMaxTemperatureFilter,
    availableTypes, resetExperimentFilters, filtered, items, setSelected, editExperiment, deleteExperiment } = data;
  return (
    <section className="table-card">
      <div className="section-header table-heading">
        <div><h2>{activePage === "Dashboard" ? "Recent experiments" : "All experiments"}</h2><p>Your laboratory experiment records</p></div>
        <input className="search-input" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search experiments..." aria-label="Search experiments" />
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", marginBottom: "16px", alignItems: "center" }}>
        <select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)} aria-label="Filter by category" style={{ padding: "10px 12px", border: "1px solid #d9e2dc", borderRadius: "8px", background: "white" }}>
          <option>All categories</option>{availableTypes.map((availableType: string) => <option key={availableType} value={availableType}>{availableType}</option>)}
        </select>
        <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} aria-label="Filter by status" style={{ padding: "10px 12px", border: "1px solid #d9e2dc", borderRadius: "8px", background: "white" }}>
          <option>All statuses</option><option>Completed</option><option>In progress</option>
        </select>
        <input type="number" step="any" value={minTemperatureFilter} onChange={(event) => setMinTemperatureFilter(event.target.value)} placeholder="Min °C" aria-label="Minimum temperature" style={{ width: "100px", padding: "10px 12px", border: "1px solid #d9e2dc", borderRadius: "8px" }} />
        <input type="number" step="any" value={maxTemperatureFilter} onChange={(event) => setMaxTemperatureFilter(event.target.value)} placeholder="Max °C" aria-label="Maximum temperature" style={{ width: "100px", padding: "10px 12px", border: "1px solid #d9e2dc", borderRadius: "8px" }} />
        <button type="button" className="secondary-button" onClick={resetExperimentFilters}>Reset filters</button>
        <span style={{ color: "#718096", fontSize: "13px" }}>{filtered.length} of {items.length} experiments</span>
      </div>
      <div className="table-scroll"><table><thead><tr><th>Experiment</th><th>Category</th><th>Temperature</th><th>Result</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>{filtered.map((item: Experiment) => <tr key={item.id}>
          <td><button className="text-button" onClick={() => setSelected(item)}><strong>{item.name}</strong><small>{item.id}</small></button></td>
          <td>{item.type}</td><td>{item.temperature ?? "—"}</td><td>{item.result === null ? "—" : `${item.result}%`}</td>
          <td><span className={`badge ${item.status === "Completed" ? "completed" : "progress"}`}>{item.status}</span></td>
          <td><button className="text-button" onClick={() => editExperiment(item)}>Edit</button>{" · "}<button className="text-button" onClick={() => deleteExperiment(item.id)}>Delete</button></td>
        </tr>)}{filtered.length === 0 && <tr><td colSpan={6}>No experiments found.</td></tr>}</tbody>
      </table></div>
    </section>
  );
}
