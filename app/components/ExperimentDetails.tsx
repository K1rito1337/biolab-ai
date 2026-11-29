"use client";

type Experiment = {
  id: string; name: string; type: string; temperature: string | number | null;
  result: number | null; status: "Completed" | "In progress"; ph: number | null;
  hours: number | null; concentration: number | null; createdAt: string;
  parameters?: Record<string, unknown>;
};

export default function ExperimentDetails({ item, onBack, onEdit, onDelete, formatValue }: {
  item: Experiment;
  onBack: () => void;
  onEdit: (item: Experiment) => void;
  onDelete: (id: string) => void;
  formatValue: (value: unknown) => string;
}) {
  return (
          <section className="feature-card">
            <div className="section-header">
              <div>
                <p className="eyebrow">{item.id}</p>
                <h2>{item.name}</h2>
                <p>{item.type}</p>
              </div>

              <button
                className="secondary-button"
                onClick={() => onBack()}
              >
                Back
              </button>
            </div>

            <div className="stats-grid">
              <article className="stat-card">
                <span>Temperature</span>
                <strong>{item.temperature ?? "—"}</strong>
              </article>
              <article className="stat-card">
                <span>pH</span>
                <strong>{item.ph ?? "—"}</strong>
              </article>
              <article className="stat-card">
                <span>Duration</span>
                <strong>{item.hours == null ? "—" : `${item.hours} h`}</strong>
              </article>
              <article className="stat-card">
                <span>Concentration</span>
                <strong>{item.concentration == null ? "—" : `${item.concentration}%`}</strong>
              </article>
            </div>

            <p>
              <strong>Result:</strong>{" "}
              {item.result === null
                ? "Not recorded"
                : `${item.result}%`}
            </p>
            {Object.keys(item.parameters ?? {}).length > 0 && (
              <section style={{ marginTop: "20px" }}>
                <h3>Additional parameters</h3>
                <div className="table-scroll">
                  <table>
                    <thead><tr><th>Parameter</th><th>Value</th></tr></thead>
                    <tbody>
                      {Object.entries(item.parameters ?? {}).map(([parameterName, parameterValue]) => (
                        <tr key={parameterName}><td>{parameterName}</td><td>{formatValue(parameterValue)}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
            <p>
              <strong>Status:</strong> {item.status}
            </p>
            <p>
              <strong>Created:</strong> {item.createdAt}
            </p>

            <div className="form-actions">
              <button
                className="secondary-button"
                onClick={() => onEdit(item)}
              >
                Edit
              </button>
              <button
                className="secondary-button"
                onClick={() => onDelete(item.id)}
              >
                Delete
              </button>
            </div>
          </section>
  );
}
